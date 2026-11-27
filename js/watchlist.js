/* ============================================================
   watchlist.js — stocks you follow but don't hold (India + US together)
   ============================================================
   Same building blocks as the Indian / US Stocks pages: sortable table,
   collapsible sections, checkbox selection with Edit / Delete in the header,
   CSV/Excel import. Prices, P/E and the 52-week range come from your
   Google Sheet price feed (one request for everything); price and today's
   change can also come from the other routes when they work.
   ============================================================ */

const _watchSort = { col: null, dir: 'desc' };
const _watchSelection = new Set();

const signedPct = (v) => (v == null ? '' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1) + '%');

// One table row: the item plus everything derived from its latest quote.
function watchRow(w) {
  const q = w.quote || {};
  const price = q.price > 0 ? q.price : null;
  return {
    w, cur: w.market === 'US' ? '$' : '₹', price,
    pe: q.pe > 0 ? q.pe : null,
    change: price != null && q.previousClose > 0 ? Finance.pctFrom(q.previousClose, price) : null,
    low: q.low52 > 0 ? q.low52 : null,
    high: q.high52 > 0 ? q.high52 : null,
    // how far the 52-week low / high sit from the current price: the low is below it (−), the high above it (+)
    lowDiff: price != null && q.low52 > 0 ? Finance.pctFrom(price, q.low52) : null,
    highDiff: price != null && q.high52 > 0 ? Finance.pctFrom(price, q.high52) : null
  };
}

function watchAccessor(row, key) {
  switch (key) {
    case 'name': return row.w.name.toLowerCase();
    case 'market': return row.w.market;
    case 'price': return row.price;
    case 'pe': return row.pe;
    case 'change': return row.change;
    case 'low': return row.lowDiff;
    case 'high': return row.highDiff;
    default: return null;
  }
}

function renderWatchlistPage() {
  const list = Store.getWatchlist();
  let rows = list.map(watchRow);

  // ---------------- summary ----------------
  const withChange = rows.filter(r => r.change != null);
  const up = withChange.filter(r => r.change > 0).length, down = withChange.filter(r => r.change < 0).length;
  const mover = withChange.slice().sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  const nIN = list.filter(w => w.market !== 'US').length, nUS = list.length - nIN;
  document.getElementById('summaryCards').innerHTML = `
    <div class="stat-card"><div class="label">Watching</div><div class="value">${list.length}</div><div class="sub">${nIN} Indian · ${nUS} US</div></div>
    <div class="stat-card"><div class="label">Up today</div><div class="value ${up ? 'up' : ''}">${withChange.length ? up : '—'}</div><div class="sub">${withChange.length ? 'of ' + withChange.length + ' with a price' : 'refresh prices to load'}</div></div>
    <div class="stat-card"><div class="label">Down today</div><div class="value ${down ? 'down' : ''}">${withChange.length ? down : '—'}</div><div class="sub">${withChange.length ? 'of ' + withChange.length + ' with a price' : 'refresh prices to load'}</div></div>
    <div class="stat-card"><div class="label">Biggest mover today</div>
      <div class="value ${mover ? Fmt.gainClass(mover.change) : ''}">${mover ? mover.w.symbol : '—'}</div>
      <div class="sub ${mover ? Fmt.gainClass(mover.change) : ''}">${mover ? Fmt.pct(mover.change) : 'refresh prices to load'}</div></div>
  `;

  renderWatchNotice(list);
  renderWatchAdd(list);

  // ---------------- table ----------------
  rows = sortRows(rows, _watchSort, watchAccessor);
  const frame = document.getElementById('tableFrame');
  frame.innerHTML = collapsibleCardHead(`Watching — ${list.length}`, selectionToolbarHtml(_watchSelection.size, {})) + `
    <div class="table-scroll collapsible-body">
      <table>
        <thead><tr>
          <th class="select-col"><input type="checkbox" class="select-checkbox select-all" title="Select all" /></th>
          <th data-sort="name">Stock</th>
          <th data-sort="price">Price</th>
          <th data-sort="pe" title="Price-to-earnings ratio (trailing)">P/E</th>
          <th data-sort="change" title="Change vs the previous close">Today</th>
          <th data-sort="low" title="52-week low, and how far it is from the current price">52-week low</th>
          <th data-sort="high" title="52-week high, and how far it is from the current price">52-week high</th>
        </tr></thead>
        <tbody>
          ${rows.length ? rows.map(r => {
            const q = r.w.quote || {};
            return `<tr>
              <td class="select-col"><input type="checkbox" class="select-checkbox row-select" data-id="${r.w.id}" /></td>
              <td><span style="font-weight:600;">${r.w.name}</span><span class="row-name-sub">${r.w.symbol} · <span class="badge">${r.w.market === 'US' ? 'US' : 'IN'}</span></span></td>
              <td class="num" title="${q.source ? 'Source: ' + q.source : 'No price yet'}">${r.price != null ? Fmt.pulseDot({ lastPriceAt: q.fetchedAt }) + ' ' + Fmt.moneyPrecise(r.price, r.cur) : '<span style="color:var(--text-faint);" title="No price yet — refresh prices">—</span>'}</td>
              <td class="num">${r.pe != null ? Fmt.num(r.pe, 1) : '<span style="color:var(--text-faint);" title="No P/E — loss-making, an ETF, or not in your price sheet yet">—</span>'}</td>
              <td class="num">${r.change != null ? `<span class="${Fmt.gainClass(r.change)}">${Fmt.pct(r.change)}</span>` : '<span style="color:var(--text-faint);">—</span>'}</td>
              <td class="num">${r.low != null ? `<span class="dual-value">${Fmt.moneyPrecise(r.low, r.cur)}<span class="secondary" title="The 52-week low is ${Math.abs(r.lowDiff).toFixed(1)}% ${r.lowDiff <= 0 ? 'below' : 'above'} the current price">${signedPct(r.lowDiff)}</span></span>` : '<span style="color:var(--text-faint);" title="Not in your price sheet yet">—</span>'}</td>
              <td class="num">${r.high != null ? `<span class="dual-value">${Fmt.moneyPrecise(r.high, r.cur)}<span class="secondary" title="The 52-week high is ${Math.abs(r.highDiff).toFixed(1)}% ${r.highDiff >= 0 ? 'above' : 'below'} the current price">${signedPct(r.highDiff)}</span></span>` : '<span style="color:var(--text-faint);" title="Not in your price sheet yet">—</span>'}</td>
            </tr>`;
          }).join('') : `<tr><td colspan="7" class="empty-state">Nothing on your watchlist yet — add a stock above.</td></tr>`}
        </tbody>
      </table>
    </div>`;
  wireCollapsible(frame, 'watch-table', true);
  attachSortHandlers(frame.querySelector('thead'), _watchSort, renderWatchlistPage);
  setupBulkSelection(frame, {
    selection: _watchSelection,
    ids: list.map(w => w.id),
    toolbarOpts: {},
    onAction: (action, ids) => {
      if (action === 'edit' && ids.length === 1) openWatchEdit(ids[0]);
      else if (action === 'delete' && ids.length) {
        const names = ids.map(id => (list.find(w => w.id === id) || {}).symbol || id);
        if (confirm(`Remove ${ids.length} stock(s) from the watchlist: ${names.join(', ')}?`)) {
          Store.deleteWatch(ids);
          _watchSelection.clear();
          toast(`${ids.length} removed`, 'ok');
          renderWatchlistPage();
        }
      }
    }
  });
}

