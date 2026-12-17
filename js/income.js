/* ============================================================
   income.js — what you earn: salary (fixed + variable + bonus), deductions,
   other income, and how it grows with and without yearly hikes
   ============================================================
   Everything is a monthly amount you type in. The numbers themselves come
   from Finance.salaryFigures / otherMonthly / projectIncome (pure functions).
   ============================================================ */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (key) => { const [y, m] = key.split('-'); return MONTHS[+m - 1] + ' ' + y; };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = (n) => Fmt.money(n);
const numVal = (el) => Math.max(0, parseFloat(el.value) || 0);

function newSalary() {
  const id = () => Store.uid();
  return {
    id: id(), name: 'Cyderes salary',
    components: [
      { id: id(), name: 'Basic', kind: 'fixed', monthly: 0, hike: true },
      { id: id(), name: 'HRA', kind: 'fixed', monthly: 0, hike: true },
      { id: id(), name: 'Special Allowance', kind: 'fixed', monthly: 0, hike: true },
      { id: id(), name: 'Night shift allowance', kind: 'variable', monthly: 0, hike: true }
    ],
    bonus: { enabled: true, name: 'Performance bonus', mode: 'percent', value: 10, capPct: 10, hike: true },
    deductions: [
      { id: id(), name: 'PF', monthly: 0, hike: true },
      { id: id(), name: 'Professional tax', monthly: 0, hike: false },
      { id: id(), name: 'TDS', monthly: 0, hike: true }
    ]
  };
}

// ---------------- summary ----------------
function totalsNow(inc) {
  let gross = 0, net = 0, fixed = 0, other = 0, bonus = 0, deductions = 0;
  inc.salaries.forEach(s => { const r = Finance.salaryFigures(s, 1); gross += r.grossAnnual; net += r.netAnnual; fixed += r.fixedAnnual; bonus += r.bonusAnnual; deductions += r.deductionsMonthly; });
  inc.others.forEach(o => { const a = Finance.otherMonthly(o) * 12; gross += a; net += a; other += a; });
  return { gross, net, fixed, other, bonus, deductions, salary: gross - other };
}

function renderIncomeSummary(inc) {
  const t = totalsNow(inc), empty = t.gross === 0;
  const dash = '<span style="color:var(--text-faint);">—</span>';
  document.getElementById('summaryCards').innerHTML = `
    <div class="stat-card"><div class="label">Income per month</div><div class="value">${empty ? dash : money(t.gross / 12)}</div><div class="sub">salary ${money(t.salary / 12)} · other ${money(t.other / 12)}</div></div>
    <div class="stat-card"><div class="label">Take-home per month</div><div class="value up">${empty ? dash : money(t.net / 12)}</div><div class="sub">after ${money(t.deductions)} a month of deductions</div></div>
    <div class="stat-card"><div class="label">Income per year</div><div class="value">${empty ? dash : money(t.gross)}</div><div class="sub">including ${money(t.bonus)} bonus</div></div>
    <div class="stat-card"><div class="label">Take-home per year</div><div class="value up">${empty ? dash : money(t.net)}</div><div class="sub">bonus tax not estimated</div></div>
    <div class="stat-card"><div class="label">Fixed share of income</div><div class="value">${empty ? dash : Fmt.num((t.fixed / t.gross) * 100, 0) + '%'}</div><div class="sub">${money(t.fixed)} fixed · ${money(t.gross - t.fixed)} variable &amp; other</div></div>
  `;
}

// ---------------- salary ----------------
function rowHtml(sec, item) {
  return `<div class="inc-row" data-sec="${sec}" data-id="${item.id}">
    <input class="inc-name" value="${esc(item.name)}" placeholder="Name" aria-label="Name" />
    <input class="inc-amt" type="number" min="0" step="any" value="${item.monthly || ''}" placeholder="0" aria-label="Amount per month" />
    <label class="inc-hike" title="Tick if this grows with your yearly hike"><input type="checkbox" class="inc-hike-box" ${item.hike !== false ? 'checked' : ''} aria-label="Grows with hikes" /></label>
    <button type="button" class="inc-del ghost" title="Remove" aria-label="Remove">×</button>
  </div>`;
}
const rowsHead = (label) => `<div class="inc-head"><span>${label}</span><span>₹ per month</span><span title="Does it grow with your yearly hike?">hike</span><span></span></div>`;

