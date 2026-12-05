/* ============================================================
   stocklike.js — shared renderer for IN_STOCK and US_STOCK pages
   ============================================================ */

const TAG_PRESETS = ['IPO'];

const _stockSelection = { IN_STOCK: new Set(), US_STOCK: new Set() };

const _stockSortState = {
  IN_STOCK: { col: null, dir: 'desc' },
  US_STOCK: { col: null, dir: 'desc' }
};

function stockRowAccessor(row, key) {
  switch (key) {
    case 'symbol': return row.h.symbol;
    case 'qty': return row.val.qty;
    case 'avgCost': return row.val.avgCost;
    case 'invested': return row.val.investedINR;
    case 'ltp': return row.val.priceInfo ? row.val.priceInfo.price : null;
    case 'currentValue': return row.val.currentValueINR;
    case 'dayChange': return row.val.dayChangeINR;
    case 'pnl': return row.val.gainINR;
    case 'pctChange': return row.val.gainPct;
    case 'weight': return row.weight;
    case 'xirr': return row.val.xirr;
    case 'tags': return (row.h.tags || []).join(', ');
    default: return null;
  }
}

function ownerChipHtml(owner) {
  if (!owner) return `<span class="owner-chip empty" title="No account tag set">—</span>`;
  return `<span class="owner-chip" title="${owner}">${owner}</span>`;
}

function purchaseLotTooltipHtml(holding, currency) {
  const lots = (holding.txns || []).filter(t => t.type === 'BUY' || t.type === 'BONUS').sort((a, b) => a.date.localeCompare(b.date));
  if (!lots.length) return `<div style="color:var(--text-faint);">No purchases logged yet</div>`;
  const totalFees = Finance.totalFees(holding);
  const rows = lots.map(t => `
    <tr>
      <td>${ownerChipHtml(t.owner)}</td>
      <td>${Fmt.date(t.date)}</td>
      <td class="num">${Fmt.numExact(t.qty)}</td>
      <td class="num">${t.type === 'BONUS' ? '<span class="badge bonus">Bonus</span>' : Fmt.moneyExact(t.price, currency)}</td>
      <td class="num">${t.fees ? Fmt.moneyPrecise(t.fees, currency) : '—'}</td>
    </tr>
  `).join('');
  return `
    <div style="font-weight:600; margin-bottom:6px; white-space:nowrap;">Purchase lots — ${holding.symbol}</div>
    <table>
      <thead><tr><th></th><th>Date</th><th>Qty</th><th>Price</th><th>Fees</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${totalFees ? `<div style="margin-top:8px; font-size:11px; color:var(--text-muted); white-space:nowrap;">Total fees paid: ${Fmt.moneyPrecise(totalFees, currency)} — excluded from Avg Cost above</div>` : ''}
  `;
}

