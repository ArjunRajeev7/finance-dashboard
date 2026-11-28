/* ============================================================
   market.js — live price fetching with caching + manual fallback
   ============================================================
   Browsers block most price sites (no CORS headers), so those
   requests go through a chain of public CORS proxies. Public
   proxies are individually flaky — rate limits, blocks, downtime —
   so this layer is built to fail FAST and move on:

     • every request has a timeout (nothing can hang forever)
     • routes (direct, proxies) are health-tracked: the one that
       worked last is tried first; one that just failed is skipped
       for the rest of the refresh instead of being retried per symbol
     • a definitive "no such symbol" (HTTP 404) stops the chain
       immediately instead of asking five more proxies
     • Indian stocks, mutual funds and US stocks refresh IN PARALLEL
       with each other, and a few symbols at a time within each, so a
       slow section can't hold up the others

   Sources
     Indian stocks : Yahoo Finance (.NS, then .BO for BSE-only), NSE official as last resort
     Mutual funds  : mfapi.in (also gives the previous NAV), then AMFI's NAVAll.txt
     US stocks     : Alpha Vantage (if a key is set and its daily quota isn't spent), then Yahoo
   ============================================================ */

const Market = {};

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 min

Market.config = {
  timeoutMs: 8000,        // per request
  poolIndia: 2,           // simultaneous Indian-stock requests (free proxies dislike bursts)
  poolMf: 3,
  poolUs: 2,
  indiaGapMs: 200,        // small stagger between Indian requests so they don't arrive as one burst
  deadOnBlockMs: 180000,  // HTTP 403: this route is blocking us — won't clear soon
  deadOnRateMs: 15000,    // HTTP 429: rate-limited — usually clears within seconds
  deadOnTimeoutMs: 60000,
  deadOnOtherMs: 30000,
  deadOnCorsMs: 6 * 60 * 60 * 1000, // direct call blocked by CORS: won't fix itself this session
  maxWaitMs: 20000,       // if every route is paused, wait for the soonest one if it is back within this long...
  waitWindowMs: 90000,    // ...but spend at most this long waiting, in total, per refresh
  jitterMs: 1000          // random spread so waiting requests don't all wake at the same instant
};

// ---------------- routes: direct + CORS proxies ----------------
const BUILTIN_PROXIES = [
  { id: 'corsproxy.io', build: (u) => 'https://corsproxy.io/?url=' + encodeURIComponent(u) },
  { id: 'allorigins', build: (u) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u) },
  { id: 'codetabs', build: (u) => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u) },
  { id: 'thingproxy', build: (u) => 'https://thingproxy.freeboard.io/fetch/' + u }
];

const routeState = {}; // routeId -> { okAt, deadUntil }
const st = (id) => routeState[id] || (routeState[id] = { okAt: 0, deadUntil: 0 });
let failStats = {};    // "route: reason" -> count, for this refresh — the evidence behind "why did it fail"
let waitDeadline = 0;  // wall-clock time after which we stop waiting for paused routes
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

Market.resetRoutes = function () { Object.keys(routeState).forEach(id => { routeState[id].deadUntil = 0; }); };
Market.resetStats = function () { failStats = {}; waitDeadline = Date.now() + Market.config.waitWindowMs; };

function summarizeFailures() {
  // a problem with the user's own price sheet always leads: it is the thing they can fix, and it would
  // otherwise be outvoted by the many dead-proxy failures it causes as a side effect
  const sheetFirst = (k) => (k.startsWith('price sheet:') ? 0 : 1);
  return Object.entries(failStats).sort((a, b) => sheetFirst(a[0]) - sheetFirst(b[0]) || b[1] - a[1]).slice(0, 4)
    .map(([k, n]) => n > 1 ? `${k} ×${n}` : k).join(', ');
}
Market.summarizeFailures = summarizeFailures;

// Be forgiving about the pasted address: "https://name.workers.dev" or ".../" becomes ".../?url="
function normalizeProxyAddress(addr) {
  addr = (addr || '').trim();
  if (!addr || /[?&]url=$/i.test(addr) || addr.includes('?')) return addr;
  return /^https?:\/\/[^/]+\/?$/i.test(addr) ? addr.replace(/\/?$/, '/?url=') : addr;
}
Market.normalizeProxyAddress = normalizeProxyAddress;

function allProxyRoutes() {
  const custom = normalizeProxyAddress(Store.getSettings().corsProxy);
  const routes = [];
  // the Settings proxy goes first — unless it is just one of the built-ins (the default is), which would double every attempt
  if (custom && !BUILTIN_PROXIES.some(b => b.build('') === custom)) {
    routes.push({ id: 'custom-proxy', label: 'your proxy', custom: true, build: (u) => custom + encodeURIComponent(u) });
  }
  BUILTIN_PROXIES.forEach(b => routes.push(Object.assign({ label: b.id }, b)));
  return routes;
}

