# Finance Tracker

**Current version: v1.16.0** — see [CHANGELOG.md](CHANGELOG.md) for the full history of what's changed. The same version number is shown in the footer of every page, so you can confirm a deployment is actually live.

A local-first personal investment tracker with a light/dark theme system built for a data-dense fintech feel — not a generic dashboard template. Ten pages: Dashboard, Net Worth, Income, Indian Stocks (NSE/BSE), US Stocks (incl. ETFs), Mutual Funds, Fixed Deposits, EPF, Dividends, and Watchlist. Live prices for NSE/BSE stocks, mutual fund NAVs, and US stocks/ETFs.

**Design**: Inter for UI text, IBM Plex Mono (tabular numerals) for money figures and ticker symbols. Every live-fetched price shows a small freshness pulse — green (refreshed <15 min ago), amber (stale, refresh recommended), or gray (manually entered) — so you can see at a glance which numbers are current. Light/dark toggle in the header, remembers your choice, defaults to your OS setting on first visit.

## Pages

- **`index.html`** — Dashboard: totals, gain/loss, XIRR, diversification metrics, allocation donut, top holdings by weight, full holdings table, invested-vs-current chart, total dividends earned.
- **`networth.html`** — Net Worth: your total and each asset class snapshotted month by month into a timeline, a milestone progress bar, and your dividends growing year after year.
- **`income.html`** — Income: your salary split into fixed and variable pay, a performance bonus (with its cap), monthly deductions, other income such as YouTube, and how it all grows over the years with and without yearly hikes.
- **`stocks-ind.html`** — Indian Stocks: NSE/BSE holdings, qty, avg cost (ex-fees), LTP, current value, P&L, % change, weight, XIRR, purchase-lot tooltip, tags, account-ownership chips.
- **`stocks-us.html`** — US Stocks: same breakdown for US stocks/ETFs, dual-currency (INR primary, USD secondary) throughout.
- **`mutual-funds.html`** — individual fund holdings, units, NAV, P&L, XIRR, category breakdown.
- **`fixed-deposits.html`** — principal, rate, interest accrued so far, value at maturity (tenure in months or days), maturity timeline, editable entries.
- **`epf.html`** — accounts, EPS-aware contribution split, auto-accruing monthly contributions, forward balance projection graph.
- **`dividends.html`** — Indian dividends split across 3 user-nameable accounts (separate history tables + totals each), a fully separate US dividends section with gross/tax-withheld/net tracking, yearly breakdown, CSV/Excel import for both (Indian import matches Zerodha Console's export format exactly).
- **`watchlist.html`** — Watchlist: a combined list of Indian and US stocks you follow but don't hold, with price, P/E, today's change, and the 52-week low and high (each with its distance from the current price).

## How your data persists — read this first

This is a static site with no backend, so there's no real database. The mechanism here is honest but manual:

- **`data/data.json`** is the single source of truth, shipped with the site. You can **hand-edit this file directly** (it's plain JSON — see the schema below) or use the forms on each page.
- On first visit in a browser, the site fetches `data/data.json` and caches a working copy in that browser's `localStorage`, so your edits survive page refreshes without needing to re-save constantly.
- To make edits visible on **another device or browser**, click **save-to-file** in the top bar (or Settings). This downloads an updated `data.json` — replace `data/data.json` in your repo with it and commit. Anyone loading the page after that sees the update.
- **Reload-from-file** (in Settings) discards local edits in the current browser and re-reads `data/data.json` — use this after committing an update from elsewhere.
- **Activity log** (Settings): every add/edit/delete and price-refresh result is recorded here too, capped at the most recent 25 entries, so it travels with your data file.

This is **not live multi-device sync** — there's a manual "commit the file" step — but it's the real mechanism a backend-less GitHub Pages site can offer.

### Editing `data/data.json` by hand

Top-level shape:

```json
{
  "holdings": {
    "IN_STOCK": [ { "id": "...", "symbol": "RELIANCE", "name": "Reliance Industries", "exchange": "NSE", "tags": ["IPO"],
                    "txns": [ { "id": "...", "date": "2024-01-10", "type": "BUY", "qty": 10, "price": 2400, "fees": 20, "owner": "AR" },
                              { "id": "...", "date": "2025-07-18", "type": "BONUS", "qty": 5, "price": 0, "fees": 0, "owner": "AR" } ] } ],
    "IN_MF":    [ { "id": "...", "schemeCode": "120503", "name": "Axis Bluechip Fund - Direct Growth", "category": "Large Cap", "folio": "12345",
                    "txns": [ { "id": "...", "date": "2023-06-01", "type": "BUY", "qty": 500, "price": 40, "fees": 0 } ] } ],
    "US_STOCK": [ { "id": "...", "symbol": "AAPL", "name": "Apple Inc", "exchange": "US",
                    "txns": [ { "id": "...", "date": "2023-03-01", "type": "BUY", "qty": 5, "price": 150, "fees": 1 } ] } ],
    "FD":       [ { "id": "...", "bank": "HDFC Bank", "principal": 200000, "rate": 7.1, "startDate": "2024-01-01",
                    "tenureUnit": "days", "tenureValue": 555, "compounding": "quarterly" } ],
    "EPF":      [ { "id": "...", "employerName": "Acme Corp", "uan": "1234567890", "openingBalance": 150000, "openingDate": "2022-04-01",
                    "recurring": { "active": true, "mode": "salary", "basicSalary": 50000, "startDate": "2022-04-01",
                                    "employeeAmt": 6000, "employerEpfAmt": 4751, "employerEpsAmt": 1250 },
                    "interestRates": [ { "fyLabel": "2023-24", "ratePct": 8.15 }, { "fyLabel": "2024-25", "ratePct": 8.25 } ],
                    "txns": [] } ]
  },
  "dividends": [
    { "id": "...", "assetType": "IN_STOCK", "symbol": "NTPC", "date": "2025-09-04", "qty": 1, "perShare": 3.35, "amount": 3.35, "currency": "INR", "notes": "", "account": 1 },
    { "id": "...", "assetType": "US_STOCK", "symbol": "AAPL", "date": "2024-08-15", "qty": 10, "perShare": 0.25, "grossAmount": 2.5, "taxWithheld": 0.63, "amount": 1.87, "currency": "USD", "notes": "" }
  ],
  "dividendAccounts": [ { "id": 1, "name": "Account 1" }, { "id": 2, "name": "Account 2" }, { "id": 3, "name": "Account 3" } ],
  "watchlist": [
    { "id": "w1", "symbol": "RELIANCE", "name": "Reliance Industries", "market": "IN",
      "quote": { "price": 1335.5, "previousClose": 1320, "pe": 24.1, "low52": 1114.85, "high52": 1608.95, "source": "Google Sheet", "fetchedAt": "2026-11-13T10:00:00.000Z" } },
    { "id": "w2", "symbol": "VOO", "name": "Vanguard S&P 500", "market": "US" }
  ],
  "income": {
    "hikePct": 10, "years": 10, "includeOther": true,
    "salaries": [
      { "id": "i1", "name": "Cyderes salary",
        "components": [
          { "id": "c1", "name": "Basic", "kind": "fixed", "monthly": 50000, "hike": true },
          { "id": "c2", "name": "Night shift allowance", "kind": "variable", "monthly": 4000, "hike": true } ],
        "bonus": { "enabled": true, "name": "Performance bonus", "mode": "percent", "value": 10, "capPct": 10, "hike": true },
        "deductions": [
          { "id": "d1", "name": "PF", "monthly": 6000, "hike": true },
          { "id": "d2", "name": "Professional tax", "monthly": 200, "hike": false } ] } ],
    "others": [ { "id": "o1", "name": "YouTube", "expectedMonthly": 10000, "growthPct": 0, "entries": [ { "month": "2026-10", "amount": 12340 } ] } ]
  },
  "netWorthSnapshots": [
    { "month": "2026-10", "date": "2026-10-31", "total": 183404, "invested": 150000, "usdInr": 87.2, "source": "auto",
      "byClass": { "IN_STOCK": 29500, "IN_MF": 5800, "US_STOCK": 37670, "FD": 110434, "EPF": 0 } }
  ],
  "netWorthGoal": { "target": 10000000, "label": "First crore" },
  "activityLog": [ { "ts": "2026-08-26T10:00:00.000Z", "level": "info", "message": "Added Indian Stocks holding: RELIANCE" } ],
  "settings": { "baseCurrency": "INR", "apiKeys": { "alphaVantage": "" }, "corsProxy": "https://corsproxy.io/?url=", "fxOverride": null }
}
```

IDs can be any unique string when hand-editing (e.g. `"s1"`, `"mf-axis"`). Dates are always `YYYY-MM-DD`. Money is INR for `IN_STOCK`/`IN_MF`/`FD`/`EPF`; `US_STOCK` transaction prices and dividends are USD. `FD` tenure uses `tenureUnit` (`"months"` or `"days"`) + `tenureValue` (the older `tenureMonths`-only field is still read for backward compatibility). Stock `txns` support `type: "BONUS"` for free bonus-issue shares (price 0, dilutes average cost correctly without changing invested amount) and an optional 1–2 letter `owner` tag per transaction (e.g. to track which family member's broker account a lot sits in).

## Deploying to GitHub Pages

1. Upload the whole folder to your repo, keeping `js/`, `css/`, `icons/`, `data/` as siblings of `index.html`.
2. Repo Settings → Pages → set source to the branch/folder you pushed.
3. Visit the published URL. Any device that loads it reads the same `data/data.json`.
4. Optional: "Add to Home Screen" (Android Chrome / iOS Safari) installs it like an app.

## Live price setup

Open **Settings** (top bar) on any page:

| Source | Setup | Notes |
|---|---|---|
| Indian Stocks | optional: a Google Sheet price feed (below) | Tried in this order: **your Google Sheet** (one request for every stock, no proxy), then Yahoo Finance as NSE and BSE through the free proxies or your own, then NSE's official quote. Free public proxies are often blocked or rate-limited — see below. |
| Mutual Funds | none | Tries the Charlie API (api.charliealpha.in) first — one call returns the latest NAV, the previous NAV (which powers an exact Today's Change) and the fund's expense ratio (TER, shown under the fund name); then mfapi.in; then AMFI's daily NAV file. Matched by AMFI scheme code. It allows direct browser access, so funds need no proxy. |
| US Stocks | optional: the same Google Sheet; an Alpha Vantage key (free, optional) | Order: **your Google Sheet**, then Alpha Vantage (free tier ≈ 25 requests/day), then Yahoo Finance when Alpha Vantage is out of quota or no key is set. |
| USD → INR | none | frankfurter.app (ECB rates) with a fallback; pin a manual rate in Settings if you prefer. |

**Refresh prices** (top bar) pulls fresh prices + FX and shows live progress ("Refreshing prices… 4 of 12"). Indian stocks, mutual funds and US stocks refresh in parallel, a few symbols at a time, and every request has an 8-second timeout — one slow or dead source can't hold up the rest. Prices are cached 15 minutes locally. If a symbol won't resolve, use the **Price** button on its row for a manual value — used until the next successful live fetch.

**If refreshes fail or crawl:** open **Settings → Test price sources**. It checks, right now and from your own browser, whether Yahoo Finance and mfapi.in can be reached directly or through each proxy, and shows ✓ or ✗ with the reason (for example "HTTP 403" = that proxy is blocking you). The **Activity log** also records the main cause of every failed refresh. Free public CORS proxies are the weak link — they get rate-limited or start blocking sites without warning — so if the test shows ✗ everywhere, or refreshes only work for the first few symbols, run your own proxy (next section).


## Price feed from a Google Sheet (no proxy needed)

If the free proxies keep failing, the most dependable way to get stock prices is a small Google Sheet of your own. Google's `GOOGLEFINANCE` function fills in the prices, you publish the sheet as a CSV link, and the tracker reads **all** your stocks with a single request — no proxy, no rate limits. It also collects each stock's previous close (for Today's Change), P/E ratio and 52-week high and low.

**Setup (about 5 minutes, once):**

1. In the tracker open **Settings** and click **Copy sheet contents**. It copies a table of the ticker symbols you hold **and** watch — Indian and US together — plus the `GOOGLEFINANCE` formulas. It contains **only symbols** — never your quantities, prices or amounts. (If your clipboard is blocked, select the text in the box that appears and copy it.)
2. Go to sheets.google.com and create a blank spreadsheet. Click cell **A1** and paste. After a few seconds the `price`, `prev_close`, `pe`, `low52`, `high52` and `tradetime` columns fill in.
   - A **blank** cell means Google doesn't recognise that ticker (common for very recent listings). Don't edit the `ticker` column in the sheet — the next time you paste fresh contents it would be overwritten. Instead use **Settings → Google ticker overrides** and add a line such as `NSDL=BOM:544467` (a BSE-listed stock uses `BOM:` followed by its BSE scrip code, which you can find on bseindia.com — double-check it there). Then **Copy sheet contents**, paste over A1 again, and the fix stays in place from then on. Leave the `key` column (A) exactly as it is — the tracker matches on it.
3. In the sheet choose **File → Share → Publish to web**. Under *Link*, pick this sheet's tab and **Comma-separated values (.csv)**, click **Publish**, and copy the link.
4. Back in the tracker's **Settings**, paste it into **Google Sheet price feed** and **Save**. (If you paste the page link instead of the CSV link, the tracker converts it for you.) Click **Test price sources** — the first line should say ✓ *"N of N tickers have prices"*.
5. Click **Refresh prices**.

**Good to know:**

- **US stocks and ETFs** are in the same sheet, as `US:` rows with the plain ticker (e.g. `NVDA`). If one comes out blank — ETFs sometimes do — put its exchange in front using **Google ticker overrides**, e.g. `US:VOO=NYSEARCA:VOO` (or `NASDAQ:` / `NYSE:`).
- **Adding stocks later** (holdings or watchlist): use **Copy sheet contents** again and paste over A1 of the same sheet. The published link doesn't change.
- **Privacy:** a published sheet can be read by anyone who has the link. It holds only ticker symbols and public market prices, but don't put anything personal in it. To stop sharing: *File → Share → Publish to web → Stop publishing*.
- **Freshness:** `GOOGLEFINANCE` prices can be delayed (often up to about 20 minutes) and Google recalculates the sheet itself. If prices look stale, open the sheet once so it refreshes; the `tradetime` column shows when each stock last traded.
- **Locale:** if the formulas show errors, your sheet's locale may use semicolons — set *File → Settings → Locale* to India or United States.
- **Fallbacks:** a stock missing from the sheet (or blank in it) is looked up through the other routes, and if that also fails the Activity log says *"not in your price sheet"* or *"blank in your price sheet"* so you know what to fix. Mutual funds don't use the sheet — they come from the Charlie API.
- **Honest limits:** I haven't been able to test this against a real Google Sheet. **Test price sources** shows right away whether your browser can read the published link; if it reports a CORS problem, tell me — your own proxy already allows `docs.google.com` as a fallback.

## Run your own proxy (recommended if refreshes fail)

Browsers aren't allowed to call Yahoo Finance directly, so the tracker normally goes through free public proxies. Those are shared by thousands of people and often rate-limit or block, which shows up as "all routes are paused" or only the first few symbols refreshing. A proxy that only *you* use avoids that. `proxy/cloudflare-worker.js` is a ~80-line one for Cloudflare Workers; the free plan (100,000 requests/day) is far more than you need.

What it does: fetches Yahoo / AMFI / mfapi.in on the server side with a normal browser identity (Yahoo throttles anonymous clients), adds the CORS header so your tracker may read the reply, and caches replies for 2 minutes. It only forwards those few price sites, GET requests only, so it can't be used as a general open proxy.

**Setup (about 5 minutes; Cloudflare's menu names change now and then, but the steps are the same):**

1. Create a free account at cloudflare.com (no card needed for Workers).
2. Dashboard → **Workers & Pages** → **Create** → **Create Worker**. Name it something like `finance-proxy` and click **Deploy** (the placeholder code is fine for now).
3. Click **Edit code**, delete everything in the editor, paste the whole contents of `proxy/cloudflare-worker.js`, and click **Deploy**.
4. Copy the Worker's address — it looks like `https://finance-proxy.YOURNAME.workers.dev` — and open it in a new browser tab. You should see **"Finance Tracker proxy is running ✓"**. If you do, the Worker is deployed correctly.
5. In the tracker open **Settings**, set **CORS proxy base URL** to that address followed by `/?url=` — for example `https://finance-proxy.YOURNAME.workers.dev/?url=` — and click **Save**. (If you forget the `/?url=` part, the tracker adds it for you.)
6. Click **Test price sources**. The first line, **"Your proxy — is it running?"**, should show ✓ *running*, and **"Yahoo Finance — via your proxy"** should show ✓ with a RELIANCE price. Then **Refresh prices**.
7. Use **Save to file** and commit the new `data.json`, so the proxy setting is remembered on your other devices.

Your proxy is tried before all the public ones, and a refresh only falls back to them if it fails.

**What the lines in Test price sources mean:**

- **HTTP 401 / HTTP 403** — that public proxy now demands a login, or is blocking websites. Ignore it once your own proxy works.
- **reachable, but it does not let web pages read its replies (CORS)** — the site is up, but browsers aren't allowed to read it directly. Normal for Yahoo and the reason a proxy is needed.
- **cannot be reached from this network** — nothing answers at that address from your connection: a firewall or web filter (common on work networks), or an ad-blocker/privacy extension, is blocking it. If this is the line for *your own proxy* (`workers.dev`), try a different network or temporarily disable the extension, and tell me.
- **timed out** — no answer within 8 seconds.
- **not the Finance Tracker proxy — check the address** — the address you entered answers, but it isn't the Worker from this project.

Optional hardening: in the Worker's **Settings → Variables**, add `ALLOWED_ORIGIN` = `https://YOURNAME.github.io` so only your own site can read its replies.

Honest limits: the Worker's logic is covered by automated tests that simulate Cloudflare, but it hasn't been run on a real Cloudflare account by me, and Yahoo can still choose to throttle any source. If **Test price sources** shows ✗ for your proxy, the reason is printed on that line — send it to me.

## Net Worth

The **Net Worth** page records what you are worth month by month, so you can watch it grow over months and years.

- **What "net worth" means here:** the total of the asset classes you track in this app — Indian stocks, mutual funds, US stocks, fixed deposits and EPF. It is the same figure as the Dashboard's *Current Value*. It does not include loans, property or cash you don't track here.
- **Monthly snapshots — how they are taken.** A static website can't run on a schedule, so snapshots happen when you use the app. The *current* month's snapshot is created the first time you open any page that month, and refreshed at most once a day (and right after a successful **Refresh prices**). When a new month begins, the previous month's snapshot is simply left as it was last updated — that is its month-end value. For the most accurate month-end figure, open the app near the end of the month and refresh prices first. Each snapshot shows the date it was last updated ("As of").
- **Add, correct or delete months** (for example to backfill history you already know): use **Take a snapshot, or add / correct a month**, or tick rows in the table and use **Edit** / **Delete**. A month you enter or edit by hand is marked *manual* and is never overwritten by the automatic snapshots. **Take snapshot now** replaces the current month from today's values.
- **Saved in your data file.** Snapshots and the milestone live in `data.json` (`netWorthSnapshots`, `netWorthGoal`). After an automatic snapshot the header shows the file as *unsaved* — use **Save to file** and commit, like any other change.
- **Milestone.** Type a target such as `50L`, `1cr`, `2.5 crore` or `10000000` (or pick a preset) and give it a name; the bar fills as your live net worth grows, with the amount still to go. Once you have a few snapshots it also shows a rough estimate of the time remaining, based on your recent average monthly growth — that growth includes money you added as well as market moves, so treat it as an estimate only.
- **Dividend growth.** Dividends per calendar year (Indian + US, from the Dividends page), with year-on-year change, average yearly growth, and a running total. US dividends are counted after tax withheld and converted at *today's* USD/INR rate, not the rate on the payment date.

## Income

The **Income** page shows what you earn — per month and per year — and how it can grow over the years, with and without yearly hikes. Every figure is a monthly amount you type in.

- **Salary.** Split it into **fixed pay** (the same every month — Basic, HRA, Special Allowance by default) and **variable pay** (changes month to month — Night shift allowance by default). Add, rename or remove components as you like.
- **Performance bonus — a kind of variable pay, paid once a year.** Enter it as a **% of your fixed salary** or as a **₹ amount a year**. It is **capped at a percentage of your fixed salary** (set to 10%, as for Cyderes; change it, or set 0 for no cap). "Fixed salary" means all your fixed components × 12, so the cap rises when your fixed pay does. If you enter more than the cap, the page shows the capped amount and says so (for example: entered ₹1,80,000, capped at 10% of ₹12,00,000 → ₹1,20,000).
- **Deductions** — PF, professional tax and TDS by default; add your own (NPS, insurance …). They give your **take-home** per month and per year. Tax on the bonus is not estimated.
- **Other income** — YouTube, freelancing, rent. Enter a typical month and, better, **log what you actually earned each month**: the amount the app counts is then the **average of your last 6 logged months**. You can also give it an expected growth % per year.
- **The "hike" ticks.** Each component, deduction and fixed-amount bonus has a tick for *grows with the yearly hike*. Untick something that doesn't get hiked — for example a flat night-shift allowance or professional tax.
- **The projection.** Enter an **average hike % per year** and how many years to look ahead (5–30). You get a chart and a table of income per month and per year **with hikes** and **without hikes** (today's amounts held flat), the extra the hikes add each year, take-home, what you will have earned so far, and how long your income takes to double. Assumptions: year 0 is today's amounts; each later year is one more hike, landing at the start of the year (a simplification); the bonus follows your fixed pay and its cap; ticked deductions grow with pay; other income grows by its own expected rate.
- **Please note — your income is saved in `data/data.json`, like everything else.** If your GitHub repository (and so its Pages site) is public, anyone who knows the address of that file can read it. Consider a private repository (GitHub Pages on private repositories needs a paid plan), putting the site behind a login such as Cloudflare Access, or simply not committing the file after entering your pay — it also stays in your browser's cache, so you can use the page without saving it to the repository.

## Watchlist

The **Watchlist** page is for stocks you follow but don't hold — Indian and US in one list. It works like the Indian Stocks and US Stocks pages: sortable columns, collapsible sections, tick rows to **Edit** or **Delete** from the table header, and **Import CSV/Excel** (columns `Symbol`, `Name`, `Market` — `IN` for an NSE stock, `US` for a US stock or ETF; Market defaults to `IN`).

| Column | What it shows |
|---|---|
| Stock | The name you gave, with the symbol and an `IN` / `US` badge underneath |
| Price | Latest price in ₹ (India) or $ (US), with the freshness dot |
| P/E | Trailing price-to-earnings ratio — a dash for loss-making stocks and most ETFs |
| Today | Change versus the previous close, in % |
| 52-week low | The low, with small text underneath: how far it is from the current price (the low is **below** it, so it reads like `−16.5%`) |
| 52-week high | The high, with small text underneath: how far it is from the current price (usually **above** it, like `+20.5%`; if the price has run past the recorded high it reads negative) |

- **Where the numbers come from:** your **Google Sheet price feed** (see above) — one request covers your holdings *and* your watchlist, Indian and US. P/E and the 52-week range only come from the sheet. If a stock has no price yet, the page tells you why.
- **Adding a stock:** add it on the page, then use **Copy sheet contents** (the button in the page's notice, or in Settings) and paste over cell A1 of your Google Sheet so the new symbol gets a row; the published link stays the same. Then **Refresh prices**.
- **It does not affect your net worth** — only holdings count there.

## Selecting rows and bulk actions

On Indian Stocks, US Stocks, Mutual Funds, and every Dividends table, tick the checkbox on a row (or the box in the header to select all). The buttons in the table's top-right corner act on what you've ticked:

- **Edit** — exactly one row (greyed out otherwise). Opens that holding's transactions, or that dividend's edit dialog.
- **Price** — exactly one row; sets a manual price (stocks and funds only).
- **Tags** — one or many; adds a tag to every ticked holding (Indian Stocks only).
- **Delete** — one or many; asks for confirmation first.

Fixed Deposits and EPF keep their own per-row buttons.

## Tags & account ownership (Indian Stocks)

- **Tags**: mark a holding as an IPO allotment, or add any free-text custom tag — shown as small badges, sortable as their own column.
- **Owner chips**: a tiny 1–2 letter circle on each individual transaction (e.g. `AR`, `AS`, `RN`) — useful when the same stock is held across multiple family members' broker accounts, so you can see at a glance which lot belongs to whom. Editable per-transaction in the UI, or bulk-set via an optional `Owner` column in the CSV/Excel importer.

## Dividends

- Indian dividends are split across **3 user-nameable accounts** (rename them to whatever you like — the app never hardcodes "mine/spouse's/parent's", etc.) — each with its own history table and running total.
- US dividends are kept in a **fully separate section** — own form, own import, own table — never merged into the Indian rows.
- US entries track **Dividend Received** (gross) and **Tax Withheld** separately; **Total Dividend** auto-calculates as Received minus Tax (still editable), matching how US brokers commonly withhold ~25% for NRIs under the US–India tax treaty.
- The Indian importer accepts a **multi-sheet Excel file** (up to 3 sheets, one per account, in order) with columns matching **Zerodha Console's dividend report export exactly** (`Symbol`, `Ex-date`, `Qty`, `Dividend per share`, `Total dividend`) — download your Zerodha report and import it with no editing. A missing or empty sheet is skipped silently, no error.

## How the numbers are calculated

- **Stocks / mutual funds**: every logged BUY / SELL / BONUS builds a cash-flow series; XIRR is solved on that plus current value. **Average cost** is the *average-cost method*, like a broker's average price: buys are weighted together, bonus shares join at zero cost (diluting the average), and **selling shares never changes the average of what you still hold** — a later buy re-weights only the shares still held, and a holding sold down to nothing starts fresh. Fees are never part of it (they are itemised separately in the purchase-lot tooltip). Nothing is rounded: the average is shown with every digit, the first two decimals normally and any further digits in small type (hover for the exact figure). **Invested** and **Gain/Loss** are cash-flow based — money in minus money out, fees included — so for a holding you have partly sold, Invested is not quantity × average cost, and the gain includes what you already made on the shares you sold.
- **Today's Change** (Indian Stocks, US Stocks, Mutual Funds): live price vs the previous close saved at your last price refresh, times quantity held. Shown as a dash for manually priced holdings, never-refreshed or stale (>4 days) prices, and fully sold holdings. For funds the previous NAV is the one stored before the NAV date last changed.
- **Fixed Deposits**: compound interest (`principal × (1 + rate/n)^(n×years)`, `n` = compounding frequency) up to the earlier of today or maturity, then flat at the maturity value. Tenure can be months or days.
- **Portfolio XIRR** (dashboard): pools every cash flow across every holding and asset class into one series and solves once.
- **Diversification metrics** (dashboard): largest single holding as % of portfolio, and an asset-class concentration score (sum of squared class weights ×100 — lower means more evenly spread).
- **Dividends → INR**: USD dividends are converted using the *current* USD/INR rate, not the historical rate on the actual payment date (noted on the Dividends page itself).

## File structure

```
index.html, networth.html, income.html, stocks-ind.html, stocks-us.html,
mutual-funds.html, fixed-deposits.html, epf.html, dividends.html,
watchlist.html                                       the ten pages
data/data.json                                       source of truth (hand-editable)
css/theme.css                                         design system — light/dark tokens, sidebar, cards, tables
js/icons.js                                           inline SVG line-icon set
js/theme.js                                           theme state + toggle widget
js/store.js                                          file-based data model + localStorage cache + activity log
js/finance.js                                         XIRR / FD / EPF (+EPS, projection) / BONUS-share math
js/market.js                                          live price fetching + caching (NSE→BSE→official, AMFI, Alpha Vantage)
js/valuation.js                                        combines store + prices into current values
js/charts.js                                          SVG donut/bar/line charts, theme-aware palette, hover tooltips
js/importer.js                                        CSV/Excel import (SheetJS via CDN), incl. multi-sheet support
js/app.js                                             shared sidebar/header, version stamping, save/reload-from-file, settings
js/snapshots.js                                       month-end net worth snapshots (runs on every page)
js/dashboard.js, js/networth.js, js/income.js, js/stocklike.js, js/mutualfunds.js,
js/fixeddeposits.js, js/epf.js, js/dividends.js, js/watchlist.js   per-page logic
proxy/cloudflare-worker.js                            optional self-hosted price proxy (see "Run your own proxy")
manifest.json, sw.js                                  PWA support
robots.txt                                            blocks search-engine indexing
CHANGELOG.md                                          full version history
```

Not investment advice — this is a personal tracking tool.