function renderStockLikePage(assetType) {
  const isUS = assetType === 'US_STOCK';
  const isIN = assetType === 'IN_STOCK';
  const currency = isUS ? '$' : '₹';
  const d = Store.load();
  const holdings = d.holdings[assetType];
  const usdInr = Store.getPriceCache('fx_usdinr', 1000 * 60 * 60 * 24) || Store.getSettings().fxOverride || 83;
  const fxMult = isUS ? usdInr : 1;

  let rows = holdings.map(h => ({ h, val: Valuation.evalStockLike(assetType, h, fxMult) }));
  const totalCurrent = rows.reduce((s, r) => s + (r.val.currentValueINR || r.val.investedINR), 0);
  const totalInvested = rows.reduce((s, r) => s + r.val.investedINR, 0);
  const totalGain = totalCurrent - totalInvested;
  rows.forEach(r => { r.weight = totalCurrent ? ((r.val.currentValueINR || 0) / totalCurrent) * 100 : 0; });

  if (isUS) {
    const totalInvestedUSD = rows.reduce((s, r) => s + r.val.investedNative, 0);
    const totalCurrentUSD = rows.reduce((s, r) => s + (r.val.currentValueNative || r.val.investedNative), 0);
    const totalGainUSD = totalCurrentUSD - totalInvestedUSD;
    document.getElementById('summaryCards').innerHTML = `
      <div class="stat-card"><div class="label">Holdings</div><div class="value">${holdings.length}</div></div>
      <div class="stat-card"><div class="label">Invested</div><div class="value dual-value">${Fmt.money(totalInvested)}<span class="secondary">${Fmt.moneyPrecise(totalInvestedUSD, '$')}</span></div></div>
      <div class="stat-card"><div class="label">Current Value</div><div class="value dual-value">${Fmt.money(totalCurrent)}<span class="secondary">${Fmt.moneyPrecise(totalCurrentUSD, '$')}</span></div></div>
      <div class="stat-card"><div class="label">Gain / Loss</div><div class="value ${Fmt.gainClass(totalGain)} dual-value">${Fmt.gainMoney(totalGain)}<span class="secondary">${Fmt.gainMoney(totalGainUSD, '$')}</span></div>
        <div class="sub ${Fmt.gainClass(totalGain)}">${Fmt.pct(totalInvested ? (totalGain / totalInvested) * 100 : 0)}</div></div>
      ${dayChangeCardHtml(rows)}
    `;
  } else {
    document.getElementById('summaryCards').innerHTML = `
      <div class="stat-card"><div class="label">Holdings</div><div class="value">${holdings.length}</div></div>
      <div class="stat-card"><div class="label">Invested</div><div class="value">${Fmt.money(totalInvested)}</div></div>
      <div class="stat-card"><div class="label">Current Value</div><div class="value">${Fmt.money(totalCurrent)}</div></div>
      <div class="stat-card"><div class="label">Gain / Loss</div><div class="value ${Fmt.gainClass(totalGain)}">${Fmt.gainMoney(totalGain)}</div>
        <div class="sub ${Fmt.gainClass(totalGain)}">${Fmt.pct(totalInvested ? (totalGain / totalInvested) * 100 : 0)}</div></div>
      ${dayChangeCardHtml(rows)}
    `;
  }

  const allocHolder = document.getElementById('allocHolder');
  if (allocHolder) {
    Charts.renderDonut(allocHolder, rows.map(r => ({ label: r.h.symbol, value: r.val.currentValueINR || 0 })), {
      r: 58, cx: 74, cy: 74, strokeW: 20, centerLine1: holdings.length + ' held', ariaLabel: 'allocation within ' + ASSET_LABELS[assetType]
    });
    const legendHolder = document.getElementById('allocLegend');
    if (legendHolder) Charts.renderLegend(legendHolder, rows.map(r => ({ label: r.h.symbol })));
  }

  const addFrame = document.getElementById('addFrame');
  addFrame.innerHTML = `
    <div class="card-head collapsible">
      <span class="eyebrow"><span class="collapse-chevron"></span>Add ${isUS ? 'US stock / ETF' : 'NSE stock'}</span>
      <button class="ghost" id="importBtn" style="font-size:12px;">Import CSV/Excel</button>
    </div>
    <div class="card-body collapsible-body">
      <div class="inline-form">
        <div class="form-field"><label>Symbol${isUS ? '' : ' (NSE)'}</label><input id="newSym" placeholder="${isUS ? 'AAPL / VOO' : 'RELIANCE'}" /></div>
        <div class="form-field"><label>Display name (optional)</label><input id="newName" placeholder="e.g. ${isUS ? 'Apple Inc' : 'Reliance Industries'}" /></div>
        <div class="form-field" style="flex:0;"><button id="addHoldingBtn" class="primary">+ Add</button></div>
      </div>
    </div>
  `;
  wireCollapsible(addFrame, 'add-' + assetType, false);
  addFrame.querySelector('#addHoldingBtn').onclick = () => {
    const sym = addFrame.querySelector('#newSym').value.trim().toUpperCase();
    if (!sym) return toast('Enter a symbol', 'err');
    if (holdings.some(h => h.symbol === sym)) return toast('Already tracking ' + sym, 'err');
    Store.addHolding(assetType, { symbol: sym, name: addFrame.querySelector('#newName').value.trim() || sym, exchange: isUS ? 'US' : 'NSE' });
    toast(sym + ' added — now log your buy transactions', 'ok');
    renderStockLikePage(assetType);
  };
  addFrame.querySelector('#importBtn').onclick = () => openStockImportModal(assetType, isUS);

  const sortState = _stockSortState[assetType];
  rows = sortRows(rows, sortState, stockRowAccessor);

  const tableFrame = document.getElementById('tableFrame');
  const dualCols = isUS;
  tableFrame.innerHTML = `
    <div class="card-head collapsible"><span class="eyebrow"><span class="collapse-chevron"></span>Holdings — ${holdings.length}</span>${selectionToolbarHtml(_stockSelection[assetType].size, { showPrice: true, showTags: isIN })}</div>
    <div class="table-scroll collapsible-body">
      <table>
        <thead><tr>
          <th class="select-col"><input type="checkbox" class="select-checkbox select-all" title="Select all" /></th>
          <th data-sort="symbol">Symbol</th><th data-sort="qty">Qty</th><th data-sort="avgCost">Avg Cost</th><th data-sort="invested">Invested</th>
          <th data-sort="ltp">LTP</th><th data-sort="currentValue">Current Value</th><th data-sort="dayChange" title="Change vs previous close, as of your last price refresh">Today's Change</th><th data-sort="pnl">P&amp;L</th><th data-sort="pctChange">% Change</th>
          <th data-sort="weight">Weight</th><th data-sort="xirr">XIRR</th>${isIN ? '<th data-sort="tags">Tags</th>' : ''}
        </tr></thead>
        <tbody>
          ${rows.length ? rows.map(({ h, val, weight }) => {
            const infoKey = 'lots_' + h.id;
            registerInfoContent(infoKey, purchaseLotTooltipHtml(h, currency));
            return `
            <tr>
              <td class="select-col"><input type="checkbox" class="select-checkbox row-select" data-id="${h.id}" /></td>
              <td>${h.symbol}${h.name && h.name !== h.symbol ? `<br><span class="row-name-sub">${h.name}</span>` : ''}</td>
              <td class="num">${Fmt.num(val.qty, val.qty % 1 === 0 ? 0 : 3)}<button class="info-trigger" data-info-key="${infoKey}" title="Purchase lots">i</button></td>
              <td class="num avg-cell">${Fmt.moneyAvg(val.avgCost, currency)}</td>
              <td class="num">${dualCols ? `<span class="dual-value">${Fmt.money(val.investedINR)}<span class="secondary">${Fmt.moneyPrecise(val.investedNative, '$')}</span></span>` : Fmt.money(val.investedINR)}</td>
              <td class="num">${Fmt.pulseDot(h)} ${val.priceInfo ? Fmt.moneyPrecise(val.priceInfo.price, currency) : '—'}</td>
              <td class="num">${dualCols ? `<span class="dual-value">${Fmt.money(val.currentValueINR)}<span class="secondary">${val.currentValueNative != null ? Fmt.moneyPrecise(val.currentValueNative, '$') : '—'}</span></span>` : Fmt.money(val.currentValueINR)}</td>
              <td class="num">${dayChangeCellHtml(val)}</td>
              <td class="num ${Fmt.gainClass(val.gainINR)}">${dualCols ? `<span class="dual-value">${Fmt.gainMoney(val.gainINR)}<span class="secondary">${val.gainNative != null ? Fmt.gainMoney(val.gainNative, '$') : '—'}</span></span>` : Fmt.gainMoney(val.gainINR)}</td>
              <td class="num ${Fmt.gainClass(val.gainPct)}">${Fmt.pct(val.gainPct)}</td>
              <td class="num">${Fmt.num(weight, 1)}%</td>
              <td class="num ${Fmt.gainClass(val.xirr != null ? val.xirr * 100 : null)}">${val.xirr != null ? Fmt.pct(val.xirr * 100) : '—'}</td>
              ${isIN ? `<td style="text-align:left; white-space:normal; max-width:160px;">${renderTagBadges(h.tags)}</td>` : ''}
            </tr>`;
          }).join('') : `<tr><td colspan="${isIN ? 13 : 12}" class="empty-state">No holdings yet — add a symbol above</td></tr>`}
        </tbody>
      </table>
    </div>
  `;

  wireCollapsible(tableFrame, 'holdings-' + assetType, true);
  attachSortHandlers(tableFrame.querySelector('thead'), sortState, () => renderStockLikePage(assetType));
  wireInfoTriggers(tableFrame);

  setupBulkSelection(tableFrame, {
    selection: _stockSelection[assetType],
    ids: rows.map(r => r.h.id),
    toolbarOpts: { showPrice: true, showTags: isIN },
    onAction: (action, ids) => {
      const sel = _stockSelection[assetType];
      if (action === 'edit' && ids.length === 1) {
        openTxnModal(assetType, Store.getHolding(assetType, ids[0]), isUS);
      } else if (action === 'price' && ids.length === 1) {
        openManualPriceModal(assetType, Store.getHolding(assetType, ids[0]));
      } else if (action === 'tags' && ids.length) {
        openBulkTagsModal(assetType, ids);
      } else if (action === 'delete' && ids.length) {
        const names = ids.map(id => { const h = Store.getHolding(assetType, id); return h ? h.symbol : id; });
        if (confirm(`Delete ${ids.length} holding(s): ${names.join(', ')}? This also removes all their transactions.`)) {
          ids.forEach(id => Store.deleteHolding(assetType, id));
          sel.clear();
          toast(`${ids.length} holding(s) deleted`, 'ok');
          renderStockLikePage(assetType);
        }
      }
    }
  });
}