function bonusResultHtml(s) {
  const b = s.bonus;
  if (!b || !b.enabled) return 'No performance bonus included.';
  const r = Finance.salaryFigures(s, 1);
  let html = `= <b>${money(r.bonusAnnual)}</b> a year (${money(r.bonusAnnual / 12)} a month on average).`;
  if (r.bonusCapped) html += ` <span class="capped">You entered ${money(r.bonusRaw)}, but it is capped at ${b.capPct}% of your fixed salary (${money(r.fixedAnnual)} a year) — so ${money(r.bonusAnnual)}.</span>`;
  else if (r.bonusCap != null) html += ` The cap is ${money(r.bonusCap)} (${b.capPct}% of your fixed ${money(r.fixedAnnual)} a year).`;
  return html;
}

function totalsHtml(s) {
  const r = Finance.salaryFigures(s, 1);
  const line = (label, val, cls) => `<div class="${cls || ''}"><span>${label}</span><span class="mono">${val}</span></div>`;
  return line('Fixed pay per month', money(r.fixedMonthly)) + line('Variable pay per month', money(r.variableMonthly)) +
    line('Bonus (monthly average)', money(r.bonusAnnual / 12)) + line('Income per month (average)', money(r.grossMonthlyAvg), 'strong') +
    line('Deductions per month', '−' + money(r.deductionsMonthly)) + line('Take-home per month (average)', money(r.netMonthlyAvg), 'strong') +
    line('Per year: income / take-home', `${money(r.grossAnnual)} / ${money(r.netAnnual)}`);
}

function salaryCardHtml(s) {
  const fixed = s.components.filter(c => c.kind !== 'variable'), variable = s.components.filter(c => c.kind === 'variable');
  const b = s.bonus || { enabled: false, mode: 'percent', value: 0, capPct: 10, hike: true };
  return `<div class="card salary-card" data-salary="${s.id}" style="margin-bottom:16px;">
    <div class="card-head"><input class="sal-name" value="${esc(s.name)}" aria-label="Salary name" /><button type="button" class="ghost sal-del" style="color:var(--loss);">Delete</button></div>
    <div class="card-body"><div class="sal-cols">
      <div>
        <div class="inc-title">Fixed pay <span>the same every month</span></div>
        ${rowsHead('Component')}${fixed.map(c => rowHtml('fixed', c)).join('')}
        <button type="button" class="ghost add-row" data-add="fixed">+ Add fixed component</button>
        <div class="inc-title">Variable pay <span>changes month to month</span></div>
        ${rowsHead('Component')}${variable.map(c => rowHtml('variable', c)).join('')}
        <button type="button" class="ghost add-row" data-add="variable">+ Add variable component</button>
        <div class="inc-title">Performance bonus <span>variable · paid once a year</span></div>
        <div class="bonus-box">
          <label style="display:flex; gap:8px; align-items:center; font-size:13px;"><input type="checkbox" class="bonus-on" ${b.enabled ? 'checked' : ''} /> Include a performance bonus</label>
          <div class="bonus-fields">
            <div class="form-field"><label>Entered as</label><select class="bonus-mode"><option value="percent" ${b.mode !== 'amount' ? 'selected' : ''}>% of fixed salary</option><option value="amount" ${b.mode === 'amount' ? 'selected' : ''}>Amount (₹ a year)</option></select></div>
            <div class="form-field"><label>${b.mode === 'amount' ? '₹ a year' : '% of fixed salary'}</label><input class="bonus-val" type="number" min="0" step="any" value="${b.value || ''}" placeholder="0" /></div>
            <div class="form-field"><label>Cap: % of fixed (0 = none)</label><input class="bonus-cap" type="number" min="0" step="any" value="${b.capPct == null ? 10 : b.capPct}" /></div>
            <label class="bonus-hike-wrap" style="display:${b.mode === 'amount' ? 'flex' : 'none'}; gap:6px; align-items:center; font-size:12px; padding-bottom:8px;"><input type="checkbox" class="bonus-hike" ${b.hike !== false ? 'checked' : ''} /> grows with hikes</label>
          </div>
          <div class="bonus-result">${bonusResultHtml(s)}</div>
        </div>
      </div>
      <div>
        <div class="inc-title">Deductions <span>taken from your pay each month</span></div>
        ${rowsHead('Deduction')}${s.deductions.map(d => rowHtml('deduction', d)).join('')}
        <button type="button" class="ghost add-row" data-add="deduction">+ Add deduction</button>
        <div class="inc-title">What this adds up to</div>
        <div class="sal-totals">${totalsHtml(s)}</div>
      </div>
    </div></div>
  </div>`;
}

