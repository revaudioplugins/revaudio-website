# Lessons (revaudio-website)

Patterns from user corrections. Read at session start before website work.

## 2026-09-06 - never push until Dan says push clearly

**Superseded 2026-12-06** (Dan, for every partner): a push to main deploys without anyone's word now
(`revaudio-shared/collaboration/PROTOCOL.md`). Kept as history.

The garage homepage pass went to origin/main as a noindex /garage preview before Dan had
reviewed it. Dan: "never push until i say to push clearly."

Rule: commit locally after each verified step; do NOT `git push` until the user in this session writes "push" in
plain words (rule set by Dan; on the Yoni laptop the user is Yoni). Report "committed locally, not pushed". A preview route still deploys on push
(GitHub Pages) and lands on partner clones, so "noindex" is not a reason to push early.
The "rv close" ritual is an explicit push instruction and still counts.

## 2026-10-07 — Don't call the user "Dan"
- On the `C:\Users\Yoni` laptop the user is Yoni. I asked for "push from Dan" a third time because the push-rule memory was titled "until Dan says push". The memory now says "the user".
- Rule: when asking for go-ahead, write "say push". Before sending, every "Dan" that means "you" gets changed to "you".

## 2026-10-07 — removing a catalog field: prove it with the built pages, not the build
- Astro does not type-check `.astro` templates at build time, so a leftover `plugin.someField` just renders as
  nothing and `npm run build` stays green. Rule: after deleting a field from `src/data/*.ts`, grep `src/` and
  `tests/` for it, then diff the built pages before and after (strip only the attribute you meant to remove) and
  expect nothing else to change.
- `npx playwright install` (needed after `npm ci` bumps @playwright/test) deletes every browser revision no
  remaining install links to, including ones other tools pinned by path. Rule: point scripts at the newest
  `ms-playwright` folder, never at a fixed revision.

## 2026-10-07 — scripted edits can eat CSS escapes
- A Python heredoc edit turned `content: '\00b7'` into a NUL byte (`' b7'` on screen); the build stayed green and the dot just vanished.
- Rule: after any scripted edit that writes a backslash escape, check that exact line with `od -c` (or grep the escape) before building. For anything with backslashes, write the script to a file in the scratchpad, or use Edit.
## 2026-10-07 — a "still open" list in the handoff can already be done: re-grep each item first
- The 10-06/10-07 handoffs said Terms §7 and the EULA still named the old store. They had been vendor-neutral since
  `683b934` (2026-10-01); the item was copied forward without a fresh grep. Rule: before planning from a handoff's
  open-items list, grep each item in the current tree and say which ones are already done.
- Terms and the EULA share one date constant (`TERMS_LAST_UPDATED`; Privacy has its own `PRIVACY_LAST_UPDATED`
  since `1c34cac`): a Terms/EULA edit re-dates both and changes `data-terms-version` in the cart. The cart's legal
  popup sits on every page, so expect ~22 built pages to differ. Verify with a word-level dist diff, not a page count.
- The Playwright MCP browser can be held by another session ("Browser is already in use"). Render with a node
  script that requires the repo's `node_modules/@playwright/test` instead; don't run `npx playwright install`.

## 2026-10-07 — privacy text: check the server side, the live site, and who owns consent
- The site's ad tags were consent-gated, but until Yoni's worker change (RevLimiter `fae16a3`) the licence worker
  sent Meta a server-side Purchase for every sale whatever the cookie choice. Rule: before writing or reviewing
  tracker text, read the browser code (CookieBanner, Cart, trial components) AND the worker's webhook path, check
  which secrets are set (names only), and load the live site in a fresh browser with ad hosts recorded and aborted.
- Two sessions rewrote the Privacy page in parallel on 2026-10-07; Yoni's (`1c34cac`) went live first and won.
  Yoni owns cookie consent (Dan, 2026-10-07). Rule: before touching Privacy or cookie text, fetch origin and read
  the newest handoff entries for an owner.
- Site players (2026-10-13): a glow layer with `mix-blend-mode:screen` on the leather/walnut panel rendered
  invisible in Edge (forcing it red proved it was placed right). A plain alpha radial gradient works. Check a glow
  by a crop screenshot with its animation off, never by computed styles.
- Site players (2026-10-19): a web component's pre-build placeholder (`aspect-ratio` + `max-height` on the host)
  must be fully released on `.ready`. Releasing only `aspect-ratio` left the cap, and OPEN THE HOOD's taller mixer
  painted over the footer. Test every state that changes the component's height (hood open, phone), not just first load.

## 2026-10-14 - Playwright WebKit on Windows vs the homepage (DRIFT word wall)

Cost 30+ minutes in one session; set these up front for any WebKit verify of `/`:
1. `goto(url, { waitUntil: 'domcontentloaded' })` + poll `document.fonts.status === 'loaded'` + env
   `PW_TEST_SCREENSHOT_NO_FONTS_READY=1`: the homepage `load` event never fires in WebKit-on-Windows (a
   `<video preload="none">` is enough), and screenshots hang on fonts.ready.
2. Headless WebKit runs rAF at ~17 fps: physics caps dt (~0.1 s) and snaps on settle; settle checks poll up to ~4 s.
3. WebKit + `hasTouch` = coarse pointer (touch paths run). Chromium mobile needs `isMobile` + `hasTouch`.
4. WebKit reports a non-zero `currentTime` on a video that never played: prove "did not play" with play-event counts.
5. A `writing-mode: vertical-rl` item in an `auto` grid column wraps into two columns in WebKit at phone widths
   (Chromium doesn't): `white-space: nowrap`. A `maxRight > viewport` check passed it; compare per-element rects
   across engines, not just "no overflow".
6. 'Drift JP' (variable Noto Sans JP subset) renders thin in Windows WebKit although the face loads: real Mac /
   iPhone Safari check owed before trusting it.
7. Local preview logs Cloudflare RUM (`cloudflareinsights`) CORS errors: stub that route before counting console errors.

## 2026-10-14 - "הרגע" was "הרקע": ask when one Hebrew word decides the whole design

Dan wrote "I want the רגע (moment) to be more like a TV screen". It was a typo for רקע (background). I read
it as "the window" and built a TV around the plugin window; he meant the whole wall behind the panel.
Rule: when a key word in a Hebrew request doesn't parse, or one letter would change the meaning
(רגע/רקע, כאן/כן), ask one short question with both readings before building.

## 2026-10-14 — A scroll lock must never pull back against the visitor
The word-wall TV lock (WordWall.astro) landed the TV whenever scrolling went idle within the zone, so one wheel notch
or an arrow tap away from the TV was pulled straight back: small steps could never leave it (checker blocker B1).
Rule: remember scrollY at the gesture's start; bail if the page did not move (sideways wheel, Space on a button, a
wheel inside a dialog); land only when this gesture brought the target closer (|off| < |off + moved|). Test small
steps both ways from the landed spot, each case on a FRESH page: after Lenis finishes it swallows the next native
scrollTo, so a test's own scrollTo leaves Lenis stale and fakes results. Headless WebKit paints scroll every ~190 ms:
an idle timer shorter than that fires before Lenis moved; wait while `lenis.isScrolling === 'smooth'`.