// Tags for several holdings at once: adds the chosen tag to every selected holding.
// (With exactly one selected, the full add/remove view opens instead.)
function openBulkTagsModal(assetType, ids) {
  if (ids.length === 1) return openTagsModal(assetType, Store.getHolding(assetType, ids[0]));
  openModal(`Tags — ${ids.length} holdings`, `
    <p style="color:var(--text-muted); font-size:12.5px; margin-top:0;">The tag you add here is applied to all ${ids.length} selected holdings. To remove a tag, select a single holding.</p>
    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px;">
      ${TAG_PRESETS.map(tg => `<button class="ghost" data-preset-tag="${tg}">+ ${tg}</button>`).join('')}
    </div>
    <div class="tag-input-row">
      <input id="customTag" placeholder="Custom tag…" />
      <button id="addCustomTag" class="primary">Add to all selected</button>
    </div>
  `, (overlay) => {
    const apply = (tag) => {
      ids.forEach(id => Store.addTag(assetType, id, tag));
      toast(`Tagged ${ids.length} holdings "${tag}"`, 'ok');
      closeModal();
      renderStockLikePage(assetType);
    };
    overlay.querySelectorAll('[data-preset-tag]').forEach(b => { b.onclick = () => apply(b.dataset.presetTag); });
    overlay.querySelector('#addCustomTag').onclick = () => {
      const v = overlay.querySelector('#customTag').value.trim();
      if (v) apply(v);
    };
  });
}

