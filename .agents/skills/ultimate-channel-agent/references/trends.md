# Local trend radar

Run commands from the project root and replace SLUG with the selected local profile. The profile needs a channel ID. Open Competitors → Trend radar in the dashboard or run `.\Start.cmd --radar-page`. Use the channel's actual language for comparison, even when presenting results in another language.

## Read the evidence first

```text
python -B tools/agent.py radar -p SLUG --days 7 --brief
python -B tools/agent.py radar -p SLUG --days 14 --format all --market fa
python -B tools/agent.py radar -p SLUG --days 30 --format long --market global
```

All three commands use local state and leave the watchlist untouched. Read `at` as Unix seconds and state the time zone. `current` counts relevant non-live public uploads in (start, at]. The previous interval is (prior, start]. Both have the same duration in seconds. The chart goes from old to new in 1, 2 or 3 day bins. A video can illustrate more than one topic. Never sum all topic counts to estimate total uploads.

- Use `--market all` for pooled evidence, `--market fa` for likely Persian channels and `--market global` for other channels. Language is estimated from public title text and channel clues. It can misclassify multilingual titles or other languages using the same script. It does not identify viewer location. The same channel goes into one language segment for both periods. `segments` includes the source, coverage, active and publication counts. Coverage, topics and alerts are computed for the selected market. A pooled pattern can disappear when the markets are separated.
- The report uses comparable tracked channels observed on the latest successful scan. A relevant upload in the last 30 days is required for active status. Quiet sources remain available for the historical baseline. A failed or missing scan, or a scan at least 36 hours old, suspends trends and alerts. For a requested refresh, use the existing read-only monitor flow. There is no background job when the dashboard is closed.
- Formats are all, long, short and unknown. Short requires manual confirmation. Unknown includes short hints. Cross-format counts in all describe publishing frequency, never a comparison of view totals.
- Coverage requires the public sample to reach the beginning of the previous interval or contain the full known public video count. Any uncovered source makes topic comparisons partial. Show observed examples and suppress a growth conclusion. The current playlist sample is bounded, so larger windows can be incomplete.
- Match complete topic aliases in both languages for poker. For any niche, repeated two-word phrases can qualify across two channels. This is a local title heuristic. It cannot infer spoken content or platform search demand.
- A content gap requires a nonempty local catalog, no matching title or alias, and two or more current channels. A single-channel idea is only a lead. When reporting, mention the matched phrases, channels and dates, then suggest an original test. Do not copy the competitor's script or imply guaranteed growth.
- New or rising requires complete coverage, at least two channels, at least three current videos, at least two additional uploads and a count at least 1.5 times the previous period. Use “new in this sample” for a zero baseline. A zero baseline cannot produce a percentage.
- Acceleration requires three actual observations. Each interval spans 30 minutes to 27 hours and their duration ratio is 0.67 to 1.5. The first interval needs at least 20 additional views and the next at least 100 at double the prior hourly rate. The most recent observation must be from this scan. An early breakout requires the monitor's verified age and format comparison in the first 48 hours. These alerts describe different evidence.
- The full result contains `topics[].evidence` and `peers[].examples`. Use video IDs to link to public examples when needed. The brief result omits these lists.

## Discover peers

The pool deduplicates by channel ID, omits self, hidden, tracked and blocked channels, and separates older examples from recent activity. Reviews expire after eight days. The recent sample covers up to 24 uploads per review within the last 90 days. An educational peer needs at least two matching uploads, two teaching cues, 35% topical share and similarity of at least 30. One or more matches must be within the last 30 days. Since 1.6 a lesson needs explicit evidence in at least one matched title. If other identified genres make up more than half of the 90-day sample, the channel needs review. The title classifier detects lessons, comedy and other entertainment, stories, tournaments, quizzes and promotions. It can leave a title unclassified. A teaching hint from metadata is weaker than an explicit title. Genre markers such as comedy can overrule it. These are local text rules with no audio inspection. The per-channel mix covers the whole recent sample. The lesson count only covers relevant titles. A qualifying same-language creator is direct. Another language is a reference. Other matches can be practice sources or reserved for inspection or historical context. With matches only 31–90 days old, a channel is quiet. A high score alone does not make it an active competitor.

Similarity uses topical fit (40), teaching cues (25), language (20) and overlap (15). Monitoring priority sums four separately rounded components. The score is a heuristic, independent of subscriber count. Only distinct relevant uploads within 90 days contribute to reach, recency and consistency.

