/* ============================================================
   store.js — data model + file-based persistence
   ============================================================
   Source of truth is data/data.json, shipped with the site.
   On first load in a browser, it's fetched and cached into
   localStorage as the "working copy" so in-page edits persist
   across refreshes without re-fetching. Two explicit actions
   bridge the working copy back to the real file:
     - Save to file   → downloads current state as data.json
                         (you replace the file in your repo & commit)
     - Reload from file → re-fetches data/data.json, discarding
                         any unsaved local edits in this browser
   This is the honest mechanism for a static, backend-less site:
   the committed file is what "follows you" between devices/browsers,
   not automatic live sync.
   ============================================================ */

const CACHE_KEY = 'ft_portfolio_cache_v1';
const DATA_FILE_PATH = 'data/data.json';

const ASSET_TYPES = ['IN_STOCK', 'IN_MF', 'US_STOCK', 'FD', 'EPF'];

const ASSET_LABELS = {
  IN_STOCK: 'Indian Stocks',
  IN_MF: 'Mutual Funds',
  US_STOCK: 'US Stocks',
  FD: 'Fixed Deposits',
  EPF: 'EPF'
};

const ASSET_PAGES = {
  IN_STOCK: 'stocks-ind.html',
  IN_MF: 'mutual-funds.html',
  US_STOCK: 'stocks-us.html',
  FD: 'fixed-deposits.html',
  EPF: 'epf.html'
};

function defaultData() {
  return {
    version: 1,
    holdings: { IN_STOCK: [], IN_MF: [], US_STOCK: [], FD: [], EPF: [] },
    dividends: [],
    dividendAccounts: [
      { id: 1, name: 'Account 1' },
      { id: 2, name: 'Account 2' },
      { id: 3, name: 'Account 3' }
    ],
    netWorthSnapshots: [],
    netWorthGoal: { target: null, label: '' },
    watchlist: [],
    income: { hikePct: 10, years: 10, includeOther: true, salaries: [], others: [] },
    activityLog: [],
    settings: {
      baseCurrency: 'INR',
      apiKeys: { alphaVantage: '' },
      corsProxy: 'https://corsproxy.io/?url=',
      priceSheetUrl: '',
      sheetTickers: {},
      fxOverride: null,
      priceCache: {},
      lastUpdated: {}
    }
  };
}

function normalize(raw) {
  const def = defaultData();
  const d = Object.assign({}, def, raw || {});
  d.holdings = Object.assign({}, def.holdings, (raw && raw.holdings) || {});
  ASSET_TYPES.forEach(t => { if (!Array.isArray(d.holdings[t])) d.holdings[t] = []; });
  if (!Array.isArray(d.activityLog)) d.activityLog = [];
  if (!Array.isArray(d.dividends)) d.dividends = [];
  if (!Array.isArray(d.netWorthSnapshots)) d.netWorthSnapshots = [];
  if (!Array.isArray(d.watchlist)) d.watchlist = [];
  if (!d.income || typeof d.income !== 'object') d.income = {};
  if (!(d.income.hikePct >= 0)) d.income.hikePct = 10;
  if (!(d.income.years >= 1)) d.income.years = 10;
  if (typeof d.income.includeOther !== 'boolean') d.income.includeOther = true;
  if (!Array.isArray(d.income.salaries)) d.income.salaries = [];
  if (!Array.isArray(d.income.others)) d.income.others = [];
  if (!d.netWorthGoal || typeof d.netWorthGoal !== 'object') d.netWorthGoal = { target: null, label: '' };
  if (!Array.isArray(d.dividendAccounts) || d.dividendAccounts.length !== 3) d.dividendAccounts = def.dividendAccounts;
  d.settings = Object.assign({}, def.settings, (raw && raw.settings) || {});
  delete d._readme;
  return d;
}