## 2026-10-15 — Weight work: measure fair, and what makes Astro ship raw PNGs
1. Before/after byte counts only on the SAME kind of server, by IP: a stray `astro preview` on `::1:4431` answered
   `localhost` with compressed responses while python held `127.0.0.1:4431`, so the first "after" looked 300 KB
   lighter than it was. Check the port's owner (`Get-NetTCPConnection -LocalPort N`), use `127.0.0.1`, and build the
   old commit in a temp worktree for the baseline instead of trusting an old number.
2. Astro ships the raw source file (MBs) for an imported image when (a) code reads a property straight off the import
   (`img.width`; read `img.clone.width`, the proxy's escape hatch) or (b) it is imported but never transformed (an
   eager glob of bench rolls you stop running through getImage). Judge by `ls dist/_astro/*.png`, not by reasoning.
3. Lazy art must not wait on `load` alone: a stalled video can hold `load` back for good (the WebKit lesson above, item 1: headless
   WebKit never fires it). Start on load OR first scroll OR a timeout.
4. A video's no-JS fallback: Chromium forces media controls when scripting is off and paints their grey panel over a
   poster-less video; hide `::-webkit-media-controls` in the `<noscript>` style or the picture never shows.
5. "Smaller on phones" must come from the screen's real need, not a guess: the phone poster needed ~1050 device px
   (390@3), not 800; measure CSS size x DPR per device before choosing cuts.

## 2026-10-18 — The TV's motion engine (Home LIBRARY phase 4d)
1. Making a state flip lazy breaks every reader that assumed it was immediate: `data-ww-on` now flips only when a
   change lands, and the bench read the lit plugin back from it right after asking for a change, so every second
   ▶ CHANNEL re-picked the plugin already on its way. Before deferring a flag, grep its readers; read "what was
   asked for" (the lit row) separately from "what is showing" (data-ww-on).
2. Never finish an interrupted cross-fade with `progress(1)`: the rest of it lands in one frame (the screen's colour
   jumped 0.27-0.70 of the light on a pick 250-350 ms into the previous change). Settle it continuously as the
   interrupted thing leaves (to the nearer colour), then start the next from one state.
3. A rAF recorder that is restarted within one frame of a stop keeps the old loop running too (every frame logged
   twice, dt 0): presence checks survive it, rate / jump metrics do not. Give each start a generation and let a loop
   end when its generation is stale. And a jump metric needs its control first: run it on the old code and see it fail.