- Fit contributes 45% of similarity.
- Reach contributes up to 25 points. Use the base-10 logarithm of one plus median public views, divide by four and cap at one. Scale by the number of available counters divided by three, capped at one. Missing counters are omitted. An observed zero is valid.
- Recency contributes up to 20 points, falling linearly to zero at 45 days.
- Consistency contributes 2.5 points per distinct seven-day period with a match, counted backwards from evaluation time and capped at four periods.

Only when the user requests public discovery, use one or both public phrases. Never send profile notes or internal analytics.

```text
python -B tools/agent.py radar_expand -p SLUG --online --fa "PUBLIC_FA" --en "PUBLIC_EN" --variant-fa "EXTRA_FA" --variant-en "EXTRA_EN" --brief
```

Each main phrase uses three search orders with up to 20 results each, followed by public metadata reads. Optionally repeat `--variant-fa` or `--variant-en` up to twice per enabled language. Each distinct extra phrase adds one relevance search, for at most 10 search calls in total. The dashboard starts this workflow only when Search YouTube is pressed. Opening discovery and selecting phrases are local. The latest batch updates its run in history. Check its time and terms. `unique` counts distinct candidates, `checked` counts selected channels, `saved` counts successful reviews and `new` lists successful IDs absent from retained review, exploration and lead history. `newGroups` and `newFiltered` describe the outcome at the time of the run. The current list can differ as evidence expires, a channel is hidden, or it is added to monitoring. A failed search can leave the prior result visible. The first batch reviews up to 12 channels outside the regular list. Further eligible IDs and their evidence are queued locally. For each channel, up to three distinct search hits outside the recent sample are checked for public visibility and ownership in one shared batch. Relevant historical lessons may appear as examples. They never increase a recent activity score. The extra pool keeps at most 240 local reviews, independent of automatic discovery and its schedule.

## Discovery quality (1.9)

Use `python -B tools/agent.py radar -p SLUG --days 7` for full `chains`, `subscriberGrowth` and `versions`. The brief response omits per-channel and phrase detail. Preview and submission use the same commands as 1.8 below.

- Only smart searches with Persian as the sole language apply both Persian gates. All smart searches apply topical screening. The first gate groups public search titles by channel and requires at least one plausible match before requesting details. The second gate for Persian-only smart searches checks the retained upload sample. Prefer the last 90 days and use older titles only if no recent data exists. At least half the usable titles must have Persian evidence. Hashtags and links alone cannot qualify. Bilingual searches and classic rechecks remain available for multilingual sources.
- Read `early`, `earlyReasons`, `known`, `late`, `new`, `newGroups` and `pending` separately. A channel can be new to the cache and still be filtered out. No profiles of early rejects are saved. The exclusion counts across terms can overlap. Use `screened[].stepIds` to identify a specific term, language and search order. Use the channel ID for unique totals.
- Query grades are provisional until the queue is empty. The score is a weighted mean over unseen candidates including rejected results. Direct contributes 100, practice 60, reference 50, quiet 25 and inspect 10. Others contribute zero. A non-Persian channel contributes zero in Persian-only mode. There is no positive score if a query returns only known IDs. Compare recorded and adjusted grades separately. Full cohort re-evaluation can change the adjusted grade. This heuristic is neither a probability nor a benchmark of accuracy.
- Reuse evidence from completed matching seeds and languages for seven days. A score below 10 with at least three new candidates lowers priority. A source and search order with at least two such samples also receives historical weighting. Successful queries can produce additional public phrases for local preview. The user must still select and run a stage. Never submit the entire suggestion pool.
- The chain records stages, coverage, recorded direct count, current automated direct count and simulated retained peers. Use `full` before drawing conclusions. A 1.8 simulation only sees retained examples and verified titles. Label its screening counts as estimates. In 1.9, use recorded early and late exclusions. Only real searches contribute to versions. Never add raw unique counts from different stages or infer total quota savings from fewer channel reviews.
- A newly created candidate requires a known creation date under 90 days and two recent related uploads. A small candidate requires a visible subscriber counter below 1,000 and two recent uploads. Rising publication activity needs complete two-window coverage, at least three related uploads over the latest 30 days, a gain of at least two and at least 1.5 times the prior count. Do not divide by zero. Subscriber gains use two public watchlist counts separated by 1–7 days, the latest no older than two days. Size, age, publication activity and subscriber growth are distinct.

