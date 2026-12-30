# Growth reports and decisions

Use `python -B tools/agent.py growth -p SLUG --brief` or the full `growth` response without `--brief`. The slug must refer to a real channel with a saved analytics report. Use the complete saved key with `--window` to select a specific report. The growth engine makes no network requests. It uses the profile's saved comparison scope and prioritizes subscriber acquisition.

## Read the evidence

- State the observed time of the current channel count and the start, end, source and coverage of the selected report. The daily chart combines the most recent saved API observation per date across reports. Gaps remain missing. Compare the latest reading with a prior reading and an observation near the same hour yesterday when available. Compare views only for public videos in both samples. Legacy samples have a separate label. A downward revision can lower a counter. A short interval without change cannot establish a lasting plateau.
- An optional daily capture saves one `reports/Morning-YYYY-MM-DD-LANG.md` per local date and language at or after the configured hour. It shares the learning journal's daily switch and time zone. The worker or a dashboard with its local scheduler must be running. Missed dates stay empty. Manual exports use distinct `Growth-*.md` filenames. Raw profiles, titles and reports stay outside the project in private channel storage.
- Distinguish channel net, sum of row net and the unattributed difference. For each recognized format, divide total gross subscriber gains by total views and multiply by 1,000. The rate needs known gains and at least 100 views. Editorial styles are title heuristics. Topic matches can overlap. Exclude ambiguous IDs and unsupported formats from comparisons and avoid adding topic totals.
- Compare to other uploads of the same format, excluding the subject. Require at least 100 views, three peers and a positive reference median for each flag. CTR suggestions also require long format and at least 100 impressions. An opening-specific flag requires evidence at 30 seconds. Distinguish low CTR, weak depth, strong depth with limited reach and weak acquisition. These are observational prompts for tests. Check video age, sample size and traffic mix before generalizing.

## Use the inbox

The home view shows up to three priorities with different action types when possible. The inbox retains saved decisions in `growth.json`. Use the original source period to review an older decision. Defer by one, three or seven days. Reset returns a decision to current prioritization when still relevant. Manual notes remain separate from measured outcomes.

Start a local test only after confirming a change to that video. Pick a measurable target above baseline. A complete report for the same dates, video and format can replace a partial baseline only with explicit source confirmation. Follow-up always requires a new complete, equal-length period starting after the change, with matching channel, ID, format, source and API version. The user reviews the proposed result. A cancelled test releases the action. Channel traffic composition, when available, provides context for both periods. Comparing before and after cannot establish cause.

## Interpret growth scenarios

The horizon is 7, 30, 60, 90, 180 or 365 days. Required pace is the nonnegative gap divided by the horizon. For scenarios, use up to 56 consecutive days ending with the latest known daily net data, with a minimum of 14 and a maximum delay of seven days. Use the 25th, 50th and 75th percentiles of rolling seven-day means. Compute hours separately when covered. Project subscriber totals and dates only with a subscriber observation within 48 hours. Suppress future arrival dates for nonpositive rates or beyond 365 days. These scenarios are descriptive and carry no guarantee.

## Run the monitor

- Monitor → Upgrade running worker transfers the session under the shared lock. The old process exits at its next wake. An inactive worker can be started from Manage schedule. Keep the next API read separate from the next video age milestone. Older missing measurements are labeled separately from new gaps.
- `growth-runs.json` retains up to 4,000 worker receipts within 35 days. The dashboard lists the latest 100. Usage is an estimate of one unit per recorded list request. Analytics calls are counted separately. No remaining Google quota is inferred. Offline retries begin at two minutes, double up to one hour and preserve previous data. A quota error waits six hours. Reconnect after authorization expires.
- Optional per-profile Windows sign-in requires explicit confirmation. It creates a shortcut in the current user's Startup folder and uses the existing read-only connection. Removing the shortcut leaves the running process alone. To disable all future checks, remove it and stop the worker. A recent heartbeat is rechecked after login to avoid duplicate workers.

Run `python -B -m unittest discover -s tests -v` and `node tests/ui-growth119.cjs` with Playwright available. Keep tests offline and use a disposable profile for all test mutations.