function renderSalaries(inc) {
  const frame = document.getElementById('salaryFrame');
  frame.innerHTML = (inc.salaries.length ? inc.salaries.map(salaryCardHtml).join('') :
    `<div class="card" style="margin-bottom:16px;"><div class="card-head"><span class="eyebrow">Salary</span></div><div class="card-body"><div class="empty-state" style="padding:8px 0 16px;">Add your salary to see what you earn each month and year, and how it can grow.</div></div></div>`) +
    `<div style="margin-bottom:16px;"><button type="button" class="primary" id="addSalary">+ ${inc.salaries.length ? 'Add another salary' : 'Add salary'}</button></div>`;
}

// reads every input of a salary card back into the salary object
function readSalary(card, s) {
  const rows = (sec) => Array.from(card.querySelectorAll(`.inc-row[data-sec="${sec}"]`)).map(row => ({
    id: row.dataset.id, name: row.querySelector('.inc-name').value.trim() || 'Untitled',
    monthly: numVal(row.querySelector('.inc-amt')), hike: row.querySelector('.inc-hike-box').checked
  }));
  s.name = card.querySelector('.sal-name').value.trim() || 'Salary';
  s.components = [...rows('fixed').map(r => ({ ...r, kind: 'fixed' })), ...rows('variable').map(r => ({ ...r, kind: 'variable' }))];
  s.deductions = rows('deduction');
  const mode = card.querySelector('.bonus-mode').value;
  s.bonus = { enabled: card.querySelector('.bonus-on').checked, name: 'Performance bonus', mode,
    value: numVal(card.querySelector('.bonus-val')), capPct: numVal(card.querySelector('.bonus-cap')), hike: card.querySelector('.bonus-hike').checked };
  card.querySelector('.bonus-hike-wrap').style.display = mode === 'amount' ? 'flex' : 'none';
  card.querySelector('.bonus-val').previousElementSibling.textContent = mode === 'amount' ? '₹ a year' : '% of fixed salary';
}

function refreshSalaryCard(card, s) {
  card.querySelector('.bonus-result').innerHTML = bonusResultHtml(s);
  card.querySelector('.sal-totals').innerHTML = totalsHtml(s);
  const inc = Store.getIncome();
  renderIncomeSummary(inc);
  renderProjection(inc);
}

function wireSalaries() {
  const frame = document.getElementById('salaryFrame');
  const find = (el) => { const card = el.closest('.salary-card'); return card ? { card, s: Store.getIncome().salaries.find(x => x.id === card.dataset.salary) } : {}; };
  frame.addEventListener('input', (e) => { const { card, s } = find(e.target); if (s && !e.target.classList.contains('sal-name')) { readSalary(card, s); refreshSalaryCard(card, s); } });
  frame.addEventListener('change', (e) => { const { card, s } = find(e.target); if (s) { readSalary(card, s); Store.saveIncome(); refreshSalaryCard(card, s); } });
  frame.addEventListener('click', (e) => {
    const inc = Store.getIncome();
    if (e.target.id === 'addSalary') {
      const s = newSalary(); inc.salaries.push(s);
      Store.saveIncome(`Added salary: ${s.name}`); renderIncomePage();
      const el = document.querySelector(`.salary-card[data-salary="${s.id}"] .inc-amt`); if (el) el.focus();
      return;
    }
    const { card, s } = find(e.target);
    if (!s) return;
    if (e.target.classList.contains('sal-del')) {
      if (confirm(`Delete "${s.name}" and everything entered for it?`)) {
        inc.salaries = inc.salaries.filter(x => x.id !== s.id);
        Store.saveIncome(`Deleted salary: ${s.name}`); renderIncomePage();
      }
      return;
    }
    const add = e.target.closest('.add-row');
    if (add) {
      readSalary(card, s);
      const sec = add.dataset.add, id = Store.uid();
      if (sec === 'deduction') s.deductions.push({ id, name: '', monthly: 0, hike: true });
      else s.components.push({ id, name: '', kind: sec, monthly: 0, hike: true });
      Store.saveIncome(); renderIncomePage();
      const el = document.querySelector(`.inc-row[data-id="${id}"] .inc-name`); if (el) el.focus();
      return;
    }
    const del = e.target.closest('.inc-del');
    if (del) {
      readSalary(card, s);
      const id = del.closest('.inc-row').dataset.id;
      s.components = s.components.filter(c => c.id !== id); s.deductions = s.deductions.filter(d => d.id !== id);
      Store.saveIncome(); renderIncomePage();
    }
  });
}