function openTagsModal(assetType, h) {
  const render = () => {
    const holding = Store.getHolding(assetType, h.id);
    const current = holding.tags || [];
    return `
      <div style="margin-bottom:12px;">${current.length ? current.map(t => `
        <span class="badge tag" style="margin-right:6px; margin-bottom:6px;">${t} <span class="tag-x" data-remove-tag="${t}">✕</span></span>
      `).join('') : '<span style="color:var(--text-faint); font-size:12.5px;">No tags yet</span>'}</div>
      <div style="margin-bottom:10px;">
        <label style="display:block; font-size:11.5px; color:var(--text-muted); margin-bottom:6px;">Quick add</label>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${TAG_PRESETS.filter(t => !current.includes(t)).map(t => `<button class="ghost" data-preset-tag="${t}" style="font-size:12px;">+ ${t}</button>`).join('')}
        </div>
      </div>
      <div class="tag-input-row">
        <input id="customTag" placeholder="Custom tag…" />
        <button id="addCustomTag" class="primary">Add</button>
      </div>
    `;
  };
  const overlay = openModal(`Tags — ${h.symbol}`, render(), (overlay) => wireTagsModal(overlay, assetType, h.id, render));
}

function wireTagsModal(overlay, assetType, holdingId, render) {
  overlay.querySelectorAll('[data-remove-tag]').forEach(el => {
    el.onclick = () => {
      Store.removeTag(assetType, holdingId, el.dataset.removeTag);
      overlay.querySelector('.modal-body').innerHTML = render();
      wireTagsModal(overlay, assetType, holdingId, render);
      renderStockLikePage(assetType);
    };
  });
  overlay.querySelectorAll('[data-preset-tag]').forEach(btn => {
    btn.onclick = () => {
      Store.addTag(assetType, holdingId, btn.dataset.presetTag);
      overlay.querySelector('.modal-body').innerHTML = render();
      wireTagsModal(overlay, assetType, holdingId, render);
      renderStockLikePage(assetType);
    };
  });
  const addBtn = overlay.querySelector('#addCustomTag');
  if (addBtn) addBtn.onclick = () => {
    const val = overlay.querySelector('#customTag').value.trim();
    if (!val) return;
    Store.addTag(assetType, holdingId, val);
    overlay.querySelector('.modal-body').innerHTML = render();
    wireTagsModal(overlay, assetType, holdingId, render);
    renderStockLikePage(assetType);
  };
}