function proxyRoutes() {
  const now = Date.now();
  return allProxyRoutes()
    .filter(r => st(r.id).deadUntil <= now)
    .sort((a, b) => (b.custom ? 1 : 0) - (a.custom ? 1 : 0) || st(b.id).okAt - st(a.id).okAt); // your own proxy, then whichever worked last
}

function netError(kind, e) {
  const err = new Error(kind === 'timeout' ? 'timed out' : kind === 'network' ? 'blocked or unreachable' : 'unreadable response');
  err.kind = kind; err.cause = e;
  return err;
}

// One request with a hard timeout covering headers AND body.
async function timedGet(url, as, opts) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Market.config.timeoutMs);
  try {
    let r;
    try { r = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal })); }
    catch (e) { throw netError(ctrl.signal.aborted ? 'timeout' : 'network', e); }
    if (!r.ok) {
      const err = new Error('HTTP ' + r.status); err.kind = 'http'; err.status = r.status;
      err.viaWorker = !!(r.headers && r.headers.get && r.headers.get('x-ft-proxy') === '1'); // reply came from the user's own Worker
      throw err;
    }
    try { return as === 'text' ? await r.text() : await r.json(); }
    catch (e) { throw netError(ctrl.signal.aborted ? 'timeout' : 'parse', e); }
  } finally { clearTimeout(timer); }
}

function markFail(route, e) {
  const c = Market.config, s = st(route.id), now = Date.now();
  const reason = e.kind === 'http' ? 'HTTP ' + e.status : e.message;
  const key = route.label + ': ' + reason;
  failStats[key] = (failStats[key] || 0) + 1;
  if (e.kind === 'http' && (e.status === 403 || e.status === 401)) s.deadUntil = now + c.deadOnBlockMs;
  else if (e.kind === 'http' && e.status === 429) s.deadUntil = now + c.deadOnRateMs;
  else if (e.kind === 'timeout') s.deadUntil = now + c.deadOnTimeoutMs;
  else if (e.kind === 'network' && route.direct) s.deadUntil = now + c.deadOnCorsMs;
  else s.deadUntil = now + c.deadOnOtherMs;
}

// How long until some route (direct for this host, or any proxy) is usable again? null if none are merely paused.
function soonestRevive(host) {
  const now = Date.now();
  const waits = ['direct:' + host].concat(allProxyRoutes().map(r => r.id)).map(id => st(id).deadUntil - now).filter(w => w > 0);
  return waits.length ? Math.min(...waits) : null;
}

// Try direct, then the healthiest proxies. If every route is paused but one is due back soon (a rate limit
// clearing), wait for it — within a total budget — instead of failing the whole list. Throws short, readable errors.
async function getViaRoutes(url, as, opts) {
  const host = new URL(url).host;
  const direct = { id: 'direct:' + host, label: 'direct', direct: true, build: (u) => u };
  let retried = false; // one extra pass after waiting out a rate limit
  for (;;) {
    const candidates = [];
    if (st(direct.id).deadUntil <= Date.now()) candidates.push(direct);
    proxyRoutes().forEach(r => candidates.push(r));

    if (!candidates.length) {
      const wait = soonestRevive(host);
      if (wait != null && wait <= Market.config.maxWaitMs && Date.now() + wait < waitDeadline) {
        await sleep(wait + 50 + Math.random() * Market.config.jitterMs);
        continue;
      }
      const err = new Error('all routes are paused — ' + (summarizeFailures() || 'repeated failures'));
      err.paused = true;
      throw err;
    }

    const notes = [];
    let sawRate = false;
    for (const route of candidates) {
      try {
        const data = await timedGet(route.build(url), as, route.direct ? opts : undefined);
        const s = st(route.id); s.okAt = Date.now(); s.deadUntil = 0;
        return data;
      } catch (e) {
        // 404 = the service itself says "no such symbol". Believe it when it comes directly, from the user's own Worker
        // (it marks its replies), or from a proxy that has answered before; an unproven public proxy's 404 is just a bad route.
        if (e.kind === 'http' && e.status === 404 && (route.direct || e.viaWorker || st(route.id).okAt > 0)) {
          const nf = new Error('not found'); nf.notFound = true; throw nf;
        }
        if (e.kind === 'http' && e.status === 429) sawRate = true;
        markFail(route, e);
        notes.push(`${route.label}: ${e.message}`);
      }
    }
    // everything said "slow down" (429): that clears in seconds, so wait it out and try once more
    if (sawRate && !retried) {
      const wait = soonestRevive(host);
      if (wait != null && wait <= Market.config.maxWaitMs && Date.now() + wait < waitDeadline) {
        retried = true;
        await sleep(wait + 50 + Math.random() * Market.config.jitterMs);
        continue;
      }
    }
    throw new Error('no source answered (' + notes.join('; ') + ')');
  }
}

