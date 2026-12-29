# Update cadence

The scheduler selects work. Research discovers and reads original disclosures. The pipeline validates and publishes candidates. The UI consumes the published document. A layout change never starts research or advances a check date.

## Routine and requested runs

| Run | Scope | When facts change |
|---|---|---|
| Sunday discovery | `industry,technology:*`, due/unprocessed company disclosures; missing calendar dates separately | New or revised original disclosures only |
| Wednesday discovery | `industry,technology:*` and due/unprocessed company disclosures | New supply/demand, pricing or targeted disclosures |
| Confirmed earnings review | The companies due in the calendar, about 24 hours after the announced call | The complete report bundle, including comparable prior data and guidance |
| User request | Requested company/section, or comprehensive discovery if unspecified | Same evidence and publication gates as scheduled work |
| Regular close | Quote adapter after the completed trading session | Final daily OHLC only; no report acquisition |

The monitoring automation runs Sunday and Wednesday in America/Los_Angeles. Select the run mode using that local weekday. Neither routine run sweeps every company's report directory or reopens unchanged statements. Company discovery is selected only for confirmed reports due for review or identified, unprocessed disclosures. An explicit manual run may still request a broader check. Interim guidance revisions, preliminary results, restatements and material filings qualify as new disclosures even between quarterly reports.

```sh
npm run monitor -- schedule --mode weekly
npm run monitor -- schedule --mode midweek
npm run monitor -- schedule --mode earnings
npm run monitor -- schedule --mode manual --company nvidia
npm run monitor -- plan --scope discovery --targets industry,technology:facilities,technology:processes,technology:products --run .monitor/runs/check-new
```

`schedule` only prints a deterministic plan. It does not create external tasks. For each discovery target, read its current original IR/news index and relevant new releases. Store read receipts and register source IDs/roles in the catalog when needed. In discovery coverage, set `finding=unchanged|new_disclosure|unconfirmed` and `latest_disclosure={url,published_at}`. Identify the newest relevant report/guidance, not an old bookmark. Store the actual search time in `reviewed_at`.

When industry or technology research finds a financial revision or a new report, create a targeted `discovery` run for that company and then process its report/guidance scope. Do not wait for the next quarterly event. Due and unprocessed company disclosures also appear in routine plans so a missed event run can recover without a full-company sweep.

Run `build` and `apply` to publish discovery outcomes. Before committing, re-read and re-stamp the agent analysis and its 周期 cycle read (`data/outlook.json`, see `MONITORING.md`). Then plan from that new state and process new items with `micron`, `company:<id>`, `industry`, `calendar`, or the affected `technology:*` topic. `batch --targets industry,calendar` combines explicit scopes. Unchanged quarterly facts, their original-source dates and the legacy full-audit timestamp remain unchanged. A pending or failed lookup retains its last successful discovery time. Re-discovering an unprocessed release keeps its pending alert. Process it using the same `latest_disclosure` identity to resolve the alert.

```sh
npm run monitor -- plan --scope company:nvidia --run .monitor/runs/nvidia-report
npm run monitor -- plan --scope batch --targets industry,calendar --run .monitor/runs/industry-calendar
```

Every targeted scope needs a result, including failures. Retain credible prior facts when access or extraction fails. Reading a public abstract does not count as reading the paid report.

## Technology coverage

Factory, process and product discovery are separate catalog targets in both routine plans. Complete all configured official index reads before marking each topic successful. The first record import only advances content time. The header displays all-source discovery separately and uses `research.technology_starts_at` to avoid backdating the new coverage schedule. New Micron, Samsung and SK hynix financial report bundles must review every registered technical item; changes enter explicit batch scopes with fresh evidence. See [TECHNOLOGY.md](TECHNOLOGY.md) for source lists, required fields, comparison baselines, failure rules and examples.

## Company calendar and event task

Calendar entries have a stable ID, company, report period, `scheduled_at`, `review_after`, confirmation status and evidenced source. Announced call time is not proof that results have been published. Unknown dates stay unknown; estimates never trigger a confirmed-release alert or an automatic event run.