// A short note when the sheet isn't set up, or when some stocks have no price yet.
function renderWatchNotice(list) {
  const box = document.getElementById('watchNotice');
  const sheetSet = !!(Store.getSettings().priceSheetUrl || '').trim();
  const noPrice = list.filter(w => !(w.quote && w.quote.price > 0)).length;
  if (!list.length) { box.style.display = 'none'; return; }
  let html = '';
  if (!sheetSet) {
    html = `<b>Set up your price sheet to see P/E and the 52-week range.</b> They come from the Google Sheet price feed (one sheet covers your holdings and this watchlist, Indian and US). Until then only a price and today's change can appear, and only when the free price routes happen to work. <button class="ghost" id="noticeSettings" style="margin-left:8px;">Open Settings</button>`;
  } else if (noPrice) {
    html = `<b>${noPrice} of ${list.length} stock${list.length === 1 ? '' : 's'} ${noPrice === 1 ? 'has' : 'have'} no price yet.</b> If you added ${noPrice === 1 ? 'it' : 'them'} recently, copy the sheet contents again, paste over cell A1 of your Google Sheet, then click Refresh prices. <button class="ghost" id="noticeCopy" style="margin-left:8px;">Copy sheet contents</button>`;
  }
  if (!html) { box.style.display = 'none'; return; }
  box.style.display = '';
  box.innerHTML = `<div class="card-body" style="font-size:12.5px; line-height:1.7; color:var(--text-muted);">${html}</div>`;
  const s = box.querySelector('#noticeSettings'); if (s) s.onclick = () => openSettingsModal();
  const c = box.querySelector('#noticeCopy'); if (c) c.onclick = () => copySheetContents();
}

