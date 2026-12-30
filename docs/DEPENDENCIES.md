# Dependencies and publishing boundaries

The desktop app and source use the [Personal Creator License](../LICENSE) for original materials. Third-party components retain their own terms. This inventory distinguishes shipped content from user-installed software. It does not grant rights to models, voices, training data, media or provider marks.

## Included in this source

| Material | Distribution |
| --- | --- |
| Original Python, JavaScript, styles, translations and tests | Personal Creator License |
| Creator workflow attribution | The upstream MIT notice is retained in [third-party notices](THIRD_PARTY_NOTICES.md) |
| Embedded Vazirmatn 33.003 fonts | SIL Open Font License 1.1 and copyright included in [third-party notices](THIRD_PARTY_NOTICES.md) |
| Provider integrations | Local adapter code and original interface icons. No third-party provider artwork, credentials or subscription rights are bundled. |

## Separately installed

| Feature | Required component and terms to review |
| --- | --- |
| Desktop | Python 3.11+ and a modern browser. Windows uses [tzdata](https://pypi.org/project/tzdata/) for IANA time zones. |
| Thumbnail text recognition | Optional system Tesseract or local Node with [Tesseract.js 6.0.1](https://github.com/naptha/tesseract.js), Apache 2.0. Optional npm packages [eng](https://www.npmjs.com/package/@tesseract.js-data/eng) and [fas](https://www.npmjs.com/package/@tesseract.js-data/fas) 1.0.0 declare MIT for the wrappers. Review [trained data](https://github.com/tesseract-ocr/tessdata) separately. Native Windows facilities and Pillow can assist image processing. |
| Rendering | User-installed Node, [FFmpeg](https://ffmpeg.org/legal.html) and [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas). FFmpeg licensing depends on the selected build and codecs. See [studio setup](CONTENT-STUDIO.md). |
| Narration | The separate voice installer obtains [Piper](https://pypi.org/project/piper-tts/) under GPL-3.0-or-later, ONNX and individual voice files. Voice and dataset terms can differ. The app launches a separate Python process. |
| Optional local intelligence | Ollama, llama.cpp, Qwen, Whisper, ComfyUI, PyTorch, Transformers and optional checkpoints are supplied by the user. See [local setup](LOCAL-GUIDE.md). Each selected model or checkpoint has its own terms. |
| Optional online services | Google and YouTube, OpenAI, Anthropic and Gemini operate under their respective service terms. Users provide their own authorized accounts and API projects. |
| Browser tests | Node, Playwright and a compatible browser are development tools. |

No node_modules, Python environments, model weights, voices, FFmpeg binaries or user media are distributed. Installer scripts download optional packages only when the user runs them. Review transitive dependencies before installing. The right to monetize a personal channel under this project's license does not guarantee commercial rights for a specific voice, checkpoint, sample or music file. Use your own recording and licensed materials if uncertain.

This repository distributes local source. Public OAuth deployment, a managed service and repackaging the optional runtimes each require separate review.
