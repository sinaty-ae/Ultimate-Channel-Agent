# Interface languages

The globe opens the language picker in Guided start and the main sidebar. The default follows the browser's preferred languages and falls back to English. Choose the browser option to resume automatic selection. The main dashboard saves this preference in `interface-language.json` in the local data directory, separately from every channel. Practice changes stay in that tab.

The built-in languages are فارسی (fa) and English (en). Offline dictionaries add العربية (ar), Dansk (da), Deutsch (de), Español (es), Suomi (fi), Français (fr), 日本語 (ja), Norsk bokmål (nb), Português (Brasil) (pt-BR), Svenska (sv) and 简体中文 (zh-Hans). Persian and Arabic use right-to-left layout. Dates follow the interface locale using the Gregorian calendar. Scheduling still uses the channel's time zone.

## What changes

Navigation, tool labels, instructions, common errors and number formatting follow the interface. Quick search also accepts the localized tool names. The dictionaries are bundled with the app. No translation service, model, key or internet connection is needed at runtime.

Channel names, titles, comments, saved drafts and imported data keep their original text. Studio scripts and speech options still depend on the chosen content language and installed voices. Generated reports and some server messages still use the existing Persian or English renderers. An untranslated label falls back to English. The first translation pass used a local model. Native-speaker review is welcome.

## Updating a translation

1. Open `.agents/skills/ultimate-channel-agent/scripts/ultimate_channel_agent/assets/i18n/` and edit the UTF-8 JSON file for the language. Keep each English key and update its value in `messages`. The top-level fields `name`, `label`, `auto` and `dir` control the language picker.
2. Keep the numbered placeholders such as `@1` and `@2`. You may reorder them in a sentence. Use plain text, typographic quotation marks and no HTML. Preserve product names and filenames.
3. For a new locale, copy an existing dictionary, use its language tag as the filename, update its metadata and add its path to `tools/release-files.txt`. Keep the same set of keys in every pack. For a new screen, use the existing Persian and English label helper and add the trimmed English label to each dictionary.
4. Restart the local server. Run `python -B -m unittest discover -s tests -p test_interface_languages.py`. From the source tree with Playwright and Chrome available, run `node tests/ui-i18n.cjs` and `node tests/ui-i18n-panels.cjs`. Inspect the guide, small screens and search results in your language.