// Run worker(item) over items, at most `limit` at a time, optionally spacing out each runner's requests.
async function runPool(items, limit, worker, gapMs) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    let started = false;
    for (;;) {
      if (next >= items.length) return;
      if (started && gapMs) {
        await sleep(gapMs);
        if (next >= items.length) return; // another worker may have taken the last item while this one was waiting
      }
      const item = items[next++];          // claim an item in the same step as checking one is left — no await in between
      started = true;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

// ---------------- Yahoo Finance chart (Indian + US) ----------------
async function yahooQuote(yahooSymbol, source) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1d&interval=1d`;
  const data = await getViaRoutes(url, 'json');
  const meta = data && data.chart && data.chart.result && data.chart.result[0] ? data.chart.result[0].meta : null;
  const price = meta ? meta.regularMarketPrice : null;
  if (price == null) { const nf = new Error('not found'); nf.notFound = true; throw nf; }
  const prev = meta.previousClose != null ? meta.previousClose : meta.chartPreviousClose;
  const lo = meta.fiftyTwoWeekLow, hi = meta.fiftyTwoWeekHigh;
  return { price, asOf: new Date().toISOString(), exchange: source, source, previousClose: prev != null ? prev : null,
    low52: lo > 0 ? lo : undefined, high52: hi > 0 ? hi : undefined };
}

// ---------------- Price sheet: a Google Sheet you publish as a CSV ----------------
// One request returns every ticker's price, previous close, P/E and 52-week range, so a refresh no longer depends
// on free proxies. The app writes the sheet's contents for you (Settings → Copy sheet contents); the sheet only ever
// holds ticker symbols — never quantities or amounts.
function parseCsv(text) {
  const rows = []; let row = [], field = '', inQ = false;
  text = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}
Market.parseCsv = parseCsv;

function sheetNumber(v) {
  if (v == null) return null;
  const n = parseFloat(String(v).replace(/[₹$,\s]/g, ''));
  return isFinite(n) ? n : null;
}

// Be forgiving about the pasted link: the "publish to the web" page link becomes the CSV link.
Market.normalizeSheetUrl = function (url) {
  url = (url || '').trim();
  if (!/^https:\/\/docs\.google\.com\/spreadsheets\//i.test(url)) return url;
  url = url.replace(/\/pubhtml/i, '/pub').replace(/([?&])output=(html|pdf|xlsx|ods|tsv)/i, '$1output=csv');
  if (/\/pub(\?|$)/i.test(url) && !/[?&]output=/i.test(url)) url += (url.includes('?') ? '&' : '?') + 'output=csv';
  return url;
};

// CSV text -> { "IN:RELIANCE": { price, prevClose, pe, low52, high52, tradetime }, ... }
Market.parseSheet = function (text) {
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new Error('that link opens a web page, not the CSV — in Google Sheets use File → Share → Publish to web, pick the sheet tab and "Comma-separated values (.csv)"');
  }
  const rows = parseCsv(text);
  const head = (rows[0] || []).map(h => String(h).trim().toLowerCase());
  const col = (n) => head.indexOf(n);
  const iKey = col('key'), iPrice = col('price');
  if (iKey < 0 || iPrice < 0) throw new Error('the sheet is missing the "key" and "price" columns — paste the contents from Settings → Copy sheet contents into cell A1');
  const iPrev = col('prev_close'), iPe = col('pe'), iLow = col('low52'), iHigh = col('high52'), iTime = col('tradetime');
  const num = (r, i) => (i >= 0 ? sheetNumber(r[i]) : null);
  const map = {};
  rows.slice(1).forEach(r => {
    const key = String(r[iKey] || '').trim().toUpperCase();
    if (!key) return;
    map[key] = { price: num(r, iPrice), prevClose: num(r, iPrev), pe: num(r, iPe), low52: num(r, iLow), high52: num(r, iHigh), tradetime: iTime >= 0 ? (String(r[iTime] || '').trim() || null) : null };
  });
  return map;
};

// What to paste into cell A1 of the Google Sheet. items: [{ market: 'IN' | 'US', symbol }]
// Google doesn't recognise every ticker the app derives (a recent listing, an ETF). Overrides map a stock to the
// ticker Google does know and are kept in Settings, so re-copying the sheet contents never loses them.
// Text form, one per line:  NSDL=BOM:544467   or   US:VOO=NYSEARCA:VOO   (a bare SYMBOL applies to both markets)
Market.parseTickerOverrides = function (text) {
  const map = {}, ignored = [];
  String(text || '').split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const i = line.indexOf('=');
    const left = (i > 0 ? line.slice(0, i) : '').trim().toUpperCase();
    const right = (i > 0 ? line.slice(i + 1) : '').trim().toUpperCase();
    if (!/^((IN|US):)?[A-Z0-9.&_-]+$/.test(left) || !/^[A-Z0-9.&_:-]+$/.test(right)) { ignored.push(line); return; }
    map[left] = right;
  });
  return { map, ignored };
};
Market.formatTickerOverrides = (map) => Object.entries(map || {}).map(([k, v]) => `${k}=${v}`).join('\n');

Market.buildSheetTsv = function (items, overrides) {
  overrides = overrides || {};
  const seen = new Set(), rows = [];
  (items || []).forEach(({ market, symbol }) => {
    const sym = String(symbol || '').trim().toUpperCase();
    const key = market + ':' + sym;
    if (!sym || seen.has(key)) return;
    seen.add(key);
    rows.push({ key, ticker: overrides[key] || overrides[sym] || (market === 'IN' ? 'NSE:' + sym : sym) });
  });
  const lines = [['key', 'ticker', 'price', 'prev_close', 'pe', 'low52', 'high52', 'tradetime'].join('\t')];
  rows.forEach((r, i) => {
    const n = i + 2, g = (attr) => `=IFERROR(GOOGLEFINANCE(B${n},"${attr}"),"")`;
    lines.push([r.key, r.ticker, g('price'), g('closeyest'), g('pe'), g('low52'), g('high52'),
      `=IFERROR(TEXT(GOOGLEFINANCE(B${n},"tradetime"),"yyyy-mm-dd hh:mm"),"")`].join('\t'));
  });
  return lines.join('\n');
};

let _sheet = { promise: null, url: null, at: 0 };
Market.resetSheet = function () { _sheet = { promise: null, url: null, at: 0 }; };
const sheetUrl = () => Market.normalizeSheetUrl(Store.getSettings().priceSheetUrl);

function loadSheet() {
  const url = sheetUrl();
  if (!url) return null;
  if (_sheet.promise && _sheet.url === url && Date.now() - _sheet.at < 2 * 60 * 1000) return _sheet.promise;
  const p = (async () => {
    try { return Market.parseSheet(await getViaRoutes(url, 'text')); }
    catch (e) { // counted once per refresh, so "why did it fail" names the sheet
      const key = 'price sheet: ' + e.message;
      failStats[key] = (failStats[key] || 0) + 1;
      throw e;
    }
  })();
  p.catch(() => { /* reported where it is awaited */ });
  _sheet = { url, at: Date.now(), promise: p };
  return p;
}

function sheetAsOf(tradetime) {
  if (tradetime) {
    const d = new Date(String(tradetime).replace(' ', 'T'));
    if (!isNaN(d) && d.getTime() <= Date.now() + 14 * 3600e3) return d.toISOString();
  }
  return new Date().toISOString();
}

function withSheetNote(e, note) { if (note) e.message = note + ' — ' + e.message; return e; }

// -> { quote, note }. quote is null when the sheet isn't set up, couldn't be read, or has nothing for this symbol.
async function sheetQuote(market, symbol) {
  const p = loadSheet();
  if (!p) return { quote: null, note: null };
  let map;
  try { map = await p; } catch (e) { return { quote: null, note: null }; } // already counted as the cause; other routes still get a go
  const row = map[(market + ':' + symbol).toUpperCase()];
  if (!row) return { quote: null, note: 'not in your price sheet (re-copy the sheet contents from Settings to add it)' };
  if (!(row.price > 0)) return { quote: null, note: 'blank in your price sheet (Google may not know this ticker — set the right one in Settings → Google ticker overrides, e.g. SYMBOL=BOM:scripcode)' };
  return { quote: { price: row.price, asOf: sheetAsOf(row.tradetime), exchange: 'Google Sheet', source: 'Google Sheet',
    previousClose: row.prevClose > 0 ? row.prevClose : null, pe: row.pe, low52: row.low52, high52: row.high52 }, note: null };
}

// ---------------- Indian Stocks ----------------
Market.fetchNseQuote = async function (symbol) {
  const cacheKey = 'nse_' + symbol;
  const cached = Store.getPriceCache(cacheKey, CACHE_TTL_MS);
  if (cached) return cached;

  const sh = await sheetQuote('IN', symbol);
  if (sh.quote) { Store.setPriceCache(cacheKey, sh.quote); return sh.quote; }

  let result = null;
  const tried = sh.note ? [sh.note] : [];
  for (const [suffix, source] of [['.NS', 'NSE'], ['.BO', 'BSE']]) {
    try { result = await yahooQuote(symbol + suffix, source); break; }
    catch (e) { if (e.paused) throw withSheetNote(e, sh.note); tried.push(`${suffix}: ${e.notFound ? 'not listed' : e.message}`); }
  }
  if (!result) {
    // last resort: NSE's own endpoint (usually blocked without a browser session, so it rarely helps)
    try {
      const data = await getViaRoutes(`https://www.nseindia.com/api/quote-equity?symbol=${encodeURIComponent(symbol)}`, 'json', { headers: { Accept: 'application/json' } });
      const price = data && data.priceInfo ? data.priceInfo.lastPrice : null;
      if (price != null) {
        const prev = data.priceInfo.previousClose != null ? data.priceInfo.previousClose : null;
        result = { price, asOf: new Date().toISOString(), exchange: 'NSE', source: 'NSE', previousClose: prev };
      }
    } catch (e) { if (e.paused) throw withSheetNote(e, sh.note); tried.push('NSE official: ' + (e.notFound ? 'not listed' : e.message)); }
  }
  if (!result) throw new Error('no price found — ' + tried.join(' | '));
  Store.setPriceCache(cacheKey, result);
  return result;
};

