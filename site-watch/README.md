# Site watch: the live revaudio.net, checked by a robot

Built 2026-11-29 (Dan's Mac, Claude Code session "שומר האתר RevAudio"). Dan: "an automation that watches
the site, with screenshots, and tells me what broke"; then: "the mail should carry short prompts that fix
each problem, or even open sessions that work on it".

## What it checks

`site-watch/live.spec.ts`, against **https://revaudio.net** (not a local build), in two browsers:
Chrome at Dan's laptop size (1312x734) and WebKit as an iPhone 14 Pro.

- Every page in `tests/pages.ts` (the list the smoke test uses too): it answers 200, no JavaScript or
  console errors, nothing blocked by the Content Security Policy (Cloudflare's header, which a local
  build never has), no missing files. A picture of the first screen of each page.
- Every internal link on those pages answers.
- Prices: the price the cart charges for each plugin equals the price **Paddle itself** has for that
  price id (`Paddle.PricePreview`, US, list price before codes). A read only: no checkout is opened.
- Download links: the licence worker's public board `/health/builds` (the worker itself mails within
  3 hours when a link breaks; this only puts the state in the same report).
- The "Smoke test" run of the same commit (did it pass?).

It sends no analytics beacon, no form and no checkout (its page loads still show in Cloudflare's raw
request counts): it has pressed Decline on the cookie banner (so no Meta / Google tags, and the pictures show the page), the
Cloudflare analytics call is answered inside the test, every write (POST, worker call, form, map) is
answered inside the test and logged, and it never opens a checkout.

## When it runs and who gets mail

`.github/workflows/live-check.yml`:

| When | Mail to info@revaudio.net |
|---|---|
| After every successful deploy of `main` | Only when something **new** is broken (not in `known-issues.json`) |
| Every Monday 05:00 UTC (07:00 Israel in winter) | Always: the full report, every page's picture |
| By hand: Actions → "Site watch (live)" → Run workflow | `always` or `on-fail`; tick `control` to prove the red path |

Each problem in the mail has a **fix prompt**: copy it into a Claude session and it knows what to fix,
where and how to check it. Problems that are not site code (the Cloudflare CSP rule, the hosting, the
worker) are addressed to Yoni / Gil; a price that differs from Paddle is a decision for Gil / Dan.

## The fixer session (automatic)

When there is a new problem in the **site code**, the workflow starts the claude.ai routine "RevAudio
site-watch fixer" (prompt: `site-watch/fixer-prompt.md`) and the mail links the session. The session
fixes on a `claude/site-watch-...` branch and opens a **draft PR**; it never merges and never pushes
to main (a merge is a live deploy and waits for Dan's word). Limits: a problem is sent once, at most
3 sessions a day; each session uses Dan's claude.ai plan like any session. Hosting blocks (403 / 429 / 5xx),
outside services, the CSP rule, prices and a broken watch never start a fixer: they get a prompt for their
owner. After a deploy a problem mails once; it mails again only if it went away and came back (the Monday
mail always lists everything still open).

Settings live in the GitHub **environment `site-watch`** (revaudio-website → Settings → Environments → site-watch),
which only the `main` branch may use: a workflow pushed on any other branch, a fixer's `claude/*` branch
included, cannot read its secrets.

| Name | Kind | What |
|---|---|---|
| `RESEND_SITEWATCH_KEY` | secret | A Resend "Sending access" key for revaudio.net. No key = no mail (the report stays in the run summary). |
| `SITEWATCH_ROUTINE_TOKEN` | secret | The fixer routine's API trigger token (claude.ai/code/routines → the routine → Edit → Trigger + API → Generate token). |
| `SITEWATCH_FIRE_URL` | variable | The routine's fire URL (shown next to the token). |
| `SITEWATCH_AUTOFIX` | variable | `on` starts fixer sessions; anything else = prompts in the mail only. |

## Known issues

`site-watch/known-issues.json`: a list of `{ "match": "<regex on the problem id or title>", "owner": "...",
"note": "...", "added": "YYYY-MM-DD" }`. A known problem still shows in the Monday mail, under
"Known, already owned", but no longer mails after every deploy and never starts a fixer. Remove the entry
when it is fixed.

## Run it on a computer

```bash
npx playwright test -c site-watch/playwright.config.ts          # the checks (add SITEWATCH_CONTROL=1 for the known-bad controls)
node site-watch/report.mjs analyze                               # problems + prompts -> site-watch/out/problems.json
node site-watch/report.mjs email --dry-run                       # the mail as site-watch/out/email.html (no sending)
```

## Turn it off

GitHub → Actions → "Site watch (live)" → ⋯ → Disable workflow. Only the fixer: set `SITEWATCH_AUTOFIX`
to `off`.
