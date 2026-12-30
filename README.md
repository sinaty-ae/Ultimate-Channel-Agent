# ![Ultimate Channel Agent](docs/showcase/banner.webp)

<p align="center">
  <a href="#first-run-on-windows"><strong>Quick start</strong></a> ·
  <a href="#feature-gallery">Gallery</a> ·
  <a href="docs/GUIDE.md">User guide</a> ·
  <a href="README.fa.md" lang="fa" dir="rtl">فارسی</a>
</p>

**Ultimate Channel Agent** is a local workspace for YouTube creators. Start with a question your audience asks, a product you want to show, or a video that did well. Write a script, plan the shots and turn the story into a narrated video on your computer.

**[2.7.0](docs/CHANGELOG.md)** · Windows · Python 3.11+ · [13 interface languages](docs/LANGUAGES.md) · [Source-available license](LICENSE)

**Extract the entire ZIP and double-click [Start.cmd](Start.cmd).** You can write your first draft without a channel, an API key or an AI model.

![A 15-second tour of the channel report, video rankings, storyboard and locally rendered northern lights video](docs/showcase/tour.gif)

*15-second tour · Real app, sample data. Frame Atlas is a fictional photography channel.*

## First run on Windows

1. On GitHub, choose **Code → Download ZIP**. In Windows, select **Extract All**. Keep the `.agents` and `tools` folders in place.
2. Double-click **Start.cmd** in the extracted folder. If prompted, install Python 3.11 or newer and reopen it. Leave the console open while you work.
3. In the browser, choose **Create my first draft**. If the dashboard is already open, select **Overview → Guided start**.

| What do you have? | Choose | What happens next |
| --- | --- | --- |
| An idea | **Start with a topic** | Pick a goal and describe the video in one sentence. You can also try an example. |
| A YouTube Studio report | **Import my analytics** | Choose your CSV and its exact reporting dates. Preview the data before saving it in a separate workspace. |
| A channel to connect | **Connect my YouTube channel** | Use your own Google Cloud desktop OAuth client and approve read-only access. [Connection guide](docs/GUIDE.md#youtube) |

**Try writing a script.** Start with a topic and enter “How do I take a sharp photo at night?” Choose **Writing method → Built-in template**, then **Use template**. Edit the opening, main point and ending. Choose **Save draft**, name your workspace if prompted, then select **Save on device → Continue in production**. Saving a draft never publishes it.

If the browser stays closed, open the local address printed in the console. To stop the app, save your work and use the power button at the bottom of the desktop sidebar.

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

The six channels in Trend radar posted **18 videos about night photography**, up from six in the previous period. Save the topic, then use [AI Hub](docs/GUIDE.md#models) to compare ideas from different models.

<p align="center">
  <a href="docs/showcase/competitors.webp"><img width="404" src="docs/showcase/competitors.webp" alt="Trend radar compares night photography across two periods and six channels"></a> &ensp;
  <a href="docs/showcase/ai-hub.webp"><img width="404" src="docs/showcase/ai-hub.webp" alt="AI Hub lets you choose local Qwen or connect GPT, Claude and Gemini with your own API keys"></a>
</p>

<details>
<summary><strong>Watch how to save a topic</strong> · 9s</summary>

![Compare night photography with light trails and save the first topic in Trend radar](docs/showcase/radar.gif)

</details>

### Make the follow-up

How long should you expose a shot of the northern lights? Follow the two-second tip from the brief to the finished scene. Adjust narration and music in [AI Voice Studio](docs/CONTENT-STUDIO.md#english-quick-start) before rendering on your computer.

<p align="center">
  <a href="docs/showcase/studio.webp"><img width="404" src="docs/showcase/studio.webp" alt="Northern lights storyboard, scene preview and video thumbnail in Content Studio"></a> &ensp;
  <a href="docs/showcase/voice.webp"><img width="404" src="docs/showcase/voice.webp" alt="AI Voice Studio controls for pacing, narration and lowering music during speech"></a>
</p>

<details>
<summary><strong>Watch the video take shape</strong> · 14s</summary>

![Draft a script, review scene timing and audio settings, then render the video and export captions locally](docs/showcase/studio.gif)

</details>

### Set up your workspace

Choose your [interface language](docs/LANGUAGES.md) separately from your script language. Keep profiles on your device and make an [encrypted Windows backup](docs/LOCAL-GUIDE.md#backups).

<p align="center">
  <a href="docs/showcase/languages.webp"><img width="404" src="docs/showcase/languages.webp" alt="Language picker with 13 interface languages and examples of right-to-left and left-to-right layouts"></a> &ensp;
  <a href="docs/showcase/privacy.webp"><img width="404" src="docs/showcase/privacy.webp" alt="Local processing and encrypted Windows backups for profiles, reports and notes"></a>
</p>

## User guide

| I want to… | Open in the dashboard |
| --- | --- |
| See how a video performed | **Video insights** to compare similar uploads and inspect audience retention. [Reading reports](docs/GUIDE.md#reports) |
| Plan my next upload | **What to make** for suggestions, or **Competitors → Trend radar** to explore topics across channels. [Research guide](docs/GUIDE.md#monitor) |
| Work on a script without changing my projects | **Production → Open practice**. Edits stay on a temporary board until the server stops. [Practice guide](docs/GUIDE.md#practice) |
| Create a video and thumbnail | **Production → Content studio** to edit shots, visuals, narration and music. [Rendering and optional upload](docs/CONTENT-STUDIO.md#english-quick-start) |
| Choose how to write | **AI Hub** for local Qwen or optional GPT, Claude and Gemini connections. [Models and costs](docs/GUIDE.md#models) |

Video export requires **FFmpeg**. Motion graphics and offline voices need additional setup. The interface supports 13 languages. The guided script and voice options support English, Persian and Swedish. [Setup and requirements](docs/DEPENDENCIES.md)

By default, the app stores your projects and reports in a **private folder** beside the project. Keep it separate when sharing the app. A YouTube upload requires a separate review and permission. Google credentials and approval are not included. Cloud AI requests use your own API keys and may cost money. [Privacy and deletion](docs/PRIVACY.md) · [Security](docs/SECURITY.md)

**Personal use is free** for individuals running their own channels, including monetized channels. Companies, agencies, client work, resale and hosted services require prior written permission. Optional services and models have their own terms. [License](LICENSE) · [Terms](docs/TERMS.md)

[Full guide](docs/GUIDE.md) · [Optional tools and commands](docs/GUIDE.md#optional-tools) · [Storage, upgrades and backups](docs/LOCAL-GUIDE.md#upgrading) · [Contributing](docs/CONTRIBUTING.md) · [Credits](docs/THIRD_PARTY_NOTICES.md)
