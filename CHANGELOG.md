# Changelog

All notable changes to Finance Tracker are logged here — newest at the top.
Each entry is tagged with a version number (`vMAJOR.MINOR.PATCH`): a new
feature bumps MINOR, a fix/tweak bumps PATCH. The current version also
appears in the footer of every page — if what you see live doesn't match
the latest entry here, the site hasn't been redeployed with the newest
build yet.

> **A note on the historical entries below:** they were compiled retroactively
> on 2026-08-24 from our conversation history. Exact clock-times for each past
> session weren't preserved anywhere I could pull them from, so the entries
> below are grouped by update batch (in the order they happened) rather than
> stamped with a fabricated time of day. Version numbers were assigned
> retroactively too, in the order the batches happened. **From this entry
> onward, every change gets a real date/time and the next version number.**

---

## v1.16.0 — 2026-12-15 17:54 UTC — Income page
- **Added**: an **Income** page (new nav item, also in the phone nav) showing what you earn per month and per year, and how it grows over the years with and without yearly hikes.
- **Added — salary**: split into **fixed pay** and **variable pay** with the components you named — Basic, HRA, Special Allowance (fixed) and Night shift allowance (variable) — each a monthly amount; add, rename or remove any. A running summary shows fixed pay, variable pay, the bonus as a monthly average, income and take-home per month and per year.
- **Added — performance bonus** as its own kind of variable pay, paid once a year: entered as a % of fixed salary or as a ₹ amount, and **capped at a % of fixed salary (10% by default, as for Cyderes)**. "Fixed salary" is the fixed components × 12, so the cap follows your fixed pay. Over the cap, the page says so ("entered ₹1,80,000, capped at 10% of ₹12,00,000 → ₹1,20,000") and counts only the capped amount. A cap of 0 means no cap.
- **Added — deductions**: PF, Professional tax and TDS by default, monthly, plus your own; they give take-home per month and per year (tax on the bonus is not estimated).
- **Added — other income** (YouTube and so on): a typical month, plus a log of the months you actually earned. The amount counted is the **average of your last 6 logged months**, or your typical amount until you log any; a month you log again replaces the earlier entry; future months are refused. Each source can have its own expected growth % per year.
- **Added — projection**: enter an **average hike % per year** and 5–30 years. A chart (hover a year for details) and a table show income per month and per year **with hikes**, per year **without hikes** (today's amounts flat), the extra from hikes, take-home, the running total earned, and the doubling time. A "hike" tick on each component, deduction and amount-bonus lets you keep something flat (e.g. a fixed night-shift rate or professional tax); other income can be left out of the projection. The projection assumes each hike lands at the start of its year — a simplification.
- **Added**: five summary boxes (income and take-home per month and per year, and the fixed share of income) and a multi-line chart used for the projection.
- **Changed**: the data file gains an `income` section; a data file from before this version loads fine. Editing a number saves quietly; only adding or deleting a salary or income source is written to the Activity log.
- **Please note**: income details are saved in `data/data.json` like everything else, so if your repository is public the file is readable — the README explains the options.
- **Verified**: 38 calculation checks in Node against figures worked out by hand (your salary structure: fixed ₹1,00,000, night shift ₹4,000, bonus at and over the 10% cap in both percent and amount modes, no cap, bonus off, no fixed pay, a 10% hike with and without the "hike" ticks, negative and non-numeric input, other-income averaging, the projection over three years with growth, the 40-year limit, doubling time, an older data file loading); 54 browser checks building the salary through the page like a user (the default components, the live totals, the cap message, switching modes, adding and removing components and deductions, reload, the exported file, the projection rows and chart tooltip, hike and horizon changes, YouTube months and their average, deletes, no sideways scrolling at 1280 / 1920 / phone, every page loading); the Watchlist (23 + 47), ticker-override (13 + 10) and average-cost (17 + 18) suites re-run against this build. Page errors: none.
- **Not verified**: against your real pay slip. Tax is not modelled beyond the TDS you enter, and a mid-year appraisal date is not modelled. The earlier suites for the Charlie fund feed, the price sheet and Net Worth were lost in a sandbox reset and were not re-run.

---

## v1.15.2 — 2026-12-03 13:59 UTC — Average cost: exact, and correct after selling
- **Reported**: tiny rounding ups and downs in the average cost of stocks.
- **Cause 1 — display (almost certainly what you saw)**: Avg Cost on Indian and US Stocks, and Avg NAV on Mutual Funds, were shown rounded to 2 decimals, so a true average of ₹2,468.1275 read ₹2,468.13 and quantity × the displayed average never quite matched what you invested. Nothing was rounded when you entered or imported a price — only the display. **Fixed**: the average is now shown with every digit — the first two decimals as before, any further digits in small, faint type (hover for the exact figure). If the table is tight, those extra digits drop onto a second line under the number (the row already has two lines, so rows don't get taller).
- **Cause 2 — a calculation bug**: when part of a holding was sold, the average was worked out by subtracting the *sale proceeds* from the cost, so a sale moved the average. Buy 10 at ₹100 and sell 4 at ₹150, and it showed ₹66.67 instead of ₹100. **Fixed**: the average now uses the average-cost method, like a broker's average price — a sale removes shares at the current average and never changes it; a later buy re-weights only what is still held; a holding sold to nothing starts fresh; transactions are processed by date (buys before sells on the same day) so the order you typed them doesn't matter; bonus shares still dilute it (10 at ₹72 + 5 bonus = ₹48).
- **Cause 3 — floating-point crumbs**: computers store 0.1 + 0.2 as 0.30000000000000004. For fractional shares this left a phantom 0.00000000000000006 shares after selling everything, and the average cost then divided by that crumb and came out as −54,043,195,528,445,950. Quantities and averages are now cleaned to 14 significant digits (far more than any real price has, so no real digit is lost), and a fully sold holding is exactly 0 shares with an average of 0. Averages like 0.15 are exactly 0.15, not 0.15000000000000002.
- **Not changed, on purpose**: **Invested**, **Gain/Loss** and **XIRR** are still based on cash flows (money in minus money out, fees included). So for a holding you have *partly sold*, Invested is not quantity × average cost, and the gain includes what you already made on the shares you sold. Holdings with no sales are unaffected. If you would rather see unrealised gain only (measured against the average cost of what you still hold), that is a separate change — say so.
- **What you may notice**: any holding with a partial sale will now show a different (correct) average cost than before.
- **Verified**: 17 checks in Node, including 3,000 random transaction histories (fractional quantities, bonus issues, partial sells) compared with an exact-arithmetic reference — they agree to 13+ significant digits, the difference being only the deliberate 14-digit cleaning — plus a separate cross-check against Python's exact fractions; and 18 browser checks on the real pages (the four-decimal average, a repeating decimal, a partial sale, bonus shares, fractional US shares including a fully sold holding, a mutual fund, sorting, the tables fitting at 1280 px, other pages loading). The Watchlist and ticker-override suites were re-run against this build.
- **Not verified**: against your own holdings. The suites for the Charlie fund feed, the price sheet and Net Worth were lost in an earlier sandbox reset and were not re-run.

---

## v1.15.1 — 2026-11-27 23:13 UTC — Google ticker overrides
- **Reported**: a refresh named one stock the price sheet couldn't price — "NSDL: blank in your price sheet" — while the other stocks updated. The cause: Google Finance doesn't know the ticker the app derived (`NSE:NSDL`) for this recent listing.
- **Gap found in my own design**: the fix for a blank stock is to give Google a ticker it does know (for NSDL, `BOM:544467` — its BSE scrip code per BSE's listing circular), but the README told you to paste fresh sheet contents over A1 whenever you add stocks, which would silently overwrite any edit made in the sheet.
- **Added**: **Settings → Google ticker overrides** — one per line, `SYMBOL=GOOGLE TICKER` (e.g. `NSDL=BOM:544467`, `US:VOO=NYSEARCA:VOO`). A bare symbol applies to both markets, an `IN:` / `US:` prefix to one; a prefixed line beats a bare one. **Copy sheet contents** uses them, so the fix survives every re-copy and travels in `data.json` (`settings.sheetTickers`). Lines not in that form are ignored on save, with a message saying so. The `key` column is unchanged, so the app still matches the row.
- **Changed**: the "blank in your price sheet" message now says where to fix it ("Settings → Google ticker overrides"), and the README's setup steps recommend overrides instead of editing column B.
- **Verified**: 13 Node checks (the parser's edge cases, round-tripping, bare vs prefixed vs both-markets precedence, key and formula rows unchanged, no amounts in the contents, an older data file loading), 10 browser checks (save with an invalid line, reopening, Copy sheet contents, surviving a reload **and** an added stock, the blank-stock message, clearing), plus the Watchlist suites (23 Node, 47 browser) re-run against this build.
- **Not verified**: that Google Finance actually serves a price for `BOM:544467` — try `=GOOGLEFINANCE("BOM:544467")` in a Google Sheet cell first. The suites for the Charlie fund feed, the price sheet and Net Worth were lost in an earlier sandbox reset and were not re-run.

---

## v1.15.0 — 2026-11-26 23:03 UTC — Watchlist
- **Added**: a **Watchlist** page (new nav item, also in the phone nav) for stocks you follow but don't hold — **Indian and US in one combined list**. You add each stock's symbol and name and pick its market (India NSE, or US stock / ETF), just like on the Indian and US Stocks pages.
- **Added**: separate columns for **Price**, **P/E ratio**, **Today's change in %**, **52-week low** and **52-week high**; each 52-week figure has, in small text underneath, how far it is from the current price (the low reads below it, e.g. −16.5%; the high above it, e.g. +20.5%; a price that has run past the recorded high shows the high as a small negative). Prices are shown in ₹ for Indian stocks and $ for US ones. Four summary boxes: how many you watch (Indian · US), how many are up today, how many are down, and the biggest mover.
- **Added**: the same building blocks as the other stock pages — sortable columns (including by distance from the 52-week low or high), collapsible sections, tick rows then Edit / Delete in the table header, and Import CSV/Excel (`Symbol`, `Name`, `Market`). The same symbol is allowed once per market. Renaming keeps the stock's price; changing its symbol or market clears it until it is refreshed.
- **Changed**: **Refresh prices** also refreshes the watchlist, and its progress count includes it. Watchlist stocks are looked up exactly like holdings — your price sheet first, so one request still covers holdings + watchlist, Indian + US.
- **Changed**: **Copy sheet contents** (Settings, and a button on the Watchlist's notice) now lists your holdings **and** your watchlist, Indian and US together, each ticker once — still only symbols, never amounts. US stocks and ETFs are `US:` rows in the same sheet; the README explains adding an exchange prefix (`NASDAQ:`, `NYSE:`, `NYSEARCA:`) when Google doesn't recognise a plain ticker.
- **Added**: a short notice on the page — it explains that P/E and the 52-week range come from the price sheet when none is set up, or says how many stocks have no price yet and offers Copy sheet contents. When only a fallback route answers (which carries no P/E), the last known P/E and 52-week range are kept rather than blanked, while an explicit "no value" from your sheet (a loss-making stock, an ETF) is respected. Yahoo's reply now also supplies the 52-week range when it includes one.
- **Changed**: the watchlist is saved in `data.json` (`watchlist`); a data file from before this version loads fine. It never affects net worth, which counts holdings only.
- **Verified**: 23 Node checks (storage, the 52-week and today's-% maths, sheet-first quotes for both markets from one request, fallbacks keeping the last P/E and range, a missing stock reported by name, plus the work-distribution race and per-section safety net re-tested with the request pause on) and 47 browser checks on the real page (columns, every displayed value including the ₹/$ formats and the −2.1% edge case, sorting, add / edit / duplicate / delete / import, both notices, Copy sheet contents listing holdings + watchlist with none of your quantities or prices, failures, no sideways scrolling at 1280 / 1920 / phone, and every page loading). Page errors: none.
- **Not verified**: anything against real Google Sheets or the live services — in particular whether `GOOGLEFINANCE` supplies a P/E for every NSE ticker (it may be blank for some; the column then shows a dash). The earlier suites for the Charlie fund feed (26 checks), the price sheet (38 + 30 checks) and Net Worth were lost in a sandbox reset and were not re-run; they cover code this release leaves unchanged apart from the refresh routine and the shared "Copy sheet contents" function, both of which the new suites exercise.

---

## v1.14.0 — 2026-11-23 07:30 UTC — Google Sheet price feed
- **Reported**: with the free public proxies failing, a refresh of ~40 Indian and US stocks failed entirely ("allorigins: timed out ×4, codetabs: timed out ×4, …").
- **Added**: an optional **price feed from a Google Sheet you publish as CSV**. **Settings → Copy sheet contents** writes the table to paste into cell A1 of a new Google Sheet: one row per ticker you track, with `GOOGLEFINANCE` formulas for the price, previous close, P/E, 52-week low and high, and trade time. Publish the sheet as CSV, paste the link into the new **Google Sheet price feed** setting, and a refresh reads every stock from that one link — no proxy and no rate limits.
- **Changed**: Indian and US stocks look in the sheet **first**, then fall back to the old routes (Yahoo through proxies, Alpha Vantage). A stock that isn't in the sheet, or has a blank price there, still falls back. Today's Change uses the sheet's previous close. The link is saved in `data.json` (`settings.priceSheetUrl`) like the other settings.
- **Privacy**: the sheet contents contain only ticker symbols and formulas — never quantities, prices or fees (tested directly against the copied text).
- **Added**: forgiving links — the "publish to web" page link is converted to the CSV link automatically, and anything that isn't a Google Sheets address is refused with a clear message.
- **Added**: **Test price sources** has a "Your price sheet" row (first, when set): ✓ with how many tickers have prices, or the reason — a web page instead of CSV (with the publishing steps), missing columns, no prices calculated yet, blocked by the browser (CORS), or unreachable. The verdict counts a working sheet as a working route.
- **Fixed (found while testing)**: when the sheet was the real problem, the "Main cause" line was outvoted by the dead-proxy failures it triggered as a side effect, so it never named the sheet — a sheet problem now always leads. And a stock missing from the sheet, with the other routes also down, said only "all routes are paused" — it now says "not in your price sheet" (or "blank in your price sheet — check its Google ticker").
- **Changed**: the self-hosted proxy's allowed-sites list now includes `docs.google.com`, as a fallback if a browser ever can't read the published sheet directly.
- **Prepared, not shown yet**: the sheet already includes P/E and 52-week high/low columns and the app reads them, ready for the planned Watchlist page.
- **Verified**: 38 Node checks (CSV reader, link fixing, the pasted contents incl. each row pointing at its own formula row, sheet-first lookups with 40 stocks refreshed from one request, every fallback, the diagnostic, both regressions above) and 30 browser checks on the real pages with every other price source blocked (Settings flow, the pasted text containing none of the holdings' amounts, a refresh of 6 Indian + 2 US stocks and a fund in well under 4 seconds with no request to Yahoo or any proxy, a wrong link, a missing symbol, and every page loading). The fund (26), refresh-race (9), refresh-flow (2), fund-page (22) and Worker (2) suites were re-run too.
- **Not verified**: anything against a real Google Sheet or the live price services — in particular whether browsers may read a published sheet directly (the new test row tells you immediately), and how often Google recalculates `GOOGLEFINANCE` in a sheet nobody has open. The detailed Net Worth suites were lost in an earlier sandbox reset and not re-run; a load test of that page passes.

---

## v1.13.2 — 2026-11-18 23:22 UTC — Fix: "Refresh failed: Cannot read properties of undefined (reading 'symbol')"
- **Reported**: clicking Refresh prices ended with "Refresh failed: Cannot read properties of undefined (reading 'symbol')".
- **Cause (a bug I introduced in v1.12.2)**: the short pause I added between Indian-stock requests had a race in how work is handed out. When two workers both saw one stock left, one took it and the other took nothing — and then crashed reading `.symbol` of nothing. It happens with 3 or more Indian holdings. Because the crash came after the prices were saved, most prices usually did update; what was lost was the end of the refresh — the "Updated N prices" message, the refreshed header chips, and the month's net worth snapshot refresh — and the pop-up wrongly said the whole refresh failed.
- **Why it wasn't caught**: every test I had turned that pause off, so the code path real users run was never exercised.
- **Fixed**: work is now claimed in the same step as checking that some is left, so a worker that wakes up and finds nothing simply stops.
- **Added (safety net)**: an unexpected error inside one asset class (Indian stocks, mutual funds, or US stocks) no longer aborts the whole refresh. The other two finish normally, the problem is counted as failed, and it is written to the Activity log ("Indian stocks refresh stopped unexpectedly: …").
- **Changed (tests)**: every refresh test now runs with the request pause switched on, as it is for real users.
- **Verified**: 9 checks of the work distribution and the safety net (the reproduction failed for 3+ stocks on the old code and passes on the new — every count from 0 to 41 items with 2 or 3 workers, and `refreshAll` with 1, 2, 3, 5 and 8 stocks), the 26 fund/price checks re-run with the pause on, 22 browser checks, and a real-browser refresh of 4 Indian stocks plus a fund: the previous build shows the exact error above, this build finishes with "Updated 5 price(s)". Page errors: none.
- **Not verified**: anything against the live price services.

---

## v1.13.1 — 2026-11-16 00:48 UTC — Mutual fund prices from the Charlie API
- **Reported**: Test price sources showed mfapi.in could not be read from the browser (CORS), so mutual fund prices were failing. A test of `api.charliealpha.in` from the browser console showed it allows direct browser access and returns the latest NAV, the previous NAV, and the fund's expense ratio in one reply.
- **Changed**: fund NAVs now come from the **Charlie API first**, then mfapi.in, then AMFI's file. A reply with no usable NAV (missing, zero, "N.A.") is ignored and the next source is tried rather than storing a bad price; if every source fails you get one message naming all three and why each failed. Funds now refresh **without any proxy**.
- **Changed**: Today's Change for funds is now exact — it uses the previous NAV that the API returns (for your Mirae fund: 100 units × (180.523 − 178.877) = ₹164.60, shown as +₹165 like every other whole-rupee figure, +0.92%).
- **Added**: the fund's **expense ratio (TER)** is shown under its name on the Mutual Funds page (e.g. "Code 118834 · Folio 7788 · TER 0.85%") and saved on the holding as an optional `ter` field.
- **Added**: **Test price sources** has a "Mutual funds — Charlie API (direct)" row, showing ✓ with the NAV or the reason it failed.
- **Changed**: the self-hosted proxy's allowed-sites list now includes `api.charliealpha.in`. This only matters if direct access to the API is ever blocked on your network; if so, redeploy the Worker with the updated file.
- **Verified**: 26 Node checks using the exact reply from your browser (parsing, text-number tolerance, missing previous NAV/TER, four bad-reply cases falling back, 404, all-sources-down message, own-proxy carrying the call, cache, paused routes, the stored fields, the exact Today's Change maths, the next-day previous-NAV roll-forward, the diagnostic, and five checks that the stock paths are untouched), 22 browser checks on the real pages with the network intercepted (Charlie working, Charlie blocked → mfapi.in, every source down, the diagnostic, every page loading), and 2 Worker checks.
- **Not verified / limits**: not tested against the live API from the sandbox — field names come from the reply you pasted. The earlier detailed price-layer suite (43 checks) and the Net Worth suites were lost in a sandbox reset and were not re-run in full; the five stock-path checks and a load test of every page (including Net Worth) pass. This is a free third-party service (limit: 50 requests per 10 seconds, plenty for a handful of funds). Other things it offers that are not used yet: comparing funds (returns, risk, holdings overlap), split and bonus alerts, and index benchmarks.

---

## v1.13.0 — 2026-11-06 14:17 UTC — Net Worth page
- **Added**: a **Net Worth** page (new nav item, also in the phone nav). It records your total net worth and the amount in each asset class, month by month, and shows the history as a stacked column chart (hover a month for its breakdown) plus a sortable table with the change from the previous month in ₹ and %.
- **Added**: **month-end snapshots saved in `data.json`** (`netWorthSnapshots`). Because a static site can't run on a schedule, they're taken when you use the app: this month's snapshot is created the first time you open any page and refreshed at most once a day and right after a price refresh; when a new month begins the previous month's snapshot is left as it was last updated (its month-end value). Automatic updates are quiet — they don't redraw the page — but mark the file as unsaved so you remember to Save to file.
- **Added**: add, correct or delete months by hand (to backfill history), a "Take snapshot now" button, and a "Use today's values" helper. A month you enter by hand is marked *manual* and is never overwritten automatically.
- **Added**: a **milestone progress bar**. Set a target with shorthand (`50L`, `1cr`, `2.5 crore`) or a preset, give it a name, and the bar fills as your live net worth grows, with the amount still to go and, once there are a few snapshots, a rough time estimate from your recent average monthly growth. It turns green when reached, with the same slow glow as the other progress bars.
- **Added**: **dividend growth, year after year** — per-year totals (Indian + US) in a stacked chart and as progress rows with the running total, plus the year-on-year change, the last full year's growth, and average yearly (compound) growth.
- **Added**: summary cards: net worth today (tied to the Dashboard's Current Value to the paisa), this month so far, this year so far, since you started tracking, and average monthly growth.
- **Changed**: the data file gains two optional keys, `netWorthSnapshots` and `netWorthGoal`; a data file from before this version loads fine. The service worker's cache name was bumped so the new pages are picked up.
- **Verified**: 27 calculation/rule checks in Node (amount shorthand, dividend-by-year including gap years, growth/CAGR/pace/ETA, an older data file loading, and every snapshot rule: first visit creates, once-a-day, quiet, manual months protected, new month leaves the old one frozen) and 68 browser checks on the real page (milestone bar tracks net worth and moves when a price changes, chart and hover tooltip, table sort/edit/bulk delete, add/replace/refuse months, the dividend journey, empty states, dark theme, no sideways scrolling at 1280/1920/phone), no page errors. The price-layer (43), Worker (25), and refresh-flow/every-page smoke (25) suites were also re-run against this build and pass. The older detailed suites for collapsible sections, Today's Change and bulk selection were lost in an earlier sandbox reset and were not re-run in full; the smoke checks confirm every page still loads and those features' basics (checkbox selection, collapsing, the Today's Change column) still work.
- **Limits**: "month-end" means the last time that month's snapshot was updated, so a month you never opened near its end can be stale; net worth covers only the asset classes tracked here (no loans, property, or untracked cash); the growth pace includes money you add, not just market returns; US dividends use today's USD/INR rate.

---

## v1.12.3 — 2026-10-30 22:15 UTC — Test price sources: explain why, and check your own proxy
- **Reported**: the first Test price sources run on the live site showed every route failing — corsproxy.io `HTTP 401`, allorigins and thingproxy "blocked or unreachable" (thingproxy within 54 ms, which suggests the service no longer exists), codetabs timing out at 8 s, and mfapi.in "blocked or unreachable" from the browser. So the free public route is dead, not just flaky, and "blocked or unreachable" was too vague to tell *which* kind of failure each one was.
- **Changed**: the test now explains each failure. It separates "the site is reachable but doesn't let web pages read it (CORS)" from "cannot be reached from this network (firewall, web filter, or an ad-blocker/extension)", using a reachability probe that works around CORS; and it spells out `HTTP 401` ("demands a login — no longer free"), `HTTP 403` ("blocking requests from websites"), and `HTTP 429` ("rate-limited").
- **Added**: a **"Your proxy — is it running?"** check, shown first once you've set your own proxy. It opens the Worker's front page and confirms it really is the Finance Tracker proxy, and distinguishes a wrong address, a different website at that address, and an address that can't be reached at all. The verdict under the list now says which of these it is. The verdict scrolls into view, since it sits below the list.
- **Changed**: the Worker's front page (opening its address in a browser) now says "Finance Tracker proxy is running ✓" instead of an error, so you can confirm a deployment with one click. Other paths without `?url=` still return a usage message.
- **Changed**: the proxy address is forgiving — pasting `https://name.workers.dev` (without `/?url=`) is completed automatically, so a common slip no longer breaks every refresh.
- **Changed**: an `HTTP 401` from a proxy is now treated as a permanent block for that refresh (like a 403), so it is tried once rather than for every symbol.
- **Changed**: the README's proxy setup now includes how to confirm the Worker is running, and a short guide to what each line in Test price sources means.
- **Verified in simulation**: 25 Worker checks, 43 price-layer checks (adding: failure explanations for CORS / unreachable / login / timeout, the proxy self-check for running, wrong-site and unreachable cases, address completion, and 401 handling), and 25 browser checks with the network intercepted. Page errors: none.
- **Not verified**: anything against the real services or a real Cloudflare account. In particular, whether mfapi.in is blocked on your network or simply doesn't allow browser access is still unknown — the improved test will say which. The Worker allows mfapi.in, so funds work through your own proxy either way.

---

## v1.12.2 — 2026-10-29 08:52 UTC — Price refresh: explain failures, survive rate limits, and an optional proxy of your own
- **Reported**: after v1.12.1, a refresh of 46 holdings updated 2 and failed 44, with the Activity log showing only "all routes are paused after repeated failures". That message was a *consequence* of the failures, not the cause — the app had given up on every route, so the remaining symbols were skipped instantly — and nothing recorded why the routes failed.
- **Added**: the Activity log now records the **cause** — one line per distinct problem ("NTPC, TCS +42 more: …") plus a "Main cause of the failures" line such as `corsproxy.io: HTTP 403 ×3, allorigins: HTTP 429 ×8` — instead of dozens of identical "paused" lines. The failure pop-up names the main cause too.
- **Added**: **Settings → Test price sources** — checks, right now and from your own browser, whether Yahoo Finance can be reached directly and through each proxy (and mfapi.in for funds), showing ✓ or ✗ with the reason and timing, plus a plain-language verdict. It uses no Alpha Vantage quota.
- **Changed**: rate limits (HTTP 429) are now handled as "slow down", not "give up": a route is paused for only 15 s, and if every route is paused but one is due back soon, the refresh waits for it (up to 90 s in total per refresh) and retries once instead of failing the rest of the list. A hard block (HTTP 403) still fails fast, since waiting won't help. Indian-stock requests are now sent 2 at a time with a short gap, rather than 3 at once.
- **Added**: an optional **self-hosted proxy** — `proxy/cloudflare-worker.js`, a small Cloudflare Worker you deploy to your own free account (steps in the README, "Run your own proxy"). It fetches the price sites server-side with a normal browser identity, adds the CORS header, caches replies for 2 minutes, and only forwards the few price sites the app uses. If you put its address in Settings → CORS proxy it is tried before every public proxy.
- **Fixed**: the app wrongly doubted a "not found" (HTTP 404) relayed by your own proxy, so a BSE-only stock such as NSDL or POLYMED cost four wasted public-proxy calls on every refresh. The Worker now marks its replies (`X-FT-Proxy`), so a genuine relayed 404 is believed at once — while a wrongly typed proxy address (a 404 with no marker) is still not mistaken for "no such symbol".
- **Fixed**: the diagnostic's verdict read "can be fetched via: via allorigins" — wording corrected.
- **Verified in simulation**: 23 checks of the Worker's logic against a fake Cloudflare environment (allowlist, look-alike hosts, CORS, browser User-Agent, caching, 404 pass-through, errors not cached); 31 checks of the price layer against a simulated hostile network (hanging, 403-blocking, a 429 that clears, a 429 that never clears, grouped logging, own-proxy priority, BSE-only stocks, the diagnostic); 22 browser checks with the network intercepted (healthy, hostile, hanging, own-proxy, the Settings button, and every page loading without errors). Page errors: none.
- **Not verified**: anything against the real services or a real Cloudflare account (the sandbox has no internet). The earlier browser suites for collapsible sections, Today's Change and bulk selection were lost in a sandbox reset and were not re-run in full; the files they cover (the page scripts, valuation, CSS) are unchanged in this release, and a smoke test confirms every page still loads and the checkbox, collapsible and Today's Change basics still work.

---

## v1.12.1 — 2026-10-27 20:37 UTC — Price refresh fixes (Indian stocks slow, US not updating, mutual funds failing)
- **Fixed — mutual funds could never load**: the AMFI address in the code was corrupted (`…/spragainstAll/NAVAll.txt` instead of `…/spages/NAVAll.txt`), so no scheme code, however correct, could ever return a NAV. Corrected. Funds now try **mfapi.in** first (small, and it also returns the previous day's NAV, so Today's Change for funds is exact) and fall back to AMFI's file, downloaded once and shared by all funds.
- **Fixed — a stuck request froze the whole refresh**: nothing had a timeout, and the three asset classes ran one after another (Indian stocks, then funds, then US). One proxy that never answered stalled the Indian list, so funds and US prices were never reached. Every request now times out (8 s), and Indian stocks, funds, and US stocks refresh **in parallel**, a few symbols at a time.
- **Fixed — failing symbols were extremely slow**: each could make up to ~18 attempts in a row (and the default proxy was tried twice, as both the Settings proxy and a built-in). Now each route is health-tracked — the one that worked last goes first, one that just failed or was blocked (403/429) is skipped for the rest of the refresh, and a "not found" answer (e.g. a BSE-only stock on NSE) stops the chain immediately. A manual refresh always starts fresh.
- **Fixed — US prices stopped updating**: only Alpha Vantage was used, and its free tier allows ~25 requests a day. When its quota message appears (or no key is set), US prices now come from Yahoo Finance, and the app remembers the quota is spent so it stops wasting calls.
- **Added**: live progress while refreshing ("Refreshing prices… 4 of 12"), so a slow refresh is never a silent greyed-out button.
- **Changed**: failure pop-up shortened; the Activity log keeps the full reason for each failed symbol (which routes were tried, and whether each timed out, was blocked, or said "not found") — at most 6 individual errors per refresh plus a summary, so one bad refresh can't flood the 25-entry log. The Settings proxy label now reads "tried first when a price site blocks direct requests".
- **Verified in simulation**: 25 checks of the price layer against a simulated hostile network (hanging proxies, 403-blocking proxy, unknown symbols, quota message, missing fund source, slow Indian section) and 17 browser checks on the real pages with the network intercepted — all passing, plus a full re-run of every earlier suite (153 checks in total, no page errors).
- **NOT verified against the real services** (the sandbox has no internet): that mfapi.in allows direct browser calls, that Yahoo answers the way the code expects, and which free proxies are currently usable. The Activity log will show exactly what happens on your first refresh; if some symbols still fail, send me those log lines.

---

## v1.12.0 — 2026-10-27 02:52 UTC — Tables that fit without sideways scrolling
- **Measured first**: before changing anything, the widest tables were measured at five common screen widths (1280, 1366, 1440, 1536, 1920 px) with realistic data (long company and fund names, tags, US dual-currency figures). Indian Stocks was 322 px too wide at 1280 and still 66 px too wide at 1920, because the page was capped at 1320 px; Mutual Funds was worse.
- **Changed**: the page content area now grows up to 1760 px on large monitors (was 1320 px), so wide screens actually use their width.
- **Changed**: table cells use slightly tighter side padding; column headers may wrap onto two lines (e.g. "Today's / Change") instead of stretching the column; and the first column (symbol / scheme name, with its sub-line) wraps instead of forcing the table wider. On windows 1320 px wide or narrower, tables are a touch denser still.
- **Changed**: the five summary boxes on the stock and fund pages now fit on one row down to ~1280 px wide (the new Today's Change box was dropping onto a row of its own); on phones, an odd last box spans the full width.
- **Fixed**: on phones, large summary figures (such as a big loss with its minus sign) wrapped across two lines — they now scale to fit the card on one line.
- **Result**: Indian Stocks, US Stocks, Mutual Funds, both dividend tables, Fixed Deposits, and the Dashboard table all fit with no sideways scrolling at every width tested. A very narrow window or a table with unusually long content can still scroll sideways inside its own card, as a last resort. Phones are unchanged in behaviour (tables scroll within their card; the page itself never scrolls sideways — checked at 360, 390, and 430 px).
- **Verified**: width measurements across 5 screen widths × 7 tables, plus a full re-run of every earlier test suite against the new styling — 37 collapsible/glow/nav checks, 17 Today's Change checks, 38 bulk-selection checks, 19 logic checks — all passing, no page errors.

---

## v1.11.0 — 2026-10-25 09:30 UTC — Checkbox selection and bulk actions
- **Changed**: the Indian Stocks, US Stocks, and Mutual Funds holdings tables and all four dividend tables (the three account tables and the US table) now have a checkbox on every row plus a select-all box in the header. The per-row Txns / Tags / Price / Del buttons are gone, which frees a whole column of width.
- **Added**: **Edit**, **Price**, **Tags**, and **Delete** buttons in the top-right corner of each table's header (Dividends have Edit and Delete only; Mutual Funds have no Tags). **Edit** and **Price** work on exactly one checked row and are greyed out otherwise; **Tags** and **Delete** work on one or many. Edit on the stock and fund pages opens that holding's Transactions; on Dividends it opens the entry's edit dialog.
- **Added**: bulk Tags — with several holdings checked, the tag you pick is added to all of them; with one checked, the full add/remove view opens as before.
- **Added**: Delete asks for confirmation first, listing what will be removed, and clears the selection afterwards.
- **Changed**: checking boxes updates the page in place rather than redrawing it, so text typed in an Add form and your scroll position are not lost. Selections survive sorting. Each dividend table keeps its own independent selection.
- **Unchanged**: Fixed Deposits keeps its per-row Edit / Del buttons (not in scope for this change).
- **Fixed**: with the checkbox column in front, the Symbol / Scheme column briefly became right-aligned — it is left-aligned again, while numeric columns stay right-aligned.
- **Verified**: 43 automated browser checks — one row vs several rows enabling/greying the right buttons, select-all and partial state, row highlighting, Edit opening the right holding, header buttons not collapsing the table, selection surviving a sort, typed form text surviving a checkbox click, bulk tag and bulk delete on stocks, funds and each dividend table, tables not affecting each other, Fixed Deposits unchanged, and column alignment — all passing, no page errors.

---

## v1.10.0 — 2026-10-20 10:06 UTC — Today's Change
- **Added**: a **Today's Change** column on Indian Stocks, US Stocks, and Mutual Funds, placed right after Current Value — the day's move in rupees with the % move underneath, green for gains and red for losses, sortable like the other columns.
- **Added**: a **Today's Change** box on each of those three pages, right after Gain / Loss, totalling the whole page's portfolio (amount and % against the previous day's value). If only some holdings have data it says so, e.g. "2 of 4 holdings".
- **Changed**: price refresh now also saves each holding's previous close — from Yahoo (NSE/BSE), NSE's official quote, or Alpha Vantage (US). AMFI publishes no previous NAV, so for funds the earlier NAV is used, and only when the NAV date has actually changed (refreshing twice in one day cannot create a fake change).
- **Note**: the change is measured against the previous close **as of your last price refresh**. It shows a dash for manually priced holdings, holdings never refreshed since this update (click refresh once to populate), prices last refreshed more than 4 days ago (4 days so a weekend still shows Friday's move), and fully sold holdings. US stock changes are converted to INR at the current rate.
- **Verified**: 19 logic checks (change maths incl. bonus shares and USD conversion, the stale/manual/no-previous-close cases, and the refresh rules for stocks, US stocks and funds) and 17 browser checks on rendered pages (column position, values, dashes, summary box, sorting) — all passing, no page errors.
- **Not verified live**: the sandbox can't reach the live price services, so the exact field each service returns for "previous close" is unconfirmed until you refresh prices on the deployed site. If a column stays on dashes after refreshing, tell me which page and I'll investigate.

---

## v1.9.0 — 2026-10-13 12:34 UTC — Collapsible sections, glow bars, mobile nav order
- **Added**: the Add / Import sections on Indian Stocks, US Stocks, Mutual Funds, Fixed Deposits, and Dividends (both the Indian and US forms) now start collapsed behind a small arrow — click the section header to open it only when you have something to add. Clicking the Import button inside a header does not toggle it.
- **Added**: the Holdings tables on Indian Stocks, US Stocks, and Mutual Funds, the three Dividend account tables, and the US dividend history table are collapsible the same way (they start expanded). Each section's open/closed state is remembered between visits and survives edits and re-renders. The Fixed Deposits holdings table and Maturity Timeline stay always visible.
- **Added**: slow, subtle moving glow on the progress bars under Fixed Deposits → Maturity Timeline and the Dashboard's Top holdings by weight, suggesting the bar is filling toward the right. Respects the reduced-motion setting.
- **Changed**: mobile bottom navigation now includes every page (EPF and Dividends were previously missing) with Settings always the last button; the bar scrolls sideways if the screen is too narrow for all eight items.
- **Verified**: 38 automated browser checks (collapsed/expanded defaults, toggling, Import button not toggling, state remembered across reloads, glow animation applied, mobile nav order, mobile Settings opening the modal) with no page errors.

---

## v1.8.1 — 2026-10-08 09:58 UTC — Version tracking and documentation cleanup
- **Added**: version number now shown at the end of every page's footer (single source of truth: `APP_VERSION` in `js/app.js`), so you can always confirm which build is actually live.
- **Added**: every CHANGELOG entry is now tagged with a version number, following `vMAJOR.MINOR.PATCH` (new feature = minor bump, fix/tweak = patch bump). Historical entries were numbered retroactively in the order they happened.
- **Changed**: README fully rewritten — the "What's new" section had accumulated duplicated and stale bullets from repeated updates, so it was replaced with a pointer to this file (the CHANGELOG is now the single place for change history). README now also documents Dividends, tags/owner chips, BONUS shares, BSE fallback, and the current data.json schema, none of which it covered before.
- **Changed**: removed leftover wording in a prior changelog entry referring to specific family-account tag presets.
- **Verified**: full integrity pass — all 31 files present, all JS syntactically valid, JSON files valid, `data.json` ships empty (no test data), every HTML script/link reference resolves to a real file, and the service worker's offline cache list exactly matches what's on disk.

---

## v1.8.0 — 2026-08-26 — US dividend tax withholding
- **Added**: `Tax Withheld` column to the US dividend history table. Column order is now Symbol, Date, Qty, Dividend/Share, Dividend Received, Tax Withheld, Total Dividend (Amount in INR and Notes follow).
- **Changed**: US dividend entries now track gross `Dividend Received` and `Tax Withheld` separately — Total Dividend auto-calculates as Received minus Tax (still editable). Applies to manual entry, CSV import (new `Dividend Received` / `Tax Withheld` columns, with the old single `Total dividend` column still accepted for backward compatibility), and the edit modal.
- **Added**: a small line in the "From US Stocks" summary card at the top of the Dividends page showing total tax withheld across all US dividends.

---

## v1.7.0 — 2026-08-25 — Multi-account dividend tracking
- **Added**: Indian stock dividends can now be split across 3 user-nameable "accounts" (e.g. rename to your own names) — each with its own separate history table, its own running total card, and its own row in the manual-entry form's account dropdown. Renaming is done inline right on the account's summary card.
- **Changed**: US stock dividends are now fully separate from Indian ones — their own "Log a dividend" form, own "Import CSV/Excel" button, own history table — never merged into the same rows/columns as Indian entries. US amounts shown with INR as the primary figure and USD as smaller text underneath, both in the top summary card and per-row in the table.
- **Added**: multi-sheet Excel import for Indian dividends — upload one .xlsx with up to 3 sheet tabs (one per account, in order); a missing or empty sheet is skipped with no error, so accounts with nothing to import are simply left out.
- **Added**: new "Total Dividends Earned" card on the main Dashboard — combines Indian (all accounts) + US (converted to INR), links through to the Dividends page.
- **Changed**: top summary cards on the Dividends page now correctly total across all 3 Indian accounts plus US, rather than assuming a single Indian pool.

---

## v1.6.0 — Account tags, BSE fallback, Zerodha import, bonus shares
- **Added**: 1–2 letter "owner" account tag on individual transactions (e.g. `AR`, `AS`, `RN`) — a small circle shown before the Date column in both the transactions modal and the purchase-lot tooltip. Editable per-transaction in the UI, and importable via a new optional `Owner` column in the CSV/Excel importer.
- **Added**: `BONUS` transaction type for bonus share issues — enter quantity received, price stays at 0. Correctly dilutes average cost per share without changing invested amount.
- **Fixed**: a real bug where entering a purchase price of exactly `0` was rejected by form validation as if the field were empty — this was blocking bonus-share entry entirely.
- **Changed**: Indian stock price lookup now tries NSE first, then falls back to BSE (for NSE-only-listed misses like NSDL, POLYMED), before trying NSE's official API as a last resort.
- **Changed**: Dividends CSV import column order and headers now match Zerodha Console's dividend report export exactly (`Symbol`, `Ex-date`, `Qty`, `Dividend per share`, `Total dividend`), so that file can be downloaded from Zerodha and imported here with no editing.

## v1.5.0 — CSV/Excel import, Dividends page, tooltip polish
- **Added**: CSV/Excel import for stock and mutual fund transactions, with an info tooltip listing the exact required columns and a downloadable template file.
- **Added**: new **Dividends** page — manual entry or CSV/Excel import, tracks both Indian and US stock dividends, with total/yearly/per-market breakdowns and a sortable history table.
- **Changed**: purchase-lot tooltip — removed the redundant "Cost" column (it was just Qty×Price, already visible as separate columns).
- **Fixed**: tooltip popover was clipping text that exceeded its fixed width — it now sizes itself to fit its content.

## v1.4.0 — Activity log, editable entries, fee separation, hover charts
- **Added**: activity log under Settings — every add/edit/delete and price-refresh result is recorded (errors flagged distinctly), saved into `data.json` itself, capped at the most recent 25 entries.
- **Added**: ability to edit existing stock, mutual fund, and FD entries (previously delete-and-re-add was the only option).
- **Added**: hover interactivity on the "Allocation by asset class" donut charts — hovering a segment pops it slightly and shows a tooltip with the exact label and value.
- **Fixed**: the "i" info button was rendering as an oval, not a circle (a CSS padding conflict) — now a clean, smaller perfect circle.
- **Fixed**: purchase-lot tooltip was rounding small decimal costs down to a misleading "0" — now shows full precision with no rounding, specifically for US stock quantities/prices/costs.
- **Changed**: Avg Cost now excludes brokerage/fees (shown separately, itemized per lot, with a running total) instead of blending fees into the displayed price. Applies to both Indian and US stocks.
- **Changed**: reduced Indian-stock tag presets down to just "IPO" plus a free-text custom tag (removed the other family-account presets, which took up too much space).
- **Added**: sortable Tags column on the Indian Stocks table.
- **Confirmed** (no code change needed): Alpha Vantage API key and CORS proxy URL were already being saved into `data.json` and correctly restored on import — verified this works end-to-end.

## v1.3.0 — Settings/sidebar fixes, renamed pages, FD days, dual currency, tags
- **Fixed**: Settings button in the sidebar was rendering oversized (icon had no size constraint outside the nav).
- **Fixed**: hamburger icon on desktop did nothing — now toggles a proper icon-only collapsed sidebar (previously only worked as a mobile overlay).
- **Changed**: renamed "Stocks [IND]" → **Indian Stocks** and "Stocks [US]" → **US Stocks** throughout the site.
- **Added**: Fixed Deposit tenure can now be entered in days as well as months (for FDs like "555 days" that don't round to whole months).
- **Added**: dual-currency display on the US Stocks page — INR as the primary figure, USD shown as a smaller line underneath, in both summary cards and the table.
- **Added**: purchase-lot info tooltip (the small "i" next to Qty) showing every buy lot's date/quantity/price/cost.
- **Added**: sortable column headers on the Stocks and Mutual Funds tables.
- **Added**: tags on Indian Stocks to mark holdings (e.g. IPO allotment, held on a family member's broker account).
- **Investigated/improved**: mutual fund NAVs and Indian stock prices not updating — added a multi-proxy fallback chain for NSE/AMFI fetches and switched the primary Indian-stock data source to Yahoo Finance for better reliability.

## v1.2.0 — Full UI redesign
- **Changed**: dropped the monochrome black-and-white terminal aesthetic entirely for a proper light/dark fintech design system — Inter for UI text, IBM Plex Mono for tabular numerals, a left sidebar with a mobile bottom-nav fallback, color-coded allocation charts, and a live-price "freshness pulse" indicator on every quoted price.
- **Added**: light/dark theme toggle, remembers your preference, defaults to your OS setting.

## v1.1.0 — Live price reliability fixes
- **Fixed**: a caching bug in the USD/INR exchange-rate lookup was silently producing `NaN` for US stock Invested/Current Value/P&L, while leaving LTP looking fine — root-caused and fixed at the source.
- **Improved**: NSE and AMFI price fetches given a multi-proxy fallback chain after continued reports of failures, since single public CORS proxies are individually unreliable.

## v1.0.0 — Initial build
- **Added**: Finance Tracker site — Dashboard, Indian Stocks, US Stocks, Mutual Funds, Fixed Deposits, and EPF pages.
- **Added**: file-based persistence (`data/data.json` as the source of truth, editable by hand or via the UI, exportable/re-importable to sync across devices).
- **Added**: live price integration — NSE stocks, AMFI mutual fund NAVs, Alpha Vantage for US stocks, live USD/INR conversion.
- **Added**: EPF engine — EPFO-accurate monthly-running-balance interest, EPS contribution split from salary, auto-accruing monthly contributions, and a forward balance projection chart.
- **Added**: XIRR, average cost, and P&L calculations across all asset classes.
- **Added**: PWA support (installable, works offline for the UI).