## Smart discovery (1.8)

Start locally. Supply one or both public phrases. Use only a profile whose saved context is relevant to the question.

```text
python -B tools/agent.py radar_plan -p SLUG --fa "PUBLIC_FA" --budget 3 --brief
python -B tools/agent.py radar_plan -p SLUG --fa "PUBLIC_FA" --budget 3
```

The brief output shows the recommended steps. The full preview lists available alternatives. A step identifies a language, a public phrase and a mode. A phrase may have several distinct modes. Check each selected term and the archive date. Only execute the selected IDs on an explicit public search request. Repeat `--step` for additional approved choices. Reuse exactly the same inputs and cap.

```text
python -B tools/agent.py radar_scout -p SLUG --fa "PUBLIC_FA" --budget 3 --plan-id PREVIEW_ID --step STEP_ID --online --brief
python -B tools/agent.py radar_next -p SLUG --cursor CURRENT_CURSOR --online --brief
python -B tools/agent.py radar_plan -p SLUG --parent COMPLETED_RUN_ID --budget 3 --brief
python -B tools/agent.py radar_scout -p SLUG --parent COMPLETED_RUN_ID --budget 3 --plan-id NEXT_PREVIEW_ID --step NEXT_STEP_ID --online --brief
```

- The examples show separate actions. Run `radar_next` only for an outstanding queue. It reviews up to 12 additional channels without running another search. The cursor changes after each batch. Use a completed run ID as parent for an optional follow-up. Stale previews require another local preview.
- Public title evidence from the channel and retained eligible peers informs the phrases. This is a local rule-based process. Persian-language candidates include Finglish and aliases. The archive mode asks for high-view videos published before UTC midnight 365 days back. A historical example cannot establish current activity.
- After productive results the next stage prioritizes topics from new peers. With no qualifying discoveries it tries different terms. No step runs in the background. Smart discovery skips known and queued IDs before requesting their details. Use classic discovery to recheck older channels.
- The default is three searches per stage, at most six. Chains have at most three stages and twelve searches in recorded stages. Each selected step makes one search for up to 20 results. Public metadata reads are additional. A local per-profile ledger counts up to 24 smart search attempts in a rolling 24-hour window, including failures. It does not reflect remaining Google quota. Classic calls do not debit this ledger. Retained matching language/term/mode combinations are skipped for 24 hours and within the same chain. A completed step with no unseen channels in the last seven days is deprioritized and omitted from automatic picks.
- Report `discoveryStats[].direct` and `rate` as recorded automatic new direct channels and their share of successful reviews. A missing denominator yields no rate. `perCall` divides by recorded search calls. A pending queue makes these metrics provisional. Avoid comparing percentages from different samples as accuracy gains. Manual corrections remain separate. Use `steps` for per-query outcomes and `outcomes[].routes` to see which searches found a channel. Multiple steps may match one channel. Never add their counts together. A missing verified video ID means there is no example to link.

## Exercises and language scope (1.7)

A public title may present a task even when it lacks a teaching phrase. Poker profiles check contextual decisions, hand comparisons, probability questions and choices. Other profiles use explicit audience choices with topical evidence. Promotion, comedy and unguided quiz markers take precedence. An explicit explanation can count as a lesson with an exercise. An unguided exercise counts as a drill. Compute practice totals from relevant recent uploads. Display one representative link per exercise type. Do not add practice totals to lesson totals.

When teaching evidence is the only missing requirement for an active peer, classify as `practice` if at least two distinct exercise titles cover at least 35% of the 90-day sample by upload count and at least one exercise was published within 30 days. This is a source of examples. It does not establish a direct competitor. Following a practice source adds it to the indirect local list only on request.

A search with one language sends only that language's active phrases. With both languages the preferred group comes from the channel profile, independent of dashboard locale. Order review candidates by title language group first, then novelty, direct match, score and stable ID. Keep the remaining queue. This changes ordering without adding calls. For search and display, the language heuristic separates Persian-script titles from others. This is an estimate, including for mixed, Arabic-script and English titles. It does not detect spoken language.

The latest `languages` breakdown covers successful reviews, including rechecks and filtered channels. Use the matching retained public sample from that run, preferring recent titles. Missing, replaced and expired samples are unknown. Language filter counts are based on the currently displayed pool and search criteria. For a fair comparison, use only new channels from the same run with complete evidence. Distinguish the five displayed groups from excluded and archival rows.

