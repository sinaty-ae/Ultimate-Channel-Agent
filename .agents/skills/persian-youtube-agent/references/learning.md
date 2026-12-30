# Data health and course coverage

Use the selected report key including the source suffix. The course map uses the local catalog in addition to the report. It may contain uploads outside the analytics interval. Report the scope, goal and the number of sources considered. Never infer the contents of unpublished lessons.

## Evidence and limits

- Each progress card uses a different denominator. Peer formats count classified peer uploads. Transcripts count own uploads with usable text. Comment coverage counts own public uploads with known comments or a recorded check, even for a partial sample. Metadata counts active uploads with available public metadata. The starting count comes from the earliest retained change for the same channel and video set in the selected scope. History retains 100 recent imports. No baseline is shown when a matching record is unavailable.
- Use only authorized text. Select an exact video and review the preview. Require an embedded video ID to match. Plain text has no reliable playback offsets. Timestamped text and captions support first-mention links. Manual transcripts have priority. An upload with a title match or a few mentions can still lack a full lesson. The heuristic combines title overlap, number of matching segments and transcript length. Review the excerpt in context.
- Confirm a channel tab only after matching the actual IDs on that tab. A watch link, short duration or vertical image alone cannot confirm a Short. Existing format conflicts need review. The dashboard neither crawls channel tabs nor guesses a new format from layout alone.
- Season and episode numbers come from local annotations or parsed titles. Review duplicate and missing local numbers. Poker templates suggest areas to check. Other profiles use their own topics and audience questions. A missing match is an open question. The map can miss synonyms or pick up an example rather than a full explanation.
- Distinguish direct requests, questions and difficulties from praise. Keep peer comments separate from own requests. One comment can cover several topics. Confirm a related lesson answers the actual question before treating the topic as covered. Use the goal-specific actions to inspect comparable videos and verify individual ideas. Prediction accuracy needs independently measured outcomes.

## Local workflow

Start Data health on loopback. Imports have a preview bound to the profile, current revision and selected records. Saving creates or updates the private profile's learning.json. Never include it in the distributable project. Clearing a selected upload removes all of its evidence imported on this page and leaves other stores untouched.

Use the optional restricted public comments key on the device. Never ask for secrets in chat. Test comments only reads after explicit confirmation for a currently identified public upload. One request covers at most 100 top-level comments. Author fields and replies are excluded. Filtered, duplicate and unavailable messages limit coverage. An empty successful check has a timestamp. A failed read preserves existing evidence. Missing access does not justify additional OAuth scopes. A manual sample must be labeled separately from an API read.