function openStockImportModal(assetType, isUS) {
  const currency = isUS ? 'USD' : 'INR';
  Importer.openModal({
    title: `Import ${isUS ? 'US stock' : 'NSE stock'} transactions`,
    templateFilename: (isUS ? 'us-stocks' : 'indian-stocks') + '-import-template.csv',
    columns: [
      { label: 'Symbol', required: true, hint: isUS ? 'e.g. AAPL' : 'NSE symbol, e.g. RELIANCE' },
      { label: 'Name', required: false, hint: 'Display name — only used when creating a new holding' },
      { label: 'Date', required: true, hint: 'YYYY-MM-DD, or an actual Excel date cell' },
      { label: 'Type', required: true, hint: 'BUY, SELL, or BONUS (free shares — Price can be 0 or blank)' },
      { label: 'Quantity', required: true, hint: 'Shares/units for this transaction' },
      { label: 'Price', required: true, hint: `Per-share price in ${currency}, excluding fees (0 for BONUS)` },
      { label: 'Fees', required: false, hint: `Brokerage/commission in ${currency} for this transaction, default 0` },
      { label: 'Owner', required: false, hint: '1–2 letter account tag, e.g. AR — shown as a small circle next to each lot' }
    ],
    sampleRow: [isUS ? 'AAPL' : 'RELIANCE', isUS ? 'Apple Inc' : 'Reliance Industries', '2024-01-15', 'BUY', '10', isUS ? '185.50' : '2450.75', '20', 'AR'],
    onImport: async (rows) => {
      const errors = [];
      let success = 0;
      const holdings = Store.load().holdings[assetType];
      rows.forEach((row, i) => {
        const rowNum = i + 2; // account for header row
        const symbol = (Importer.getField(row, 'Symbol') || '').toString().trim().toUpperCase();
        if (!symbol) { errors.push(`Row ${rowNum}: missing Symbol`); return; }
        const date = Importer.normalizeDate(Importer.getField(row, 'Date'));
        if (!date) { errors.push(`Row ${rowNum} (${symbol}): unrecognized Date`); return; }
        const typeRaw = (Importer.getField(row, 'Type') || '').toString().trim().toUpperCase();
        const type = ['BUY', 'SELL', 'BONUS'].includes(typeRaw) ? typeRaw : null;
        if (!type) { errors.push(`Row ${rowNum} (${symbol}): Type must be BUY, SELL, or BONUS`); return; }
        const qty = parseFloat(Importer.getField(row, 'Quantity', 'Qty'));
        if (!qty || qty <= 0) { errors.push(`Row ${rowNum} (${symbol}): invalid Quantity`); return; }
        const priceRaw = Importer.getField(row, 'Price');
        const price = type === 'BONUS' && (priceRaw === undefined || priceRaw === '') ? 0 : parseFloat(priceRaw);
        if (isNaN(price) || price < 0) { errors.push(`Row ${rowNum} (${symbol}): invalid Price`); return; }
        const fees = parseFloat(Importer.getField(row, 'Fees')) || 0;
        const owner = (Importer.getField(row, 'Owner', 'Account') || '').toString().trim().toUpperCase().slice(0, 2);

        let holding = holdings.find(h => h.symbol === symbol);
        if (!holding) {
          const name = (Importer.getField(row, 'Name') || symbol).toString().trim();
          holding = Store.addHolding(assetType, { symbol, name, exchange: isUS ? 'US' : 'NSE' });
        }
        Store.addTxn(assetType, holding.id, { date, type, qty, price, fees, owner });
        success++;
      });
      renderStockLikePage(assetType);
      return { success, errors };
    }
  });
}

