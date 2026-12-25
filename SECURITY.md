# Security

gotghosted opens websites it does not trust and writes reports that people pass on. A page that uses it to reach your machine, or to run something in a report, is a security problem.

Please report it to aijacob@oldport.ae instead of opening an issue, with the page or the steps that show it. You will get an answer within a few days.

## What we try to break

`test/attack.test.js` plays these attackers on every change, in a real browser:

| The attacker | What must happen |
| --- | --- |
| Page text, titles and file names full of HTML, scripts, links and terminal commands | They stay plain text in the HTML, Markdown, JSON, terminal and picture reports. The HTML report has a content security policy that allows only its own script and no network |
| A public page that reaches for `127.0.0.1`, `localhost`, `0.0.0.0`, IPv6 forms, decimal and hexadecimal forms, cloud metadata, from scripts, images, frames, workers and web sockets | Nothing arrives |
| A public page that redirects the whole visit to this computer | Refused |
| A name that first points to a public address and then to a private one | Checked and connected with the same answer, so the switch gains nothing |
| A page that replaces the browser functions used for measuring, or hides `document.body` behind an element of that name | The numbers do not change, because measuring happens where page scripts cannot reach |
| Endless loops and reloads, 60,000 elements, a 5 MB title | An answer within limits |
| Alerts, popups, leave-this-page traps and downloads | Turned down without asking |
| Redirects to `file:` and `chrome:` addresses | Refused |
| Addresses that look like command line options | Never passed to the browser or a shell |
| Page text that poses as a GitHub Actions command, such as `::error::` | Taken apart before it reaches the build log |
| A planted link where the report will be written, or a file there that is not a gotghosted report | Refused, the file is untouched |
| Random bytes and broken requests sent to the proxy | Refused. It only listens on `127.0.0.1` |
| Broken and oversized pictures | Refused before they use memory |

## Limits worth knowing

- A page is still running in a real browser on your machine. Keep that browser up to date, and keep its sandbox on. `--no-sandbox` is for sites you trust.
- `--private-network` lets a public page reach your local network. Pages that already are on your machine or network get this by default, because a local app usually talks to other local apps.
- Behind a company proxy (`HTTPS_PROXY`), the proxy looks up names again. If it can reach private addresses, a name that changes its answer could too.
- Reports contain screenshots and text of the page. Look at them before you share a report of a page that is not public.