// ---------------- Indian Mutual Funds ----------------
// AMFI publishes one big text file of every scheme's latest NAV. Funds share a single download.
const AMFI_URLS = ['https://www.amfiindia.com/spages/NAVAll.txt', 'https://portal.amfiindia.com/spages/NAVAll.txt'];
let _amfiPromise = null, _amfiTs = 0;

function loadAmfiFile() {
  if (_amfiPromise && Date.now() - _amfiTs < CACHE_TTL_MS) return _amfiPromise;
  _amfiTs = Date.now();
  _amfiPromise = (async () => {
    const notes = [];
    for (const u of AMFI_URLS) {
      try {
        const text = await getViaRoutes(u, 'text');
        const map = {};
        for (const line of text.split('\n')) {
          const p = line.split(';');           // code;ISIN;ISIN;name;NAV;date
          if (p.length >= 6) {
            const code = p[0].trim(), nav = parseFloat(p[4]);
            if (code && !isNaN(nav)) map[code] = { price: nav, asOf: p[5].trim(), name: p[3].trim() };
          }
        }
        if (Object.keys(map).length) return map;
        notes.push('empty file');
      } catch (e) { notes.push(e.message); }
    }
    throw new Error(notes.join(' | '));
  })().catch(e => { _amfiPromise = null; throw e; });
  return _amfiPromise;
}

