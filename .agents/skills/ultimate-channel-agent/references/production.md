# Production workflow and measurement guide

## Production 1.107

The main board and its practice tab share a channel selection at launch. Treat the two queues as independent. Standalone review has no main-board route. Keep review edits in practice unless the user specifically asks for a real draft. For local production_ideas, distinguish original opportunity from the priority breakdown. Suggested title tests use exact 24-hour observations, direct title matches, same-format peer medians and a stable direction. Show the sample size, overlap and uncertainty. Do not attribute performance to packaging. Draft narration is editable teaching material. Supply three sourced statements for custom work or keep an outline. Check the worked example before recording. For a Short, verify the boundary flags and next cue in the recording.

This release combines the monitor comparison, project queue, calendar, review, recovery and drafting work into one local dashboard. Production does not start an independent worker. A previously enabled worker continues independently. Opening the production launcher does not request a YouTube refresh. Existing local journal settings still apply.

## Working copies and prospective targets

Use the editor for incomplete text. Keep a working copy on request, or opt in per editing session. The private production-scratch.json store survives different localhost ports. The workspace writes a separate copy when the source has changed and rejects stale revisions. Project backups exclude scratch data. Keep those files private. A board save still requires review. The copies are not board entries and have no calendar effect.

Inspect registered targets with production_review. Report registration time, definition, state and peer count. Treat the older prospect flag as a timing check only. Success requires a strictly higher result. For view milestones require at least three exact same-format peers with positive median at registration and an exact new observation. For period goals use the first eligible completed report from the chosen source with the same duration, including release day, age 7–14 or 15–28 days, three or more same-format peers in the same age band and positive median. Gains per thousand require at least 100 views per video. The period reference is determined after release. Preserve the selected rule. No scoring for mismatched title, edited production copy, unknown release instant, previous upload or missing evidence. These comparisons do not establish causal lift.

## Read-only inspection

Run from the project folder. Use a configured local slug, keeping the channel ID the same for each check.

```text
python -B tools/agent.py production -p SLUG --brief
python -B tools/agent.py production_ideas -p SLUG --goal subscribers --brief
python -B tools/agent.py production_review -p SLUG --brief
python -B tools/agent.py ledger -p SLUG --span 0 --brief
```

Remove `--brief` to see the details locally. Board data can contain private text. Keep private folders separate from code. The CLI deliberately exposes inspection actions. Use the dashboard for edits and exports.

## Interpreting monitor data

- The ledger selects successful public release samples with channel video IDs, sorted by timestamp. Failed release reads and legacy observations do not serve as endpoints. A successful release sample can coexist with a failed analytics query. The history flags partial runs.
- Span 0 uses the last two samples. Spans 1, 6, 24 and 168 target an elapsed number of hours before the latest usable reading. If data on both sides exist, the nearest endpoint must be within one quarter of the span, capped at one hour. When the history starts later than the requested boundary the shorter coverage is shown with actual timestamps. A small scheduling tolerance of 60 to 120 seconds applies to the partial label.
- Compare views on the intersection of upload IDs. Missing IDs stay missing. A net change can contain negative adjustments. New or absent IDs are counted separately. The total channel view counter is an independent observation. The subscriber counter does not identify which uploads attracted subscribers.
- The worker request counts are local records, not a balance from Google. Session start counts, recent history and channel observations can span different intervals. Do not equate opening the dashboard with a new run.

## Editorial projects

- The content calendar lists timed projects using channel time. The production board displays the existing strategy calendar separately. An overlap is based on the channel's calendar date and does not infer a time for an untimed item. Calendar views are read-only across modules and cannot move an existing experiment or create a forecast.
- The board keeps a separate schema and profile identity. Each update checks channel ID and board revision. Creating from a suggestion also checks the idea fingerprint. Reload if an idea changed. Copy unsaved edits before a local reload.
- Recommendations retain the existing goal, scope, analytics window and evidence scores. The optional Persian poker templates select editorial copy by topic only for the matching channel context. They supply titles, example questions and selected short scripts. Review examples manually. The source ranking, current draft and prior forecasts stay separate.
- A project can be in idea, writing, ready, linked or archived state. Readiness requires a title of at most 100 characters, description and review. Videos also require a hook and narration. Chapter order, text overlap, cover copy, examples, captions and call to action are advisory checks. Changing the primary copy clears editorial approval. Changing narration clears caption approval. A project may keep up to 12 earlier versions.
- The Markdown kit is a working document. Storyboard and draft SRT use only the saved narration. Include any spoken hook or call to action in that field. Draft timing takes the maximum of one second, word rate and a 19-character-per-second reading allowance per cue. Caption text wraps to two 39-character lines without breaking words. Long tokens or subtitle arrows require correction. No audio is inspected. Preserve exact timings when a source transcript exists.
- Scheduled times use the time zone selected by the user. Repeated hours require an occurrence. Nonexistent hours are rejected. The bundle follows calendar dates at the chosen wall time, preserving existing conflicting plans by rejecting the batch. The dashboard compares actual instants and marks independent plans less than one hour apart. ICS files contain future, tentative, 30-minute non-blocking entries. No invitation, notification or publication occurs.

