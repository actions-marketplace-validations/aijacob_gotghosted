<p align="center">
  <a href="https://aijacob.github.io/gotghosted/"><img src="https://raw.githubusercontent.com/aijacob/gotghosted/main/docs/assets/banner.png" width="100%" alt="gotghosted. Your website just got ghosted: see what visitors get when a service your site depends on goes down. A chat where a website keeps asking a font service for a file and only gets the word Delivered."></a>
</p>

<h1 align="center">gotghosted: test your website for a third-party outage</h1>

<p align="center">
  Find out which services can take your website down with them, before they do.<br>
  Cloudflare, Google Fonts, Stripe, your CDN, analytics, the chat widget: cut off one at a time, in a real browser.
</p>

<p align="center">
  <a href="https://github.com/aijacob/gotghosted/actions/workflows/ci.yml"><img src="https://github.com/aijacob/gotghosted/actions/workflows/ci.yml/badge.svg?branch=main" alt="Test status"></a>
  <a href="https://www.npmjs.com/package/gotghosted"><img src="https://img.shields.io/npm/v/gotghosted?color=d81e4a" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-d81e4a" alt="Apache 2.0 licence"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dependencies-0-d81e4a" alt="No dependencies"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/node-20%2B-d81e4a" alt="Node.js 20 or newer"></a>
  <a href="https://github.com/aijacob/gotghosted/stargazers"><img src="https://img.shields.io/github/stars/aijacob/gotghosted?color=d81e4a" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://aijacob.github.io/gotghosted/demo.html"><img src="https://raw.githubusercontent.com/aijacob/gotghosted/main/docs/assets/button-report.png" height="46" alt="Open an example report"></a>
  &nbsp;
  <a href="https://aijacob.github.io/gotghosted/"><img src="https://raw.githubusercontent.com/aijacob/gotghosted/main/docs/assets/button-try.png" height="46" alt="Cut something off yourself, in the browser"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> &nbsp;|&nbsp;
  <a href="#what-it-finds">What it finds</a> &nbsp;|&nbsp;
  <a href="#test-for-outages-in-ci-with-the-github-action">GitHub Action</a> &nbsp;|&nbsp;
  <a href="#how-it-compares">How it compares</a> &nbsp;|&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;|&nbsp;
  <a href="#questions">Questions</a>
</p>

**gotghosted is a free, open source tool that shows what your website looks like when a third-party service goes down.** It opens your page in a real browser, finds every outside service the page depends on, cuts each one off in turn, and gives you a screenshot of what your visitors would see. You get a list of your single points of failure, and the change that fixes each one.

<p align="center"><img src="https://raw.githubusercontent.com/aijacob/gotghosted/main/docs/assets/race.gif" width="820" alt="Two copies of the same shop. On a normal day it loads in 0.1 seconds. When the font service hangs, the page is still blank after 8 seconds."></p>

> **18 of 59.** That is how many websites of the most-starred GitHub projects go completely blank when one service they load from hangs. Of the 16 that use Google Fonts, 12 go blank. [How we counted](docs/field.md).

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer and Chrome, Edge, Brave or Chromium.

```bash
npx gotghosted yoursite.com
```

It prints the verdicts and writes a report you can open, slide through and send to someone. `localhost:3000` works too. To see it without a site of your own:

```bash
npx gotghosted --demo
```

That runs a small shop on your own machine, with seven invented services and no internet needed. The start of what it prints, with the suggested code left out:

```text
shop.oldport.test goes blank without Typehouse Fonts.
We cut off 7 services, one at a time. 1 leaves a blank page, 1 breaks it, 1 slows it
down, 3 leave a scratch and 1 makes no difference.

 BLANK       Typehouse Fonts  fonts.typehouse.test
             Never answers: Nothing is drawn. The page was still blank after 8.0 s, when
             we stopped watching.
             Fails at once: Text falls back to another font instead of Bricolage. The
             first screen looks 49% different.
             Fix: The browser draws nothing until this font stylesheet arrives. Host the
             font files yourself, or load the stylesheet without blocking.

 BROKEN      Libhub  cdn.libhub.test
             Either way: 6 buttons are on screen but do nothing: “Basket (0)”, “Find
             your size”, “Add Harbour duffel to basket” and 3 more. The page never
             finishes starting. Code that waits for DOMContentLoaded, such as jQuery’s
             ready(), does not run.
             Fix: Your buttons depend on this script, so async or defer will not save
             them. Copy it to your own site: then it only fails when you do.
```

