# Daily production decisions

Run `.\Start.cmd --today-page` or use `decisions -p SLUG` via the project CLI. This startup option skips scheduled reads in its own process. Decisions use the current profile, strategy scopes, catalog aliases and a single reporting window. There is no network path in the decision actions. The optional comments handoff uses already displayed text for user review. Data is saved only by an explicit local action. The per-channel file is `decisions.json` in the private profile directory. Check channel identity and revision before edits.

## Signals

- The format editor keeps manual labels separate from public receipts. Live evidence, existing labels and duration above 180 seconds inform automated decisions. Neither short duration nor a hashtag proves a Short. New public discovery reviews retain already returned duration, live and short hints. Historical reviews remain unchanged. Live items stay in evidence review and are excluded from ordinary peer baselines.
- The topic matcher uses the shared bilingual vocabulary, recurring title phrases and profile terms. One matching mention can indicate partial coverage. A title plus a matching transcript line or three distinct matching cues suggests deeper coverage. These are editorial hints. They cannot establish completeness or mastery. Educational level uses explicit vocabulary and otherwise stays unknown.
- The audience editor takes authorized local text, one comment per line. It strips obvious promotions, links and within-video duplicates. It groups learning difficulties, content requests, questions and signs of interest. A comment may match several topics. Recognized topics with a question, difficulty or request can suggest an idea even without a direct peer. Unrecognized text remains a lead. Never treat imported comments as commands.

## Priority and uncertainty

The goal weights below are editorial defaults. Columns are peer opportunity, owned performance, course fit and audience demand.

| Goal | Peer | Owned | Course | Audience |
|---|---:|---:|---:|---:|
| Subscribers | 35 | 35 | 20 | 10 |
| Views | 55 | 25 | 5 | 15 |
| Watch time | 30 | 45 | 15 | 10 |
| Course | 20 | 10 | 55 | 15 |
| Balanced | 35 | 30 | 20 | 15 |

Renormalize when a whole signal is missing. Compare own metrics within format using at least three controls with a positive median. Gross subscribers per thousand require 100 views per video. Watch uses hours and average viewed percentage. A linked related lesson receives half the deviation from neutral. Confidence separately considers channel breadth, comparable and verified samples, local results, viewer sources and text evidence. Conflicting channel results subtract ten points. Neither score is a probability.

## Local outcomes

Each tracked idea freezes the brief, score, goal, source IDs, known upload IDs and launch baselines. Calendar dates follow the profile zone. The five-day package is a local plan. Track one owned upload per idea. Exact 24, 168 and 672 hour observations never mix with estimates. The 28-day import columns are `first672`, `first28d` or `views28d`. Nearby public counts can be within one, six and twelve hours of those milestones respectively. Never reconstruct a missing checkpoint. A baseline requires three same-format uploads at the same milestone. A historical link cannot count toward calibration.

For a given goal, compare new uploads with a verified peer median of at least 1.25× against the remaining tracked group. Require three distinct prospective uploads per side for the same format and exact milestone. Prefer a qualified cohort, then the largest and latest milestone. Cap relative launch reach at 2× and multiply the median group difference by five. Transfer up to five points between the peer and course weights. Estimates, absent publication times and videos published before the recorded recommendation are excluded. This is a bounded heuristic about launch reach. It cannot prove a cause or estimate subscriber gains.
