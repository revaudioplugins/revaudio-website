# HANDOFF — revaudio-website session 2026-09-07

## State at session end

Branch: `main` in `revaudio-website`. Working tree clean, in sync with `origin/main` (0 ahead / 0 behind). Two commits this session, both pushed (Vercel auto-deploys from main):

- `e291eaa` Homepage: word wall follows the carousel (RevLimiter, GAS, Radio Roulette)
- `60fbd36` Word wall: clip GAS + Radio Roulette windows to their bezel arcs

`git status` summary:

- **Modified (committed this session):**
  - `src/components/PluginShowcase.astro` — each slide carries `data-slug`; `go()` dispatches `showcase:change {slug}` on document on every carousel move.
  - `src/components/WordWall.astro` — rewritten from RevLimiter-only to a `panels[]` array (one per live plugin in the rotation). Panels stack in one grid cell, crossfade on the event, CSS word stagger on swap, aria-label follows the plugin. GAS portrait window height-capped + centred. Per-panel `border-radius` clips the black baked corners of the GAS and Radio Roulette PNGs (radii measured off the pixels: GAS ~170px, RR ~220px top / ~260px bottom).
- **Untracked:**
  - `HANDOFF.md` — this file (untracked, as before).

## Unverified

- Live production not eyeballed after deploy. Verified only via local `astro preview` + Playwright screenshots at 1440px (all three panels) and a mobile capture of the RevLimiter panel only. GAS / Radio Roulette panels at 390px width not screenshotted.
- Word stacks and captions are a first draft. User said: "invent cool keywords and we will edit if necessary". Then on the visual: "otherwise looks perfect". No edits requested yet.

## Things the next session needs to decide

1. **Keyword edits** — GAS: Gritty / Warm / DRIVEN / Thick / Raw. Radio Roulette: Random / Twisted / LUCKY / Weird / Alive. Edit in the `panels` array at the top of `src/components/WordWall.astro` (`hot: true` = the filled oxide word). Last user signal: "we will edit if necessary".
2. **Coming-soon slides** — The AC / Drift are filtered out of the carousel rotation today. If they ever re-enter, they have no word-wall panel; the wall keeps showing the last matched panel (by design, no blank). Add panels then.

## Cleanup TODOs

- `.handoff-archive/HANDOFF-2026-08-29.md` created this session; check whether `.handoff-archive/` should be gitignored (HANDOFF.md itself shows as untracked, so probably yes for both).
- Scratch files in the session scratchpad (`ww.py`, `ww-shot.mjs`, screenshots) are outside the repo; nothing to clean in-tree.

## Memory written this session

- none — nothing novel beyond what the code and commits record.

Read once, then delete or move to `.handoff-archive/`.