const Store = {
  _data: null,
  _dirty: false,     // true if working copy has edits not yet exported
  _source: null,      // 'cache' | 'file' | 'default'

  // Must be awaited once before any page renders.
  async init() {
    if (this._data) return this._data;
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      try {
        this._data = normalize(JSON.parse(cached));
        this._source = 'cache';
        return this._data;
      } catch (e) { /* fall through to file */ }
    }
    try {
      const res = await fetch(DATA_FILE_PATH, { cache: 'no-store' });
      if (res.ok) {
        const raw = await res.json();
        this._data = normalize(raw);
        this._source = 'file';
        localStorage.setItem(CACHE_KEY, JSON.stringify(this._data));
        return this._data;
      }
    } catch (e) { /* fall through to defaults */ }
    this._data = defaultData();
    this._source = 'default';
    return this._data;
  },

  load() {
    if (!this._data) throw new Error('Store.init() must be awaited before Store.load()');
    return this._data;
  },

  // silent = persist + mark unsaved, but don't tell pages to re-render (used by automatic background snapshots)
  save(silent) {
    localStorage.setItem(CACHE_KEY, JSON.stringify(this._data));
    this._dirty = true;
    if (!silent) window.dispatchEvent(new CustomEvent('ft-store-updated'));
  },

  isDirty() { return this._dirty; },
  dataSource() { return this._source; },

  uid() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  },

  // ---------- Activity log (kept in the data file, capped at 25) ----------
  log(level, message, silent) {
    const d = this.load();
    if (!Array.isArray(d.activityLog)) d.activityLog = [];
    d.activityLog.push({ ts: new Date().toISOString(), level, message });
    if (d.activityLog.length > 25) d.activityLog = d.activityLog.slice(d.activityLog.length - 25);
    this.save(silent);
  },
  getLogs() {
    return this.load().activityLog.slice().reverse(); // most recent first
  },
  clearLogs() {
    this.load().activityLog = [];
    this.save();
  },

  // ---------- Holdings CRUD ----------
  addHolding(assetType, holding) {
    const d = this.load();
    holding.id = holding.id || this.uid();
    if (['IN_STOCK', 'IN_MF', 'US_STOCK'].includes(assetType) && !holding.txns) holding.txns = [];
    if (assetType === 'IN_STOCK' && !holding.tags) holding.tags = [];
    if (assetType === 'EPF') {
      if (!holding.txns) holding.txns = [];
      if (!holding.interestRates) holding.interestRates = [];
    }
    d.holdings[assetType].push(holding);
    this.log('info', `Added ${ASSET_LABELS[assetType]} holding: ${holding.symbol || holding.name || holding.employerName || holding.bank}`);
    this.save();
    return holding;
  },

  updateHolding(assetType, id, patch) {
    const d = this.load();
    const h = d.holdings[assetType].find(x => x.id === id);
    if (h) Object.assign(h, patch);
    this.save();
    return h;
  },

  deleteHolding(assetType, id) {
    const d = this.load();
    const h = d.holdings[assetType].find(x => x.id === id);
    const label = h ? (h.symbol || h.name || h.employerName || h.bank) : id;
    d.holdings[assetType] = d.holdings[assetType].filter(x => x.id !== id);
    this.log('info', `Deleted ${ASSET_LABELS[assetType]} holding: ${label}`);
    this.save();
  },

  getHolding(assetType, id) {
    return this.load().holdings[assetType].find(x => x.id === id);
  },

  // ---------- Transactions ----------
  addTxn(assetType, holdingId, txn) {
    const h = this.getHolding(assetType, holdingId);
    if (!h) return null;
    txn.id = txn.id || this.uid();
    h.txns.push(txn);
    h.txns.sort((a, b) => a.date.localeCompare(b.date));
    this.log('info', `Added transaction (${txn.type} ${txn.qty} @ ${txn.price}) — ${h.symbol || h.name}`);
    this.save();
    return txn;
  },

  updateTxn(assetType, holdingId, txnId, patch) {
    const h = this.getHolding(assetType, holdingId);
    if (!h) return null;
    const t = h.txns.find(x => x.id === txnId);
    if (t) Object.assign(t, patch);
    h.txns.sort((a, b) => a.date.localeCompare(b.date));
    this.log('info', `Edited transaction — ${h.symbol || h.name}`);
    this.save();
    return t;
  },

  deleteTxn(assetType, holdingId, txnId) {
    const h = this.getHolding(assetType, holdingId);
    if (!h) return;
    h.txns = h.txns.filter(x => x.id !== txnId);
    this.log('info', `Deleted transaction — ${h.symbol || h.name}`);
    this.save();
  },

  addEpfContribution(holdingId, contrib) {
    return this.addTxn('EPF', holdingId, Object.assign({ type: 'contribution' }, contrib));
  },

  // ---------- Tags (Indian Stocks: IPO, custom, etc.) ----------
  addTag(assetType, holdingId, tag) {
    const h = this.getHolding(assetType, holdingId);
    if (!h) return;
    if (!h.tags) h.tags = [];
    tag = (tag || '').trim();
    if (tag && !h.tags.includes(tag)) {
      h.tags.push(tag);
      this.log('info', `Tagged "${tag}" — ${h.symbol || h.name}`);
    }
    this.save();
  },
  removeTag(assetType, holdingId, tag) {
    const h = this.getHolding(assetType, holdingId);
    if (!h) return;
    h.tags = (h.tags || []).filter(t => t !== tag);
    this.log('info', `Removed tag "${tag}" — ${h.symbol || h.name}`);
    this.save();
  },

  // ---------- Dividends ----------
  addDividend(div) {
    const d = this.load();
    div.id = div.id || this.uid();
    d.dividends.push(div);
    this.log('info', `Logged dividend: ${div.symbol} — ${div.currency === 'USD' ? '$' : '₹'}${div.amount} on ${div.date}`);
    this.save();
    return div;
  },
  updateDividend(id, patch) {
    const d = this.load();
    const div = d.dividends.find(x => x.id === id);
    if (div) Object.assign(div, patch);
    this.log('info', `Edited dividend entry — ${div ? div.symbol : id}`);
    this.save();
    return div;
  },
  deleteDividend(id) {
    const d = this.load();
    const div = d.dividends.find(x => x.id === id);
    d.dividends = d.dividends.filter(x => x.id !== id);
    this.log('info', `Deleted dividend entry — ${div ? div.symbol : id}`);
    this.save();
  },
  getDividends() {
    return this.load().dividends;
  },

  // ---------- Dividend accounts (user-nameable, 3 fixed slots) ----------
  getDividendAccounts() {
    return this.load().dividendAccounts;
  },
  renameDividendAccount(id, name) {
    const d = this.load();
    const acc = d.dividendAccounts.find(a => a.id === id);
    if (acc) {
      const oldName = acc.name;
      acc.name = name.trim() || acc.name;
      this.log('info', `Renamed dividend account "${oldName}" → "${acc.name}"`);
    }
    this.save();
  },

  // ---------- Net worth snapshots + milestone ----------
  getSnapshots() {
    return this.load().netWorthSnapshots.slice().sort((a, b) => a.month.localeCompare(b.month));
  },
  upsertSnapshot(snap, opts) {
    opts = opts || {};
    const d = this.load();
    const i = d.netWorthSnapshots.findIndex(s => s.month === snap.month);
    if (i >= 0) d.netWorthSnapshots[i] = snap; else d.netWorthSnapshots.push(snap);
    // only new months and deliberate edits are logged — a daily background refresh of the same month stays silent
    if (i < 0 || opts.log) this.log('info', `Net worth snapshot ${i < 0 ? 'saved' : 'updated'} for ${snap.month}: ₹${Math.round(snap.total).toLocaleString('en-IN')}`, opts.silent);
    this.save(opts.silent);
    return snap;
  },
  deleteSnapshots(months) {
    const d = this.load();
    d.netWorthSnapshots = d.netWorthSnapshots.filter(s => !months.includes(s.month));
    this.log('info', `Deleted ${months.length} net worth snapshot(s): ${months.join(', ')}`);
    this.save();
  },
  getNetWorthGoal() { return this.load().netWorthGoal; },
  setNetWorthGoal(goal) {
    const d = this.load();
    d.netWorthGoal = { target: goal.target > 0 ? goal.target : null, label: (goal.label || '').trim() };
    const g = d.netWorthGoal;
    this.log('info', g.target ? `Net worth milestone set to ₹${Math.round(g.target).toLocaleString('en-IN')}${g.label ? ' (' + g.label + ')' : ''}` : 'Net worth milestone cleared');
    this.save();
  },

  // ---------- Income (salary components, deductions, bonus, other income, projection assumptions) ----------
  // The page edits this object in place and calls saveIncome(); `message` is only for structural changes (add / delete)
  // so that editing a number doesn't flood the 25-entry activity log.
  getIncome() { return this.load().income; },
  saveIncome(message) { if (message) this.log('info', message); this.save(); },

  // ---------- Watchlist (stocks you follow but don't hold) ----------
  // item: { id, symbol, name, market: 'IN' | 'US', quote?: { price, previousClose, pe, low52, high52, source, asOf, fetchedAt } }
  getWatchlist() { return this.load().watchlist; },
  addWatch(item) {
    const d = this.load();
    const symbol = String(item.symbol).trim().toUpperCase();
    const w = { id: item.id || this.uid(), symbol, name: String(item.name || symbol).trim(), market: item.market === 'US' ? 'US' : 'IN' };
    d.watchlist.push(w);
    this.log('info', `Added to watchlist: ${w.symbol} (${w.market === 'US' ? 'US' : 'India'})`);
    this.save();
    return w;
  },
  updateWatch(id, patch) {
    const w = this.load().watchlist.find(x => x.id === id);
    if (w) Object.assign(w, patch);
    this.save();
    return w;
  },
  deleteWatch(ids) {
    const d = this.load();
    const names = d.watchlist.filter(x => ids.includes(x.id)).map(x => x.symbol);
    d.watchlist = d.watchlist.filter(x => !ids.includes(x.id));
    this.log('info', `Removed from watchlist: ${names.join(', ')}`);
    this.save();
  },

  // ---------- Settings ----------
  getSettings() { return this.load().settings; },
  updateSettings(patch) {
    const d = this.load();
    Object.assign(d.settings, patch);
    this.save();
  },
  setPriceCache(key, value) {
    const d = this.load();
    d.settings.priceCache[key] = { value, ts: Date.now() };
    this.save();
  },
  getPriceCache(key, maxAgeMs) {
    const d = this.load();
    const entry = d.settings.priceCache[key];
    if (!entry) return null;
    if (maxAgeMs && Date.now() - entry.ts > maxAgeMs) return null;
    return entry.value;
  },

  // ---------- File bridge ----------
  exportJSON() {
    const d = this.load();
    const out = Object.assign({
      _readme: "This file is the single source of truth for Finance Tracker. Replace data/data.json in your repo with this file and commit to sync across devices."
    }, d);
    return JSON.stringify(out, null, 2);
  },

  saveToFile() {
    const blob = new Blob([this.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'data.json';
    a.click();
    this._dirty = false;
  },

  async reloadFromFile() {
    const res = await fetch(DATA_FILE_PATH + '?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not fetch ' + DATA_FILE_PATH);
    const raw = await res.json();
    this._data = normalize(raw);
    this._source = 'file';
    this._dirty = false;
    localStorage.setItem(CACHE_KEY, JSON.stringify(this._data));
    window.dispatchEvent(new CustomEvent('ft-store-updated'));
  },

  importJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed.holdings) throw new Error('Invalid file: missing holdings');
    this._data = normalize(parsed);
    this._dirty = true;
    this.save();
  },

  resetAll() {
    this._data = defaultData();
    this.save();
  }
};

window.Store = Store;
window.ASSET_TYPES = ASSET_TYPES;
window.ASSET_LABELS = ASSET_LABELS;
window.ASSET_PAGES = ASSET_PAGES;
