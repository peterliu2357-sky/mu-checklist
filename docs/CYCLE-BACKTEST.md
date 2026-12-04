# 周期信号回测（2026-10-22）

This report decides which rows appear in the 周期 signal row. A signal stays there only if, without hindsight, it turned before Micron's gross margin at both cycle peaks the site can test: 2018 and 2022. Everything else stays on its card as a reading, not as a signal.

Rerun: `python3 -I research/cycle-backtest/fetch.py` (about an hour; add `--skip-comtrade` to reuse saved customs data), then `python3 -I research/cycle-backtest/backtest.py`. Inputs are saved in `research/cycle-backtest/inputs/`, results in `results.json`, `price-turns.json` and `events.json`. `fetch.py --only-price` refreshes only the share-price input.

## Target and turns

The yardstick is Micron's quarterly GAAP gross margin from SEC XBRL (revenue, gross profit, COGS and inventory, FY2009 onward). DRAM ASP direction comes from the sequential ASP sentences in each 10-Q since FY2017 and is used as a second check.

| Turn | Gross margin turn (quarter end) | DRAM ASP turn (quarter end) |
|---|---|---|
| 2018 peak | FQ4 2018 (2018-08-30), 61.0% | FQ4 2018; first sequential decline FQ1 2019 |
| 2019 trough | FQ1 2020 (2019-11-28), 26.6% | FQ2 2020; first increase FQ3 2020 |
| 2022 peak | FQ3 2022 (2022-06-02), 46.7%, after a flat run from FQ4 2021 | FQ4 2021; first decline FQ1 2022 |
| 2023 trough | FQ2 2023 (2023-03-02), −32.7% including inventory write-downs | FQ4 2023; first increase FQ1 2024 |

The small 2016 trough and the 2020–21 mini-cycle are also dated, so warnings at those turns are not counted as false alarms, but they are not scored.

## Rule (fixed before scoring)

- Each signal is turned into its year-on-year change of a 3-month average (quarterly data: year-on-year change against the quarter 11 to 13 months earlier). Inventory-type signals are sign-flipped so "worse" is always down.
- A peak warning fires when that change has fallen 3 months in a row (2 quarters for quarterly data) by at least half its typical move before 2017. A trough all-clear is the mirror image.
- A warning counts from its publication date: month end plus the source's lag (customs 1 day, BOK 15 days, Nanya 10 days, Statistics Korea 30 days, Micron filings 28 days, hyperscaler filings 30 days).
- At each turn the signal's state is its latest published warning. It is a hit if that warning matches the turn and is 3 to 18 months old. A matching warning published up to 6 months after the turn is reported as a negative lead.
- Each signal is scored under two re-arm rules. **Opposite**: a warning fires again only after the opposite warning. **Fresh**: a warning fires each time the condition newly appears, so the lead counts from the latest one. A signal joins the signal row only if it leads both peaks by at least 3 months under both rules.
- Unmatched warnings from 2015 to 2025 are false alarms.