4. Headless WebKit on laptop 1 paints ~5 fps: an entrance shorter than ~200 ms is done before its first frame, so
   "starts from below / from the right" reads as 0 there. Stretch the motion times (x4, as the bench's SLOW) for that
   engine instead of loosening the check.

## 2026-10-19 — The TV's motion: smaller, shorter, one way (Home LIBRARY phase 4d step 3)
1. A fade quicker than its travel reads as "it appears, then slides": TUNE's picture was solid at 180 ms but kept
   travelling to 600 ms (quint), so the user saw a solid picture sliding. Fade and travel as ONE tween (one time, one
   curve): the picture is solid only once it is in place. The check: at >= 90 % opacity, within 0.15 x the travel.
2. A direction tied to the pick (the list's order, a key, a per-plugin axis) reads as random to someone clicking
   around: three of four changes rose and the wrap dropped. One way for every change of the same kind.
3. "Make it smaller and more elegant" became two concrete defects and a target time after four questions about what
   was SEEN (which motion, where and at what speed, what looked odd, what "smaller" means), with no ms or px in them.
   Ask about the eye, then map each answer to the code.
4. A control on older code must force the mode the new code replaced: the old file defaulted to GEAR, whose
   entrances start below their rest and would have passed the new "from below" check by accident (the advisor caught
   it before the run). Force TUNE (`data-ww-motion`) in the checks; today's code ignores the attribute.


## 2026-10-19 — The TV's text under its scanlines (Home LIBRARY phase 4d step 3b)
1. A texture over type costs the reading: the TV's scanlines (a 1 px line at .42 every 3 px) lay OVER the content, so
   every letter and the Try key were cut in stripes; the user: the reading suffered "because of the pixels". Put a
   screen texture on the glass, under the text and the pictures; only smooth light (reflection, curvature) goes over.
2. The bench draws the phone frame at the laptop's 1x. The user picked the scanlines at .42 against 1-device-px lines;
   a phone (3x) draws each one 3 device px thick, a band across every glyph. Check a texture in a 3x shot (or on the
   phone) before baking it.
3. "Letters identical with the lines on and off" fails on a correct fix: an anti-aliased edge pixel is part glass, so
   a line under the text still shows through it a little (max diff 7-16 of 255). Measure what a line OVER a letter
   does instead: the letter itself goes to ~0.58 of its line-free self at .42 (old code 0.58, new >= 0.94). A flat
   face (the key) and the picture can stay strict (max diff 0). A metric changed after its control run needs a new
   control run.
4. Keeping the lines on the pictures would have needed a layer that moves with the picture: the motion tweens the
   img/video, not `.ww-ui`, so a figure overlay would stand on empty glass while the picture fades in. Check what the
   motion actually moves before hanging a layer on its parent.


## 2026-10-19 — The TV's glitches (Home LIBRARY phase 4e)
1. An `!important` in a test style freezes whatever an animation drives: important author declarations outrank CSS
   animations in the cascade. The roll experiment overrode the glass's `background` shorthand with `!important`,
   which pinned the band's `background-position` (a longhand of it), so every strength measured 0 lift. Change a test
   value through its custom property, or without `!important`, whenever an animation drives any longhand of it.
2. Measure a subtle effect before baking it: the rolling band at .06 white read fine in the CSS but added ~11 of 255
   on the empty glass and did not show in a still; .1 does (~20). It got a bench slider (`--ww-gl-roll-light`).
3. Read a tunable when it comes due, not when it is armed: the scheduler keeps where its wait ends (a fraction
   between the shortest and the longest) and reads the times at every wake (2 s at most), so the bench's sliders and
   a test's style added after the page loads both take at once. Read once at arming, the shipped 12-25 s wait would
   have let glitches into every older check that sets its style after `goto` (motioncheck, readcheck, glowcheck).
4. A glitch must not touch what the motion animates: an animation's value outranks GSAP's inline `transform` /
   `opacity`, so a `transform` keyframe on the picture would have cancelled the entrance's tween. Glitches animate
   `translate` + `filter` only, and the tear is a canvas laid over the picture, so the picture itself never moves.
   The change's tear waits for the landing: at the entrance's start the picture is at opacity 0, 12 px off, and a
   solid copy of it there would bring back "appears, then slides".
5. A recorder that hands over its log by emptying it (`splice(0)`) between arming a test and finding its event drops
   the one already in progress: WebKit failed "a touch stops it" because the 4 s glitch began in the 400 ms before
   the empty-out, then the wait for a new one ran out. Mark the arming time and look for an event after it
   (`x.t > armed`), never empty the log in between; and let the check prove the touch did it (WebKit: the 4 s
   glitch ended 11 ms into its 4000, not at its natural end).
6. A "now and then" clock that only rerolls when a wait comes due while it is blocked (off screen, not lit) fires
   any time 0-25 s after the thing comes back: a visitor gliding in by the PLUGINS chip could get a glitch as the
   tube lights (the advisor review; measured on `1ce4007`: the first 1510 ms after the tube lit with a 3 s wait).
   Restart the wait at the first look that finds it on show again, and gate every trigger (the clock, a change's
   landing, the bench) on the one "on show and lit" test: a pick while the tube was still lighting tore 320 ms
   before it was lit. Test the arrival, not only the steady state: every earlier check scrolled to the TV first.
7. Headless timing checks are load-sensitive on laptop 1: with Ableton Live and a media player running, headless
   WebKit's frame gap went from ~180 ms to 230-386 ms (Chromium ~26 to ~55 ms) and 11-19 of motioncheck's
   first-frame checks failed. The component of the commit before failed the same checks in the same hour, so it
   was the machine, not the change. Before calling a timing FAIL a regression, run the previous commit as a control
   in the same hour and compare the frame gaps the check prints; re-run on an idle machine for the record.

## 2026-11-01 — The bench pick of the menu line and the reading (Home LIBRARY phase 5)

1. A bench pick that grows a size can break the one-screen rule on a short laptop while the bench looks fine: the
   thumbnail went 6.9 -> 9.8rem and four rows then ran 21 px past a 1280x665 screen, 45 px past 1141x636. The
   bench's own shots after a size change showed an empty list (the reveal runs again when the frame reloads), so
   they could not show it. After "apply ww bench", measure the wall's bottom against the screen on the real page at
   1141x636, 1280x665 and a short phone, and give any size that grows a height term the way the names have one
   (`min(slider, room / rows ...)`), so the pick holds wherever there is room and yields where there is none.

## 2026-10-19 — overlap checks: measure the GLYPHS, and keep pseudo-elements out of :is()
1. "Does the title hit the checker strip?" An element box answers wrong: `#d-hear-h` is a full-width block, so its box
   overlaps everything on its row at every width. Measure the text itself (`range.selectNodeContents(h)`,
   `range.getBoundingClientRect()`) against the other part's box, at a sweep of widths: the #hear checker really did
   run under LET'S DRIFT. up to ~770 px, not only on phones as the screenshot suggested.
2. `:is(.a::after, .b .c)` is invalid (pseudo-elements are not allowed inside `:is()` / `:where()`), and the browser
   drops the WHOLE rule with no build error. Write a pseudo-element selector out in full, once per rule.

## 2026-10-19 — a ghost layer blinds scrollWidth: measure the lit text
The LCD's ghost cells are an absolutely positioned `::before` inside the coach cell (`overflow: hidden`). An absolute
child counts toward scrollable overflow, so `scrollWidth > clientWidth` turned true for EVERY coach line at every
width (verify-hear.cjs's coachClipped said "clipped" everywhere, a blind metric). Measure the lit text instead:
`range.selectNodeContents(el)` -> its right edge vs the cell's right edge, plus a control string that must fail
(coachfit.cjs). The real check then found the one true clip: 2-6 px at 360, fixed with letter-spacing 0.

## 2026-10-26 — bench files, font fallbacks and WebKit: three traps from the #hear LCD work
1. `bench/assets/` is gitignored (big AI originals). A bench's own crops / fonts put there never reach git, and a
   partner gets a bench with broken images. Give each bench its own folder (`bench/drift-lcd/`, `bench/drift-play/`)
   and check `git status --short bench/` shows the files before the commit.
2. A Playwright screenshot waits for web fonts, so it can never show a `font-display: swap` fallback. To judge the
   fallback, block the font request and capture through CDP (`Page.captureScreenshot`), which does not wait.
3. playwright-core 1.63 asks for `webkit-2359`; laptop 1 has `webkit-2336`. Launch it with
   `executablePath: %LOCALAPPDATA%/ms-playwright/webkit-2336/Playwright.exe` instead of downloading. Windows WebKit has no
   `AudioContext`, so the #hear player stays on its no-audio path there: WebKit checks the look, not the sound.

## 2026-10-28 — a hand-tuning bench over the real page: Lenis eats the wheel
The #hear section bench drags and resizes parts inside same-origin iframes of the built /drift page. Wheel-to-resize
scrolled the frame instead, even with `preventDefault` in a `{ passive: false }` listener: the site's smooth scroller
(Lenis, `src/lib/motion.ts`) scrolls the page from its own wheel listener. Lenis skips anything inside
`[data-lenis-prevent]`, so the bench sets that attribute on `#hear` while EDIT is on (and stops propagation, or the
VOLUME knob's own wheel handler turns it too). Moves ride on the CSS `translate` property and sizes on `scale`, added to
the part's own translate read with the tune style disabled, so the page never reflows under the hand.

## 2026-10-20 - a bench value tuned at laptop widths can break narrower ones

The GAS lab bench (real /gas in 1366-1920 px frames) gave a fixed `margin-bottom: -7.625rem` that pulls the
width-scaled <gas-mixer> up under the "Hear it" line. At a 1000 px window the mixer is smaller, so the same pull ran the
console over the line and the note onto the plate. Rule: after baking a bench offset that works against a component
that scales with the width, check the narrowest desktop width (~1000 px) too; scale the offset with the width
(`max(<tuned>, -<n>vw)`) so the tuned look stays exact where it was tuned.

## 2026-10-22 - A component dropped into someone else's page: prefix EVERY class

- The GAS 2 radio's tuning knob (`.rp-knob.tune`) rendered 0 x 0: page-b's own TUNE panel is `.tune { display: none }`.
  Generic names (`tune`, `vol`, `on`, `open`, `key`) collide with the host page's CSS. Every class of a player that
  lives in another writer's page carries its prefix (`rp-`), states included where the host styles them; check an
  invisible part with `getBoundingClientRect()` first (0 x 0 = a host rule, not your code).

## 2026-10-23 — GAS 2 page mockup (`danavivi-a3`): checking a page Dan views in Safari
- A gradient layer that starts at a hard element edge shows as a "cut": the Dusk layer's top/bottom band had no
  horizontal fade. My Chromium screenshots missed it by eye; a column-luminance scan across the band found it (a step of
  ~9 at the layer's left edge). Rule: before showing any overlay / shadow layer, scan luminance across it (or the darkening
  ratio against a layers-off render), and mask every layer so it fades out on all sides.
- Never `screencapture` after activating Safari: it steals focus while Dan types and captured his editor instead of the
  page. Rule: check Safari rendering offscreen with `wksnap` (`revaudio-shared/tools/wksnap/wksnap.swift`, built into the
  scratchpad). It does not render `backdrop-filter`, so those layers need Chromium + Dan's eye.
- A live-page bench (`?bench`) keeps its deltas in localStorage, so after an export is folded into the source they apply
  on top again (doubled offsets). Rule: park the stored copy once behind a stamp (page-b's loader, `gas2page-b:folded`), and
  set that stamp in probes that inject deltas, or the probe's fresh profile parks them too.
- New TUNE defaults do nothing for a viewer whose localStorage already holds the old values. Rule: a new composition gets a
  new storage key (`gas2page-b:tune2`).
- Same day, the second half of it: equal specificity loses to the host's LATER stylesheet. The radio's `<link>` sits
  above page-b's own `<style>`, so `.rp-veil { background }` lost to the page's `.veil { background }` (0.62, not 0.86 /
  0.93) and nobody saw it for two rounds. Style a shared base class as `.veil.rp-veil`, and check a component's key
  rules with `getComputedStyle` in the host page, not by reading the CSS.

## 2026-10-28 - folding a hand-tuned bench layout: positions, not the bench's translates
The #hear section bench was tuned by hand with CSS `translate` / `scale` on top of the page's flow layout, at one deck
width (691 px). Copying those translates would hold only at that width: at 1100 px the pair re-centres in a narrower
step and STOP's +92 px ran into the DRIFT ring. Fold it as layout instead: measure every part's centre on the bench
(a geometry dump in panel coordinates), place the parts absolutely in the controls box at x = place * --s + a share
of the deck's spare width (--e = 100% - the tuned width), the edge part pinned to its edge, and step --s down with a
container query on the deck. Then prove parity by dumping the folded page with the same keys and diffing (here every
part within 0.5 px), plus an overlap sweep over many widths with a forced-overlap control that must fail.

## 2026-10-30 - pointer capture moves the pointerup's target

GAS 2 postcards (`danavivi-75`): the stack calls `setPointerCapture` on pointerdown, so the matching pointerup arrives
with `e.target` = the capturing card, never the child under the finger. Round 2's "a tap on the deck doesn't turn the
card" (`e.target.closest('.deck')` on pointerup) never worked; round 3's check caught it. Rule: keep the pointerdown
target and test that, and write a check that taps the exact spot.

## 2026-10-30 - a physical object's print doesn't animate

GAS 2 postcards (`danavivi-75`): round 2's "make everything feel much more alive" became arrival pops on every card
(the lettering popped, seals and postmarks thumped, "Greetings from" wrote itself), a turning sunburst and a
flickering lamp in a photo. Dan, round 5: "the readings should be glued to the card itself ... physics-wise". Rule:
on a physical metaphor, life comes from the object and its real mechanisms (the card's flick and curl, the turntable,
a sticker's corner, light), never from its printed content moving. DESIGN.md §6.

## 2026-10-30 - "not smooth": measure frames on a slowed CPU before touching the motion

GAS 2 postcards (`danavivi-75`), Dan: "the card moves are not smooth yet ... everything that moves needs to be smooth".
Chrome with `Emulation.setCPUThrottlingRate` 4 + a rAF frame log + a `longtask` observer found what eyes alone would not:
a thrown card left at ~3x the finger's speed (a fixed cubic-bezier over a fixed distance) and a CSS transition held it
still for a frame or two first; a box-shadow swap on the held card and a depth `scale()` repainted whole cards;
`new AudioContext()` took 226 ms (4x) while warming the demo (decode on an `OfflineAudioContext` instead; open the
device on the tap); a 1M-pixel canvas loop blocked 240 ms (slice it, a few ms a frame). Sample the moving element's
speed per frame around the release to prove there's no jump. DESIGN.md §6.

## 2026-10-30 - two movers on one element: whoever takes it over starts from where it is

GAS 2 postcards (`danavivi-75`, the ponytail pass): a let-go card moves frame by frame in JS while the stack settles in
CSS. Five paths took a moving card over without reading where it was: ‹ mid-throw (an ~890 px jump), › on its way
back or while it sprang home, a tap mid-spring (frozen off its place), a layout mid-spring (settled on the wrong
place), and a flick whose move and lift fell inside one frame (state set only in rAF: a TypeError). Rule: one mover at
a time; the one taking over stops the other and starts from the pose this frame (the computed transform covers both
movers); state the release reads is set synchronously. Test each takeover by reading the rect just before and just
after it, and fire down/move/up in one task for the sub-frame flick (`check.cjs`).

## 2026-10-30 - the iOS keyboard shrinks a viewport-sized page

GAS 2 postcards (`danavivi-75`), Dan on his iPhone (iOS 26), a screenshot of the mail card with the keyboard up: "it's
not comfortable like this". iOS 26 cut the fixed full-screen page to the ~387 px above the keys, so the stack (sized
by its container's height) shrank the card to half, and the type with px floors (the input >= 16 px against iOS zoom,
the tick line >= 12 px) ran into the stamp. check.cjs had listed "the iOS keyboard" as not covered. Rule: on focus,
keep the card's size and slide it so the field and its button sit over the keys; check it by focusing the input and
cutting the viewport to the keyboard's leftover (`setViewportSize`), at every phone size.

## 2026-11-01 — A plan's "keep X deleted" goes stale while the branch waits (deploy-today merge, `revaudio-67`)

1. The plan said to keep PluginShowcase deleted in the merge; main had since built `/downloads` on it
   (`<PluginShowcase mode="downloads" />`, which imports DriftCard). Taking the deletion would have broken the
   build. Before resolving a modify/delete, `git grep` the deleted file's name on origin/main for new importers,
   and run `git merge-tree --write-tree --name-only HEAD origin/main` first: it lists the conflicts without
   touching the worktree.

## 2026-10-22 - GAS 2 jukebox bench (Web Audio A/B)

- A drag control with an <img> inside: the browser's native image drag cancels the pointer stream, so the drag
  silently does nothing (a click still works). `draggable="false"` + `-webkit-user-drag:none` + a pointercancel handler.
- Gain ramps scheduled while the AudioContext is still suspended (first click) can be read back mid-ramp (0.65)
  when playback starts. When nothing is playing, set the gain directly (setValueAtTime); ramp only while live.

## 2026-11-02 - a tuning bench must never cover what it tunes, nor rebuild the scene on a slider (`danavivi-7a`)

The long-garage 3D skeleton (`tools/_home-opening/room.html`). Dan: the sliders panel sat over the side of the room
("I can't see the whole room"), and moving a slider was "a bit glitchy, I can't see in real time what's going on".
Cause of the second: every room slider rebuilt the whole Three.js scene (disposed and re-made every mesh, light,
canvas texture and the mirror's render target), debounced 120 ms, so nothing moved while dragging and the
random-noise textures and dust re-scattered on each rebuild.

Rule: (1) with the bench open, shrink the whole page into the space beside it (one CSS transform on a stage that
holds the canvas and its overlays; the WebGL buffer keeps its size) and give the bench a Hide button; (2) build a
scene once and let a slider only re-place it (scale/position in an `arrange()`), re-make GPU buffers only on a window
resize; seed any random texture or scatter so it never changes under a slider. Checked: a 2 s lens-slider sweep in
Chromium ran at p95 9.2 ms a frame, max 9.4 ms.
- Addendum 2026-11-03 (Dan: "I can't scroll down in the bench, I scroll the page"): Lenis takes every wheel on the
  page, so a bench panel with `overflow: auto` never scrolls. Put `data-lenis-prevent` on every scrollable panel
  (bench, slot list). And a drag tool must keep things inside the room: a floor drag on a far object, seen at a slant,
  threw L19 about 100 m through the far wall; drag on a plane facing the camera and clamp to the room.

## 2026-11-03 - a room collaged from cut-outs reads 2D: paint the whole view and project it (`danavivi-4e`)

The long garage's first Higgsfield art: five photo cut-outs (car, pegboard, amp, tool chests) on planes in their slots.
Dan: "it feels like a 2D and it doesn't feel like a whole room ... I wanted to feel like much more glued and whole, and
3D, and real. Less images." Each cut-out brings its own light, edges and angle and never sits in the room; a wall
item's picture also covered what hung on it (the wrench pegboard behind the guitars).

Rule: paint the whole set from the walk's own camera (GPT Image 2.5, the bare-set render as its reference: 0 px shift
measured, 3840x2160) and project the painting back onto the set with a depth test per projector; more spots along the
walk cover what one painting can't see. Product faces (TV, CRT screens, posters) stay live pixels, and brand marks the
painter adds (a Marshall script, a drum badge) are cleaned out before the picture ships.
- Also: three.js calls `texture.onUpdate` inside a render, so whatever hangs on it (here `arrange()`) runs mid-render.
  Never render from there: the projectors' depth pass threw "location is not from the associated program". Mark it
  stale and redo it before the next frame.
- Addendum (same day, Dan: a real poster "sits on another mail me the key poster"): the painter moves, merges and
  drops things. Check every real face against its painted twin (draw the 3D outline on the painting): move the real one
  onto the painted spot (rays through the painted corners onto its wall, cover-fit), and hide real items the painting
  left out; a real screen floating beside its painted monitor reads worse than the painted one. A flat dark hole reads
  as a missing piece; a soft, darkened blur of the painting reads as shadow.

## 2026-11-03 - a walk through painted projections smears; film it between painted keyframes (`danavivi-4e`)

Projecting one painting (or several) back onto block proxies holds only near the projector: as the camera walks,
whatever the blocks don't model stretches, splits or goes missing. Dan: "smeared and broken apart while I walk ...
in every step I will see the room in its best form." Rule: paint keyframes from the 3D set (each new one painted from
the room as already painted there, so they agree), then film the walk between them with a start + end frame video
model (Kling 3.0 pro: 17.5 credits / 10 s), and drive the frame by the TV's size, never by time.
- A model's pace between keyframes is its own (Kling eased in, rushed the last push to the TV, then held). Measure the
  TV share per frame (centre crops against the first frame early on, the last frame late; each method fails at the
  other end) and pick frames by it; scale the frame just under up the last few %.
- A scrubbed video must seek: python's http.server has no byte ranges, so `video.currentTime` snaps back to 0. Load the
  film whole as a blob (fetch -> createObjectURL). Playwright's bundled Chromium has no H.264: test in `channel: 'chrome'`.
- The hand-off: the film bakes one page size into its last frame; the live TV follows the screen. Fade the live TV in.

## 2026-11-03 - a scrubbed film flickers if visibility follows readyState; the live screen rides on the film (`danavivi-4e`)

Dan, walking the film: "glitches of other scenes" and "it's a different LCD screen". The films had no bad frames; the
page did it. While a video seeks, readyState reads 1 (every scroll frame, measured), so `readyState >= 2` hid the film
and the 3D room behind flashed through.
- Mark a film loaded once ('loadeddata') and never drop it mid-seek. Keep every film on its frame for the position, the
  idle one parked on its edge toward it, so switching is the same picture. One seek in flight per video (issue the next
  when `seeking` is false), or a wheel spin aborts every seek and the picture freezes. Drive anything laid over the film
  from requestVideoFrameCallback's mediaTime (the frame on screen), never the seek you asked for.
- A film bakes one page size into its TV. Lay the live screen over the film's TV instead, tracked per frame (template
  match back from the last frame, where its place is known), in the live page's shape, easing onto the live element's
  own spot at the hand-off. Place the film box in whole pixels: a half-pixel box blurs the overlaid text.
- Open on the first keyframe (video poster), never on the 3D set; and a `const` named like one already in that function
  is a SyntaxError that stops the whole module (the walk froze at 0).

## 2026-11-03 - films between separately painted keyframes morph; repaint the 3D set's own walk as one shot (`danavivi-4e`)

Dan, scrubbing the two-film walk: "the sceane changes in the middles items move around", and "in the skelton there was
redio rullet and drift and revlimiter around the gradge sudnnly they disapear". Two paintings of the same set don't
agree on what stands where; a start + end frame model bridges them by morphing, and a painter drops what it doesn't
read (the CRTs became racks and helmets).
- Make the walk one shot from the set: render the 3D set's walk (capture mode, reduced motion, frames spaced for an even
  pace on screen) and repaint the whole clip with a video edit model (Kling 3.0 Omni Edit pro, 20 credits / 10 s, 1080p,
  frame for frame: its frame n is the set's frame n). Every object stays put, and the set's own camera says where each
  live thing sits in every frame: no tracking, the live screens are laid on with CSS matrix3d from projected corners.
- An image reference wins over the source video where they disagree: the edit took the painting's look (good) and its
  contents too (the CRTs vanished again, the posters and TV stayed). Put the set's own objects into the film first
  (paste the set's monitors where a render with and without them differs, kept to each monitor's box: the neon hum
  differs everywhere else) and run a local edit pass that makes them real.
- Phase correlation of a blockout against its repaint is noise (peaks 0.01-0.06); match frames by edge correlation
  near the end, where the TV dominates (0.8-0.9 at the right index).

- A new section's classes collide with the page's own (2026-11-05, /revfx #rfx-hear): `.rfx-board` already named the
  hero pedalboard, so the player's board rules (flex, padding, a background photo) landed on the hero too, and a
  `querySelector('.rfx-board')` check measured the wrong element. Prefix every class with the section
  (`.rfx-hear-*`) and grep the page CSS + components for each new name before using it.

## 2026-11-09 - a new section never reuses another section's class name

The /revfx player (#rfx-hear) named its board wrapper `.rfx-board-wrap`, the hero's class. The player's
`container-type: inline-size; display: flex` then applied to the hero too and shrank the hero board to 13 px: the
pedals spilled over the REVFX title plate (Yoni: "you misplaced the pedals in the top there overlapping").

Rule: a new section's classes carry the section's own prefix (`.rfx-hear-*`). Before adding a class, grep the page's
stylesheet and components for it. After any CSS change on a page with several sections, screenshot the whole page
against the live one, not only the section you changed.

## 2026-11-05 - a route change carries its smoke test; check the smoke run, not only the deploy

`/store` moved to `/plugins` (40c9e43) while `tests/smoke.spec.ts` still waited for `/?utm_source=smoke#plugins`, so
Smoke went red on every site push for a day and two sessions shipped past it (they checked only the Pages deploy).
1. A commit that moves a route or a redirect updates its smoke test in the same commit.
2. After a site push: `gh run list --limit 2` shows Deploy AND Smoke test; read both conclusions before calling it live.
3. Mac WebKit against the dev server hangs the same way as the 2026-10-14 Windows note: `load` and
   `document.fonts.ready` can stall a Playwright run (2026-11-04), so race fonts.ready with a ~5 s timeout there too.

## 2026-11-10 - a render against another worktree's server draws that worktree's room (`danavivi-d5`)

`lights/render.mjs`, `lights/check.mjs` and `street-atlas.mjs` default to port 4471. That day 4471 was another
session's server for the lights-on worktree, so the first render drew that branch's room, with no error anywhere.
1. Before pointing a script at a port: `lsof -nP -iTCP:<port> -sTCP:LISTEN` gives the pid, and
   `lsof -a -p <pid> -d cwd` must show this worktree. Otherwise serve your own
   (`python3 -m http.server <port> --bind 127.0.0.1` from the worktree root) and pass `--port`.
2. With builders and Chrome running (load average 300+), the scripts' 90-120 s Playwright waits time out on a page
   that is fine. Look at `uptime` before debugging; copies with 900 s waits
   (`.claude/garage-bench-2026-11-10/lights-run/`) finish.

## 2026-11-10 - GitHub Pages gzips the .glb files, so three's progress passes 100 % (`danavivi-d5`)

Pages serves `.glb` gzipped (checked 2026-11-10). three.js's FileLoader takes `total` from `Content-Length`, the
compressed size, but counts `loaded` in decoded bytes, so a bar driven by `loaded / total` reaches the end early and
keeps going: in the weak-line simulator the loading screen ran ahead of the download. Weight the bar by sizes known in
advance (each file's decoded bytes) and clamp it; test through `perf/simserve.py`, which gzips like Pages. The room's
loading code is the speed session's (`feat/home-speed`).

## 2026-11-10 - on Dan's Mac `.handoff-archive/` never reaches git (`danavivi-d5`)

The close-session and wrap skills put a long session note in `<repo>/.handoff-archive/`, but this clone's
`.git/info/exclude` (line 35) ignores that folder: a note there stays on the laptop, and `git add` refuses it without
`-f`. Put the long note beside the work (e.g. `tools/_home-opening/perf/HANDOFF-2026-11-10.md`) and link it from
`tasks/handoff.md`.

## 2026-11-10 - three's meshopt decoder compiles WebAssembly on import, so a CSP refuses it (`danavivi-d5`)

`import('three/addons/libs/meshopt_decoder.module.js')` calls `WebAssembly.instantiate` as the module loads, even when
no model uses `EXT_meshopt_compression` (none of the room's 83 did on 11-10). Under a CSP whose `script-src` lacks
`'wasm-unsafe-eval'`, Chrome, Safari and Firefox each log a violation and an unhandled `CompileError` on every visit.
Before a page with three goes behind the site's CSP, load it under the live header locally and read every violation
(the room's test: `.claude/garage-bench-2026-11-10/csp/`, `cspserve.py` + `csptest.cjs`).

## 2026-11-11 - packing the room's models: what changes the picture, and a trial number is not a promise (`danavivi-cc`)

Direction 1 went on the directions page as "same look, 15.2 MB"; the real build is 17.6 MB. The trial's number was
measured, its look was not: the stills comparison ran only on the real build, and there the trial's recipe failed twice.
- meshopt's FILTER mode stores normals at 8 bits: on glossy paint (the coupe, clearcoat) the highlight moves. 12 bits
  with mode QUANTIZE is invisible (car area: mean difference 1.94 → 0.07 of 255 levels).
- Rounding positions (even to 0.03 mm) reorders faces that sit a hair apart: the studio desk's lit meter face is 0.5 mm
  over its panel and came out half dark. The pack keeps positions and triangles bit for bit and checks it.
- Texture right-size finds little here: `dress()` reads the models' maps with 8x anisotropy, so the walk needs about one
  size level more than a plain "pixels on screen" estimate (7 of 237 textures could drop, ≈ 0.3 MB).

Rule: before a size or speed number goes in front of Dan under "same look", run that exact recipe through the stills
comparison (five walk stops, originals against it, plus a zoom on the glossiest and the thinnest things in the room).
A number whose look is not checked yet is labelled "estimate, look not checked". And never pipe a check you may need
to read through `tail -3`: send it to a log file (one failed `pack.mjs build` run lost its error text that way).

## 2026-11-11 - Dan's browser keeps old loading pictures; a render left in the tree blocks the push (`danavivi-cf`)

- `python3 -m http.server` sends no Cache-Control, only Last-Modified, so Chrome and Safari reuse a picture for a
  while on their own (heuristic freshness). After `lights/render.mjs` re-rendered the loading screen, Dan's reload
  still showed the old pictures and he asked why the sign wasn't there ("I don't see any sign, any skeleton of a
  sign"). Serve the room Dan looks at with `Cache-Control: no-store`: an `http.server` subclass that adds the header
  in `end_headers()` (11-11's: `.claude/garage-bench-2026-11-11/nocache_server.py`, run as
  `python3 nocache_server.py <port> <worktree root>`). After switching servers, have him hard-reload once (Chrome
  ⌘⇧R, Safari ⌥⌘R): what is already cached stays. Headless runs on Windows also need HTTP/1.1 keep-alive (shared
  memory `feedback_bench_server_http11_keepalive`).
- `lights/render.mjs` writes into `assets/lights/` in place. A render left uncommitted (and stale after the next
  room change) makes `git pull --rebase` refuse, and the repo's hook wants that pull in the same command as every
  push, so nothing pushes until it is committed or thrown away. Render the loading pictures once, last, right before
  the commit that ships them; if one has to sit in the tree, commit it as a marked stopgap.

## 2026-11-11 - The loading screen must match the room: check it every time (`danavivi-ee`)

- Dan, after his car look was baked into the room: "in the loading screen the picture not matching the 3d asset in all
  of the page. lets always chack it if the loeading screen matches the finel page". The loading pictures
  (`assets/lights/*.webp`) are renders of the room at walk 0, so ANY change that shows there (a model, a material, the
  car's look, a light, a moved prop, the TV picture) makes them stale, and the visitor sees one room turn into another
  at the hand-off. I had baked the look and only noted "the pictures are stale, the next session re-renders": Dan
  opened the room and saw the mismatch first.
- The rule: a change to the room is not done, shown to Dan or pushed until `node tools/_home-opening/lights/check.mjs
  --port <port>` prints PASS (it now exits 1 on FAIL: blurred mean 3.8, p99 20, worst area of a 16 x 9 grid 17). On
  FAIL: `lights/render.mjs --port <port> --check`, check again, commit the 12 pictures with the change. This replaces
  "render once, last" for anything Dan will look at: render again whenever the check fails, it costs minutes and no
  credits.
- The whole-picture numbers alone miss a small change (one prop is under 1 % of the pixels): the gate also reads the
  picture area by area. Measured 11-11: stale 4.52 / 43 / 26.9 (FAIL), fresh 3.28 / 15 / 12.4 (PASS; the 12.4 is the
  wet floor's moving shine).

## 2026-11-11 - A bench for a claimed room; a new file the room imports is a dead live page (`danavivi-ee`)

- The room was claimed (`danavivi-cf`, round 6) when Dan asked for a car bench. What worked without touching
  `room.html`: a second page that runs the real room in a frame (`room.html?expose`), takes `three` from the frame's
  own realm (`frame.contentWindow.eval("import('three')")`: same instance, same fonts) and moves the room's camera from
  `scene.onBeforeRender` (the room sets its camera in `frame()`, the hook runs after it and before the draw; put the
  near plane back in `scene.onAfterRender`). The object is judged in the room's real light, and the owner's file
  stays the owner's.
- `tools/garagepage/integration.mjs` (on main) copies a FIXED list to the live page: `room.html`, `street.js`,
  `lights/lights-on.js`, and the folders `layouts`, `vendor`, `assets`. A new module that `room.html` imports is a 404
  there, and a failed import kills the whole module script: no room. So room code goes inline in `room.html` (the
  car's look did, `car-look.js` was folded in), or the integration's list changes in the same push as the import.
- The coupe has no UVs: anything on it is drawn from the position in the car's frame (`uCarInv * modelMatrix`), never
  from a texture coordinate. A material's clear coat is cut per pixel after `<lights_physical_fragment>`; keep
  `material.clearcoat` above 0 (0.001) or three drops the clear-coat code from the program.
- Auto mode refused this session's first push of the branch (no word from Dan in the session yet) and passed it after
  his "תריץ תעלה". Do the local work, hand him the one push line, do not look for another way to publish.

## 2026-11-16 - Timing the room: warm up, pair, and read the line first (`Garage load-speed branch review`)

- One cold visit is not a timing. While comparing Gil's PR #33 the first visit after a pause, or on a busy Mac, came out
  2 to 3 times slower than the rest (7.3 s against 3.8 s; 11.2 s against 3.4 s). The method that held: one discarded
  warm-up of each version, then pairs A B B A, and a gain counts only when every pair agrees and the two ranges do not
  touch. Two methods (`perf/simserve.py`, and an HTTP/2 server with Chrome's own limiter) agreed within 0.25 s.
- A live time from Dan's Mac measures his line first. On 11-16 cached files from revaudio.net came at 2-6 Mbit/s and the
  live room was ready with its last byte (35-56 s for 19.8 MB). Before reading a live number, curl one cached model
  (`curl -s -o /dev/null -H 'Accept-Encoding: gzip' -w '%{speed_download}' https://revaudio.net/garage-9f3c/assets/models/couch.glb`).
- Build a merge in a temp worktree with its own `npm ci` (about 1 min), not in the main checkout. The main checkout's
  git-excluded lab pages (`src/pages/*lab.astro`, `gas3d`, `gasmock`, `gasview`) are built too, and `gaslab.astro` imports
  `src/assets/plugins/gas-car-front.png`, which exists nowhere (checked 2026-12-15), so `npm run build` fails there.
  (Until 11-17 that folder also lacked `@astrojs/mdx`; it has 3.1.9 since.)
- A load-path change can break another branch with no conflict at all: `prefetchModels()` starts before `createRoom()`
  and merges cleanly into the phone cut, whose filter lives later, in `loadModels()` (test merge: 100 model requests
  instead of 30). After a merge that touches the boot line, count the `.glb` requests of every page that filters.

## 2026-11-18 - A once-per-tab intro hides itself from the reviewer; Lenis and a scrub trigger on the mover (`Wide Beam page tour`)

- Dan opened /widebeam and saw no car. The intro played once per tab (`sessionStorage`): the session had opened the
  tab for him while he was away, so it played to nobody, and every reload after that showed only the road. An intro
  that hides itself after one play hides from exactly the person reviewing it. Play it on every load and skip it only
  when the visitor comes back with Back / Forward (`performance.getEntriesByType('navigation')[0].type`).
- A knob with a wheel handler turns whenever a page scroll passes over it (WIDTH 136 -> 0 in one pass down the page),
  and Lenis scrolls the page anyway: it ignores `preventDefault`. Turn a control by wheel only while it has focus, and
  give it `data-lenis-prevent-wheel` for that time.
- `lenis.scrollTo(element)` adds the page's `scroll-padding-top` (here nav + 0.75rem, ~56 px) and adds the element's
  rect to its own animated scroll, which runs ahead of the page while a wheel glide is still going: the preset click
  landed 57 px short in WebKit and 115 px off in Chrome. Pass a number computed from `getBoundingClientRect().top +
  scrollY`. A native smooth `scrollIntoView` under Lenis stopped ~70 px short too.
- A scrub tween whose trigger is the element it moves is measured in its start pose (here 80 px down, scale .9), so it
  ends ~135 px late. Trigger on a still parent.
- Test path: a native `scrollIntoView` in a check leaves Lenis stale, and the next click lands on an element that has
  since moved off screen (WebKit: the knob at y -21). Reach a spot with `mouse.wheel` the way a visitor does.

## 2026-11-24 - `?bench` on a part that changes state, and baking one plugin's moves for all (`RevAudio homepage redesign`)

- The shared `?bench` harness saves each change under the part's selector path, and on the TV that path carried
  state classes (`is-active`, `is-lit`). After a reload with another plugin lit, every saved change missed. On a
  component whose parts switch state, give each part a stable dev-only id (here `wwb-<panel>-<slug>-<class path>`)
  and copy a change made on one plugin to the same part of the others, so the bench shows the rule, not one case.
- Dan's moves on one plugin did not fit the others as exported (RevFX's wider Try ran under its price, GAS's FREE
  floated off). Bake them as rules: one fixed Try width, one fixed spot for the price. Then replay the export on the
  old layout and measure the baked page against it. That replay caught the 8 px key gap lost to the component's
  scoped 1rem (scoped CSS out-ranks the global block: `!important` there).

## 2026-11-25 — a time-gated sale UI: test the real date path, and never freeze the clock under GSAP
- `?sale=bf|cm` is a dev-only preview: it never runs the date path the live site uses. The first checks of the bundle on
  the TV used only it.
- `page.clock.setFixedTime` freezes `Date.now`, and GSAP's ticker reads `Date.now`: every TV channel change stood still,
  and a phone's "All plugins" looked broken. I reported it to Dan as a bug, then took it back.
- Rule: a time-gated feature gets a test on the built site with `page.clock.setSystemTime` (time flows from the set
  point; a second `setSystemTime` jumps past a deadline with the page open). `tests/sale-bundle-tv.spec.ts` is the
  pattern. Use `setFixedTime` only where no GSAP motion is under the check.

## 2026-11-28 — sale-day checks: one fresh browser per state; slim a key with --rb-h
- A `?sale=cm` preview carried into a later load (no query, clock moved past the sale) in the same Playwright context,
  so a "normal day" check showed Cyber Monday. And `?sale=off` did not clear the phase on a live sale date. Rule: a
  fresh context per state; a normal day = `page.clock.setSystemTime` after the sale, before the first load.
- Hiding a `.rv-btn--stack` key's sub line did not make it shorter: `.rv-btn` has `min-height: var(--rb-h)` (56 px).
  To slim one key, set `--rb-h` on it (the OBDTUNE sale key: 44 px under 600 px tall).

## 2026-11-29 — a showcase that looks like a menu gets clicked: group it, one ink, say where to press (`revaudio-99`)
- Yoni: the TV's bundle page (8 plugin pictures, each name in its own channel colour, a 4x2 grid) read as "pick one";
  visitors clicked them, nothing happened, and they never looked up at the channel strip.
- Rule: a picture of several things that is NOT a control needs three cues at once: (1) one object holding them all
  (here one box frame), (2) one ink for every caption (per-item colours read as links), (3) a line naming where to
  press instead, plus a click on the picture that makes that place answer once (a dead click teaches nothing).
- Yoni sent two objects back. A car hauler drawn in CSS gradients: "doesn't look good ... with higgsfield not css".
  Then a photographed steel box frame: "make it more digital - its inside a lcd screen remember". Rules: (a) anything
  drawn ON the TV's glass is light the screen makes (OSD lines, brackets, glow), never a physical object sitting in
  the picture; (b) such a part is a generated picture, never CSS gradients.
- Recipe that worked first time for a glowing frame: gpt_image_2_6, `background: opaque`, "pure black background",
  "fills the entire image edge to edge, square-on"; then alpha = the brightest channel, colour = colour / alpha (the
  inverse of a screen blend), crop to the light's box, measure the band per side with the MAX across the whole edge
  (a dashed line has gaps: sampling a few columns put the slice through it), `border-image` with that slice. A second
  colour (Cyber Monday green) = the same file with its hue turned in PIL: same geometry, same slice.
- WebKit traps, found only by measuring in WebKit (Chromium looked right): an `<img>` flex item with `max-width: 100%`
  overflowed its slot (86 px in 73) until it got `min-width: 0`; and layout B's `.ww-ui` rule `place-items: center`
  shrink-wrapped a flex column to 469 of 651 px until the bundle's figure got `align-items: stretch`.
- A `<p>` used as a layout strip inherits the site's `p { max-width: 64ch }`: the deck stopped 120 px short. Give such
  strips `max-width: none`.
- The Playwright MCP window can sit with its animation clock frozen (every CSS animation `currentTime` 0): check a
  keyframe by pausing the Animation and setting `currentTime`, not by waiting.

## 2026-11-29 — a big page's go-live: get the Smoke test on Linux before the push (`Wide Beam projector page build [2a7fb9]`)

- The WIDE BEAM page went live with 130/130 green locally, and main's Smoke test turned red on its first run: two
  mobile-safari checks saw `manual-film-480.mp4` requested on load. The `<source>`s sat behind `preload="none"`: Mac
  WebKit (the local runs) keeps it, while the CI's Linux WebKit fetches anyway. `test.yml` runs only on pushes to main and
  on pull requests, so the feature branch's pushes never ran it, and the first Linux run was the live one.
- Rule: before a go-live push of a page with its own spec, open a draft PR from the branch and wait for Smoke. A local
  WebKit pass does not cover Linux WebKit, above all for "nothing is fetched before X" checks.
- Rule: deferred media gets no real `src` in the HTML, `<source>` included. `preload="none"` is a hint each engine reads
  its own way. A `<video>`'s `<source>`s wait in an inert `<template>` inside it and are moved in on the first play
  (`ab3380e`). Don't use src-less `<source data-src>`: a `<source>` without src fires its own error event.

## 2026-12-07 — product-page checks with two sessions on one Mac (`RevAudio What's inside copy`)
- `npx playwright test tests/smoke.spec.ts` reuses any server already on port 4321 (`reuseExistingServer`). The crane
  door session's `astro preview` was there, so the first run passed on ITS build, not this one. Rule: before a local
  smoke run, `lsof -ti tcp:4321 -sTCP:LISTEN`; if a server answers and it isn't yours, rely on GitHub's Smoke for
  your commit, or wait until the port is free (the second run here, port free, tested this build: 50/50).
- A scripted mouse wheel over Radio Roulette's "Hear it" radio turns its dial and the page does not scroll, so a
  wheel loop at x≈300 never reached "What's inside". Rule: wheel from the page margin (x≈18) when scrolling a
  product page like a reader.
- On Dan's Mac only `webkit-2336` is installed, which the repo's own `node_modules` Playwright asks for; the npx
  copies want 2388 / 2395. Rule: run phone checks with `NODE_PATH=<repo>/node_modules` (no `playwright install`).

## 2026-12-07 — Crane door rounds: a bench apply ships the bench; masks, not filters, for wear
- **"Apply bench" = exactly the bench.** Dan's door-bench layout put BUY NOW under the first screen; I asked, he picked
  my recommended fix (BUY NOW above the number, smaller), and on the live page said "it's not what I did in the bench".
  Rule: build what he benched. A trade-off (fold, size) gets one line with numbers; the recommendation stays his layout.
- **Worn paint on the moving rig = CSS masks.** `filter: url(#rc-worn-buy)` drew the BUY NOW letters blurred in WebKit
  (already live that way); a mask carries the wear sharp in both engines. A mask PNG needs an ALPHA channel: a plain
  grayscale PNG masks nothing (the browser reads alpha). Two masks on one layer: set `mask-composite: intersect` /
  `-webkit-mask-composite: source-in` AFTER the `mask` shorthand, which resets it.
- **Lenis eats the wheel.** A scrollable panel on a page with Lenis (every page, `src/lib/motion.ts`) needs
  `data-lenis-prevent`, or the wheel scrolls the page instead (the /doorlab panel, 2026-12-07).
- **The bench's Copy CSS lists only drags.** Slider work in a bench lab panel lives in `window.__benchLab()` and the
  page's localStorage: read it from the open tab before saying "nothing changed".

## 2026-12-14 — measuring scroll-scrubbed motion: frames in real time, a trackpad-like scroll, the moving part only ("ברנץ' לפלאגיני האודיו" [3a349b])

- Stills taken after a scroll and a wait show only rests: the "What's inside" pile settles on `scrollEnd`, so a card
  hanging in the air for half a second never reached a screenshot. Record poses every frame (rAF) while scrolling.
- Playwright's `mouse.wheel` in Chrome is smoothed and slower than asked (aimed at 600 px/s, got ~235), and it is not
  a trackpad. Drive the scroll in-page, one `scrollTo` per frame from a speed profile (steady, flick with decay, a
  stop part-way, back), and check the speed you got.
- A metric over "every visible tag" counted the covered tags resting on their messy pile offsets as hung in the air.
  Measure the moving part only (the top tag), and try the metric on a known rest pose first.
- Tool: `tools/deck-trace/trace.cjs` (+ `door-timing.cjs` for the crane door's 4.7 s), today's traces next to it.

## 2026-12-14 — a consent bar never focuses Accept ("RevAudio cookie TV designs" [ed7008])

- The cookie bar moved focus to Accept when it came up (meant for a11y). A visitor's next Space or Enter, keys people press to
  scroll, then said yes: 1 of 10 fresh test visits saved "accepted" with no click. Rule: on show, focus the consent region itself
  (`tabindex="-1"`, `focus({ preventScroll: true })`), never an answer key. Check: fresh visits pressing Space, Enter, ArrowDown
  and PageDown leave `ra-cookie-consent` empty and fire no tag (Chrome + WebKit).
- The lead was one odd run in a verifier's report ("accepted", no click). Rerun an odd result 10x before calling it a flake.

## 2026-12-16 — the home TV's line on a phone: the dissolve picture, and phone-only container rules ("Mobile headline bench" [59b948])

- `TempHero`'s `paint()` draws the line a second time, as a canvas picture for the channel change. The phone Tower (wrapped
  rows, `scale` while the cookie box is up, `--u` per element) first went in without it, so the picture showed one wide row and
  the laptop's 3D depth for about 50 ms. A reviewer caught it, not a check. Rule: any change to the line's layout is
  repeated in `paint()`; capture the dissolve frame at that size and compare it with the page.
- `@container (max-aspect-ratio: 4 / 5)` also matches an upright iPad (the Tower filled its glass to the top edge) and a small
  phone turned sideways (the small line went off the screen). Rule: a phone-only layout sits in `@media (orientation:
  portrait)` with a `max-width` on the glass; compare 768x1024, 568x320 and 1312x734 with main, box by box.
- Container-query rules add no specificity: a phone rule placed above the base rule for the same selector loses. Put it after.
- The texture kit wraps `.th-read` and each line in its own wrappers and moves them: take element references before it runs,
  and measure with `.kt-measure` on (it zeroes the kit's transforms only).

## 2026-12-24 — moving layers: what makes Chrome and Safari redraw every frame ("Rev Audio website performance" [105aa2])

- Safari (WebKit) moves an element with ONE `filter: drop-shadow()` on the graphics chip, but redraws a chain of two in software every
  frame: the "What's inside" pile fell to 6 fps. Rule: a thing that moves gets at most one; draw the second shadow as a plain shape.
- Chrome redraws an element whose `box-shadow` is animated every frame: the 36 Christmas bulbs took the home page to 4-6 fps. Rule:
  nothing that loops animates `box-shadow` or `filter`; opacity and transform only.
- The bulbs showed while a render held the graphics chip, the pile only in Safari and only while scrolling through it. Check a new
  moving section in WebKit as well as Chrome, from its top to its end.