The Sunday plan returns `calendar_targets` for registered companies without an outstanding confirmed report date. Read only the relevant official event calendar or date announcement for these targets, and persist evidenced dates through the `calendar` scope. Unknown or estimated dates remain unconfirmed. This is calendar maintenance, not company financial discovery: it does not advance company discovery or report-source check dates. A confirmed outstanding date needs no routine recheck unless a new announcement changes it; revalidate it when the event task executes. If the calendar lookup reveals an already-published, unprocessed report, perform targeted discovery for that company.

After calendar changes or report processing, inspect `schedule --mode earnings`. Privately inspect existing automations and maintain one next-event task for this website, using `next_event_run_at` and its companies. Reschedule when the issuer changes its confirmed date; do not duplicate tasks. At execution, re-read latest main and the calendar, confirm the publication actually appeared, and process only due companies. Afterward look for that company's next official date and arrange the next confirmed event; if a source is unavailable, retain the pending state and schedule a bounded retry. Routine runs continue to include overdue or unprocessed companies. Do not edit the separate MU technical-analysis task. Task identifiers stay outside the public repository.

The initial calendar confirms Micron's FY2026 Q4 call. Other companies display “date to be confirmed” until their official calendar is reviewed. Company coverage comes from the catalog, so adding a company extends calendar maintenance without a weekly financial sweep.