// ---------------- other income ----------------
function otherCardHtml(o) {
  const logged = (o.entries || []).slice().sort((a, b) => b.month.localeCompare(a.month));
  const typical = Finance.otherMonthly(o), used = Math.min(6, logged.length);
  const thisMonth = new Date().toISOString().slice(0, 7);
  return `<div class="card other-card" data-other="${o.id}" style="margin-bottom:16px;">
    <div class="card-head"><input class="sal-name oth-name" value="${esc(o.name)}" aria-label="Income source name" /><button type="button" class="ghost oth-del" style="color:var(--loss);">Delete</button></div>
    <div class="card-body">
      <div class="form-grid">
        <div class="form-field"><label>Typical month (₹) — used until you log months</label><input class="oth-expected" type="number" min="0" step="any" value="${o.expectedMonthly || ''}" placeholder="0" /></div>
        <div class="form-field"><label>Expected growth per year (%)</label><input class="oth-growth" type="number" min="0" step="any" value="${o.growthPct || ''}" placeholder="0" /></div>
      </div>
      <p class="bonus-result oth-result" style="margin:10px 0 0;">Counted as <b>${money(typical)}</b> a month (${money(typical * 12)} a year) — ${used ? `the average of your last ${used} logged month${used === 1 ? '' : 's'}` : 'your typical amount, since no months are logged yet'}.</p>
      <div class="inc-title">Months you've logged <span>${logged.length ? 'newest first' : 'none yet'}</span></div>
      <div class="oth-entries">${logged.slice(0, 12).map(e => `<span class="oth-chip">${monthLabel(e.month)} · ${money(e.amount)}<button type="button" class="ghost oth-entry-del" data-month="${e.month}" title="Remove" aria-label="Remove">×</button></span>`).join('')}${logged.length > 12 ? `<span style="font-size:11.5px; color:var(--text-faint);">+ ${logged.length - 12} older</span>` : ''}</div>
      <div class="form-grid">
        <div class="form-field"><label>Month</label><input class="oth-month" type="month" value="${thisMonth}" max="${thisMonth}" /></div>
        <div class="form-field"><label>Earned that month (₹)</label><input class="oth-amount" type="number" min="0" step="any" placeholder="0" /></div>
        <div class="form-field" style="flex:0;"><button type="button" class="primary oth-add">Log month</button></div>
      </div>
    </div>
  </div>`;
}

function renderOthers(inc) {
  document.getElementById('otherFrame').innerHTML = (inc.others.length ? inc.others.map(otherCardHtml).join('') : '') +
    `<div class="card" style="margin-bottom:16px;"><div class="card-head"><span class="eyebrow">Add other income</span></div><div class="card-body">
      <div class="inline-form">
        <div class="form-field"><label>Source</label><input id="newOtherName" placeholder="e.g. YouTube, freelance, rent" /></div>
        <div class="form-field"><label>Typical month (₹)</label><input id="newOtherAmt" type="number" min="0" step="any" placeholder="0" /></div>
        <div class="form-field" style="flex:0;"><button type="button" class="primary" id="addOther">+ Add</button></div>
      </div>
      ${inc.others.length ? '' : '<p class="proj-note">Anything besides your salary: YouTube, freelancing, rent, interest you count as income. Log what you actually earn each month and the typical month updates itself.</p>'}
    </div></div>`;
}

