# Video analysis and experiments

Run `python -B tools/agent.py` from the local project. All commands here are offline. Use the actual profile slug and exact saved window key including its source suffix. No channel-specific vocabulary or topic is required.

## Review a video

1. Use `list`, then `dashboard -p SLUG`. Match the request to a real profile, reporting period and source. If the user names a video, use the catalog to resolve its ID. Ask only when the title remains ambiguous.
2. Run `performance -p SLUG --window KEY --brief` for the shortlist and `performance -p SLUG --window KEY --video ID` for a single video. For a channel-wide audit run without either filter. Read `experiments` as well as current observations. The brief result includes a yield leaderboard by format, not a combination of Shorts and lessons.
3. State dates, source, format, views, gained subscribers per 1,000 views and the number of comparable peers. Each metric excludes the subject from its own mean and median. Rank includes the subject, ties share a rank. The leaderboard requires 100 views and known gross gains. Show a missing field as unavailable. Never substitute net growth. Posts are excluded. Unclassified and ambiguous rows receive no comparative verdict.
4. Treat flags as starting points. Fewer than three peers, a nonpositive median or fewer than 100 subject views cannot support a reach verdict. Reach compares the selected period, not equal upload ages. Compare launch counts for a fairer view of videos published on different dates. Attribute no cause to a title, cover, algorithm or editing decision from a flag alone. CTR requires impressions. Interpret Shorts separately from thumbnail traffic.
5. The launch timeline distinguishes provided first-hour, first-day, two-day and week totals from the nearest public lifetime counter. Approximate observations carry `seconds`, `at` and `source`. State the actual age and flag estimates. Never interpolate an absent milestone, assign a calendar-day total to it or add cumulative counters together. A historical launch measure may come from another saved period for the same channel and exact video. It is not a period total.
6. Retention uses the same video and dates. Quote only bracketed timestamps. A value above 100% can include repeats. When present, the shaded multi-point drop is the largest net decline in a short comparison span with the last three samples below the starting value. It need not decline at every point. Distinguish it from the steepest adjacent drop. For a supplied transcript, use `retention -p SLUG --curve-id FILENAME --subtitles FILE` to inspect nearby lines. Suggest one specific change. Connect the proposed test to an observed measure. If the user requests a new episode, open the draft workflow separately.

## Track a change locally

Use this workflow for a change to the same existing video. For a different upload use the launch comparison. The app stores a hypothesis, not a claim that the change happened. Never edit YouTube. When asked to log an experiment use the latest `expected` from performance, a known format and a finished, fully covered baseline. Target is an absolute value above baseline. Use one of views, per1k, hours, avg_pct, impressions, ctr. A rate target is in the displayed units.

```text
experiment_start -p SLUG --window KEY --expected REV --video ID --metric ctr --target 6.5 --hypothesis "Test a simpler cover while keeping the title fixed"
performance -p SLUG --window KEY --brief
experiment_finish -p SLUG --window KEY --expected REV --trial TRIAL_ID
experiment_cancel -p SLUG --window KEY --expected REV --trial TRIAL_ID
```

Prefix commands with `python -B tools/agent.py`. Do not run example values. Check the baseline and ensure the requested change and target are clear. The first possible follow-up starts the day after logging in the channel's time zone. Collect an equally long, completed, fully covered period from the same source, API version, channel, video and format. Pending means no suitable window yet. Show the candidate, absolute difference and target before recording a result. A comparison can reflect seasonality or audience changes. Saving a result freezes its values. Cancellation preserves the record. Reload the evidence on stale revision errors. Never auto-apply a stale request.