function openManualPriceModal(assetType, h) {
  openModal(`Manual price — ${h.symbol}`, `
    <p style="color:var(--text-muted); font-size:12.5px; margin-top:0;">Use this if the live API can't find this symbol. It's used until the next successful live fetch overrides it.</p>
    <div class="form-field" style="margin-bottom:12px;">
      <label>Price per unit</label>
      <input id="manPrice" type="number" step="0.01" value="${h.manualPrice || ''}" />
    </div>
    <button id="saveManPrice" class="primary">Save</button>
  `, (overlay) => {
    overlay.querySelector('#saveManPrice').onclick = () => {
      const p = parseFloat(overlay.querySelector('#manPrice').value);
      if (isNaN(p)) return toast('Enter a valid number', 'err');
      Store.updateHolding(assetType, h.id, { manualPrice: p, manualPriceAt: Finance.todayStr() });
      toast('Manual price saved', 'ok');
      closeModal();
      renderStockLikePage(assetType);
    };
  });
}

// ---------------- Transactions modal (add + edit) ----------------
function openTxnModal(assetType, h, isUS) {
  let editingId = null; // txn id currently being edited, or null for "add" mode

  const render = () => {
    const holding = Store.getHolding(assetType, h.id);
    const txnRows = holding.txns.map(t => `
      <tr ${editingId === t.id ? 'style="background:var(--accent-tint);"' : ''}>
        <td>${ownerChipHtml(t.owner)}</td>
        <td>${Fmt.date(t.date)}</td>
        <td>${t.type === 'BONUS' ? '<span class="badge bonus">Bonus</span>' : t.type}</td>
        <td class="num">${Fmt.numExact(t.qty)}</td>
        <td class="num">${t.type === 'BONUS' && !t.price ? '—' : Fmt.moneyExact(t.price, isUS ? '$' : '₹')}</td>
        <td class="num">${Fmt.moneyPrecise(t.fees || 0, isUS ? '$' : '₹')}</td>
        <td><div class="row-actions">
          <button data-edit-tid="${t.id}" class="ghost" style="padding:4px 8px;font-size:11.5px;">Edit</button>
          <button data-tid="${t.id}" class="danger" style="padding:4px 8px;font-size:11.5px;">Del</button>
        </div></td>
      </tr>
    `).join('') || `<tr><td colspan="7" class="empty-state">No transactions yet</td></tr>`;

    const editingTxn = editingId ? holding.txns.find(t => t.id === editingId) : null;
    const editingType = editingTxn ? editingTxn.type : 'BUY';
    return `
      <div class="table-scroll" style="max-height:260px; overflow-y:auto; margin-bottom:14px;">
        <table>
          <thead><tr><th></th><th>Date</th><th>Type</th><th>Qty</th><th>Price</th><th>Fees</th><th></th></tr></thead>
          <tbody>${txnRows}</tbody>
        </table>
      </div>
      <div style="${editingTxn ? 'border:1px solid var(--accent); border-radius:var(--radius); padding:10px;' : ''}">
        ${editingTxn ? `<div style="font-size:11.5px; color:var(--accent); font-weight:600; margin-bottom:8px;">Editing transaction from ${Fmt.date(editingTxn.date)} — Cancel below to add a new one instead</div>` : ''}
        <div class="form-grid">
          <div class="form-field"><label>Account tag (1–2 letters, optional)</label><input id="txOwner" class="owner-chip-input" maxlength="2" value="${editingTxn ? (editingTxn.owner || '') : ''}" placeholder="AR" /></div>
          <div class="form-field"><label>Date</label><input id="txDate" type="date" value="${editingTxn ? editingTxn.date : Finance.todayStr()}" /></div>
          <div class="form-field"><label>Type</label><select id="txType">
            <option value="BUY" ${editingType === 'BUY' ? 'selected' : ''}>BUY</option>
            <option value="SELL" ${editingType === 'SELL' ? 'selected' : ''}>SELL</option>
            <option value="BONUS" ${editingType === 'BONUS' ? 'selected' : ''}>BONUS (free shares)</option>
          </select></div>
          <div class="form-field"><label>Qty</label><input id="txQty" type="number" step="any" value="${editingTxn ? editingTxn.qty : ''}" /></div>
          <div class="form-field"><label>Price (${isUS ? 'USD' : 'INR'})</label><input id="txPrice" type="number" step="any" value="${editingTxn ? editingTxn.price : (editingType === 'BONUS' ? '0' : '')}" /></div>
          <div class="form-field"><label>Fees (optional)</label><input id="txFees" type="number" step="any" value="${editingTxn ? (editingTxn.fees || 0) : 0}" /></div>
          <div class="form-field" style="display:flex; gap:6px;">
            <button id="addTxnBtn" class="primary">${editingTxn ? 'Save changes' : '+ Add txn'}</button>
            ${editingTxn ? '<button id="cancelEditBtn" class="ghost">Cancel</button>' : ''}
          </div>
        </div>
        <p style="color:var(--text-faint); font-size:11px; margin:8px 0 0;">BONUS = free shares from a bonus issue — enter Qty received, leave Price at 0. This dilutes your average cost per share correctly without changing what you actually paid in.</p>
      </div>
    `;
  };
  const overlay = openModal(`Transactions — ${h.symbol}`, render(), (overlay) => {
    wireTxnModal(overlay, assetType, h.id, render, () => editingId, (v) => { editingId = v; });
  });
}