function wireOthers() {
  const frame = document.getElementById('otherFrame');
  const find = (el) => { const card = el.closest('.other-card'); return card ? { card, o: Store.getIncome().others.find(x => x.id === card.dataset.other) } : {}; };
  const commit = (card, o) => {
    o.name = card.querySelector('.oth-name').value.trim() || 'Other income';
    o.expectedMonthly = numVal(card.querySelector('.oth-expected'));
    o.growthPct = numVal(card.querySelector('.oth-growth'));
  };
  const refresh = (card, o) => {
    const typical = Finance.otherMonthly(o), used = Math.min(6, (o.entries || []).length);
    card.querySelector('.oth-result').innerHTML = `Counted as <b>${money(typical)}</b> a month (${money(typical * 12)} a year) — ${used ? `the average of your last ${used} logged month${used === 1 ? '' : 's'}` : 'your typical amount, since no months are logged yet'}.`;
    const inc = Store.getIncome(); renderIncomeSummary(inc); renderProjection(inc);
  };
  frame.addEventListener('input', (e) => { const { card, o } = find(e.target); if (o && /oth-(expected|growth)/.test(e.target.className)) { commit(card, o); refresh(card, o); } });
  frame.addEventListener('change', (e) => { const { card, o } = find(e.target); if (o && /oth-(name|expected|growth)/.test(e.target.className)) { commit(card, o); Store.saveIncome(); refresh(card, o); } });
  frame.addEventListener('click', (e) => {
    const inc = Store.getIncome();
    if (e.target.id === 'addOther') {
      const name = document.getElementById('newOtherName').value.trim();
      if (!name) return toast('Give the income a name, e.g. YouTube', 'err');
      inc.others.push({ id: Store.uid(), name, expectedMonthly: numVal(document.getElementById('newOtherAmt')), growthPct: 0, entries: [] });
      Store.saveIncome(`Added other income: ${name}`); renderIncomePage();
      return;
    }
    const { card, o } = find(e.target);
    if (!o) return;
    if (e.target.classList.contains('oth-del')) {
      if (confirm(`Delete "${o.name}" and its logged months?`)) { inc.others = inc.others.filter(x => x.id !== o.id); Store.saveIncome(`Deleted other income: ${o.name}`); renderIncomePage(); }
    } else if (e.target.classList.contains('oth-add')) {
      const month = card.querySelector('.oth-month').value, raw = card.querySelector('.oth-amount').value;
      if (!/^\d{4}-\d{2}$/.test(month)) return toast('Choose a month', 'err');
      if (month > new Date().toISOString().slice(0, 7)) return toast("That month hasn't happened yet", 'err');
      if (raw === '' || !(parseFloat(raw) >= 0)) return toast('Enter the amount you earned (0 is fine)', 'err');
      o.entries = (o.entries || []).filter(x => x.month !== month); // logging the same month again replaces it
      o.entries.push({ month, amount: parseFloat(raw) });
      Store.saveIncome(); renderIncomePage();
    } else if (e.target.classList.contains('oth-entry-del')) {
      o.entries = (o.entries || []).filter(x => x.month !== e.target.dataset.month);
      Store.saveIncome(); renderIncomePage();
    }
  });
}

