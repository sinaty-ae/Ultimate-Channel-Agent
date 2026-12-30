# Contributing to Ultimate Channel Agent

Read the [Personal Creator License](../LICENSE) first. Use a personal fork for review and contributions. For company or client work, obtain prior written permission. Submit only material you have the right to contribute under the repository license. Keep third-party notices intact.

## Local development

Use Python 3.11 or newer. Keep the hidden `.agents` folder. Install the requirements on Windows and choose a new absolute `UCA_HOME` outside the repository. Use synthetic profiles for all tests. The demo supplies temporary sample data. See [language contributions](LANGUAGES.md) and [dependency notes](DEPENDENCIES.md).

Run the following from the source checkout.

```sh
python -B tools/local_release.py verify
python -B tests/check_portable.py
python -B -m unittest discover -s tests -v
python -B tools/check_source.py
```

With Playwright installed for Node and a local Chrome executable in `CHROME`, run `node tests/ui-i18n.cjs` and `node tests/ui-i18n-panels.cjs`. These exercises use disposable homes. Do not supply real credentials.

## Packaging

The desktop bundle uses `tools/release-files.txt` and its own manifest. Extra repository files, including the complete test suite, are listed in `tools/source-files.txt`. Add new files to the appropriate list only after review. Keep personal configurations, model weights, outputs and runtime folders outside both lists.

Use `python -B tools/check_source.py --index` after staging. It checks the staged files, including the manifests, for packaging mistakes. Recheck a fresh checkout before publishing. For a local desktop archive, use `python -B tools/local_release.py bundle ../Ultimate-Channel-Agent-desktop.zip` with an unused path outside the project. This command creates the archive locally.

Describe changes, test results and any limitations in your pull request. Never publish personal data. Use [private reporting guidance](SECURITY.md) for sensitive reports.