// Charlie API (api.charliealpha.in): free, no key, allows browser calls. One request returns the latest NAV,
// the PREVIOUS NAV (so Today's Change is exact) and the fund's expense ratio (TER).
async function charlieNav(code) {
  const j = await getViaRoutes(`https://api.charliealpha.in/v1/mf/lnav/${encodeURIComponent(code)}`, 'json');
  const nav = parseFloat(j && j.nav);
  if (!(nav > 0)) throw new Error('the reply had no NAV');
  const prev = parseFloat(j.previous_nav), ter = parseFloat(j.ter), aum = parseFloat(j.avg_aum_crore);
  return {
    price: nav, asOf: j.date, previousClose: prev > 0 ? prev : null, previousDate: j.previous_date || null,
    ter: isNaN(ter) ? null : ter, aumCrore: isNaN(aum) ? null : aum, source: 'Charlie API', name: j.scheme_name
  };
}

Market.fetchMfNav = async function (schemeCode) {
  const code = String(schemeCode).trim();
  const cacheKey = 'mf_' + code;
  const cached = Store.getPriceCache(cacheKey, CACHE_TTL_MS);
  if (cached) return cached;
  const notes = [];
  const fail = (who, e) => notes.push(`${who}: ${e.notFound ? 'scheme code not found' : e.message}`);

  try { // 1) Charlie API
    const result = await charlieNav(code);
    Store.setPriceCache(cacheKey, result);
    return result;
  } catch (e) { if (e.paused) throw e; fail('Charlie API', e); }

  try { // 2) mfapi.in: small JSON, newest NAV first — also gives the previous NAV
    const json = await getViaRoutes(`https://api.mfapi.in/mf/${encodeURIComponent(code)}`, 'json');
    const rows = json && json.data;
    const nav = rows && rows.length ? parseFloat(rows[0].nav) : NaN;
    if (!isNaN(nav)) {
      const prev = rows[1] ? parseFloat(rows[1].nav) : NaN;
      const result = { price: nav, asOf: rows[0].date, previousClose: isNaN(prev) ? null : prev, source: 'mfapi.in', name: json.meta && json.meta.scheme_name };
      Store.setPriceCache(cacheKey, result);
      return result;
    }
    notes.push('mfapi.in: no NAV for this code');
  } catch (e) { if (e.paused) throw e; fail('mfapi.in', e); }

  try { // 3) AMFI's own daily file
    const map = await loadAmfiFile();
    const entry = map[code];
    if (!entry) throw new Error('scheme code not in the AMFI file');
    const result = Object.assign({ source: 'AMFI' }, entry);
    Store.setPriceCache(cacheKey, result);
    return result;
  } catch (e) { fail('AMFI', e); }

  throw new Error(`NAV for scheme ${code} not found — ${notes.join('; ')}`);
};