Micron's FY2027 Q1 10-Q (filed December 18, 2026) was imported on December 18 from the SEC XBRL company-facts interface, and its text was read on December 29 from the PDF on the company's investor site (`fq1_10q`): the revenue and customer contract liabilities note, the segment note and the customer-concentration risk factor. The receivables and inventory notes agree with the XBRL values entered on December 18; subsequent events cover only share repurchases. For each later 10-Q or 10-K, read the same notes once the PDF is posted (the investor site's quarterly results feed lists it) and update `mu.orders.customer_concentration`, `rpo_timing`, `letters_of_credit` and `contract_liability`. The paragraph below describes the earlier FY2026 10-K supplement, which has since been completed.

Micron's FY2026 Q4 earnings release and prepared remarks were imported on October 1, 2026; the FY2026 10-K supplement remains pending. Until it is resolved, Wednesday/Sunday maintenance also performs targeted `company:micron` discovery for the FY2026 10-K. The rows waiting on it are explicit `unavailable` gaps with the FQ3 prior column kept: finished goods, work in process, raw materials, trade receivables and their revenue ratio, quarter-end RPO and complete contract liabilities. A formula whose input is such a gap stays pending; a total disclosed before its components (balance-sheet inventories) is published while its reconciliation waits. Total receivables cannot substitute for trade receivables. Import the 10-K through a `micron` run that fills those rows; do not create another standalone retry or expand this supplement into an all-company financial sweep.

## Row freshness

Routine runs update the rows where they find new data. Nothing else used to look at the rows they did not touch, so a forecast from July or a company statement from June could sit on the page under a card checked last week. Every dated reading now has a limit, and a run cannot publish past it.

- `catalog.freshness.rows` gives each reading the number of days it may age: one publication cycle of its source plus a margin. Age counts from the date the reading describes: `as_of` (a month counts to its last day), otherwise the newest publication date among the row's sources. Validation rejects a reading on an industry card that has no limit, and a company-card reading without `as_of` whose newest dated source predates the current Micron report. Quarterly Micron facts from the current report need none: they roll with the report bundle.
- `schedule` returns `row_reviews`: the rows past their limit (`overdue`) and the rows where an earlier run found newer data that is not entered yet (`pending`).
- For each listed row, read its source and do one of three things:
  1. Newer data exists: enter it in an `industry` run. The discovery run that precedes it records `{"metric_id":"mu.contract.ddr4_spot","finding":"newer_found","source_ids":["index_tf_press_20260927"],"note":"…"}` under `row_reviews` in its `manifest.json`.
  2. The source has nothing newer: record the same entry with `"finding":"no_newer"`. It covers the row for `review_valid_days`, so a source that stays silent is re-checked about once a week.
  3. The source will not publish again, or another row supersedes it: retire the row. Remove it from the proposal, set its definition `active:false` and `required:false`, and delete its limit, before planning the run. If `data/outlook.json` cites the row, rewrite those points in the same change.
- `source_ids` name published sources captured and reviewed in the same run. An `industry`-scope run may edit any row that has a limit, including the HBM rows on the company tab.
- `build` and the CI release check (`verify --base`) report `ROW_FRESHNESS` when a run with completed `industry` coverage leaves a row overdue. A discovery run may leave a row `pending` only in the run that found the newer data. The next run with completed `industry` coverage must enter it, and `newer_found` cannot be recorded twice for the same reading. Every check needs a `note` saying what was read and what it showed. A run whose `industry` coverage failed is not held to this and publishes as a failed check.
- The same check reports `INTERPRETATION_STALE` when a card's rows changed and its `interpretation` did not. Rewrite the text against the new rows. If it still holds word for word, list the card id under `interpretation_reviewed` in the manifest. Keep row values and dates out of the interpretation where a row already shows them. A rewritten interpretation is at most 300 characters (`INTERPRETATION_LONG`): rewrite it to say what the rows show now instead of appending a clause per run, and move a forecast worth keeping into a row. The page shows the opening sentences of a long reading and folds the rest. An untouched older text is not rejected, but shorten it the next time its card changes.
- Sources outside the TrendForce and Korean statistics entries are read in the same routine check: the Korea Customs notice list (a new partial-month release about the 11th and the 21st), IDC's press room in the second week after a quarter ends (PC and smartphone shipments), and CXMT's periodic results. SK hynix's peers-card rows come from its earnings deck, so the SK hynix earnings review runs `batch --targets company:skhynix,industry`.
- New rows need a limit before they can be published. Pick it from the source's publication cycle, not from how often the row has been updated so far.

The page reads the limits from `data/update-status.json`. A row that stays unresolved for more than `page_grace_days` shows 待更新; a pending row shows 新资料待录入; a row whose source was checked and has nothing newer shows the check date. The header of an industry card, and of a company card whose readings all have limits (HBM), is the date range of its rows. The stored `period` of an industry card is part of its rows' record identity and is no longer displayed, so leave it unchanged.

## Freshness shown to readers

- The header's collapsed “last update” is the latest successful release that changed published facts or quotes. It is derived from the immutable release chain and content differences, never the JSON file write time or an unchanged discovery. The expanded times keep quote, industry, each technology topic and each company's last review separate.
- `config/update-schedule.json` is the public, reviewed copy of the enabled website monitoring automation, confirmed earnings task and `.github/workflows/quote.yml`. Update it when any of those actual tasks change, including pauses and reschedules. Do not infer an unknown company's earnings date or publish a past event as a new plan. The build generates `data/update-status.json` and an embedded offline copy; the UI requires its revision to match the data. `verify-live` checks both hashes and the release manifest. The displayed times are approximate planned starts in Pacific time, not completion promises.
- Quarterly facts carry their reporting period and publication date; elapsed statement age alone does not expire them.
- Company report/discovery age alone never triggers an overdue warning. Company warnings reflect failed/pending targeted checks, unprocessed disclosures or a confirmed event whose review time has passed. The legacy `financial_discovery_days` field remains in stored policy for schema compatibility and is not an active timer. Industry discovery keeps a four-day interval plus a 24-hour grace period. The check date advances in a `discovery` run, and also in a `batch` run whose accepted `industry` or `technology:*` coverage cites reads from that run on every required host: the hosts in the target's `sweep_hosts` (industry: TrendForce, DRAMeXchange, Bank of Korea ECOS), or every registered entry URL for a technology topic. A routine week published as one batch release therefore counts as checked; a batch that only imports a report does not. A batch run marks a disclosure it found and entered as processed, and leaves an older pending disclosure pending until an import matches it: when a run enters a pending item, give that item's own `latest_disclosure` in the coverage, or the alert stays. The header's industry and technology dates follow the same rule, so an `industry`-scope import alone does not move them. Display warnings only in the relevant section.
- “New disclosure pending” remains distinct from “expected announcement time passed; publication unconfirmed.” A completed report removes its old calendar deadline.
- Market staleness counts completed trading sessions, excluding weekends and confirmed holidays. No intraday price expectation is created. Unknown calendar years require a calendar update.
- `last_successful_check_at` remains a historical full-source audit field; it is not the dashboard's freshness clock. Refresh only reloads published data.

Policy and registries live in `pipeline/catalog.json`. Date-only publication values retain the publisher's date. Discovery clocks are UTC, company events include an explicit offset, and task scheduling uses America/Los_Angeles.

## Retired AI news section

The AI 动态 tab was removed on October 2, 2026. The `news` discovery target has `cadence: "retired"` in the catalog, so `schedule` and a default `discovery` run no longer select it, and its old check raises no freshness warning. Do not collect AI news or add `news.<id>` items. The twelve published stories, their evidence and immutable `fact_refs` stay in the ledger as history (removing them would be a data release, not a UI change). Old `#news` and `#news-<id>` links open 总览.

## Quote execution and failure handling

`.github/workflows/quote.yml` runs a deterministic quote update several times each trading evening and once the next morning. Each run publishes the latest completed session: an earlier market date, or today's bar once the regular session has cleared a one-hour buffer. Yahoo can append the day's bar hours after the close, so a run that finds it missing changes nothing and a later run, at the latest the next trading-day morning, publishes it. A run that starts on a weekend or holiday does the same check, because a late Friday catch-up run lands on Saturday New York time and would otherwise leave Friday's close unpublished until Monday evening. A run whose latest completed session is already published changes nothing; sessions are compared by market date. Intraday bars are never published. Runs never overlap (the workflow's concurrency group), so a regular-close candidate PR still open when a run starts was left by a run that stopped before merging; the new run closes it and rebuilds from current main. A source error records a failure receipt only while a completed session is still unpublished; a failed re-check of an already published close records nothing. The job log prints the provider's trading period and last bars. `scripts/quote-update.mjs` captures the Yahoo daily OHLC response, checks MU/USD identity, session completion, consecutive trading sessions, OHLC bounds and splits, and enters the normal candidate pipeline. Splits and unknown calendar years require reviewed normalization. Source failures keep the old price.