## Queue, comparison and corrections (1.6)

The dashboard offers phrases derived from the channel's public upload titles. Bilingual topic aliases and repeated word pairs supply candidates. The displayed count measures matching titles. Additional generic prompts have no count. Only the displayed, selected phrases should be used in a search. Never submit private information.

For a requested next batch, use the exact current `queues[].cursor` once. Each step reads public metadata for at most 12 candidates, contacts no search endpoint and retains the original search grouping. A failed operation leaves the last successful batch intact. Never guess a cursor. When an older version has a missing count and no saved IDs, `radar_recover` submits the previous phrases again and excludes previously reviewed results. Results may differ. Use `history[].run` for that legacy action only.

```text
python -B tools/agent.py radar_next -p SLUG --cursor CURRENT_CURSOR --online --brief
python -B tools/agent.py radar_recover -p SLUG --cursor LEGACY_RUN --online --brief
python -B tools/agent.py radar_feedback -p SLUG --peer CHANNEL_ID --choice inspect --brief
python -B tools/agent.py radar_feedback -p SLUG --peer CHANNEL_ID --choice auto --brief
```

Search receipts retain the most recent 20 runs plus any older unfinished runs. Outcomes are frozen per batch. A continued search accumulates outcomes without another search. Read `at` as search time and `lastAt` as the most recent batch time. Compare an individual run's original automatic results with `comparisons[run].groups` only if all its new IDs still have the original fresh evidence. New watchlist entries, later reviews or missing evidence can invalidate coverage. Time since upload can affect the decision. Report changes in counts, not accuracy. Older versions only have aggregate decisions. History and feedback stay in the local profile.

Only save a correction at the user's request. Choices are direct (+8), reference (+4), practice (0), inspect (−8), ignored (hide and zero priority) and auto (reset). Scores stay within 0–100. The decision applies to this channel ID and profile on subsequent rankings. It does not train a model. Only recent matches can receive an active classification. Hidden and blocked candidates cannot be promoted. No correction subscribes, adds to the watchlist or updates YouTube.

## Local changes on request

Use IDs from the current result. Pass the same days, format and market to change an item in a filtered view. Topic pins are shared. Read status is specific to the market. Use --no-enabled to undo a mark. Follow only a qualified channel when requested. This adds it to the local watchlist with a 12-channel limit. It does not subscribe on YouTube. Sampling starts at the next scan.

```text
python -B tools/agent.py radar_mark -p SLUG --days 7 --mark pins --item TOPIC_ID --enabled
python -B tools/agent.py radar_mark -p SLUG --days 7 --mark read --item ALERT_ID --enabled
python -B tools/agent.py radar_follow -p SLUG --peer CHANNEL_ID
```

Pins sort current matches first. A topic absent from the current window does not appear solely because it was pinned. Alerts are recalculated locally. New evidence may create a new alert. Each profile retains up to 400 identifiers per mark type.

## Discovery routes in 1.10

`radar_plan` previews channel and recent-upload modes, anonymized topic variants from confirmed public peer titles, named source channels, prior repeat shares and reserve terms. For manual use, select step IDs and the plan ID as before. On an authorized `radar_scout`, add `--adaptive` to allow a spare or `--read-links` to follow public YouTube references. The CLI leaves both off by default. The dashboard exposes switches. A fallback only consumes one of the selected remaining regular slots in the same language. Check the actual term, replaced term and trigger on the saved step. A final empty search cannot cause another call. Previous zero results, and repeated routes with at least four hits and 70% known results, are deprioritized in matching seven-day cohorts.

The reference pass reads up to four public peer profiles, twelve verified public uploads, twenty linked video IDs and four YouTube handle resolutions. It admits up to twelve distinct linked channel candidates. It never navigates the supplied URLs. Descriptions remain in memory. Confirm upload language and topic before promoting a lead. Small instructors have fewer than 1,000 known subscribers, an explicit educational match within 90 days and a relevant upload within 30 days. Read counts include successful stage and queue operations, separate from Google quota units. Earlier missing names cannot be recovered. The local 20-run retention and pending-queue exceptions apply.

