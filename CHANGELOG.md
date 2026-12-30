# Changelog

## Unreleased

- An address with an empty part, such as `./page.html` or `example..com`, is refused at once. It used to take about 25 seconds.
- The licence is now Apache 2.0 instead of MIT, with a NOTICE file that credits Athul Iyju Jacob. Versions already released stay under MIT.

## 1.0.0

First release.

- Finds every outside service a page uses and cuts them off one at a time, in a real browser.
- Three kinds of outage: never answers, fails at once, sends an error page.
- Five verdicts: blank, broken, slow, scratched, fine. Bad results are checked twice.
- Finds buttons that are still on screen but no longer do anything.
- Names addresses the page still asks for that never answer, such as an old development server.
- Reports as one HTML file, a share picture, text, Markdown and JSON.
- Command line, GitHub Action, JavaScript API and agent skill. No dependencies.