## Outcomes and backups

- Only a known upload on the same channel and with the confirmed format may be linked once. A title hint alone cannot confirm a Short. Confirmed channel-tab metadata or a recorded duration above 180 seconds can resolve an unknown format through the existing classifier. Live and unavailable evidence is excluded.
- Day 1, 7 and 28 views are compared with the median of at least three other videos of the same format, age target and sample type. Unknown format and zero median do not yield a ratio. The highlights require exact measurements. The approximate mark shows a nearby observation with its real age. The period row is a separate dated report, with gross gains per thousand displayed from 100 views. No causality is inferred. A project predating an upload is a timing flag only. It is not proof of a registered experiment or forecast.
- Private files live under the channel directory. `production.json` contains the board, per-item revisions and a bounded activity log. The limits are 250 cards and 30 MB of compact JSON. `production-copies` stores board snapshots. Exported kits, storyboards, draft SRT and ICS use unique names under `reports`.
- Preview a backup before restore. The application checks channel, schema and the snapshot digest, reports added, removed and changed cards and asks for confirmation. A snapshot of the current board is kept before replacement. The backup does not include credentials, video files, imported analytics, monitor settings or other tools' drafts. A checksum detects accidental changes and does not establish the author's identity. Keep backups private.

## Evidence and timed sources (1.26–1.28)

The new evidence view retains the source strategy ranking. The four contributions are displayed before the repeat penalty and goal correction. Contextual peer examples are visible but excluded from the direct sample count. A measurable example requires a direct topic match, a verified Short or long format, a positive baseline of at least three other examples, and an eligible age group on that channel. An observed ratio of zero remains valid. The channel count gives each channel one vote. The above-median indication counts channels where the median of the qualifying ratios exceeds one. The sensitivity count removes all examples from the channel contributing the most qualifying uploads. This count does not re-fit the model or predict the next video.

Selected pieces use the original order. Completing a partial bundle creates a separate group. A prior active project with the same plan and offset is protected from duplicate creation. Recommendation context records the source IDs and scores on the device. It preserves any existing prediction or registered experiment.

Use `python -B tools/agent.py production_lookup -p SLUG --topic "phrase" --brief` to count transcript matches. Omit the topic for openings. Optionally select `--video ID` or `--format long`. The search matches normalized whole words, including across two adjacent timestamped lines no more than eight seconds apart. Counts represent matching starting cues. The initial display shows up to 60 videos and three matches each. A single upload can show 40 matches. A cue start is not a cut boundary. The opening includes cues that begin before 15 seconds. The question mark is a text marker, not a measure of viewer response.

Subtitle import accepts basic UTF-8 SRT and WebVTT, at most 250,000 characters, 4,000 cues and one day. A uniform signed shift of up to 60,000 milliseconds is optional. Validate after the shift. Overlap blocks attachment. Word comparison uses the overlap of normalized consecutive trigrams, or shorter word groups for short scripts, including counts. It cannot verify the recording. A difference requires acknowledgement. Check the first 20 readability warnings and inspect the original file. Formatting, comments and WebVTT placement are omitted from text exports. Edited narration makes the attached timestamps stale until reviewed again. Detaching preserves previous revisions. Source files never change. The board backup includes any attached text.

## Local verification

```text
python -B -m unittest discover -s tests -v
node tests/ui-production.cjs
```

The browser test uses a disposable local channel and needs the existing Playwright setup. It exercises mobile and desktop, both languages, drafts, outcomes, calendar, monitor navigation and backup recovery. Never use a user's actual board as a test database.

## Format coverage and recovery (1.31–1.32)