Changes after the first run: quarterly signals originally used the same 3-period confirmation as monthly ones, which meant 9 months of data; they now use 2 quarters. The fresh rule was added after review, because the opposite rule let one early warning carry a long lead (Micron inventory days' 17 months in 2022). Both changes are shown in the table.

## Result

Lead in months before Micron's gross-margin turn (negative = after the turn; — = no matching warning). Where the fresh rule differs, it is shown in brackets.

| Signal | 2018 peak | 2022 peak | 2019 trough | 2023 trough | False alarms | Decision |
|---|---|---|---|---|---|---|
| 韩国半导体出口额 (customs HS 8541+8542) | 6.0 | 6.0 | −2.1 | −4.0 | 2 (8) | **Signal row** |
| 美光库存天数 | 8.0 | 17.0 (5.1) | −0.9 | — | 2 (7) | **Signal row** |
| 韩国存储芯片出口额 (HS 854232) | 6.0 | 6.0 (2.0) | −2.1 | −4.0 | 2 (9) | Card only: fails the 2022 peak under the fresh rule |
| 韩国央行 DRAM 出口价格指数 | 7.5 (3.5) | 1.6 | −3.5 | — | 3 (7) | Card only: moves with Micron's margin (best correlation at lag 0, 0.85); added as the official price yardstick |
| 南亚科月营收 | −2.4 | 5.7 | 1.6 | −5.3 | 4 (6) | Card only |
| 韩国电子零件业库存/出货比 (KSIC 26) | — | 5.1 | 6.0 | — | 10 (18) | Card only: right in 2022 and 2019, but noisy |
| 美光总收入 (proxy for DRAM revenue) | 8.0 | 2.1 | −3.9 | — | 3 (4) | Off the signal row: fails 2022 |
| 四家云厂商资本开支合计 | −5.0 | 4.0 | 1.0 | — | 2 (4) | Off the signal row |
| 韩国央行闪存出口价格指数 | 9.5 | −1.4 | 3.4 | — | 4 (4) | Not added |
| 韩国半导体业开工率指数 | — | −1.9 | 3.0 | −3.9 | 6 (14) | Not added |

Against the DRAM ASP turns instead, the 2022 peak is nine months earlier (FQ4 2021). Under the opposite rule Micron inventory days still leads it by 8 months, but under the fresh rule its warning (published 2021-12-30) comes about 4 months after it; Korea semiconductor exports turn 3 months after it under both rules. Neither signal leads the 2022 DRAM ASP peak reliably.

Correlation check (signal change against the change in Micron's margin k quarters later, 2015–2024): Micron inventory days is strongest one quarter ahead (0.78 at lag 1 against 0.43 at lag 0). Korea semiconductor exports is strongest at lag 0 (0.88) and still 0.77 one quarter ahead. The BOK DRAM index falls from 0.85 at lag 0 to 0.70 at lag 1.

No signal called the troughs a quarter early. Peaks are where these signals help, which is also the turn that matters while the cycle is rising.

## Against the share price (added 2026-12-04)

Micron's share price turned before its gross margin at all four scored turns, so a lead measured against the margin is longer than the same warning's lead against the share price. The same warnings are therefore also measured against the share price. Nothing here is a forecast or a view on the shares; it is how the two series were ordered in the two cycles the site can test.

Price turns (daily regular closes, split-adjusted; `inputs/mu_price.json`, summary in `price-turns.json`). A share-price peak is the highest close in the 18 months up to the gross-margin peak; a share-price trough is the lowest close from that peak to 6 months after the gross-margin trough. Like the margin turns, these dates use hindsight; the warnings do not.

| Turn | Share-price turn | Months before the gross-margin turn | Share-price move from its turn to the margin turn |
|---|---|---|---|
| 2018 peak | 2018-05-29 | 3.1 | −15.7% |
| 2019 trough | 2018-12-24 | 11.1 | +66.0% |
| 2022 peak | 2022-01-14 | 4.6 | −22.6% |
| 2023 trough | 2022-09-26 | 5.2 | +15.4% |

The margin turn is dated at the quarter end, not at the later earnings release. The share-price low for the 2023 trough is a near tie: the close on 2022-12-28 was 0.5% above the 2022-09-26 low, which would put the price trough 2.1 months before the margin trough instead of 5.2. The 2022 peak is clearer but not by much: 97.36 on 2022-01-14 against 95.59 on 2021-04-12, a 1.8% gap to a separate high nine months earlier. Taking the earlier high would lengthen every 2022 lead by about nine months.

Lead of each peak warning before the share-price peak, in months (negative = after the peak; — = no matching warning; fresh rule in brackets where it differs). "Below the high" is where the share price stood on the day the warning was published, relative to that cycle's high. The last two columns are filled for the rows discussed below; every figure is in `results.json`.

| Signal | 2018 share-price peak | 2022 share-price peak | Below the high at the warning (2018, 2022) | Share price 12 months after the warning (2018, 2022) |
|---|---|---|---|---|
| 韩国半导体出口额 | 2.9 | 1.4 | −24.0%, −12.5% | −12.7%, −34.8% |
| 美光库存天数 | 5.0 | 12.5 (0.5) | −33.2%, −22.8% (−3.6%) | −24.5%, +23.9% (−46.8%) |
| 韩国存储芯片出口额 | 2.9 | 1.4 | −24.0%, −12.5% | −12.7%, −34.8% |
| 韩国央行 DRAM 出口价格指数 | 4.4 (0.5) | −3.0 | −31.6% (−13.7%), −28.0% | |
| 南亚科月营收 | −5.4 | 1.1 | | |
| 韩国电子零件业库存/出货比 | 8.9 (4.9) | 0.5 | | |
| 美光总收入 | 5.0 | −2.5 | | |
| 四家云厂商资本开支合计 | — | −0.5 | | |
| 韩国央行闪存出口价格指数 | 6.4 | −6.0 | | |
| 韩国半导体业开工率指数 | — | — | | |

What this says:

- The two signal-row signals did warn before both share-price peaks, but by half a month to 5 months under the stricter fresh rule (12.5 months for inventory days in 2022 under the opposite rule), not the 5 to 8 months they led the margin. Under the fresh rule the 2022 inventory-days warning came two weeks before the share-price high.
- No tested signal led both share-price peaks by a quarter under both rules. The signal row is still chosen on the margin test; the price lead is shown next to it so the shorter warning is not mistaken for the longer one.
- By the quarter end at which gross margin peaked, the share price was already 16% to 23% below its high. In 2018 and 2022 a margin that was still rising did not show that the share-price high was still ahead.
- At the troughs the order was the same: the share price bottomed 2 to 11 months before the margin did, depending on which of the two late-2022 lows is taken. An all-clear published before the preceding share-price high is not counted for the low. Between the 2018 high and low, only the two noisiest series gave one (the KSIC 26 inventory ratio and the utilization index), with the share price still 82% and 116% above its eventual low, so neither was a usable all-clear. No signal gave one before the September 2022 low.
- Faster versions of the monthly signals (3- and 6-month rates of change in place of year-on-year) were tried on the BOK DRAM index, Korea exports and Nanya revenue (`python3 -I research/cycle-backtest/backtest.py variants`, output in `variants.json`, which also holds the year-on-year rule's own counts): 16 variants in all. Most either warned 9 to 17 months before the share-price peak or no earlier than the year-on-year rule. One did better on these two peaks: the 3-month change of Korea memory exports with no averaging led the share-price highs by 10.9 and 4.4 months (3.8 and 4.4 under the fresh rule), at least a quarter at both under both rules. It also gave more peak warnings in 2015 to 2025 than the year-on-year rule on the same series (5 against 3, or 9 against 6 under the fresh rule). It was not adopted: it is the best of 16 variants picked after the fact on two peaks, which is too little to trust. It is recorded here as a candidate to re-test, not as a signal.

## The rule on the page (added 2026-12-04)

The 周期 signal cards compute this same rule on the site's own rows (`cycleRules` and `ruleReading` in `lib/monitor-core.js`) and print its state: a peak warning or an all-clear in force, not fired with the count of consecutive weaker periods, or not enough history. As in the scoring here, a warning stays in force for 18 months or until a warning of the other kind, so the card keeps showing it, with the period it fired, after its condition stops holding. A unit test runs the page's rule over the back-test inputs and requires warnings in exactly the months and quarters `backtest.py` found under the fresh rule from 2015 to 2025.

Two differences from the test are worth knowing. The page reads the trade ministry's export figures and Micron's reported inventory days; the test used UN Comtrade and inventory days computed from XBRL. The thresholds (2.03 and 9.9 percentage points) come from the test series. The export rule needs 18 consecutive monthly readings; until the site's history reaches that, the card says so instead of estimating.

## Rows that cannot be tested

These have no free history that reaches back to 2018, so they leave the signal row and stay on their cards: DDR4, DDR5 and TLC spot prices; TrendForce contract-price, NAND trend, DRAM sufficiency and NAND market forecasts; Micron's own outlook; enterprise SSD lead time and SSD revenue estimates; the mobile proxies; customer inventory days (no value yet). Micron's gross margin is the target itself and cannot lead itself. The spot-to-contract premium is shown next to spot on the 价格 card but is not yet testable either; its history starts now.

## Limits

- Two peaks and two troughs are few. The leads above are evidence, not a guarantee.
- The customs series in the test come from UN Comtrade (HS 8541+8542 and HS 854232). The site's rows use the trade ministry's figures, which group products differently: September 2025 memory was 117.9 亿美元 in the ministry release and 93.5 亿美元 under HS 854232. Both come from the same customs records and turn together.
- The inventory ratio is for KSIC 26 (electronic components, computers and communications equipment), where semiconductors are the largest part. A semiconductor-only ratio is published by Statistics Korea (KOSIS) but needs an API key.
- The 2023 gross-margin trough is pulled earlier by inventory write-downs, so trough leads against it are understated.

## Korea memory exports check (September 2026)

The site shows 540.70 亿美元 of memory inside 602.95 亿美元 of semiconductor exports, about 90%. The ministry PDF (2026-10-01 release, p12) gives memory 117.9 → 540.7 and system semiconductors 43.0 → 55.4, so the row matches its source. The share rose from 71% in September 2025 because memory prices rose: the release lists DDR5 16Gb fixed prices up 687.5% year on year, and the BOK DRAM export price index rose from 83.16 to 289.16 over the same months. The figure is correct.
