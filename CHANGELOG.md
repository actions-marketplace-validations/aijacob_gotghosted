# Changelog

## 1.0.0

First release.

- Finds every outside service a page uses and cuts them off one at a time, in a real browser.
- Three kinds of outage: never answers, fails at once, sends an error page.
- Five verdicts: blank, broken, slow, scratched, fine. Bad results are checked twice.
- Finds buttons that are still on screen but no longer do anything.
- Reports as one HTML file, a share picture, text, Markdown and JSON.
- Command line, GitHub Action, JavaScript API and agent skill. No dependencies.