To build a new profile's optional fixed reference, independently label recent reviewed channel IDs in a private JSON object mapping each UC ID to a boolean for active direct competition. Include both classes. Run `python -B tools/agent.py radar_baseline -p SLUG -i LABELS.json --fa PUBLIC_TOPIC` once locally. Use --en for an English cohort. The frozen file lives beside the profile's rivals.json. Inputs must be available from the past day. The command refuses to overwrite a cohort. `radar` scores the frozen evidence with the current classifier at the original timestamp. Inspect errors and use matching cohort keys when comparing releases. Precision is TP/(TP+FP) and recall is TP/(TP+FN). Undefined ratios are null. This checks retained-sample classification only. It cannot assess unobserved creators, unseen search results or overall discovery recall.

## Discovery health in 1.11

- `python -B tools/agent.py radar -p SLUG --brief` returns the local health view. Per-route post-screen counts are recorded at search time. Different steps can overlap. Use run totals for unique channels. Older receipts are estimated from stored per-route counts. Do not assign new results to an older run.
- Inspect `python -B tools/agent.py radar_plan -p SLUG --fa "PUBLIC TOPIC" --budget 6 --brief` locally. Compare the selected terms and listed reserves. A release window with time zero means available now. Other times are Unix seconds. The 24-attempt rolling day is a local limit shared by smart searches on a profile.
- For an explicitly requested online `radar_scout`, pass the original topic, budget, plan ID and selected step IDs. CLI options are opt-in. `--adaptive` redirects a later regular slot after a repeat, zero passes or at most one in five passes with at least five new IDs. `--deep` permits one page-two request from a productive route with two or more passes and a continuation, using a remaining same-language slot. No continuation is saved. Neither option expands the user's cap. Turn both off for exact execution.
- `--read-links` reads public descriptions from up to four qualified peers and three public uploads each. Add `--extend-links` to allow up to eight uploads per seed and a second hop from up to three relevant channel descriptions. At most 20 linked videos, six handles or usernames in extended mode, and 12 candidate channel IDs are looked up. Only recognized YouTube IDs are resolved through the read-only reader. No third-party URLs are opened. Only public source attribution is retained from the descriptions.
- Compound poker names are hints. Check for topic drift, advertising, relevant public uploads and evidence of Persian titles before reporting. Only a currently flagged early exclusion is eligible for explicit online review. Use `python -B tools/agent.py radar_recheck -p SLUG --cursor RUN --peer UC_ID --online` with the exact IDs in `health.leads`. This uses channel, playlist and video detail reads, never a search. New evidence is stored separately without changing the historical outcome, adding a watch or publishing anything.

## Peer profiles and testing in 1.12

Run `python -B tools/agent.py radar -p SLUG --brief` locally. Read `insight.cards`, `insight.own`, `insight.weights` and `insight.lab`. Dossiers include UC IDs, names, source terms, earliest retained observations, separate previous and automatic classifications, decisions, selected public uploads and counters. Up to 48 events and 90 points per channel are retained in the private journal on ordinary writes. It is bounded to 800 IDs. Reading the radar does not rewrite receipts. Available old records can be reconstructed at read time. Missing historical facts stay unknown. Removed channels stay hidden.

### Score and momentum

- The six weights are 25 for percentage of topical uploads, 20 for estimated title-language alignment, 15 for active posting weeks (saturates at eight), 15 for median public views (log scale saturating near 10,000 with at least three readings), 15 for subscriber growth (saturates at 1 percent per day) and 10 for lessons among relevant uploads. The audience proxy measures titles only. Weights are a starting heuristic. The score is a weighted mean of known inputs on a 0–100 scale. It requires two relevant uploads and at least 55 percent coverage. Confidence is low below five matches or 70 percent coverage, high at ten matches and at least 95 percent coverage, otherwise medium.
- Counters need dated endpoints separated by 1–30 days, a fresh latest counter, and a positive baseline to calculate percentage change. A missing reading is not a zero. The chart can still show earlier observations even if growth is unavailable. Each side of the channel comparison shows its own timestamp.
- The publication chart ends at the sample time. Three 30-day windows show observed relevant and total uploads. A complete window needs a sample less than eight days old reaching the window boundary, or the whole public catalog. A topic shift requires three observations per adjacent period. A change of 25 percentage points flags focus or decline. Moving away requires at least 50 percent relevance falling to at most 15 percent. A return requires two relevant publications on each side of an empty middle period with coverage back to 90 days. An old classification can change without a new upload.
- Emerging requires an active same-language educational source, two recent relevant uploads and two signals. Signals are accelerated posting, increased focus or return, positive subscriber change and a recent median already at least 1.5 times the previous positive median (three view readings in each period). At least one of the last two signals is required. This is not a matched-age velocity measurement.

