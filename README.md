# ![Ultimate Channel Agent](docs/showcase/banner.webp)

<p align="center">
  <a href="#first-run-on-windows"><strong>Quick start</strong></a> ·
  <a href="#feature-gallery">Gallery</a> ·
  <a href="#user-guide">Guide</a> ·
  <a href="README.fa.md" lang="fa" dir="rtl">فارسی</a>
</p>

**Ultimate Channel Agent** helps you decide what to film next. Explore a YouTube Studio report, write a script and turn it into a narrated video in [Content Studio](docs/CONTENT-STUDIO.md). Try it locally with a topic or sample data. No account or API key is needed to start.

**2.7.0** · Windows · Python 3.11+ · [13 languages](docs/LANGUAGES.md) · [Source-available license](LICENSE)

**Windows · Extract the whole ZIP and double-click [Start.cmd](Start.cmd).** Keep the console open while you use the dashboard.

![A 15-second tour of the channel report, video rankings, storyboard and locally rendered northern lights video](docs/showcase/tour.gif)

*15-second tour · Real app, sample data. Frame Atlas is a fictional photography channel.*

## First run on Windows

1. Choose **Code → Download ZIP** and **Extract All**. Keep the `.agents` and `tools` folders together with the launcher.
2. Double-click **[Start.cmd](Start.cmd)**. If prompted, install Python 3.11 or later and open it again.
3. Follow the guide in your browser. You can start before connecting a channel.

Want to try the app with sample data? [Start-Demo.cmd](tools/optional/Start-Demo.cmd) opens an optional offline session. Work from the demo is discarded when it ends.