// ---------------- projection ----------------
function renderProjection(inc) {
  const frame = document.getElementById('projFrame');
  const startYear = new Date().getFullYear();
  const rows = Finance.projectIncome(inc, { hikePct: inc.hikePct, years: inc.years, startYear, includeOther: inc.includeOther });
  const last = rows[rows.length - 1], hasIncome = rows[0].with.gross > 0;
  const n = inc.years, totalExtra = rows.reduce((s, r) => s + r.extra, 0), doubling = Finance.doublingYears(inc.hikePct);
  let cum = 0;

  const controls = `<div class="proj-controls">
      <div class="form-field"><label>Average hike per year (%)</label><input id="projHike" type="number" min="0" max="100" step="any" value="${inc.hikePct}" /></div>
      <div class="form-field"><label>Look ahead</label><select id="projYears">${[5, 10, 15, 20, 25, 30].map(y => `<option value="${y}" ${y === inc.years ? 'selected' : ''}>${y} years</option>`).join('')}</select></div>
      <label style="display:flex; gap:8px; align-items:center; font-size:13px; padding-bottom:8px;"><input type="checkbox" id="projOther" ${inc.includeOther ? 'checked' : ''} /> Include other income</label>
    </div>`;

  if (!hasIncome) {
    frame.innerHTML = `<div class="card-head"><span class="eyebrow">Income projection — with and without yearly hikes</span></div><div class="card-body">${controls}<div class="empty-state">Enter your salary above and the projection appears here.</div></div>`;
  } else {
    frame.innerHTML = `<div class="card-head"><span class="eyebrow">Income projection — with and without yearly hikes</span></div><div class="card-body">${controls}
      <div class="card-grid" style="margin-bottom:16px;">
        <div class="stat-card"><div class="label">In ${n} years, with hikes</div><div class="value up">${money(last.with.gross)}</div><div class="sub">${money(last.with.gross / 12)} a month · take-home ${money(last.with.net)} a year</div></div>
        <div class="stat-card"><div class="label">In ${n} years, no hikes</div><div class="value">${money(last.without.gross)}</div><div class="sub">${money(last.without.gross / 12)} a month, unchanged from today</div></div>
        <div class="stat-card"><div class="label">Extra from hikes in year ${n}</div><div class="value up">+${money(last.extra)}</div><div class="sub">${last.without.gross > 0 ? Fmt.num((last.extra / last.without.gross) * 100, 0) + '% more than today' : ''}</div></div>
        <div class="stat-card"><div class="label">Extra earned over ${n} years</div><div class="value up">+${money(totalExtra)}</div><div class="sub">${doubling ? 'income doubles in about ' + Fmt.num(doubling, 1) + ' years' : 'set a hike % to see growth'}</div></div>
      </div>
      <div id="projChart"></div>
      <div class="table-scroll" style="margin-top:16px;"><table>
        <thead><tr><th style="text-align:left;">Year</th><th>Per month<br><span style="font-weight:400;">with hikes</span></th><th>Per year<br><span style="font-weight:400;">with hikes</span></th><th>Per year<br><span style="font-weight:400;">no hikes</span></th><th>Extra from hikes</th><th>Take-home per year<br><span style="font-weight:400;">with hikes</span></th><th>Earned so far<br><span style="font-weight:400;">with hikes</span></th></tr></thead>
        <tbody>${rows.map(r => { cum += r.with.gross; return `<tr><td style="text-align:left; font-weight:600;">${r.year}${r.k === 0 ? ' <span class="badge">now</span>' : ''}</td><td class="num">${money(r.with.gross / 12)}</td><td class="num">${money(r.with.gross)}</td><td class="num">${money(r.without.gross)}</td><td class="num ${r.extra > 0 ? 'up' : ''}">${r.extra > 0 ? '+' + money(r.extra) : '—'}</td><td class="num">${money(r.with.net)}</td><td class="num">${money(cum)}</td></tr>`; }).join('')}</tbody>
      </table></div>
      <p class="proj-note">Year ${startYear} uses today's amounts; each later year assumes one more hike of ${inc.hikePct}%, landing at the start of the year (a simplification — a mid-year appraisal would shift each step by a few months). Items you've un-ticked for "hike" stay flat, the bonus follows your fixed pay (and its cap), deductions you've ticked grow with pay, and other income grows by its own expected rate. "No hikes" holds today's amounts flat. Tax on the bonus and any change in tax slabs are not modelled.</p>
    </div>`;
    Charts.renderLines(frame.querySelector('#projChart'), {
      labels: rows.map(r => r.k === 0 ? r.year + ' (now)' : String(r.year)),
      series: [
        { name: 'With hikes', colorIndex: 0, values: rows.map(r => r.with.gross) },
        { name: 'No hikes', colorIndex: 2, values: rows.map(r => r.without.gross) },
        { name: 'Take-home, with hikes', colorIndex: 3, values: rows.map(r => r.with.net) }
      ],
      ariaLabel: 'Yearly income with and without hikes',
      tooltipExtra: (i) => `<div style="margin-top:4px; padding-top:4px; border-top:1px solid var(--border);">Extra from hikes<span class="val">${money(rows[i].extra)}</span></div>`
    });
  }
  const hike = frame.querySelector('#projHike'), years = frame.querySelector('#projYears'), other = frame.querySelector('#projOther');
  hike.onchange = () => { inc.hikePct = Math.min(100, Math.max(0, parseFloat(hike.value) || 0)); Store.saveIncome(); renderProjection(inc); };
  years.onchange = () => { inc.years = parseInt(years.value, 10) || 10; Store.saveIncome(); renderProjection(inc); };
  other.onchange = () => { inc.includeOther = other.checked; Store.saveIncome(); renderProjection(inc); };
}

function renderIncomePage() {
  const inc = Store.getIncome();
  renderIncomeSummary(inc);
  renderSalaries(inc);
  renderOthers(inc);
  renderProjection(inc);
}

(async () => {
  await Store.init();
  renderShell('income.html', 'Income');
  renderIncomePage();
  wireSalaries();
  wireOthers();
})();
['ft-theme-changed'].forEach(ev => window.addEventListener(ev, () => { if (document.getElementById('projFrame')) renderProjection(Store.getIncome()); }));