function wireTxnModal(overlay, assetType, holdingId, render, getEditingId, setEditingId) {
  overlay.querySelectorAll('button[data-tid]').forEach(btn => {
    btn.onclick = () => {
      Store.deleteTxn(assetType, holdingId, btn.dataset.tid);
      if (getEditingId() === btn.dataset.tid) setEditingId(null);
      overlay.querySelector('.modal-body').innerHTML = render();
      wireTxnModal(overlay, assetType, holdingId, render, getEditingId, setEditingId);
      renderStockLikePage(assetType);
    };
  });
  overlay.querySelectorAll('button[data-edit-tid]').forEach(btn => {
    btn.onclick = () => {
      setEditingId(btn.dataset.editTid);
      overlay.querySelector('.modal-body').innerHTML = render();
      wireTxnModal(overlay, assetType, holdingId, render, getEditingId, setEditingId);
    };
  });
  const cancelBtn = overlay.querySelector('#cancelEditBtn');
  if (cancelBtn) cancelBtn.onclick = () => {
    setEditingId(null);
    overlay.querySelector('.modal-body').innerHTML = render();
    wireTxnModal(overlay, assetType, holdingId, render, getEditingId, setEditingId);
  };
  const typeSel = overlay.querySelector('#txType');
  if (typeSel) typeSel.onchange = () => {
    if (typeSel.value === 'BONUS') overlay.querySelector('#txPrice').value = '0';
  };
  const addBtn = overlay.querySelector('#addTxnBtn');
  if (addBtn) addBtn.onclick = () => {
    const owner = overlay.querySelector('#txOwner').value.trim().toUpperCase().slice(0, 2);
    const date = overlay.querySelector('#txDate').value;
    const type = overlay.querySelector('#txType').value;
    const qty = parseFloat(overlay.querySelector('#txQty').value);
    const price = parseFloat(overlay.querySelector('#txPrice').value);
    const fees = parseFloat(overlay.querySelector('#txFees').value) || 0;
    if (!date || isNaN(qty) || qty <= 0 || isNaN(price) || price < 0) {
      return toast('Fill date and qty; price must be 0 or more (0 is fine for BONUS shares)', 'err');
    }
    const editingId = getEditingId();
    if (editingId) {
      Store.updateTxn(assetType, holdingId, editingId, { date, type, qty, price, fees, owner });
      toast('Transaction updated', 'ok');
      setEditingId(null);
    } else {
      Store.addTxn(assetType, holdingId, { date, type, qty, price, fees, owner });
      toast('Transaction added', 'ok');
    }
    overlay.querySelector('.modal-body').innerHTML = render();
    wireTxnModal(overlay, assetType, holdingId, render, getEditingId, setEditingId);
    renderStockLikePage(assetType);
  };
}

window.renderStockLikePage = renderStockLikePage;