### Feedback and forecasts

Manual direct and ignored decisions can re-rank candidates within the same group when two distinct channels support the same repeated title cue. The automatic class and score stay independent. Reverting to automatic removes that vote. Search history uses up to 30 days of retained completed runs for the same normalized query and language scope. Recent results count more. Two independent votes are required for a query preference. Repeated terms from the user seed are excluded. Results with 60 percent or greater Jaccard overlap across at least three retained IDs per route are deferred when alternatives exist. `forecast.ids` can include currently unavailable slots. Only a fresh validated selection is executable. Drafts never authorize reads.

### Fixed post-review test

Use an explicitly prepared JSON map of saved UC IDs to true or false. Label direct peers by independent review before testing. With the appropriate query language and saved evidence less than a day old run `python -B tools/agent.py radar_lab -p SLUG --fa "PUBLIC TOPIC" -i labels.json --brief` once locally. A maximum of 100 labels is supported. A separate immutable `peer-lab.json` holds the evidence, reference labels and prior outputs. The original `discovery-benchmark.json` remains independent. The lab tests classification using retained uploads and the configured language gate after retrieval. It cannot measure search coverage, recover missing results or prove general accuracy. Compare runs only with the same evidence key. Do not copy labels, private observations or images into project sources.

### Public reads and images

Opening a profile is local. The optional Compare action refreshes one current saved discovery by ID and observed timestamp. It reads a public channel, playlist and up to 24 uploads. It does not subscribe or spend a search slot. Old receipts remain immutable and refreshed evidence is excluded from historical same-sample comparisons. Stored thumbnails and avatar files are served locally. The explicit Videos action reads the YouTube profile and up to three public covers with bounded image sizes. It never follows links from descriptions or submits local analytics. Use the existing watchlist controls to refresh monitored channels.

### Content strategy in 1.13

The strategy action reads the active profile and a single saved reporting window. The default is the most recently ending report. Catalog coverage includes all local titles and aliases regardless of the window. No library means unknown coverage. Ignore posts, live streams and unverified own formats. Discovery uses exact matching upload IDs in the current direct or other-language group. Watch mode uses relevant direct watchlist videos from eligible or quiet channels. Exclude stale evidence (8 days), uploads older than 90 days, future uploads and the owner's IDs. Never merge scopes.

For each video use other uploads from the same channel and format. For peers measure age at observation in whole days, grouped as 1–7, 8–30 or 31–90. Treat unknown format results as exploratory. For owned videos use first-day views when at least four and at least 75% of videos in a format have them. Otherwise use report-window views for the entire format. Missing values remain missing. Divide by the median of at least three other valid values with positive median. Flag outliers only with at least four controls, 2× median or more, and excess of at least ten views and three median absolute deviations. Compare normalized indices with sample counts. They are descriptive and measure neither velocity nor market share.

Rank topics by breadth (5 points per channel plus 5 per measurable channel, capped at 30), depth (2 per upload plus 3 per measurable upload, capped at 15), relative views (up to 20), recency (15 through 14 days, 10 through 30 days, then 5), a possible gap (10) and a match in the saved channel plan (10). For relative views cap each channel's median at 2× before taking the median across channels and multiplying by ten. Limit the result to ten points for a single measured channel. Halve the ceiling if no measurable title focuses on a single recognized topic. Fewer than two measured channels means limited evidence. Channel medians below 1× and at or above 1.25× together indicate mixed results. Scores express production priority only.

The dashboard measures thumbnails from a 48 by 27 pixel canvas in memory. Brightness uses weighted RGB, contrast uses its standard deviation and saturation uses the average fraction of RGB range over the highest channel value. Thresholds are 120, 60 and 45% respectively. Warm covers have over 12 percentage points more red-dominant than blue-dominant pixels at a channel difference above 32. For titles strip hashtags, then check question marks, digits, length up to 45 characters, explicit choice and teaching cues. Compare median relative views with at least three measurable examples per side. Suggest a test only when the feature median is at least 1× and the positive difference reaches 0.15. Selected cache samples are not random. Topic, timing and format can explain an apparent effect. Check the per-channel or own-format slices. Never infer CTR or identify people from a thumbnail.
