# How we counted

**18 of 59 websites go completely blank when a single service they load from hangs.** If the same service fails at once, 1 of 59 does.

## The sites

GitHub's list of repositories by stars, on 26 December 2026, from the top. We took the website each project lists, skipped links to GitHub, npm, YouTube, X, Discord, Telegram and Hugging Face, and kept the first 60 different ones. One of them answered with a robot check, which left 59. Five of those use no other service at all.

## The test

`gotghosted <address>` with its normal settings: a 1280 by 800 screen, three normal visits, then one visit per service that never answers and one per service that fails at once, watched for 8 seconds. Every bad result was checked twice.

"Blank" means that the browser had drawn nothing, or an empty screen, after 8 seconds.

We ran all 18 blank sites a second time the same morning. The same 18 went blank, because of the same services.

## The services behind it

| Service that hangs | Sites it blanks |
| --- | --- |
| Google Fonts | 12, out of 16 that use it |
| jsDelivr | 2 |
| Google static files | 2 |
| Seven others | 1 each |

Some sites go blank for more than one of these, so the numbers add up to more than 18.

## What to keep in mind

- These are project websites, not a sample of the whole web.
- For 6 of the 18, the service belongs to the same company as the website. Visitors would see the same blank page.
- One day, one browser (Chrome 159), one place. Sites change, and by the time you read this some will have been fixed.
- We don't name the sites, because the point is how common this is. To check one, run the tool on it.

`scripts/field.mjs` is the script we used.