// ---------------- add / import ----------------
function renderWatchAdd(list) {
  const frame = document.getElementById('addFrame');
  frame.innerHTML = collapsibleCardHead('Add a stock to watch', '<button class="ghost" id="importBtn" style="font-size:12px;">Import CSV/Excel</button>') + `
    <div class="card-body collapsible-body">
      <div class="inline-form">
        <div class="form-field"><label>Symbol</label><input id="newSym" placeholder="RELIANCE / AAPL" /></div>
        <div class="form-field"><label>Name</label><input id="newName" placeholder="e.g. Reliance Industries" /></div>
        <div class="form-field" style="flex:0; min-width:150px;"><label>Market</label>
          <select id="newMarket"><option value="IN">India (NSE)</option><option value="US">US (stock / ETF)</option></select></div>
        <div class="form-field" style="flex:0;"><button id="addWatchBtn" class="primary">+ Add</button></div>
      </div>
    </div>`;
  wireCollapsible(frame, 'add-watch', false);
  frame.querySelector('#addWatchBtn').onclick = () => {
    const sym = frame.querySelector('#newSym').value.trim().toUpperCase();
    const market = frame.querySelector('#newMarket').value === 'US' ? 'US' : 'IN';
    if (!sym) return toast('Enter a symbol', 'err');
    if (list.some(w => w.symbol === sym && w.market === market)) return toast(sym + ' is already on your watchlist', 'err');
    Store.addWatch({ symbol: sym, name: frame.querySelector('#newName').value.trim() || sym, market });
    toast(sym + ' added — copy the sheet contents again so it gets a price', 'ok');
    renderWatchlistPage();
  };
  frame.querySelector('#importBtn').onclick = openWatchImportModal;
}

function openWatchEdit(id) {
  const w = Store.getWatchlist().find(x => x.id === id);
  if (!w) return;
  openModal(`Edit — ${w.symbol}`, `
    <div class="form-grid">
      <div class="form-field"><label>Symbol</label><input id="editSym" value="${w.symbol}" /></div>
      <div class="form-field"><label>Name</label><input id="editName" value="${(w.name || '').replace(/"/g, '&quot;')}" /></div>
      <div class="form-field"><label>Market</label><select id="editMarket"><option value="IN" ${w.market !== 'US' ? 'selected' : ''}>India (NSE)</option><option value="US" ${w.market === 'US' ? 'selected' : ''}>US (stock / ETF)</option></select></div>
      <div class="form-field"><button id="editWatchSave" class="primary">Save changes</button></div>
    </div>`, (overlay) => {
    overlay.querySelector('#editWatchSave').onclick = () => {
      const sym = overlay.querySelector('#editSym').value.trim().toUpperCase();
      const market = overlay.querySelector('#editMarket').value === 'US' ? 'US' : 'IN';
      if (!sym) return toast('Enter a symbol', 'err');
      if (Store.getWatchlist().some(x => x.id !== id && x.symbol === sym && x.market === market)) return toast(sym + ' is already on your watchlist', 'err');
      const changed = sym !== w.symbol || market !== w.market;
      Store.updateWatch(id, { symbol: sym, market, name: overlay.querySelector('#editName').value.trim() || sym, ...(changed ? { quote: null } : {}) });
      toast(changed ? 'Saved — copy the sheet contents again so the new symbol gets a price' : 'Saved', 'ok');
      closeModal();
      renderWatchlistPage();
    };
  });
}

function openWatchImportModal() {
  Importer.openModal({
    title: 'Import watchlist',
    templateFilename: 'watchlist-import-template.csv',
    columns: [
      { label: 'Symbol', required: true, hint: 'e.g. RELIANCE or AAPL' },
      { label: 'Name', required: false, hint: 'Display name — defaults to the symbol' },
      { label: 'Market', required: false, hint: 'IN for an Indian (NSE) stock, US for a US stock or ETF — default IN' }
    ],
    sampleRow: ['RELIANCE', 'Reliance Industries', 'IN'],
    onImport: async (rows) => {
      const errors = []; let success = 0;
      const list = Store.getWatchlist();
      rows.forEach((row, i) => {
        const symbol = (Importer.getField(row, 'Symbol') || '').toString().trim().toUpperCase();
        if (!symbol) { errors.push(`Row ${i + 2}: missing Symbol`); return; }
        const m = (Importer.getField(row, 'Market', 'Exchange') || 'IN').toString().trim().toUpperCase();
        const market = ['US', 'USA', 'NASDAQ', 'NYSE', 'ETF'].includes(m) ? 'US' : 'IN';
        if (list.some(w => w.symbol === symbol && w.market === market)) { errors.push(`Row ${i + 2} (${symbol}): already on the watchlist`); return; }
        const w = Store.addWatch({ symbol, name: (Importer.getField(row, 'Name') || symbol).toString().trim(), market });
        list.push(w);
        success++;
      });
      renderWatchlistPage();
      return { success, errors };
    }
  });
}

(async () => {
  await Store.init();
  renderShell('watchlist.html', 'Watchlist');
  renderWatchlistPage();
})();
['ft-store-updated', 'ft-prices-updated'].forEach(ev => window.addEventListener(ev, () => { if (document.getElementById('tableFrame')) renderWatchlistPage(); }));
