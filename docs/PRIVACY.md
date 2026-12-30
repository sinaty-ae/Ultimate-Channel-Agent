# Privacy and local data

Version 2.7.0 · December 2026 · [فارسی](PRIVACY.fa.md)

The local app runs a loopback web server. The repository maintainer does not operate a backend for your channel. No channel sign-in is required for the sample, topic workflow or local CSV analysis. The demo uses a temporary folder. Use a private device and protect your operating system account.

## Where information goes

| Action | Data and destination |
| --- | --- |
| Local workspace | Profiles, analytics, project drafts, comments, transcripts, thumbnails, media, outputs and preferences can be stored in a private folder on this device. The browser may store session state and display preferences. |
| Connect a channel | The Google sign-in page handles authentication. The app uses YouTube API Services for the channel and analytics you authorize. The analytics connection requests read access. Refreshes can run on a configured schedule. |
| Public research | Enabled research and monitoring can send search terms, channel and video identifiers to Google or YouTube, retrieve public metadata, comments and thumbnails, and store results locally. |
| Upload | A separate confirmation and Google authorization send your selected video, reviewed metadata and optional thumbnail to YouTube. The upload authorization is separate from the saved analytics credential. |
| Local AI | An enabled local runtime receives the requested prompt or media on this device. Optional installers contact their package or model hosts. |
| Cloud AI | The selected provider receives the material shown for review when you confirm. Depending on the task this can include a question, script, channel metrics, titles, comments, transcript excerpts, style examples and recent messages. Review and remove personal information before sending. Provider charges and retention rules may apply. |

Cloud providers are optional. See the [AI Hub guide](AI-HUB.md) and the privacy policies for [OpenAI](https://openai.com/policies/privacy-policy/), [Anthropic](https://www.anthropic.com/legal/privacy) and [Google](https://policies.google.com/privacy). A locally stored key does not make a cloud request local.

## Storage, retention and deletion

New installations use `ultimate-channel-agent-private` beside the project. `UCA_HOME` overrides the default. Older installations can reuse an existing data folder or environment setting. Check the [storage lookup order](LOCAL-GUIDE.md#upgrading) before backing up or deleting data. Use a separate absolute directory outside the checkout for each unrelated installation. Two copies in the same parent directory can otherwise use the same profile store. Saved Windows credentials use Windows data protection. Reports, files and exports should be treated as readable private files.

1. Stop scheduled monitoring and refresh. Use **Channel settings → Disconnect** for each channel. This removes its local connection and stops associated monitoring. Saved reports can remain.
2. Remove the app's grant at [Google account connections](https://myaccount.google.com/connections). Review the [Google Privacy Policy](https://policies.google.com/privacy) and [YouTube Terms](https://www.youtube.com/t/terms).
3. Remove saved provider keys in **AI Hub**. Keys supplied through environment variables must also be removed from that environment. To invalidate a key, revoke it with its provider.
4. To erase local records, close the app and any scheduled workers. Identify the correct private directory and channel before deleting anything. Remove the relevant channel folder, copies, exports and backups. Removing the whole private directory also deletes unrelated channels, credentials, settings and optional runtimes in it. Clear browser storage separately. Deleting the source folder alone leaves saved data in place.
5. Removing local files does not remove a published video or data already sent to a service. Manage those through the corresponding service.

Local working files may remain until removed. The software does not promise automatic expiration of every imported or cached record. For live integrations review the [YouTube API data storage and deletion policies](https://developers.google.com/youtube/terms/developer-policies) before use. If required refresh, retention, consent or deletion controls are unavailable for your deployment, keep it offline.

## Contact

For a privacy question, contact the maintainer through the official project repository. Ask for a private contact route before sharing details. Keep real channel data and credentials out of issues, pull requests, screenshots and logs. See [reporting guidance](SECURITY.md).