New installations store private data in `ultimate-channel-agent-private` beside the project. Upgrades reuse the existing private folder. See [storage and upgrades](docs/LOCAL-GUIDE.md#upgrading). Copies sharing a parent directory can share this data. To isolate a copy, set `UCA_HOME` to a separate absolute directory outside the source before launch.

**Personal use.** Individuals can use the app free of charge for their own channels, including monetized channels. Companies, agencies, client work, resale and hosted services require prior written permission. Read the [license](LICENSE) and [terms](docs/TERMS.md) before use. Optional services and models have their own terms and may cost money.

**Optional connections.** Live YouTube access requires your own Google Cloud project and desktop OAuth client. Upload requires a separate review and consent. No shared credentials or Google approval are included. Review [privacy and data deletion](docs/PRIVACY.md), [dependencies](docs/DEPENDENCIES.md) and [security](docs/SECURITY.md) before connecting. For source checks and changes see [contributing](docs/CONTRIBUTING.md).

## Feature gallery

### Find the video that stood out

Which upload drew the most views? The northern lights tutorial led Frame Atlas with **50,438 views**. Check the original report and compare the video with others in the same format.

<p align="center">
  <a href="docs/showcase/dashboard.webp"><img width="404" src="docs/showcase/dashboard.webp" alt="Channel overview with daily views, watch hours, net subscribers and a suggested clip"></a> &ensp;
  <a href="docs/showcase/analytics.webp"><img width="404" src="docs/showcase/analytics.webp" alt="Video insights compare the northern lights tutorial with similar uploads"></a>
</p>

<details>
<summary><strong>Watch the assistant in action</strong> · 9s</summary>

![The local assistant finds the most watched video and opens the table behind its answer](docs/showcase/assistant.gif)

</details>

### Choose the next topic

The six channels in Trend radar posted **18 videos about night photography**, up from six in the previous period. Save the topic, then use [AI Hub](docs/AI-HUB.md) to compare ideas from different models.

<p align="center">
  <a href="docs/showcase/competitors.webp"><img width="404" src="docs/showcase/competitors.webp" alt="Trend radar compares night photography across two periods and six channels"></a> &ensp;
  <a href="docs/showcase/ai-hub.webp"><img width="404" src="docs/showcase/ai-hub.webp" alt="AI Hub lets you choose local Qwen or connect GPT, Claude and Gemini with your own API keys"></a>
</p>

<details>
<summary><strong>Watch how to save a topic</strong> · 9s</summary>

![Compare night photography with light trails and save the first topic in Trend radar](docs/showcase/radar.gif)

</details>

### Make the follow-up

How long should you expose a shot of the northern lights? Follow the two-second tip from the brief to the finished scene. Adjust narration and music in [AI Voice Studio](docs/CONTENT-STUDIO.md) before rendering on your computer.

<p align="center">
  <a href="docs/showcase/studio.webp"><img width="404" src="docs/showcase/studio.webp" alt="Northern lights storyboard, scene preview and video thumbnail in Content Studio"></a> &ensp;
  <a href="docs/showcase/voice.webp"><img width="404" src="docs/showcase/voice.webp" alt="AI Voice Studio controls for pacing, narration and lowering music during speech"></a>
</p>

<details>
<summary><strong>Watch the video take shape</strong> · 14s</summary>

![Draft a script, review scene timing and audio settings, then render the video and export captions locally](docs/showcase/studio.gif)

</details>

### Set up your workspace

Choose the [interface language](docs/LANGUAGES.md) independently of your script. Keep profiles on your device and make an [encrypted Windows backup](docs/LOCAL-GUIDE.md).

<p align="center">
  <a href="docs/showcase/languages.webp"><img width="404" src="docs/showcase/languages.webp" alt="Language picker with 13 interface languages and examples of right-to-left and left-to-right layouts"></a> &ensp;
  <a href="docs/showcase/privacy.webp"><img width="404" src="docs/showcase/privacy.webp" alt="Local processing and encrypted Windows backups for profiles, reports and notes"></a>
</p>

## User guide

[Guided start](#guided-start) · [AI Hub](#ai-hub) · [Local assistant](#local-assistant) · [Launchers](#choose-where-to-start) · [Production](#production-with-a-practice-tab) · [Competitors](#competitor-monitor) · [Storage and QA](#storage-and-qa)

## Language and narration

Use the globe in Guided start or the sidebar to select a language. The first launch follows your browser. The main workspace remembers your selection on this device. The interface and your content can use different languages.

**AI Voice Studio** supports offline Persian, English and Swedish narration, scene casting, four styles and word highlighting. See [voice setup and credits](docs/CONTENT-STUDIO.md).

## AI Hub

Open **AI Hub** on the main dashboard or under **Writing method** in Guided start. Local Qwen works without cloud credentials. The device card still opens **Local processing**.

Choose **Connect** for GPT, Claude or Gemini and save that provider’s API key. Keep chat passwords and YouTube credentials out of this form. Saving is local. **Test saved connection** sends a short request after review and may incur charges. Use **Routing** to choose a default or a different model for Guided start, Scripts, Report Q&A and Comment replies. The original setup prioritizes local Qwen in the guide and manual selection in the assistant.

**Compare** uses three public examples, one topic per run. Review the outgoing prompts and destinations before sending. Results last until the dialog closes. **Usage** reports returned token counts and estimates based on optional rates per million tokens. Unpriced responses are marked. Settings apply to every channel under this Windows account. See [AI Hub](docs/AI-HUB.md) for providers and data flow.

## Guided start

[Start.cmd](Start.cmd) opens the guide when only the demo profile is available. To return to it later, select **Guided start** on the overview. **Dashboard** exits the guide.

- **Start with a topic** to write without an account. Pick a goal and enter one sentence or try an example.
- **Connect my YouTube channel** to create a workspace for a new channel after read-only Google consent. Provide a desktop OAuth client if prompted. For an existing channel, use channel settings.
- **Import my analytics** to review a YouTube Studio CSV and its exact reporting dates. Previewing leaves your data untouched. Confirming creates a separate local workspace.

Choose Persian, English or Swedish for the script independently of the interface language. The guide checks installed writing models and prefers local Qwen when available. **Write with local AI** sends only the brief to the model on this device. Each of the three scenes gets narration and a shot suggestion. Use **Writing method** to switch models or choose a general template for manual writing. If the model is unavailable, open Ollama and choose **Check again**. The guide never silently switches to a template.

Verify facts and claims before recording. Choose **Save on device** to keep the draft and shot notes on your production board. Nothing is published.

## Local assistant

Open AI assistant → Memory to search topics and compare Shorts or long videos. Choose **Draft in channel style**, select a trusted local text model and submit your question. In Media check, review vocabulary suggestions, undo changes and add a checked transcript to private channel memory. See [local setup and evidence limits](docs/LOCAL-GUIDE.md).

For speech, open [Start-Local-Models.cmd](tools/optional/Start-Local-Models.cmd) and choose AI assistant → Media check. Select local media and click **Transcribe with Whisper**. Edit and export SRT or plain text. The model stays separate from the application. See [local setup](docs/LOCAL-GUIDE.md) for the runtime and files.

Select the exact upload in the current report to compare its opening with similar videos. **Use in Ask** attaches a sample for a report-based creative brief with an optional local writer. Check recognition, timing and speaker intent before reusing a passage.

Open [Start.cmd](Start.cmd), then AI assistant or Alt + Shift + A. [Start-Demo.cmd](tools/optional/Start-Demo.cmd) opens a disposable, offline sample. Read the [setup, backup and development guide](docs/LOCAL-GUIDE.md).

[Start-Local-Models.cmd](tools/optional/Start-Local-Models.cmd) enables optional, already installed offline engines. Launch with `--demo` for temporary sample data. Use Alt + J to search sections on the current page. [Engine setup and limits](docs/LOCAL-GUIDE.md).

### From a report to a script

In AI assistant → Ask, choose the sample question, specify Shorts or long videos, and select a local text model. The report summary works without a model. Ask for one to five ideas, review the draft, and save a text copy with evidence. [Method and limits](docs/LOCAL-GUIDE.md#assistant-brief)

### Poker cover

Open AI assistant → Covers → Poker cover. Select a street, click a card to choose a suit and rank, then edit the headline. Use the built-in background, choose local artwork or generate a background with the optional offline model. Switch between landscape and portrait before saving the PNG. [Card notation and export details](docs/LOCAL-GUIDE.md#poker-cover)

## Navigation

The first four desktop shortcuts are Overview, AI assistant, What to make and Production. Other sections are grouped under Create, Analytics & growth and Manage. To set up a profile, open Channel settings and select Add channel. Use Content studio for a draft and Production for a saved project and its due date.

Collapse the desktop sidebar with the button by the logo. Hover or tab to a compact icon for its label. Press Ctrl + K for local search.

The mobile bar offers Home, Create, Insights, Assistant and More. Open More for the other sections. Rehearsal shows only the tools available for practice.

The optional agent skill is `$ultimate-channel-agent`. See the [upgrade notes](docs/LOCAL-GUIDE.md#upgrading) if you use custom scripts.

## Choose where to start

Use **[Start.cmd](Start.cmd)** for everyday work. Your saved projects stay on this device. Keep the console open and use the local address it prints if the browser does not open automatically.

| Optional mode | When to use it |
| --- | --- |
| [Start-Demo.cmd](tools/optional/Start-Demo.cmd) | Explore a temporary offline sample channel. |
| [Start-Review.cmd](tools/optional/Start-Review.cmd) | Practice with saved observations on a separate board. Changes last only until the review server stops. |
| [Start-Local-Models.cmd](tools/optional/Start-Local-Models.cmd) | Use compatible models already installed on this computer with session-specific paths. |

If you used a shortcut to open a specific page, see [direct startup commands](docs/LOCAL-GUIDE.md#direct-start).

## Production with a practice tab

Use [Start.cmd](Start.cmd) and choose **Open practice**. A new tab keeps the same channel and uses a separate in-memory board. **Open main board** also opens a new tab. Return to the original tab for unsaved work. Drafts never transfer automatically. Main guide checkmarks reset on reload. Existing main scheduler settings still apply.

- In Ideas, production priority is the default. Inspect the score or switch to Original order. Read the long narration under the first item in any of the 30 Persian poker lesson packs. These are concise drafts with reading-time estimates.
- With suitable first-day evidence, try the optional title and opening for the indicated format. This queues one item and retains its prior title as version B. These are editorial suggestions without a measured causal effect.
- For other subjects choose New project, Outline from my topic, and enter three factual points on separate lines. Preview, fill empty fields, and save. No points produces an outline only.
- Search lessons, select a Short excerpt and adjust its boundary cues. This copies text. The next cue time is not an exact video endpoint.

Rehearsal reads saved observations and opens a separate empty queue. Edits survive a browser reload until that review server stops. Rehearsal has no live search, file export or scheduled jobs. An already-running independent monitor continues separately.

Guided review offers Overview, Practice writing, Analyze results and Check totals. Checkmarks are held in memory per channel and survive a page reload until this practice server stops. Switching paths preserves your open editor.

### Three shortcuts

- **Select a topic** with `Ctrl+K` and “Compare two ideas”. Check direct clips, independent channels and “First-day topic history” separately for Shorts and long-form. A missing measurement does not imply poor performance.
- **Prepare a draft** with “Search transcripts”. Move a relevant passage into the editor and decide whether to keep a local working copy. Saving a project or a calendar slot only changes local plans.
- **Inspect readings** with “heatmap”. Three readings with matched uploads are needed. Treat channel totals and the sum of sampled upload counters separately. Subscriber changes cannot be attributed to individual videos here.

On the regular board, preview titles and changes before a complete restore. To reuse just a few fields, compare and copy text from the older revision. Working copies are separate from board backups.

[Release history](docs/CHANGELOG.md) · [Project workflow](.agents/skills/ultimate-channel-agent/SKILL.md)

## Appearance and thumbnails

Use the sun or moon beside the language button to switch themes without resetting form fields. The local server saves this choice in `appearance.json` under the private directory, including across port changes. Restart the app once after a server update.

The video picker displays cached artwork from each channel’s private `thumbnails` folder. While the dashboard runs, successful online YouTube refreshes queue missing or week-old images for eligible videos from `i.ytimg.com`. Each image request uses the video ID without authorization headers or analytics. Searching and displaying cached pictures work offline. Missing pictures use a play icon.

## Rehearse a saved opening

Use [Start-Review.cmd](tools/optional/Start-Review.cmd) and choose Guided review → Practice writing → Opening and retention. Where a saved curve and timed transcript exist, inspect the first question and try an excerpt of the opening. The editor can move an existing complete question and estimate narration time for each alternative. Only the working draft changes.

The similar-duration tab also works without a saved curve. Use `production_retention -p SLUG --brief` and `production_watch -p SLUG --video ID --duration-band 25 --brief` for local checks.

## Compare two groups of uploads

From Overview choose an existing report and **Compare video groups**. Start from the suggested title rules or choose **Manual selection**. A and B are disjoint. Omit only removes a row from this comparison. Membership is discarded on close.

Gains per 1,000 are pooled, using all attributed gains and views in the group. Require three videos, 100 total views and complete gains. The optional 100-view filter applies to each video. First-day medians use exact readings from the most complete single source, even if those readings come from outside the period.

**Match by length** uses each video once, within 25% of the shorter duration. It maximizes the pair count then minimizes the sum of duration gaps. Above 250,000 possible pairings use shortest-first matching. The panel flags ranking changes between these methods when available. Each pair needs both first-day observations for the reach comparison. Use this as a descriptive comparison for planning experiments.

Use `dashboard -p SLUG --brief`, `compare_revision -p SLUG --brief` or `production_groups -p SLUG --format short --matched --brief` with `python -B tools/agent.py` for local checks. Add the complete `--window KEY` to choose a period. Without an explicit `--revision ID`, the read-only preview uses the latest verified archive for the selected interval.

## Reconciling counts

Open **Channel totals** in `tools/optional/Start-Review.cmd`. Expand **Where are these numbers from?** to see a timestamp and the latest valid snapshot per source. **Reload from device** reads local files. The normal overview also checks on tab return and at 45-second intervals. Rehearsal has no YouTube sync, restore, account settings or file export.

If the same source and interval has an archive, choose **Compare a saved snapshot**, select a copy and use **Compare to active**. The difference is active minus selected. After a restore, the active snapshot may be older than the selected copy. Search the changed titles. Lifetime counters at retrieval can move after a reporting period ends.

In Overview or Production → Outcomes, compare Studio and API data for the exact same dates. Distinguish current totals from period changes. Subscriber gains and losses separates content attribution and the unassigned remainder. It shows each day's contribution to observed activity. Missing days remain unknown. Rehearsal has a guided path for these checks.

Under Channel settings, verify the channel and dates in the CSV or JSON preview. The sums cover file rows only. Replacement compares the prior import and revalidates it before saving. Return to the form to preview again after a change.

Run `python -B tools/agent.py period_status -p SLUG` for usable period counts and read errors. Use `production_sources -p SLUG --brief` for same-period differences and `production_flow -p SLUG --brief` for peak days. Pass the exact source-specific key with `--window` when selecting a period.

## Import a complete Studio snapshot

After manually verifying the channel ID in Studio and the local profile, use an unfiltered English Content ZIP containing Table data.csv and Totals.csv. Keep the original file name and channel display name. Include Views, Subscribers, Subscribers gained/lost, watch hours and thumbnail impressions/CTR. Run `python -B tools/agent.py studio -p mychannel -i "Content 2026-03-16_2026-03-18 Studio Lab.zip"` with the actual slug and filename. Optionally add `--labels formats.json` with an ID-to-format map such as `{"abcdefghijk":"short"}`. Supported formats are long, short, live and post. Verified prior labels can be reused for the same channel. The filename alone cannot authenticate a channel. This local command separates channel totals from attribution, uses the reporting dates in Totals.csv and rejects duplicates unless explicitly replaced. Refresh the dashboard after import. Traffic, geography and the editorial review are separate reports.

## Start locally

Use Python 3.11 or newer. On Windows double-click **Start.cmd**. On macOS or Linux run `python3 -B tools/agent.py serve`. The app opens its own local address on 127.0.0.1. Close it with the power button or Ctrl+C. The dashboard loads its scripts and styles from disk. No API account is needed for offline use.

UTC works without additional packages. For local time zones on Windows, run `python -m pip install -r tools/requirements.txt` from the project folder if needed, then restart. Use `py -3` in place of `python` if you use the Windows Python launcher. A local tzdata installation can also live in the private runtime directory.

1. Choose Demo to inspect two synthetic weeks. Keep production exports outside the demo. Under Channel settings create a channel using a lowercase slug, language, audience, tone, brand, time zone and topic backlog. Give separate channels distinct slugs.
2. Select the channel, open Channel settings and import the per-video **table** of a single Studio export, with its exact inclusive reporting dates. Unzip the CSV locally first. Use the same calendar convention in both periods. Import the preceding period of equal length for a comparison.
3. Switch between formats. Save a report to the private reports directory. The report uses a week only if the range is seven days. Other ranges are labeled as periods. Use the calendar to review a proposed week. Times are suggestions and nothing is scheduled.
4. Use Content studio for a local template-based outline, title pairs, duplications, and opening checks. Supply your own facts, one point per line. Record only topics to exclude from future plans. Use Transcript & retention for SRT or WebVTT, then add a retention table. Research accepts a comparable set of peer videos and pasted comments. Verify outputs before use.

## Local agent and scripts

Open this project as the working folder in a compatible coding assistant. Use the project instructions in [.agents/skills/ultimate-channel-agent/SKILL.md](.agents/skills/ultimate-channel-agent/SKILL.md) if discovery is unavailable. The dashboard is deterministic and has no built-in language model. The agent instructions guide the host assistant through evidence-based narration, editing and review. For strict offline use run only the local dashboard or CLI, without sharing inputs with a hosted assistant.

Run from the root of this project. The following examples use the synthetic profile.

```powershell
python -B tools/agent.py seed
python -B tools/agent.py list
python -B tools/agent.py dashboard -p demo --lang en
python -B tools/agent.py weekly -p demo --lang en
python -B tools/agent.py audit -p demo
python -B tools/agent.py export -p demo
python -B tools/agent.py check -p demo --hook "What happens when the light changes?" --title "The light changes" --thumb "One window"
python -B tools/agent.py draft -p demo --topic "نور پنجره" -i examples/notes.txt
python -B tools/agent.py transcript -p demo -i examples/lesson.srt --min 15 --max 50
python -B tools/agent.py retention -p demo -i examples/retention.csv --duration 42 --subtitles examples/lesson.srt
python -B tools/agent.py competitors -p demo -i examples/peers.csv
python -B tools/agent.py daily -p demo -i examples/peers.csv
python -B tools/agent.py plan -p demo --start 2027-01-04 --hours 8
python -B tools/agent.py comments -p demo -i examples/comments.txt
```

Create a separate sample and import a snapshot once. Use --replace only to intentionally replace the whole period. Do not separately import Shorts and long videos into the same period. Combine the two tables first and keep a format column.

```powershell
python -B tools/agent.py create -p lens -i examples/channel.json
python -B tools/agent.py import -p lens -i examples/videos.csv --start 2026-12-07 --end 2026-12-13
python -B tools/agent.py profile -p lens -i examples/channel.json
python -B tools/agent.py remember -p lens --topic "Window light"
python -B tools/agent.py --help
```

## Input contract

Use UTF-8 CSV, TSV or JSON records, one per video and format. The web interface accepts files up to 7.5 MB per file and 8 MiB per request. For larger sets use the CLI. Keep time-aligned files together.

| Column | Meaning |
|---|---|
| title or id, views | Required. Studio Video title, Content and Views are recognized. Supply IDs for videos with the same title. |
| format | long, short, live or unknown. Use --format for single-format files without a column. |
| impressions, ctr | CTR as percentage points, 4.5 means 4.5%. Group CTR is weighted by impressions where both fields exist. |
| gained, lost, subscribers | Gained and lost are separate nonnegative counts. Subscribers alone means net. Yield is gained per thousand views. Missing gains are never replaced with net. |
| hours, avg_pct | Hours watched and average percentage viewed, which may exceed 100. |
| published, first24 | ISO date with time and UTC offset, and views in the first 24 hours. Naive times are local to the profile. A date alone is insufficient. |
| channel | Required for competitor tables. Match age and format before comparing. Four videos per channel and format minimum, with a nonzero median. |
| seconds, retention | Seconds and percentage points. For a percentage or fraction time axis supply --duration and --axis percent or ratio. For fractional retention supply --unit ratio. Analytics ratio fields are recognized. |

Import covers common English and Persian labels, Persian and Arabic numerals and decimal separators. For other localized exports rename columns to the example schema. Missing measurements appear as dashes. Performance analysis covers supplied video rows, not all channel activity. Timing compares median first-day views only when at least two weekday/hour slots have three observations each per known format. It is a test suggestion. The daily idea uses token overlap with strong past subscriber yield or peer outliers. With no signal it rotates through unsaved topics. Scores and thresholds are editorial heuristics.

## Optional read-only Google import

This mode leaves the local machine to contact Google. It is off by default. There is no publish, delete or comment-posting command.

1. When online use is approved, enable YouTube Data API v3 and YouTube Analytics API in your Google Cloud project. Configure OAuth consent and a Desktop application. Keep the downloaded JSON outside this folder. Put the exact UC channel ID in the corresponding non-demo profile.
2. For persistent access on Windows select Connect YouTube on the non-demo overview, choose the local Desktop JSON if prompted and grant only both read-only permissions. Alternatively run the commands below. The local user DPAPI vault is separate from the code. Keep the original JSON private. In Google Testing, YouTube refresh tokens normally expire after seven days. Reconnect then. The server refreshes only if you explicitly enable hourly, six-hour or daily sync per channel. Auto sync requires the server to stay running, even if the dashboard tab is closed. Disconnect removes that profile's local grant and stops its timer. To revoke at Google, use [Google Account connections](https://myaccount.google.com/connections). Other grants for the same project and account can be affected.

```powershell
python -B tools/agent.py configure --client "D:\Private\desktop.json"
python -B tools/agent.py connect -p mychannel --online
python -B tools/agent.py status -p mychannel
python -B tools/agent.py refresh -p mychannel --online
python -B tools/agent.py analyze -p mychannel
python -B tools/agent.py disconnect -p mychannel
```

Connect fetches a 28-day window ending at the latest available reporting day, requests a preceding comparison and generates a local Markdown review. Refresh accepts inclusive --start and --end. Daily totals and video attribution are separate. Compare non-overlapping equal-length periods with the same source. The UI offers optional retention and recent comments per video. Video lifetime counters reflect the separate Data API request. Processing delays and reporting thresholds apply. The Studio real-time 60-minute and 48-hour charts are not reconstructed. Repeated API intervals update only the same API file, leaving Studio archives untouched.

3. For one-shot use run an explicit sync. Use the browser to authorize the matching channel. The command requests only youtube.readonly and yt-analytics.readonly, uses a temporary loopback callback, checks the channel ID, and retains no token after it exits. No background job runs. Each separate sync requires consent or selection through the browser.
4. The default query imports up to 200 leading video and content-type rows for the interval. Use Studio CSV for impression CTR and first-day views when absent. --retention-id saves a separate JSON, --comments-id up to 100 top-level comments, --peer up to 50 recent public uploads in a separate JSON. Peer counts are cumulative. Verify comparable video age and label their formats manually. Peer and comment lookups ignore report dates. Existing exports require --replace.

```powershell
python -B tools/agent.py sync -p mychannel --online --client "D:\Private\desktop.json" --start 2026-12-07 --end 2026-12-13
```

See [channel reports](https://developers.google.com/youtube/analytics/channel_reports), [Google desktop authorization](https://developers.google.com/identity/protocols/oauth2/native-app) and [retention interpretation](https://support.google.com/youtube/answer/9314415). Live connectivity depends on Google authorization and API availability. Offline tests simulate the API contract.

## Storage and QA

New installations use a **sibling** folder named `ultimate-channel-agent-private`. Set `UCA_HOME` before starting to use another private folder. Each profile has its own profile.json, ideas.json, windows, imports and reports as needed. Reports and analytics are ordinary local files. Local Windows credentials are DPAPI-protected. Protect and back up that directory separately. The project is distributed as a unit, including its hidden .agents folder. It contains no account configuration. Never include your private data folder in a shared copy.

Run `python -B -m unittest discover -s tests -v`. The optional UI test uses Node, Playwright and Chromium via `node tests/ui.cjs`. Set CHROME to use an existing browser binary. The test starts an isolated temporary server and profile. Run `node tests/ui-sync.cjs` on Windows for a fully simulated connection workflow. See [upstream attribution](docs/THIRD_PARTY_NOTICES.md).

## Competitor monitor

Open **Competitors** on a channel profile with a UC ID. Discovery searches public video titles in Persian and/or English, up to 40 search results per query. Only enter public terms. Version 1.1 reviews up to 24 uploads per candidate, using public attributable videos with counters. Use **Review saved list** or `python -B tools/agent.py rival_review -p mychannel --online --brief` to recheck the existing results without changing the search, tracked baseline or schedule. The first launcher upgrade checks the original saved suggestions before looking for replacements. Later searches update the evidence. Weekly discovery reviews candidates without auto-following. It uses additional YouTube quota.

The score out of 100 combines subject fit (40), educational cues (25), language (20) and shared vocabulary (15). Recent activity is a separate condition. Fewer than two relevant public uploads in 90 days cannot qualify for auto selection. Only eligible candidates can fill up to three slots per category. The channel exclusion preferences can filter suspected betting operators. Filtered channels are set aside with history preserved. An unavailable or stale sample never establishes inactivity. Inspect the status, title samples and score breakdown. This is a local text heuristic. Manual format labels take precedence.

```sh
python -B tools/agent.py rivals -p mychannel --brief
python -B tools/agent.py rival_discover -p mychannel --online --fa "آموزش عکاسی" --en "photography lessons"
python -B tools/agent.py rival_add -p mychannel --online --peer @example --kind direct
python -B tools/agent.py rival_scan -p mychannel --online --brief
python -B tools/agent.py rival_schedule -p mychannel --online --minutes 1440 --weekly
python -B tools/agent.py rival_schedule -p mychannel --minutes 0
```

Use `rival_start` with public queries and `--online` for combined discovery, selection and first scan. Without new queries it uses the previously saved ones. Add `--minutes 1440 --weekly` for opt-in daily scans plus weekly discovery. A single local server must be running to check schedules. Intervals are off, hourly, six-hourly or daily. Disconnecting disables monitoring. Requests use the existing read-only scopes. Searches consume YouTube quota. Each scan verifies the signed-in profile and reads counts and up to 50 recent uploads for each of up to 12 peers. Analytics imports remain separate. Only public, attributable videos with a view count enter the sample. Local rivals.json sits under the private profile directory. Repeated observations retain up to 30 days of history while items remain in the sample.

The day and week comparisons need samples 24 ± 3 or 168 ± 12 hours apart. Views per day use the actual gap. Public subscriber counts may be hidden or rounded. The first 48 hours are highlighted. Breakout screening requires 100+ views and 4+ other uploads from the same channel, age band and cohort. Use the nearest observation for each title, at most 1.5× apart in age. A signal must clear the higher of median plus three median absolute deviations and 2× median views per hour. This rises to 2.5× for groups of 4–5 and 3× for provisional formats. Scans older than 36 hours cannot issue new signals. Live streams are excluded. Over 180 seconds is marked long by duration. Hashtags and tags can only suggest Shorts, with ambiguous durations grouped separately up to 60 and 180 seconds. Only a manually labeled video with manually labeled comparators counts as format-checked. A local signal is a reason to investigate. It does not predict future reach.

Topic suggestions compare up to 90 days of recent titles with saved channel titles and public uploads. They use recurring phrases, profile topics and a bilingual poker glossary. Verify gaps against the actual content. Optional `rival_sources -p mychannel -i titles.csv` replaces offline references for peers awaiting a scan. Use channel_id, video_id, title, published (YYYY-MM-DD). Titles never create views, velocity, or growth observations. An API scan supersedes offline references for that peer.

## Collaboration leads

Open Competitors → Collaborations. The dashboard looks for educational titles across the whole saved sample even when a channel has changed topics in the last 90 days. A search title alone carries no view estimate. Lifetime views are dated and do not measure current reach. Private per-profile partners.json is separate from auto-selection, competitor counters and schedules.

Use `rival_partner_check -p mychannel --peer @handle --online` for one public handle, or omit `--peer` to check saved handles. Reads cover up to 48 uploads plus two known video IDs per channel. If a handle resolves to a different channel the original identity is kept. Use `rival_partner_search -p mychannel --topic "public topic" --online` for up to 40 videos ordered by view count. A successful search replaces the previous popular-video sample. Both actions are opt-in, read-only and use YouTube quota. Viewing and filtering saved leads stay offline.

### Local profile check

`python -B tools/agent.py list --brief` lists usable profile IDs and unavailable folders without their contents. Preserve the affected folder. Verify its `profile.json` against a known good copy from the same channel. A new channel needs a different ID. Rehearsal is available even when no profiles can load.