Read production_ideas with --brief for gaps by format and up to three public search suggestions each. The topic evidence counts and unique upload counts use different denominators. Do not mix formats or count an unknown format as a Short. Query history removes exact normalized phrases within the language. A preview pre-fills one query in the channel language and sends nothing to YouTube. Keep that separate from execution.

If production returns rescue, do not edit the file. Use the dashboard to review a validated snapshot for the same channel. A recover operation must be requested specifically and confirmed. A preserved .bin file contains the original board bytes, potentially including private drafts. Never publish or package this directory.

## Comparing rates (1.33)

Use ledger --span 1 for the one-hour comparison. Check actual start, middle and end times. Rates require comparable adjacent intervals (minimum ten minutes, difference at most 15% and at most one hour) and a continuous set of videos. Exclude readings with failures, large gaps and videos with a correction. Changes smaller than half a view or 5% after duration adjustment are treated as steady. The two-endpoint table can include more videos than the rate comparison. Shares reflect positive deltas only. Disclose discrepancies between counters and never infer subscriber attribution from this comparison.

## Text review, lesson examples and local playback (1.34–1.37)

Treat copy warnings as editing aids. Duplicate sentences, placeholders, chapter conflicts and stale captions are not fact-checks. The final caption may precede the end of the actual recording. Compare the final export in the browser with a user-selected file. Neither media bytes nor the media filename are sent to the server by the preview. Only caption text and the selected shift are submitted locally for review. Offsets in saved and estimated previews are temporary. To attach a correction, start from the input subtitle file, apply the shift, preview again, and obtain explicit confirmation.

For Persian poker lessons, expand the individual short-form narration before adding any draft. Project versions predating this update keep their original scripts. Use fictional showdown examples in the editor only on a complete board with two Hold’em hands. Report hand category, best five and tie-break reason. Restrict results to the cards supplied. Do not extrapolate to other variants, wagering decisions or future hands. Content remains unreviewed until the creator checks it.

## Local time and editing kit (1.38–1.39)

Preview the board's time conversions before explicitly saving. Day-only plans have no exact timestamp. Suggestions search up to four hours either side in 15-minute steps on the same local date, only for one conflicting project. Do not equate any local event with a YouTube release.

For an editing handoff, the private ZIP preview excludes sources, revisions and notes. Read and select each file. A preflight warning is not an approval. Never send these files externally without direct authorization.

## Matching project outcomes (1.40)

production_review returns suggestions for new uploads alongside measured results. Check the publication timestamp, format and video ID, especially when multiple matches exist. An alternate title can yield a suggestion but does not pass the exact primary-title check for a registered target. Never report a match as an actual link until the user saves it.

Compare two distinct saved ideas with `python -B tools/agent.py production_compare -p SLUG --scope direct --goal subscribers --format short --left KEY --right OTHER_KEY`. Use keys from production_ideas with the same scope, window and goal. Only direct videos with eligible baselines that share a channel, age band and format appear side by side. Shared uploads count on neither side. Treat views as observations, never a forecast of subscriber gains.

In production_ideas use history[key] to separate title or substantial speech matches, passing mentions, and pre-registered trials originating from the same key. An exact first-day mark uses other nonmatching entries from the same source and format. The absence of text matches is limited by incomplete transcripts. This section never adjusts the score and a trial can also appear in observed history.

In the archive, choose Select Short excerpt outside the editor. The passage is an editable local copy of indexed transcript lines surrounding the hit, with a provisional title and citation. The next cue start is not a cut end. Do not claim a clip was rendered. Editor searches still insert only citations. Recheck the recording, titles, permission to reuse and context before use.

Profiles without statistics can start a new project from a profile topic or custom theme. Guided exercise, comparison, story and claim review are editorial templates. Use only blank fields, never assume that a draft is verified, and respect the profile's language. Existing sources and narration remain separate. If the owner sets a channel ID for an existing offline-only profile, the board and scratch files have separate review steps. These actions require explicit local confirmation. Never attach a file from a different channel or assume that a blank channel proves ownership.

Compare monitor readings with the session shortcut or two exact timestamps. Separate the channel counters from video sums. Use comparison.cohorts to reconcile matched net views across videos with no decreases, continuous videos with at least one drop, and videos absent from intermediate readings. Cohort membership depends on the selected interval. A lower intermediate counter need not mean a negative net change or reveal its cause. No per-video subscriber attribution follows from this history. A gap in a plotted line does not erase the actual observations on either side.

## Concurrent changes