`scripts/publish-quote.sh` creates a candidate PR, explicitly dispatches `monitor.yml`, waits for that exact commit's checks and verifies that main has not moved. Only then does it merge and dispatch deployment. It never bypasses branch protection. Because events written with `GITHUB_TOKEN` do not start new workflows automatically, explicit dispatch is necessary. The repository must allow GitHub Actions to create PRs; restricted approval requirements stop the merge, and the next run then closes that candidate and builds a new one, so the job needs permission to merge its own PR. A failed or blocked workflow is not a completed price update.

The exchange calendar follows the [published U.S. equity holiday schedule](https://www.nyse.com/markets/hours-calendars) and is maintained through 2028. Extend the maintained years and their holiday tests before the last one ends; a year missing from `lib/update-core.js` stops the quote job. GitHub starts scheduled workflows hours late on most days, so `quote.completion_grace_minutes` in `config/update-schedule.json` gives the quote row until the next-morning catch-up run has had time to land before the page reports a missing run. The quote provider supplies the close time for its current session; a past session published by a catch-up run takes 16:00 New York time, or 13:00 on the maintained early-close dates in `lib/update-core.js`.

## Acceptance checks

`npm test` covers old quarterly facts, section-specific failures, unchanged-report discovery, pending-release persistence, calendar rollover, event eligibility, independent manual scope, market holidays and immutable historical references. `npm run test:ui` exercises fixed local fixtures, long content, forecasts, dated historical links, sources and offline fallback. No test fetches financial sources. Run `verify --base` and the exact candidate's GitHub CI before merging; confirm the deployment and full live hash afterward.