The report shows the same thing in pictures. Drag the slider to compare a normal day with the outage:

[![The report: a chat with a font service that never answers, next to a slider between the normal page and a blank one](https://raw.githubusercontent.com/aijacob/gotghosted/main/docs/assets/report.png)](https://aijacob.github.io/gotghosted/demo.html)

## What it finds

![The demo shop six times. Normal: everything answers. Fine: without analytics nobody notices. Scratched: without the image host the pictures are missing. Slow: blank for the first 4 seconds. Broken: six buttons are crossed out because they no longer work. Blank: nothing after 8 seconds.](https://raw.githubusercontent.com/aijacob/gotghosted/main/docs/assets/verdicts.jpg)

| Verdict | What your visitors get |
| --- | --- |
| **Blank** | Nothing on screen |
| **Broken** | Most of the text, the styling or the buttons are gone |
| **Slow** | The page arrives, but at least 2 seconds late |
| **Scratched** | Something small is missing: an image, a widget, a font |
| **Fine** | Nobody would notice |

It also catches what a normal check does not:

- **Buttons that look fine and do nothing.** It asks the browser which buttons are wired up, before and during the outage, and crosses out the dead ones on the screenshot.
- **Scripts that hold up other scripts.** A `defer` script that hangs blocks every deferred and module script after it. That is how a small analytics tag can take a whole menu with it.
- **Shared outages.** If several services come through the same company, such as Cloudflare or Fastly, they are also cut off together, because that is how they fail.
- **Addresses that are already dead.** Old development servers and retired hosts that the page still asks for, every time somebody visits.

Each finding comes with a fix that fits how your page loads that service, not a general tip.

## Why a slow service is worse than one that is down

Most people picture an outage as an error. The browser copes well with errors: it skips the file and carries on. The dangerous case is a service that accepts the connection and then says nothing. The browser waits, and until it stops waiting your visitor looks at a white screen.

How long does it wait? We cut off the font service of a well-known site and left Chrome 159 alone with it. It gave up after 30 seconds.

So gotghosted tries both, and they often disagree:

| Kind of outage | What happens | In real life |
| --- | --- | --- |
| `silence` | The connection opens, nothing ever comes back | An overloaded or half-dead service |
| `refuse` | The connection is turned down at once | A name that stopped resolving, a server switched off |
| `error` | Every request gets a 500 error page | A CDN outage. Off by default, add it with `--how` |

## Test for outages in CI with the GitHub Action

Stop a release that would go blank:

```yaml
- uses: aijacob/gotghosted@v1.0.0
  with:
    url: http://localhost:3000   # or a preview address
    fail-on: blank               # scratched, slow, broken, blank or never
```

The results appear in the job summary. Add `actions/upload-artifact` with `gotghosted-report.html` to keep the screenshots.

## How it compares

| | gotghosted | Lighthouse | Uptime monitor | Blocking a request in DevTools |
| --- | --- | --- | --- | --- |
| Shows the page during an outage | Yes | No | No | Yes |
| Finds every outside service by itself | Yes | Lists third parties | No | No, you pick them |
| Plays a service that hangs | Yes | No | No | No, the request fails at once |
| Notices buttons that stopped working | Yes | No | No | Only if you click them |
| When you find out | Before it happens | It measures a normal day | While it happens | Before, one request at a time |

Two more that go well with it. [whatbreaks](https://github.com/testamx/whatbreaks) reads public records to list your providers and estimate the risk, including DNS and hosting, which a browser cannot see. [WebPageTest](https://www.webpagetest.org) can block hosts that you list by hand.

## Options

| Option | What it does |
| --- | --- |
| `--only <name>`, `--skip <name>` | Test only some services or hosts, or leave some alone. Can be repeated |
| `--how silence,refuse,error` | Which kinds of outage to try |
| `--phone` | Use a phone-sized screen |
| `--watch <seconds>` | Longest time to watch each outage. The default is 8 |
| `--card <file.png>` | Also write a picture for sharing |
| `--md <file>`, `--json` | Markdown for a pull request, JSON for other programs |
| `--fail-on <level>` | Exit with 1 at this level or worse |

`--help` lists the rest. There is a JavaScript API as well, after `npm install gotghosted`:

```js
import { gotghosted, html } from 'gotghosted';

const report = await gotghosted({ url: 'https://yoursite.com' });
console.log(report.services.filter((s) => s.verdict === 'blank').map((s) => s.name));
```

## For coding agents

The repo includes an [agent skill](skills/gotghosted/SKILL.md) that teaches a coding agent to run the test, read the result, fix the page and run it again to prove the fix.

```bash
npx skills add aijacob/gotghosted
```

## How it works

1. **Three normal visits.** They show what the page looks like when all is well, and which parts change by themselves: ads, carousels, clocks. Those parts are left out of the comparison.
2. **A list of services.** Every host the page talks to, grouped under names you know.
3. **One visit per service and kind of outage.** Each visit gets a clean browser profile and its own small proxy on your machine. The proxy does the ghosting, so it covers everything a page can load: scripts, styles, fonts, frames, workers and web sockets.
4. **A second, longer look at bad news.** If the two disagree, the milder result counts.

Nothing is attacked. Your page is opened a few times per service, as a visitor would, and the services themselves never notice: their requests stop at your machine. Nothing is uploaded either.

gotghosted opens pages it does not trust, so it is tested against pages that fight back. A public page cannot use it to reach your computer or local network, page text cannot turn into code in a report, and the browser keeps its own sandbox on. [SECURITY.md](SECURITY.md) lists what we tried and where the limits are.

## Questions

### What happens to my website if Cloudflare goes down?

It depends on where Cloudflare sits. If your own site is served through it, visitors get an error page, as they did during the [outage of 18 November 2025](https://blog.cloudflare.com/18-november-2025-outage/), and nothing on the page can change that. gotghosted tells you when that is the case. If only services you use are behind Cloudflare, it cuts off all of them together and shows you what is left of your page.

### What happens if Google Fonts is slow or blocked?

If the stylesheet sits in the head of your page, which is how most people add it, the browser draws nothing until it arrives. In our test, 12 of the 16 sites that use Google Fonts went blank. Hosting the font files yourself fixes it. gotghosted shows whether your page is one of them.

### How do I find a single point of failure (SPOF) on my website?

Run `npx gotghosted yoursite.com`. Every service marked blank or broken is a single point of failure: when that one company has a bad day, so do you.

### Does it work with WordPress, Shopify, Webflow or Next.js?

Yes. It tests the page the way a browser sees it, so it does not matter what made the page.

### Does it take my site down?

No. Your site is only opened in a browser on your machine. The outage exists inside that browser.

### How long does it take?

Usually between 20 seconds and 2 minutes, depending on how many services the page uses.

### What does it not see?

Other pages, anything after a click, and anything behind a login. Your own hosting and DNS: if those go down, the whole page goes with them. Two services on the same host name but different ports count as one. Button checks cover the page as it first loads.

### Can I test somebody else’s site?

It only visits the page the way a visitor would, but please be polite and stick to sites you work on. If a site shows a robot check, gotghosted stops and says so.

### Does it work on Windows and macOS?

Yes, and on Linux. The full test suite passes on all three.

## Contributing

The most useful thing you can send is a page where the verdict is wrong. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to add a service name, which is a one-line change.

## Related tools

- [golive](https://github.com/aijacob/golive) scores a website before you launch it.
- [doesitclick](https://github.com/aijacob/doesitclick) clicks through a page and finds what is broken on a normal day.
- [signalflag](https://github.com/aijacob/signalflag) checks whether your analytics and ad pixels really fire.

## Licence

[Apache 2.0](LICENSE). Made by [Athul Iyju Jacob](https://athuliyjujacob.com) at [Old Port](https://oldport.ae). The fonts in the report are listed in [THIRD_PARTY.md](THIRD_PARTY.md).

**Using gotghosted in your own project?** If you share it or something built on it, keep the [NOTICE](https://github.com/aijacob/gotghosted/blob/main/NOTICE) file with it, as the licence asks. A visible credit is optional and always welcome:

```md
[![Made with gotghosted](https://img.shields.io/badge/made_with-gotghosted-d81e4a)](https://github.com/aijacob/gotghosted)
```