A stale save of a new or edited project cannot replace a newer board. For a matching profile the local UI can compare the saved version, editor baseline and unsaved input. Disjoint fields can be combined. Resolve each overlapping field explicitly or open the current text as a separate draft. The transfer only reopens an editor. Saving again is a separate step, with another revision check. The new draft drops review approvals and pauses scratch autosave. For an inactive or missing project only a new draft is offered. Restoring a complete archived version remains a separate operation.

## Comparing saved uploads

Use `production_review -p SLUG --brief` to see upcoming observation targets, checkpoint coverage and consecutive batches by format, age and exact source. A date for a target is a measurement window, not a promise that a background process will deliver an exact reading. Distinguish exact vs near observations. Include newer omissions, gaps, publication dates and available alternative batch sizes. Highlight changes of direction. These are groups of releases and may cover different calendar durations.

Use `production_pair -p SLUG --left VIDEO_A --right VIDEO_B --hours 24` to compare two saved uploads. Exclude both from the shared cohort. Inspect baseline.rows, low and high before reporting a ratio. When the source, age or format do not match, do not report the difference as a comparable change. Caption opening cues describe the content. They do not isolate what caused views. Eligible same-window subscriber totals are distinct from first-day measurements. For pre-release targets set in 1.76 and later, an exact source match is required. Earlier targets retain the rule recorded when they were created.

For uploads or project titles, open Ctrl+K and select the correct category. Name and ID search operate only on the current profile. A rehearsal sees only its practice projects. Closed rehearsal sessions do not preserve projects. If no saved profile is usable, practice provides a temporary writing desk. Check `list --brief` before assuming a channel is missing. Do not repair, reseed or replace affected folders by default.

## Briefs from saved requests

Use the viewer requests panel on Projects or the `production_audience` command with the selected profile. It uses existing local material only. Matching is heuristic. The count covers saved question, difficulty and request lines after removing normalized duplicates per video. It cannot count people or infer demand among silent viewers. A single line can name more than one topic. Peer feedback and statements of interest are excluded. Course continuation without a topic stays unassigned.

Only dictionary and profile labels can seed an outline. Where an earlier lesson has teaching evidence, check it from the cited time, which is the first mention. Raw quotes and contact details from comments are excluded. Both draft formats open unsaved. The Persian editorial templates include worked examples for some poker topics. Check those examples and the lesson before approving any text.

## Comparing saved runs with uncertain history

Read the quality field in `ledger --brief` first. The dashboard inspects existing receipts without changing monitoring or resaving the journal. Identical rows at the same time count once. Unusable timestamps, conflicting readings, malformed counter rows and future times are flagged. The chart breaks at timed conflicts. A missing time cannot be placed on the chart. With a warning, treat totals as observations from usable readings only. Missing request counts stay unknown. A channel mismatch or unreadable file blocks comparisons. Do not repair or discard the original without the user's approval.

## Retrospective topic baselines

Use `production_ideas --brief` to see ownCoverage. A single upload can explain several suggested topics. Report distinct uploads and topic matches separately. Inspect the reference field for each direct title or transcript match in the full response. The three overlapping groups share the same source, format and exact 24-hour age. The first includes all eligible peers. The second requires a verified release timestamp and a first day ending by the target's publication. That filter says nothing about when the file was imported. The third uses peers with saved transcript evidence. Each median requires at least three examples. A change of position relative to a median is a reason for caution. This descriptive comparison does not change recommendation scores.

## Comparing saved Studio and API sources

Use `python -B tools/agent.py production_sources -p SLUG --brief` to find the newest matching pair, optionally with `--window WINDOW_KEY` for a specific period. Check that the selected dates are the ones requested. Compare channel totals separately from rows with the same unique content ID. Delta is API minus Studio. A missing value is never zero. Exclude duplicate and unkeyed rows, and do not sum percentages. No online requests or writes are needed.

## Subscriber flow

Use `production_flow -p SLUG --brief` with the selected period key in `--window`. The brief returns up to three peak activity days. The full command includes all valid daily observations. Net is gained minus lost. Movements add gains and losses and do not measure unique people. Never label users, infer fraud, or infer the cause of an unusual day from counts. Keep unmatched channel totals separate from format-level results. Do not assign missing days a zero.

## Finding the movement map

Open Production → Monitor runs. Under the time controls use **Show map** for the selected interval, including Last two. **Map this session** expands a shorter range when the current monitor has additional readings. Choose a column by its end time to sort, then choose a title for its trace. Missing measurements are unknown. Do not assign channel subscriber movement to a video.