// ---------------- US Stocks ----------------
async function alphaVantageQuote(symbol, key) {
  const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`;
  const data = await timedGet(url, 'json');
  const q = data && data['Global Quote'];
  if (!q || !q['05. price']) {
    const err = new Error(data && (data['Note'] || data['Information']) ? 'daily request limit reached' : 'no price returned');
    if (data && (data['Note'] || data['Information'])) err.rateLimited = true;
    throw err;
  }
  const prev = q['08. previous close'] != null ? parseFloat(q['08. previous close']) : null;
  return { price: parseFloat(q['05. price']), asOf: new Date().toISOString(), source: 'AlphaVantage', previousClose: prev };
}

Market.fetchUsQuote = async function (symbol) {
  const cacheKey = 'us_' + symbol;
  const cached = Store.getPriceCache(cacheKey, CACHE_TTL_MS);
  if (cached) return cached;

  const sh = await sheetQuote('US', symbol);
  if (sh.quote) { Store.setPriceCache(cacheKey, sh.quote); return sh.quote; }

  const key = (Store.getSettings().apiKeys.alphaVantage || '').trim();
  const limited = Store.getPriceCache('av_limited', 6 * 60 * 60 * 1000); // quota spent earlier — don't waste calls
  let avNote;
  if (!key) avNote = 'no Alpha Vantage key set';
  else if (limited) avNote = 'daily limit already reached';
  else {
    try {
      const result = await alphaVantageQuote(symbol, key);
      Store.setPriceCache(cacheKey, result);
      return result;
    } catch (e) {
      avNote = e.message;
      if (e.rateLimited) Store.setPriceCache('av_limited', true);
    }
  }
  try { // Yahoo has no daily cap; its tickers use "-" where US tickers use "." (BRK.B -> BRK-B)
    const result = await yahooQuote(symbol.replace(/\./g, '-'), 'Yahoo');
    Store.setPriceCache(cacheKey, result);
    return result;
  } catch (e2) {
    throw new Error(`${sh.note ? sh.note + '; ' : ''}Alpha Vantage: ${avNote}; Yahoo: ${e2.notFound ? 'symbol not found' : e2.message}`);
  }
};

// A watchlist item is looked up exactly like a holding (your price sheet first, then the other routes).
Market.fetchWatchQuote = (w) => (w.market === 'US' ? Market.fetchUsQuote(w.symbol) : Market.fetchNseQuote(w.symbol));

// ---------------- FX Rate (USD -> INR) ----------------
Market.fetchUsdInr = async function () {
  const cacheKey = 'fx_usdinr';
  const cached = Store.getPriceCache(cacheKey, CACHE_TTL_MS);
  if (cached != null) return cached;

  const settings = Store.getSettings();
  if (settings.fxOverride) return settings.fxOverride;

  try {
    const data = await timedGet('https://api.frankfurter.app/latest?from=USD&to=INR', 'json');
    const rate = data.rates && data.rates.INR;
    if (rate) { Store.setPriceCache(cacheKey, rate); return rate; }
  } catch (e) { /* try fallback below */ }

  try {
    const data2 = await timedGet('https://open.er-api.com/v6/latest/USD', 'json');
    const rate2 = data2.rates && data2.rates.INR;
    if (rate2) { Store.setPriceCache(cacheKey, rate2); return rate2; }
  } catch (e) { /* give up */ }

  return 83; // last-resort static fallback so the app never breaks
};

// ---------------- Bulk refresh ----------------
// Refreshes every holding's price. The three asset classes run in parallel; within each, a few symbols at a time.
// onProgress({done, total}) fires after every holding.
// Returns { updated:[], failed:[{holding, error}], usdInr, causes } — `causes` is the evidence for why routes failed.
Market.refreshAll = async function (onProgress) {
  Market.resetRoutes(); Market.resetStats(); Market.resetSheet(); // a manual refresh means "try again now" — forget earlier pauses
  const d = Store.load();
  const { IN_STOCK, IN_MF, US_STOCK } = d.holdings;
  const WATCH = d.watchlist || [];
  const total = IN_STOCK.length + IN_MF.length + US_STOCK.length + WATCH.length;
  const updated = [], failed = [];
  const groups = new Map(); // identical failures are logged once ("NTPC, TCS +42 more"), not 44 times
  let done = 0;
  const step = () => { done++; onProgress && onProgress({ done, total }); };
  const nowIso = () => new Date().toISOString();
  const fail = (label, what, e) => {
    failed.push({ holding: label, error: e.message });
    const key = what + '|' + e.message;
    const g = groups.get(key) || { what, message: e.message, labels: [] };
    g.labels.push(label); groups.set(key, g);
  };

  const fxPromise = Market.fetchUsdInr().catch(() => 83).then(rate => {
    Store.updateSettings({ lastUpdated: Object.assign({}, Store.getSettings().lastUpdated, { fx: nowIso() }) });
    return rate;
  });

  const stocks = runPool(IN_STOCK, Market.config.poolIndia, async (h) => {
    try {
      const q = await Market.fetchNseQuote(h.symbol);
      Store.updateHolding('IN_STOCK', h.id, { lastPrice: q.price, lastPriceAt: q.asOf, priceSource: q.exchange || 'NSE', previousClose: q.previousClose != null ? q.previousClose : h.previousClose, priceFetchedAt: nowIso() });
      updated.push(h.symbol);
    } catch (e) { fail(h.symbol, 'Price refresh', e); }
    step();
  }, Market.config.indiaGapMs);

  const funds = runPool(IN_MF, Market.config.poolMf, async (h) => {
    try {
      const q = await Market.fetchMfNav(h.schemeCode);
      // mfapi.in supplies the previous NAV directly. AMFI doesn't: there, a new NAV date means the stored NAV is the
      // previous day's; the same date means keep the earlier value (refreshing twice must not fake a change).
      let prev;
      if (q.previousClose != null) prev = q.previousClose;
      else prev = h.lastPriceAt === q.asOf ? h.previousClose : (h.lastPrice != null ? h.lastPrice : undefined);
      Store.updateHolding('IN_MF', h.id, { lastPrice: q.price, lastPriceAt: q.asOf, priceSource: q.source || 'AMFI', previousClose: prev, priceFetchedAt: nowIso(), ter: q.ter != null ? q.ter : h.ter });
      updated.push(h.name);
    } catch (e) { fail(h.name, 'NAV refresh', e); }
    step();
  });

  const us = runPool(US_STOCK, Market.config.poolUs, async (h) => {
    try {
      const q = await Market.fetchUsQuote(h.symbol);
      Store.updateHolding('US_STOCK', h.id, { lastPrice: q.price, lastPriceAt: q.asOf, priceSource: q.source || 'AlphaVantage', previousClose: q.previousClose != null ? q.previousClose : h.previousClose, priceFetchedAt: nowIso() });
      updated.push(h.symbol);
    } catch (e) { fail(h.symbol, 'Price refresh', e); }
    step();
  });

  const watch = runPool(WATCH, Market.config.poolIndia, async (w) => {
    try {
      const q = await Market.fetchWatchQuote(w);
      const old = w.quote || {};
      // a fallback route (Yahoo / Alpha Vantage) has no P/E and sometimes no 52-week range: keep the last known value
      // rather than blanking it; a price sheet that says "no value" (null) is believed
      const keep = (nv, ov) => (nv !== undefined ? nv : (ov !== undefined ? ov : null));
      Store.updateWatch(w.id, { quote: {
        price: q.price, previousClose: keep(q.previousClose, old.previousClose), pe: keep(q.pe, old.pe),
        low52: keep(q.low52, old.low52), high52: keep(q.high52, old.high52),
        source: q.source || q.exchange || 'unknown', asOf: q.asOf, fetchedAt: nowIso()
      } });
      updated.push(w.symbol);
    } catch (e) { fail(w.symbol || 'watchlist item', 'Watchlist refresh', e); }
    step();
  }, Market.config.indiaGapMs);

  // Safety net: an unexpected error inside one asset class must not abort the others or the whole refresh.
  const guard = (name, p) => p.catch(e => {
    failed.push({ holding: name, error: 'stopped unexpectedly: ' + e.message });
    Store.log('error', `${name} refresh stopped unexpectedly: ${e.message}`);
  });
  const [usdInr] = await Promise.all([fxPromise, guard('Indian stocks', stocks), guard('Mutual funds', funds), guard('US stocks', us), guard('Watchlist', watch)]);

  // Activity log: one line per DISTINCT problem (max 6), the main cause, then the summary.
  let logged = 0;
  for (const g of groups.values()) {
    if (logged++ >= 6) break;
    const names = g.labels.slice(0, 3).join(', ') + (g.labels.length > 3 ? ` +${g.labels.length - 3} more` : '');
    Store.log('error', `${g.what} failed — ${names}: ${g.message}`);
  }
  const causes = failed.length ? summarizeFailures() : '';
  if (causes) Store.log('error', `Main cause of the failures — ${causes}`);
  Store.log(failed.length ? 'error' : 'info', `Refresh complete: ${updated.length} updated, ${failed.length} failed`);
  return { updated, failed, usdInr, causes };
};

// ---------------- Diagnostics: "Test price sources" ----------------
// Probes each route against a known symbol, right now, from this browser, and explains what each one says.
// A no-cors request succeeds whenever the network path works (even if the site forbids page access),
// so it separates "the site doesn't allow web pages (CORS)" from "your network can't reach it at all".
async function probeReach(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Market.config.timeoutMs);
  try { await fetch(url, { mode: 'no-cors', signal: ctrl.signal }); return true; }
  catch (e) { return false; }
  finally { clearTimeout(timer); }
}

async function explainFailure(e, url) {
  if (e.kind === 'http') {
    if (e.status === 401) return 'HTTP 401 — this proxy now demands a login (no longer free)';
    if (e.status === 403) return 'HTTP 403 — this proxy is blocking requests from websites';
    if (e.status === 429) return 'HTTP 429 — rate-limited right now';
    if (e.status === 404) return 'HTTP 404 — not found';
    return 'HTTP ' + e.status;
  }
  if (e.kind === 'network') {
    return (await probeReach(url))
      ? 'reachable, but it does not let web pages read its replies (CORS) — needs a proxy'
      : 'cannot be reached from this network (offline, a firewall/filter, or an ad-blocker/extension blocking it)';
  }
  return e.message; // timed out / unreadable reply
}

Market.diagnose = async function () {
  Market.resetRoutes(); Market.resetStats();
  const yurl = 'https://query1.finance.yahoo.com/v8/finance/chart/RELIANCE.NS?range=1d&interval=1d';
  const readYahoo = (j) => {
    const meta = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
    if (!meta || meta.regularMarketPrice == null) throw new Error('reachable, but the reply had no price');
    return 'RELIANCE price ' + meta.regularMarketPrice;
  };
  const probes = [];
  const sheet = sheetUrl();
  if (sheet) {
    probes.push({ name: 'Your price sheet (Google Sheets)', url: sheet, run: async () => {
      const map = Market.parseSheet(await timedGet(sheet, 'text'));
      const keys = Object.keys(map), priced = keys.filter(k => map[k].price > 0);
      if (!priced.length) throw Object.assign(new Error(`reachable, ${keys.length} ticker(s) listed but none has a price yet — Google may still be calculating, wait a minute`), { kind: 'other' });
      return `${priced.length} of ${keys.length} tickers have prices — e.g. ${priced[0]} ${map[priced[0]].price}`;
    } });
  }
  const mine = allProxyRoutes().find(r => r.custom);
  if (mine) {
    const root = normalizeProxyAddress(Store.getSettings().corsProxy).replace(/[?&]url=$/i, '');
    probes.push({ name: 'Your proxy — is it running?', url: root, run: async () => {
      const text = await timedGet(root, 'text');
      if (!/Finance Tracker proxy/.test(text)) throw Object.assign(new Error('reachable, but this is not the Finance Tracker proxy — check the address'), { kind: 'other' });
      return 'running';
    } });
  }
  probes.push({ name: 'Yahoo Finance — direct from your browser', url: yurl, run: async () => readYahoo(await timedGet(yurl, 'json')) });
  allProxyRoutes().forEach(r => probes.push({ name: 'Yahoo Finance — via ' + r.label, url: r.build(yurl), run: async () => readYahoo(await timedGet(r.build(yurl), 'json')) }));
  const curl = 'https://api.charliealpha.in/v1/mf/lnav/118834';
  probes.push({ name: 'Mutual funds — Charlie API (direct)', url: curl, run: async () => {
    const j = await timedGet(curl, 'json');
    if (!j || !(parseFloat(j.nav) > 0)) throw Object.assign(new Error('reachable, but no NAV in the reply'), { kind: 'other' });
    return 'NAV ' + j.nav + ' on ' + j.date;
  } });
  const murl = 'https://api.mfapi.in/mf/120503';
  probes.push({ name: 'Mutual funds — mfapi.in (direct)', url: murl, run: async () => {
    const j = await timedGet(murl, 'json');
    if (!j || !j.data || !j.data.length) throw Object.assign(new Error('reachable, but no NAV in the reply'), { kind: 'other' });
    return 'NAV ' + j.data[0].nav + ' on ' + j.data[0].date;
  } });
  return Promise.all(probes.map(async (p) => {
    const t0 = Date.now();
    try { return { name: p.name, ok: true, detail: await p.run(), ms: Date.now() - t0 }; }
    catch (e) { return { name: p.name, ok: false, detail: await explainFailure(e, p.url), ms: Date.now() - t0 }; }
  }));
};

Market._internals = { getViaRoutes, runPool, routeState, loadAmfiFile };
window.Market = Market;
