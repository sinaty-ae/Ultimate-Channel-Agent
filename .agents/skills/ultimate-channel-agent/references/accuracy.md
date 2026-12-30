# Recommendation evaluation

Use `.\Start.cmd --accuracy-page` to open the local scorecard or run `python -B tools/agent.py hub -p SLUG --brief` with the selected goal, scope and window. The accuracy page does not initiate a search. Release tracking runs only if enabled. Keep one server open per profile.

## Topic evidence

- The engine uses titles and their aliases, local authorized transcript evidence and recurring statements in distinct description sentences. Links, chapter markers, repeated lines, standalone tags and promotional lines cannot establish recurring evidence. An isolated description mention is shown separately. A short manually entered subject can supply a topic. It cannot establish depth.
- Check the linked prior title. A title similarity of at least 0.84 triggers a 26-point penalty and an alternate prompt. An explained topic costs 16 points, a previous title match costs 9 and recurring coverage in text costs 4. Only the strongest match applies. Brief mentions carry no penalty. Missing evidence is inconclusive.
- Recheck a peer manually when needed. A short tag or duration of up to 60 seconds is only a hint. Inferred candidates stay separate from confirmed Shorts. Reports with missing format data remain exploratory.
- Analyze existing thumbnails locally. The first metadata update can keep an earlier analysis for the same channel and video. Text recognition may return no text even when the language is available.

## Ranking stability

The strongest-video test and the whole-channel test answer different questions. For the latter, omit each peer in turn, rebuild the topic set, recalculate audience counts, baselines and scores, then find each originally selected topic's rank. The watchlist stays intact. A missing rank counts as a drop. Divide the number of ranks from 1 to 5 by the number of tested topics times the number of omissions. Require two or more peer channels. Results describe the selected sample only.

## Prospective evaluation

A new tracked idea records its version, timestamp, goal, scope, topic, title, rank, evidence, opportunity score, cutoff, source, report length and available launch baselines. The provisional rule predicts above-median performance at 60 points or more. A lower score predicts performance at or below the median. Scores have no probability interpretation. The editor must choose a genuinely related upload. Link only an owned video with a verified release timestamp after recording and an ID absent from the earlier library.

- Reach compares exact 24-hour views with the median of at least three earlier exact measurements of the same format, frozen when saving. Nearby public counts cannot replace exact observations.
- Other goals use the earliest eligible completed report from the saved source and of the same length, including the release. Match at least three other videos in that report by format and calendar age band of 7–14 or 15–28 days. Use a positive median. Subscribers uses gains per thousand views with at least 100 views per video. Watch time uses hours. Course coverage uses average percentage viewed as a proxy. Balanced growth takes the median of at least three available ratios for views, subscriber rate, hours and average percentage viewed.
- A hit means agreement between the prediction and whether the observed ratio exceeds 1. Only graded uploads enter the denominator. Previous tracking entries, unknown formats, prior uploads, unlinked forecasts and insufficient samples remain separate. The scorecard groups by goal and scope. The saved forecast retains its own report conditions. List cohort sizes when comparing versions. Small, self-selected samples give limited evidence.

## Optional read access

Public top-level comments use the configured restricted Data API key with a read-only request. No OAuth bearer accompanies it. The preview skips comment pages without a key. A missing or invalid key, blocked API, unavailable video and disabled comments have different remedies. Review the latest error list instead of guessing why an older attempt failed. Keep the key inside the local application. Do not copy URLs containing credentials, raw errors, comments or private reports into other services.
