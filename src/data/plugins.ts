/**
 * Plugin catalog — single source of truth for store + marketing pages.
 *
 * Lifecycle:
 *   status: 'in-development' → no Buy CTA, only waitlist
 *   status: 'beta'           → Buy CTA shows but no paddlePriceId until product live
 *   status: 'live'           → Buy CTA active (isBuyable: paddlePriceId set; it
 *                              is also the Paddle cart item)
 *
 * Array order: shipping plugins lead and in-development ones trail. The home
 * TV sets its own order (tvPlugins() in src/data/library.ts); /store, which
 * rendered this list as-is, redirects to the TV since 2026-10-18. Everything
 * else looks plugins up by slug (Header/Cart/TrialGateModal).
 *
 * Prices are intent — flip when commerce launches.
 * Checkout: Paddle Billing since 2026-08-31 (paddlePriceId; config in
 * src/data/site.ts site.paddle). The site-wide trial gate is
 * LIFTED for the paid plugins; GAS keeps `trialGateActive` on purpose — its
 * email-gate IS the free download's delivery mechanism, not a checkout pause.
 */

export type PluginStatus = 'in-development' | 'beta' | 'live';
export type PluginCategory = 'limiter' | 'saturation' | 'panner' | 'eq' | 'multi-fx' | 'stereo' | 'vocal' | 'guitar';

/** A category on the home TV's plugin library (labels + order: src/data/library.ts). 'free' is never listed on a
 *  plugin: the library adds it from `isFree`, so "free" has one source. */
export type LibraryCatId =
  | 'mastering' | 'vocals' | 'saturation' | 'modulation' | 'creative'
  | 'reverb' | 'eq' | 'guitar' | 'instruments' | 'free';

/** One of the five words the TV glows for a plugin: what the sound does. `o` = the word's opacity (the fade
 *  outward from the lit word), `hot` = the lit word. */
export interface LibraryWord {
  w: string;
  o: number;
  hot?: boolean;
}

/** The plugin's copy on the home TV (WordWall.astro, read through src/data/library.ts). A plugin without it never
 *  shows on the TV. Honesty: the words and the blurb describe what the plugin is built to do, checkable against
 *  its source, not measured results. */
export interface LibraryEntry {
  /** Categories it truly does the job in (one plugin may sit in several). */
  cats: Exclude<LibraryCatId, 'free'>[];
  /** Plain type word under the name: what kind of plugin it is, no metaphor. */
  typeWord: string;
  words: LibraryWord[];
  /** The TV's short description. DRIFT's trial sentence is added from src/data/drift.ts (it follows the phase). */
  blurb: string;
  /** Alt text of the plugin window on the TV. */
  alt: string;
  /** The name on the TV when it differs from `name` (DRIFT is written in capitals there, as on its own page). */
  name?: string;
}

export interface Feature {
  name: string;
  desc: string;
  /** Optional slug into the plugin's `stage.parts` map — enables the
   *  scroll-linked part-highlighter on the product page. Omit for plugins
   *  without a `stage` (falls back to plain image crossfade). A plugin with a
   *  `stage` must map EVERY feature: one unmapped feature turns the whole
   *  highlighter off, so a typo fails loudly instead of silently. */
  part?: string;
}

/** A part is EITHER a region on `stage.shot` (percent rect, 0-100) that the
 *  highlight box animates onto, OR an alternate full-panel screenshot the stage
 *  crossfades to (for a control that lives in its own window — e.g. a modal not
 *  present on the base shot). The base screenshot itself never transforms
 *  (no zoom/pan).
 *  `thumb`: optional native-resolution close-up (src/assets/plugins/) used as
 *  the mobile step preview instead of a CSS crop of the base shot — crops of
 *  the 700px stage image upscale badly on small screens. */
export type StagePart =
  | { x: number; y: number; w: number; h: number; thumb?: string }
  | { shot: string };

/** Data-driven config for the "What's inside" part-highlighter. Add this to
 *  a plugin + `part` slugs on its features to get the interactive overlay;
 *  omit both to keep the plain image-crossfade walkthrough. */
export interface Stage {
  /** Screenshot filename, resolved the same way as heroImage/galleryImages. */
  shot: string;
  parts: Record<string, StagePart>;
}

export interface AudioDemo {
  label: string;
  description?: string;
  beforeUrl: string | null;
  afterUrl: string | null;
}

export interface SystemReq {
  os: string;
  cpu: string;
  ram: string;
  formats: string;
  daws: string;
}

export interface Plugin {
  slug: string;
  name: string;
  category: PluginCategory;
  tagline: string;
  oneLiner: string;
  /** Optional search-result title for the product page (before " · RevAudio")
   *  and meta description, worded the way people search (Google Ads landing
   *  page relevance, 2026-10-18). Omit = name / oneLiner. */
  seoTitle?: string;
  metaDescription?: string;
  /** Optional bold hook — one line, in the plugin's character. Rendered on its own
   *  line above plainWhat inside the same paragraph. Omit for no hook. */
  plainHook?: string;
  /** Jargon-free plain tail — what it does, no metaphor needed to parse it. Shown
   *  first on the product page (after plainHook when present). */
  plainWhat: string;
  longPitch: string;
  status: PluginStatus;
  statusLabel: string;
  /** Suppress the status-pill badge next to the product-page title (e.g. while
   *  the label reads awkwardly next to a fresh launch — kept per-plugin so the
   *  default badge still shows for everything else). */
  hideStatusPill?: boolean;
  /** Store-card thumbnail floats frameless at its own aspect ratio, no dark
   *  letterbox box — for hero shots that aren't the wide RevLimiter-style
   *  desktop panel (e.g. a portrait or narrower screenshot). */
  cardThumbBare?: boolean;
  /** Caps the bare thumbnail's width within the card (percent). A tall
   *  portrait shot at 100% width reads oversized next to the wide panels —
   *  this shrinks it back down to a proportionate product photo. */
  cardThumbMaxWidthPct?: number;
  /** Overrides the card-thumb frame's aspect-ratio (e.g. '800/1190') to match
   *  a hero shot that isn't the wide RevLimiter-style panel — a narrow/portrait
   *  shot in the default wide box left huge dark flanks either side (the
   *  surrounding card background reading as a big empty void). Keeps the
   *  bordered frame (unlike cardThumbBare), just reshaped to fit. */
  cardThumbAspect?: string;
  /** Promo disclaimer shown next to price everywhere the plugin appears
   *  (product page buy card, store card, homepage carousel) — e.g. a
   *  bundle-in freebie tied to buying a different plugin. */
  bundleNote?: string;
  introPriceUsd: number | null;
  regularPriceUsd: number | null;
  /** Paddle Billing price id (pri_...) for this plugin's checkout item.
   *  Read by Cart.astro (the checkout map). Null/absent for
   *  free plugins (no checkout at all). Also the buyable flag: isBuyable()
   *  is true only for a live plugin that has one. */
  paddlePriceId?: string | null;
  /** Set true by hand while a live paid plugin has no Paddle price yet: its
   *  buy CTAs then show the "notify me when checkout opens" state. Only read
   *  when the plugin is not buyable. */
  checkoutPaused: boolean;
  /** Discount code the buyer must enter at checkout to get the intro price. */
  promoCode?: string;
  /** True for no-cost plugins — product page shows FREE + a Download CTA
   *  instead of pricing/checkout, and skips serial/licence-key copy. */
  isFree?: boolean;
  /** Hosted installer URL for free plugins. Null until the build is packaged
   *  and uploaded — product page shows a "download coming soon" waitlist
   *  state instead. */
  downloadUrl?: string | null;
  demoUrl: string | null;
  releaseTarget: string;
  heroImage: string | null;
  galleryImages: string[];
  features: Feature[];
  audioDemos: AudioDemo[];
  systemReq: SystemReq;
  reviewsCount: number;
  reviewsAvg: number;
  /** Optional part-highlighter stage config — see `Stage`. */
  stage?: Stage;
  /** Use the crane-hung garage door as the buy card instead of the classic
   *  BuyButton aside (BuyButtonCrane + CraneDropZone, bench /cranelab). The
   *  door is brand furniture, not RevLimiter's alone — its painted copy is all
   *  data (price, discount tag, promo code), so it reads correctly for any
   *  plugin. Only takes effect on a buyable product. */
  craneBuy?: boolean;
  /** "What's inside" cards in the big, bold type: the title is the hook (Bebas 2.6rem), the line under it says
   *  what the control does (Inter 600, 1.2rem). Dan's pick B, site review 2026-12-07 ("shorter and bolder and
   *  bigger ... punchier"); the copy was cut to fit it. Other [slug] plugins keep the plain cards. */
  boldFeatures?: boolean;
  /** "What's inside" cards as worn manila parts tags (docs/worn-paper.md): the title in RevAudio Showroom (the
   *  Showroom's see-through caps), the line handwritten in Yellowtail. Dan's pick E of five, then the Showroom's
   *  fonts (site review 2026-12-07, bench https://claude.ai/artifact/AVYXgSmQwPiALRgdDfmoFT). Needs boldFeatures. */
  tagFeatures?: boolean;
  /** Free-trial CTA target (the Downloads portal). When set, the product page
   *  mounts the trial stamp between the title and the buy card. */
  trialUrl?: string;
  /** Interactive "Hear it" player (the Station Mixer, tools/station-mixer/): base folder of the generated
   *  <station-mixer> web component; it hangs in the garage wall in place of the A/B rack. */
  stationMixerUrl?: string;
  /** Embedded YouTube tutorial — when set, a video section renders between
   *  "Hear it" and "System requirements" on the product page. */
  tutorialVideo?: { title: string; youtubeId: string; blurb?: string };
  /** True while checkout is intentionally paused for a payment-provider
   *  migration (2026-07-26). Every buy/download CTA (BuyButton,
   *  BuyButtonCrane, CraneDropZone, MobileBuyBar) swaps its
   *  normal action for the TrialGateModal popup instead — "checkout's under
   *  construction, get the trial" + an email gate. Drop this flag once
   *  checkout is back to restore the real buy/download buttons everywhere. */
  trialGateActive?: boolean;
  /** A free trial is open while the product isn't on sale yet (DRIFT beta, from
   *  2026-10-10): the store lists it with the shipping plugins, not "On the bench",
   *  and its card reads "Free 30-day trial" -> its own page's sign-up. */
  trialOpen?: boolean;
  /** The home TV's copy (see `LibraryEntry`); absent = not on the TV. */
  library?: LibraryEntry;
}

const baseSystemReq: SystemReq = {
  os: 'Windows 10/11 64-bit, macOS 12+',
  cpu: '2 GHz dual-core (Intel/AMD)',
  ram: '8 GB minimum, 16 GB recommended',
  formats: 'VST3, AU, AAX',
  // Pro Tools was missing here while the homepage DAW strip (src/data/daws.ts)
  // has always listed it as tested — the AAX build ships and is tested, so the
  // spec row said less than the truth. Kept in the same order as daws.ts.
  daws: 'Cubase 12+, Studio One 6+, Reaper 7+, Ableton Live 11+, FL Studio 21+, Pro Tools 2023+, Logic Pro 11+',
};

// GAS — always free, no checkout. Ships via the same download portal as
// RevLimiter's trial (also linked from the header "Downloads" nav).
const GAS_DOWNLOAD_URL: string | null = 'https://revlimiter-license.revaudio.workers.dev/download';

/** RevAmp's live Paddle price id (pri_...), the one copy: src/data/revamp.ts reads it from the entry below. Null until
 *  launch day. Setting it puts RevAmp on sale everywhere at once (status 'live': the home TV, /support, /buy/revamp,
 *  the cart, an indexed /revamp). Set revamp.ts gateWired first: the build refuses the price without it. */
const REVAMP_PRICE_ID: string | null = null; // launch day (revaudio-a4): 'pri_...' (the live Paddle price, $49)

export const plugins: Plugin[] = [
  {
    slug: 'revlimiter',
    name: 'RevLimiter',
    category: 'limiter',
    tagline: 'A mastering limiter plugin you read like a tachometer',
    oneLiner:
      'The redline is your threshold. The needle is your gain reduction. Mastering loudness with the muscle of a tuned engine.',
    seoTitle: 'RevLimiter – Mastering Limiter Plugin',
    metaDescription:
      'RevLimiter: a mastering limiter plugin for Windows & Mac. True-peak safe loudness, multiband glue, a rev gauge you read at a glance. Free 30-day trial.',
    plainHook: 'Easy to drive. Hard to crash.',
    plainWhat:
      'It goes last on your master bus and makes your track commercial-release loud. Punchy, not squashed.',
    longPitch:
      'Multi-band compression, analog-modelled saturation, and an adaptive limiter, chained the way a top-tier mastering engineer would chain them, under a true-peak ceiling at oversampled rate.',
    status: 'live',
    statusLabel: 'Available now',
    // $49 list price (partner call 2026-08-04). No was-price anchor or promo
    // code today, so discountPct() returns null and no "launch sale" tag renders.
    // The "no sales" posture was dropped 2026-09-24 (Dan): a real regularPriceUsd
    // anchor is allowed again once RevLimiter has actually sold at it.
    introPriceUsd: 49,
    regularPriceUsd: null,
    paddlePriceId: 'pri_01m18vcv5f42cdbv5bzxhm94n1',
    checkoutPaused: false,
    // Gate lifted 2026-08-03: checkout re-opened (Paddle since 2026-08-31) —
    // BUY is a real add-to-cart again and the door's painted trial line
    // carries the trial offer. Re-set to true only if checkout pauses again.
    trialGateActive: false,
    demoUrl: null,
    releaseTarget: 'Q3 2026',
    heroImage: 'revlimiter-hero.png',
    galleryImages: [],
    features: [
      { name: 'Never crosses the ceiling', desc: 'True-peak limiting, oversampled, with a hard-clip safety net.', part: 'ceiling' },
      { name: 'Bass holds. Highs respond.', desc: 'Release adapts per band. No fixed release time to fight.', part: 'bands' },
      { name: 'Glue in one switch', desc: 'Low, Mid and High gain density. No tone coloring.', part: 'mb' },
      { name: 'Drag where the bands split', desc: 'Two split points on a live spectrum. Dashed lines set each band’s threshold.', part: 'crossover' },
      { name: 'Weight before the wall', desc: 'Analog-modelled saturation, soft to hard, right before the limiter.', part: 'saturation' },
      { name: 'Cruise. Sport. NOS.', desc: 'Gentle glue, punchy grip or loud hard-clip muscle. One switch.', part: 'modes' },
      { name: 'Hear it honest', desc: 'Makeup gain follows the threshold. Click it off for a fair A/B.', part: 'again' },
      { name: 'Nothing gets past', desc: 'The clipper sets the absolute peak. Down for headroom, up for raw loudness.', part: 'clipper' },
      { name: 'Trust your eyes', desc: 'True peak, LUFS, LRA and per-band GR, audited against external mastering meters.', part: 'meters' },
      { name: 'See the whole master', desc: 'An always-on spectrum across the bottom deck.', part: 'spectrum' },
      { name: 'Catch what hides between samples', desc: 'Up to 32× oversampling, for dense mixes that fight the ceiling.', part: 'oversampling' },
      { name: 'Read it at a glance', desc: 'Redline = threshold. Needle = gain reduction.', part: 'gauge' },
      { name: 'Out the tailpipe', desc: 'Trim the level after limiting. The squeeze stays.', part: 'output' },
      { name: 'A or B, instantly', desc: 'Two setups, one switch, inside the plugin.', part: 'ab' },
    ],
    audioDemos: [
      { label: 'RevLimiter', beforeUrl: '/audio/revlimiter/revlimiter-before.m4a', afterUrl: '/audio/revlimiter/revlimiter-after.m4a' },
      { label: 'Crash Test', beforeUrl: '/audio/revlimiter/gods-test-before.m4a', afterUrl: '/audio/revlimiter/gods-test-after.m4a' },
      { label: 'High Beams', beforeUrl: '/audio/revlimiter/light-the-way-before.m4a', afterUrl: '/audio/revlimiter/light-the-way-after.m4a' },
    ],
    systemReq: baseSystemReq,
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['mastering'],
      typeWord: 'mastering limiter',
      words: [
        { w: 'Loud',   o: 0.5 },
        { w: 'Warm',   o: 0.72 },
        { w: 'Punchy', o: 1, hot: true },
        { w: 'Glued',  o: 0.72 },
        { w: 'Deep',   o: 0.5 },
      ],
      // Chain spot + redline meaning match the product page (Yoni 2026-10-07:
      // last on the master bus; redline = threshold, as in the plugin's DESIGN.md).
      // the line break: Dan's bench edit 2026-11-24 (the TV's blurb keeps it, white-space: pre-line on laptops)
      blurb:
        'Multiband compression, saturation and an adaptive limiter in one chain, built to sit last on your master bus.\nThe redline is the threshold.',
      alt: 'RevLimiter plugin window: the rev gauge with its redline, the band controls and the meters',
    },
    trialUrl: 'https://revlimiter-license.revaudio.workers.dev/download',
    craneBuy: true,
    boldFeatures: true,
    tagFeatures: true,
    tutorialVideo: {
      title: "Driver's Manual",
      youtubeId: 'FpfADJeny2g',
      blurb: 'Everything under the hood: the full RevLimiter tutorial, from first insert to redline.',
    },
    // Part rects for the v3.1.9 panel shot (2600x1256 source). Measured from
    // the live WebView UI DOM (getBoundingClientRect as % of .plugin, served
    // over http in WebKit), then padded so each box frames its control.
    // Shot + thumbs regenerate from tools/revlimiter-shoot/.
    stage: {
      shot: 'revlimiter-hero.png',
      parts: {
        ceiling: { x: 65.5, y: 16.5, w: 19, h: 29.5, thumb: 'revlimiter-part-ceiling.png' },
        bands: { x: 2.3, y: 12.5, w: 17.5, h: 58, thumb: 'revlimiter-part-bands.png' },
        mb: { x: 22, y: 18, w: 6.6, h: 32.5, thumb: 'revlimiter-part-mb.png' },
        // Alternate shot — the X·OVER control opens its own modal window that
        // isn't on the base panel, so this part swaps the whole stage image.
        crossover: { shot: 'revlimiter-xover.png' },
        // Orphan (no discrete control) — whole drive/HEAT cluster.
        saturation: { x: 1, y: 44.5, w: 39.5, h: 54.5, thumb: 'revlimiter-part-saturation.png' },
        // Cruise / Sport / NOS bat-lever triplet (box all three).
        modes: { x: 60.8, y: 51.5, w: 24, h: 30.3, thumb: 'revlimiter-part-modes.png' },
        // A-GAIN press button (gain comp), left of the mode switches.
        again: { x: 55.1, y: 62.3, w: 6.4, h: 12.7 },
        meters: { x: 83.8, y: 25, w: 14.9, h: 27, thumb: 'revlimiter-part-meters.png' },
        spectrum: { x: 19.6, y: 76.5, w: 70, h: 21.5, thumb: 'revlimiter-part-spectrum.png' },
        // Far-right column knobs (own the CLIPPER + OUTPUT labels).
        clipper: { x: 86, y: 50.5, w: 12.6, h: 23, thumb: 'revlimiter-part-clipper.png' },
        output: { x: 87.9, y: 74, w: 10.5, h: 25 },
        oversampling: { x: 77.2, y: 5.8, w: 6.7, h: 7, thumb: 'revlimiter-part-oversampling.png' },
        gauge: { x: 36, y: 0.5, w: 30, h: 62 },
        ab: { x: 29.5, y: 6, w: 6.4, h: 11.5, thumb: 'revlimiter-part-ab.png' },
      },
    },
  },
  {
    slug: 'radio-roulette',
    name: 'Radio Roulette',
    category: 'multi-fx',
    tagline: 'You’ll never know what’s next',
    oneLiner: 'The station that never plays the same song twice.',
    plainHook: 'Spin the dial. Keep what lands.',
    plainWhat:
      'One dial reshapes your sound through up to ten effects at once, and the same station always plays back the same result.',
    longPitch:
      'A chaos engine with a memory. Every station is one number, and that number sets all ten stages at once: filter, EQ, fuzz, pitch, chorus, delay, reverb, trance gate, stereo width and pan. Double-click TUNE and it scans off to a new one. Whatever it lands on is level-matched and ceiling-safe, so the surprise is always the sound and never the volume. Find a station worth keeping and it stays: saved with your session, stored on a key, recalled exactly.',
    status: 'live',
    statusLabel: 'Available now',
    hideStatusPill: true,
    cardThumbBare: true,
    introPriceUsd: 19,
    regularPriceUsd: null,
    paddlePriceId: 'pri_01m18vmkdae9kqqcrxc02ka753',
    checkoutPaused: false,
    // Gate lifted 2026-08-03 with RevLimiter's — see that entry. Re-set to
    // true only if checkout pauses again.
    trialGateActive: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'radioroulette-hero.png',
    galleryImages: [],
    features: [
      { name: 'One number. Ten effects.', desc: 'Each station, 0 to 1,000,000, sets all ten at once.', part: 'station' },
      { name: 'Tune it. Or let it scan.', desc: 'Drag TUNE to walk the dial. Double-click and it lands somewhere you’d never pick.', part: 'tune' },
      { name: 'See what’s playing', desc: 'Lit names are this station’s effects. Click one to mute it.', part: 'chain' },
      { name: 'Keep your five favourites', desc: 'Double-click a key to store a station, click to recall it.', part: 'keys' },
      { name: 'Dial the damage in', desc: 'MIX blends dry and wet. At zero it’s bit-transparent, so park it on a bus.', part: 'mix' },
      { name: 'Clean fuzz, your call', desc: 'OS cycles the fuzz from 1x to 32x. Higher is cleaner, lower saves CPU.', part: 'os' },
      { name: 'Off means off', desc: 'POWER down passes the dry untouched, on a 10 ms fade. No click.', part: 'power' },
      { name: 'Chaos, at a sane level', desc: 'Every station is level-matched, its wet path soft-capped at -0.3 dBFS. It never lands on silence.', part: 'vu' },
    ],
    audioDemos: [],
    stationMixerUrl: '/station-mixer/',
    systemReq: baseSystemReq,
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['creative'],
      typeWord: 'random multi-effect',
      words: [
        { w: 'Random',  o: 0.5 },
        { w: 'Twisted', o: 0.72 },
        { w: 'Lucky',   o: 1, hot: true },
        { w: 'Weird',   o: 0.72 },
        { w: 'Alive',   o: 0.5 },
      ],
      blurb:
        'Ten effects on one dial, set by a single station number. Tune it, or let it scan and land somewhere you would never have picked yourself.',
      alt: 'Radio Roulette plugin window: the tuning dial, the lit effect names on the glass, five station keys and the VU',
    },
    trialUrl: 'https://revlimiter-license.revaudio.workers.dev/download',
    craneBuy: true,
    boldFeatures: true,
    tagFeatures: true,
    tutorialVideo: {
      title: "Driver's Manual",
      youtubeId: 'qN0hMYFQAik',
      blurb: 'Everything under the hood: the full Radio Roulette tutorial, station by station.',
    },
    /* Part rects measured off the live v1.9.1 WebView UI (served over http,
       WebKit): each control's getBoundingClientRect as a percent of #dash, then
       padded so the walkthrough box frames the control instead of tracing it.
       The dial-name rects are 1.4% tall in the DOM, hence the vertical padding.
       Shot + thumbs regenerate from scratchpad/rr-shoot-true.mjs + rr-assets.py.

       The shot is station 456149 with all ten names lit. Served without a DSP
       behind it the UI lights its lamps from a mulberry32 demo, which is NOT
       what the plugin does for a given station, so the shoot script recomputes
       the real enables (mt19937, ported from deriveSettings) and paints those
       instead. The panel in the shot is a station the plugin genuinely produces. */
    stage: {
      shot: 'radioroulette-hero.png',
      parts: {
        station: { x: 27.0, y: 67.7, w: 11.5, h: 4.4, thumb: 'radioroulette-part-station.png' },
        tune: { x: 76.6, y: 52.6, w: 11.6, h: 24.0, thumb: 'radioroulette-part-tune.png' },
        chain: { x: 26.8, y: 63.3, w: 43.6, h: 4.2, thumb: 'radioroulette-part-chain.png' },
        keys: { x: 35.5, y: 78.7, w: 28.8, h: 14.3, thumb: 'radioroulette-part-keys.png' },
        mix: { x: 11.4, y: 52.0, w: 11.8, h: 24.6, thumb: 'radioroulette-part-mix.png' },
        os: { x: 56.8, y: 67.7, w: 6.8, h: 4.4, thumb: 'radioroulette-part-os.png' },
        power: { x: 25.1, y: 78.0, w: 6.5, h: 15.5, thumb: 'radioroulette-part-power.png' },
        vu: { x: 65.7, y: 79.5, w: 11.6, h: 12.5, thumb: 'radioroulette-part-vu.png' },
      },
    },
  },
  {
    slug: 'gas',
    name: 'GAS',
    category: 'saturation',
    tagline: 'A one-knob saturator you drive like a gas pedal',
    oneLiner:
      'One DRIVE knob, three voices: Tube, Tape, Fuzz. Floor it for character, not just loudness.',
    plainHook: 'Step on it.',
    plainWhat:
      'A free saturator: one DRIVE knob adds grit and warmth, and Tube, Tape or Fuzz picks the flavor.',
    longPitch:
      'One knob does the work of five. GAS stages drive gain, tone shaping, and calibrated loudness compensation together, so turning DRIVE changes character, never just volume. Three voices: Tube for even-harmonic warmth, Tape for symmetric saturation with programme-dependent squash, Fuzz for a dying-battery snarl that cleans up under sustain. A check-engine lamp lights up when you’re really flooring it.',
    status: 'live',
    statusLabel: 'Available now',
    hideStatusPill: true,
    cardThumbAspect: '800/1190',
    cardThumbMaxWidthPct: 40,
    introPriceUsd: null,
    regularPriceUsd: null,
    checkoutPaused: false,
    isFree: true,
    downloadUrl: GAS_DOWNLOAD_URL,
    // Checkout paused site-wide during the payment-provider migration
    // (2026-07-26) — every download CTA opens TrialGateModal instead. Drop
    // this once checkout's back.
    trialGateActive: true,
    demoUrl: null,
    releaseTarget: 'Available now',
    heroImage: 'gas-hero.png',
    galleryImages: [],
    tutorialVideo: {
      title: "Driver's Manual",
      youtubeId: 'b4RpGt4-k44',
      blurb: 'Everything under the hood: the full GAS tutorial, one knob, three voices.',
    },
    // ORDER IS EDITORIAL: /gas (src/pages/gas.astro) prints the first three
    // names as its only feature copy, so the three that sell GAS lead the list.
    // No `stage` / `part` slugs — GAS left the shared product layout on
    // 2026-07-30 and its one-screen page has no part-highlighter to feed. The
    // measured rects are in git if that page ever wants them (1724a27, daf25ba).
    features: [
      { name: 'One-knob DRIVE macro', desc: 'A single control stages drive gain, pre/post EQ, dynamics, and calibrated loudness compensation together, so turning the knob changes character, never volume.' },
      { name: 'Three voices: Tube, Tape, Fuzz', desc: 'Tube: even-harmonic asymmetric warmth. Tape: symmetric saturation with programme-dependent squash. Fuzz: biased arctan/hard-clip blend with battery-sag sputter.' },
      { name: 'Up to 8× oversampling', desc: 'Antiderivative anti-aliasing on every shaper, oversampled 8× on HQ and 4× on Eco, for drive that stays clean instead of aliasing.' },
      { name: 'Calibrated loudness compensation', desc: 'A static calibrated gain match, not a live auto-gain loop. The 0 to 10 arc reads character, not level: deterministic, null-test friendly, no pumping, no cheating the sweep.' },
      { name: 'Check-engine heat lamp', desc: 'Lights up when you’re really flooring it, reading real DSP heat, not just knob position.' },
      { name: 'Parallel MIX blend', desc: 'The mini knob blends the driven signal against a latency-matched dry path, so you can park GAS on a bus and dial the grit in behind the clean. Double-click for fully wet.' },
    ],
    audioDemos: [],
    systemReq: baseSystemReq,
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['saturation'],
      typeWord: 'one-knob saturator',
      words: [
        { w: 'Gritty', o: 0.5 },
        { w: 'Warm',   o: 0.72 },
        { w: 'Driven', o: 1, hot: true },
        { w: 'Thick',  o: 0.72 },
        { w: 'Raw',    o: 0.5 },
      ],
      blurb:
        'One DRIVE knob, three voices: Tube, Tape, Fuzz. Turn it and the character changes, never the volume. Free, and it stays free.',
      alt: 'GAS plugin window: one DRIVE knob with the Tube, Tape and Fuzz selector and the heat lamp',
    },
  },
  {
    // GAS 2 = a new, separate plugin, not GAS 2.0 (GAS2 repo docs/BRIEF.md). Its page is Dan's station scene
    // (tools/_gas2-scene: page-b on a laptop, the postcards on a phone), served at /gas2 by tools/gas2page, so it
    // has its own route like /gas. Free like GAS; the worker's DL_PLUGINS id is 'gas2' (= dlGateId).
    // Copy checked against the brief: a master-bus color plugin, one GAS dial, three fuel grades, no limiter.
    slug: 'gas2',
    name: 'GAS 2',
    category: 'saturation',
    tagline: 'Premium fuel for your mix',
    oneLiner: 'A master-bus color plugin. One GAS dial, three grades of fuel: Regular, Premium, Race.',
    plainWhat:
      'A free master-bus plugin: one GAS dial makes a mix thicker, smoother and more glued, and the level stays matched.',
    longPitch:
      'GAS 2 goes first on the master bus. One big GAS dial adds weight, glue and saturation, voiced by the fuel grade you pick: Regular, Premium or Race. A hidden fuel filter turns down harsh resonances only while they ring, and the output is level-matched, so every move is judged on color, not volume.',
    status: 'live',
    statusLabel: 'Available now',
    hideStatusPill: true,
    cardThumbAspect: '880/1600',
    cardThumbMaxWidthPct: 40,
    introPriceUsd: null,
    regularPriceUsd: null,
    checkoutPaused: false,
    isFree: true,
    downloadUrl: GAS_DOWNLOAD_URL,
    // Same as GAS: the email gate IS the free download's delivery.
    trialGateActive: true,
    demoUrl: null,
    releaseTarget: 'Available now',
    heroImage: 'gas2-hero.jpg',
    galleryImages: [],
    features: [
      { name: 'One GAS dial', desc: 'Thicker, smoother, glued: tone shape, 3-band glue, saturation and excitation move together on one dial.' },
      { name: 'Three grades of fuel', desc: 'Regular, Premium and Race voice the color, from a light polish to a hot master.' },
      { name: 'Hidden fuel filter', desc: 'Narrow resonances are turned down only while they ring, before the color, so the saturation never multiplies harshness.' },
      { name: 'Auto-level + LUFS', desc: 'The output is level-matched and a short-term LUFS readout sits on the pump.' },
    ],
    audioDemos: [],
    systemReq: baseSystemReq,
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['mastering', 'saturation'],
      typeWord: 'master-bus color',
      words: [
        { w: 'Thick',  o: 0.5 },
        { w: 'Smooth', o: 0.72 },
        { w: 'Glued',  o: 1, hot: true },
        { w: 'Warm',   o: 0.72 },
        { w: 'Rich',   o: 0.5 },
      ],
      blurb:
        'Thicker, smoother, glued master. One GAS dial, three grades of fuel, and the level stays matched. Free, and it stays free.',
      alt: 'GAS 2 plugin window: a vintage gas pump with the AMOUNT gauge, the LUFS counter, the Regular, Premium and Race keys and the IN and OUT dials',
    },
  },
  {
    slug: 'drift',
    name: 'Drift',
    category: 'panner',
    // Copy re-checked against Drift v4.28.0 + Dan's D2/H1 decision (2026-09-30): the wheel,
    // TRACKS and Auto Drift pan the WHOLE sound; LOW/HIGH CUT only set the band where echo,
    // reverb, tremolo and pitch play. Never "multiband" / "each band independently" /
    // "frequency-band panner" (Autopilot has had no UI since v3). Must match /drift.
    tagline: 'A panner you steer like a drift car',
    oneLiner:
      'Steer your whole sound across the stereo field.',
    plainHook: 'Controlled slides. No spinouts.',
    plainWhat:
      'It pans your whole sound across the stereo image: by hand with the wheel, or around a shape in time with your song. Echo, reverb, tremolo and pitch play on a band you choose.',
    longPitch:
      'A panner built for movement. Steer your whole sound across the stereo image by hand with the wheel, or hand it to a track shape locked to your tempo. Turn on Auto Drift and the car speeds up when the music hits harder. Set LOW CUT and HIGH CUT around one slice and echo, reverb, tremolo and pitch play only there. Saturation and autotune on board too. Controlled slides. No spinouts.',
    status: 'in-development',
    statusLabel: 'In development',
    // Yoni 2026-10-10: the trial is live, so the store shows DRIFT with the live plugins
    trialOpen: true,
    introPriceUsd: null,
    regularPriceUsd: 49, // = drift.ts listPriceUsd (the cart's price; Paddle charges its own $49.00)
    // The cart's Paddle item (Gil 2026-11-25: buyable before release); the licence worker maps it to DRIFT's keys.
    paddlePriceId: 'pri_01m4362j96wvbqtwf2v45k2pt9',
    checkoutPaused: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'drift-hero.png',
    galleryImages: [],
    features: [
      { name: 'Your whole sound, steered', desc: 'Grab the wheel and the whole signal slides across the stereo field.' },
      { name: 'Tracks and Auto Drift', desc: 'A track shape drives the pan, free or locked to your tempo. Auto Drift speeds the car up when the music hits harder.' },
      { name: 'Effects on a band', desc: 'Echo, reverb, tremolo and pitch play on a slice you set with LOW CUT and HIGH CUT. Saturation and autotune on board too.' },
    ],
    audioDemos: [],
    // DRIFT-true: macOS floor is 10.13 universal (CMakeLists.txt:5-6); AAX ships in the beta (Dan 2026-10-01).
    systemReq: { ...baseSystemReq, os: 'Windows 64-bit, macOS 10.13+', formats: 'VST3 + AU + AAX on Mac, VST3 + AAX on Windows' },
    reviewsCount: 0,
    reviewsAvg: 0,
    // Vocals: DRIFT's place is the last stop of a vocal chain (Dan 2026-10-07). Words = what a panner does.
    // The window is rendered from Drift main 6144b8c (preset Init, no race loaded: no F1 names, Decision 19).
    library: {
      cats: ['vocals', 'modulation', 'creative'],
      typeWord: 'stereo panner',
      words: [
        { w: 'Moving',  o: 0.5 },
        { w: 'Steered', o: 0.72 },
        { w: 'Sliding', o: 1, hot: true },
        { w: 'Wide',    o: 0.72 },
        { w: 'Alive',   o: 0.5 },
      ],
      blurb: 'A panner you steer like a drift car. Steer by hand with the wheel, or hand it to a track shape locked to your tempo.',
      alt: 'DRIFT plugin window: the steering wheel over the gauges, BAND SELECT and STEREO IMAGER on the left, the effects and the TRACKS screen on the right',
      name: 'DRIFT',
    },
  },
  {
    // RevFX = DRIFT's FX rack sold on its own (RevFX repo HANDOFF.md, 1.2.0). Its own route (/revfx, src/pages/revfx.astro,
    // state in src/data/revfx.ts), like /drift. trialOpen = the store shows it with the shipping plugins and the card says
    // "Try it free"; no price / paddlePriceId until checkout exists (revfx.ts). Copy checked against RevFX
    // PluginProcessor.cpp: five effects, any order (ORD_* + ORD_GLUE), RANDOMIZE, SNAPSHOT A-D (SCENE is automatable).
    slug: 'revfx',
    name: 'RevFX',
    category: 'multi-fx',
    tagline: 'Five effects. Your order.',
    oneLiner: 'Pitch, echo, reverb, halo and glue comp in one rack.',
    plainHook: 'Stack it. Shuffle it. Roll it.',
    plainWhat:
      'Five effects in one rack: pitch, echo, reverb, halo and a bus glue compressor. Drag them into any order, or let the dice roll a whole scene.',
    longPitch:
      'DRIFT\'s effects rack on its own. Pitch, echo, reverb, halo and a console-style glue compressor, in any order you drag them. RANDOMIZE rolls one of 21 named scenes; four snapshots save the rack, and FX Scene is automatable so your DAW can switch them.',
    status: 'in-development',
    statusLabel: 'Free trial',
    trialOpen: true,
    introPriceUsd: null,
    regularPriceUsd: 19, // = revfx.ts priceUsd (the cart's price; Paddle charges its own $19.00)
    // The cart's Paddle item: keep this id equal to revfx.ts paddlePriceId.
    paddlePriceId: 'pri_01m5a2rfk2kcb3tpm2j87kfgh9',
    checkoutPaused: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'revfx-hero.png',
    galleryImages: [],
    features: [
      { name: 'Five effects, any order', desc: 'Pitch, echo, reverb, halo and glue comp. Drag a strip and the sound runs through it in that place.' },
      { name: 'Roll the dice', desc: 'RANDOMIZE picks one of 21 named scenes and sets the amounts. One undo step back.' },
      { name: 'Four snapshots', desc: 'Hold to save, click to recall. FX Scene is automatable, so your DAW can switch them.' },
    ],
    audioDemos: [],
    // RevFX 1.3.9: Mac universal, macOS 10.13 floor (CMakeLists.txt), PACE-signed AAX in the pkg; no Windows build yet.
    systemReq: { ...baseSystemReq, os: 'macOS 10.13+ (Apple silicon + Intel)', formats: 'VST3 + AU + AAX on Mac' },
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['vocals', 'creative', 'reverb', 'modulation'],
      typeWord: 'multi-effect rack',
      words: [
        { w: 'Wide',     o: 0.5 },
        { w: 'Spacious', o: 0.72 },
        { w: 'Stacked',  o: 1, hot: true },
        { w: 'Shimmery', o: 0.72 },
        { w: 'Glued',    o: 0.5 },
      ],
      blurb:
        'Pitch, echo, reverb, halo and glue comp in one rack. Drag them into any order, or roll the dice for a whole scene.',
      alt: 'RevFX plugin window: the Pitch, Echo, Reverb, Halo and Glue Comp strips side by side under the snapshots, the dice log and RANDOMIZE',
    },
  },
  {
    // WIDE BEAM: on sale 2026-11-23 (Gil). Keep paddlePriceId and introPriceUsd equal to src/data/widebeam.ts
    // (paddlePriceId, priceUsd). 'live' puts it on /support, /buy/widebeam and the cart; `library` puts it on the
    // home TV. The /widebeam page is its own route ([slug].astro OWN_ROUTE).
    slug: 'widebeam',
    name: 'WIDE BEAM',
    category: 'stereo',
    tagline: 'Stereo width control',
    oneLiner: 'Open the stereo image. Keep the bass on the centre line.',
    plainHook: 'Wider, not weaker.',
    plainWhat:
      'A stereo widener fronted by a pair of classic headlights: open the image, keep the low end in mono, check it with the correlation needle.',
    longPitch:
      'WIDTH opens the side, LOW FOCUS keeps the bass on the centre line, HIGH BEAM adds a decorrelated shine on top and TILT leans it bright or dark. The correlation needle and MONO check keep it safe for every speaker.',
    status: 'live',
    statusLabel: 'Available now',
    trialOpen: true,
    introPriceUsd: 9, // = widebeam.ts priceUsd (the cart's price; Paddle charges its own $9.00)
    regularPriceUsd: null,
    paddlePriceId: 'pri_01m7vhcdt6t1dtpbyn9g1mx00m',
    checkoutPaused: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'widebeam-hero.png',
    galleryImages: [],
    features: [
      { name: 'WIDTH + LOW FOCUS', desc: 'Open the side, keep everything under the LOW FOCUS split in mono.' },
      { name: 'HIGH BEAM', desc: 'A decorrelated shine on the side, as far as REACH sends it.' },
      { name: 'Correlation needle', desc: 'Watch mono safety live; MONO and SIDE check it by ear.' },
    ],
    audioDemos: [],
    // = widebeam.ts formatsLine(): macOS 11+ universal, Windows x64 VST3 (WebView2); AAX on Mac only
    systemReq: { ...baseSystemReq, os: 'Windows 10/11 64-bit, macOS 11+', formats: 'VST3 + AU + AAX on Mac, VST3 on Windows' },
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['modulation'],
      typeWord: 'stereo widener',
      words: [
        { w: 'Open',     o: 0.5 },
        { w: 'Mono-safe', o: 0.72 },
        { w: 'Wider',    o: 1, hot: true },
        { w: 'Centred',  o: 0.72 },
        { w: 'Clean',    o: 0.5 },
      ],
      blurb:
        'One big WIDTH knob opens the stereo image, and a steep split keeps the bass in mono. HIGH BEAM throws a mono source wide.',
      alt: "WIDE BEAM plugin window: the big WIDTH knob, LOW FOCUS, MIX, TILT, the HIGH BEAM switch and the correlation needle",
    },
  },
  {
    // OBDTUNE: on sale with the 0.9.5 Mac build (2026-11-24, Gil; Windows follows from Yoni). Keep paddlePriceId and
    // introPriceUsd equal to src/data/obdtune.ts (paddlePriceId, priceUsd). 'live' puts it on /support, /buy/obdtune and
    // the cart; `library` puts it on the home TV. The /obdtune page is its own route ([slug].astro OWN_ROUTE).
    slug: 'obdtune',
    name: 'OBDTUNE',
    category: 'vocal',
    tagline: 'Plug in. Read the note. Tune it.',
    oneLiner: 'Vocal pitch correction built like a shop scan tool.',
    plainHook: 'As hard or as human as you set it.',
    plainWhat:
      'It reads every note you sing, finds the key with DETECT and puts each note where it belongs, then stacks harmonies and finishes the vocal with EQ, compression, echo and reverb.',
    longPitch:
      'DETECT sets KEY and SCALE from a few sung bars. SPEED runs from a hard 1 ms snap to a 200 ms glide, HUMANIZE and FLEX keep the life in it, two harmony voices follow the scale, and the FX page adds EQ, SQUEEZE, ECHO and REVERB.',
    status: 'live',
    statusLabel: 'Available now',
    trialOpen: true,
    introPriceUsd: 15, // = obdtune.ts priceUsd (the cart's price; Paddle charges its own $15.00)
    regularPriceUsd: null,
    paddlePriceId: 'pri_01m7vhe769c8s1rsqs3c0f0xvm',
    checkoutPaused: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'obdtune-hero.png',
    galleryImages: [],
    features: [
      { name: 'DETECT', desc: 'Sing a few bars and it sets KEY and SCALE by itself. UNDO? puts it back.' },
      { name: 'SPEED, HUMANIZE, FLEX', desc: 'From a hard snap to no trace, with held notes and small drift left alone.' },
      { name: 'Harmony + FX', desc: 'Two scale-aware harmony voices, then EQ, SQUEEZE, ECHO and REVERB.' },
    ],
    audioDemos: [],
    // = obdtune.ts formats: the Mac pkg (universal, macOS 10.13+) has no ARA yet; Windows ships OBDTUNE ARA beside it
    systemReq: { ...baseSystemReq, os: 'Windows 10/11 64-bit, macOS 10.13+', formats: 'VST3 + AU + AAX on Mac, VST3 + AAX + ARA on Windows' },
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['vocals', 'creative'],
      typeWord: 'pitch correction',
      words: [
        { w: 'Detect', o: 0.5 },
        { w: 'Snap',   o: 0.72 },
        { w: 'In tune', o: 1, hot: true },
        { w: 'Human',  o: 0.72 },
        { w: 'Stacked', o: 0.5 },
      ],
      blurb:
        'Plug in the DETECT connector and it finds the key, then pulls every note in, from a hard snap to no trace. Two harmony voices and an FX page finish the vocal.',
      alt: 'OBDTUNE plugin: a red handheld scan tool with an LCD of six tiles (TUNE, NOTES, FX, HARMONY, LIVE DATA, CUSTOM), a D-pad, BACK and POWER keys, and the DETECT plug on its cable',
    },
  },
  {
    // RevAmp (branch feat/revamp-page, 2026-12-22): ready for launch day, off the site until REVAMP_PRICE_ID is set
    // (above): then 'live' with an open trial = the home TV (`library`), /support, /buy/revamp and the cart. Before it
    // RevAmp is nowhere but its own page. The /revamp page is its own route ([slug].astro OWN_ROUTE); its state and
    // words are src/data/revamp.ts. Copy checked against RevAmp 1.0.0 (Source/ui/public/index.html help texts,
    // Presets.h, packaging/): never a real amp, speaker or pedal name.
    slug: 'revamp',
    name: 'RevAmp',
    category: 'guitar',
    tagline: 'A tube guitar amp with a pedal garage',
    oneLiner: 'A road-worn tube combo, sixteen pedals and two cabinets in one plugin.',
    plainHook: "The amp that's been everywhere.",
    plainWhat:
      'A guitar amp plugin: drive, a three-band tone stack, spring reverb and tremolo, sixteen pedals in any order, and an open 1x10 or a closed 4x12 with a mic you drag.',
    longPitch:
      'A worn tube combo drawn as the real thing. Sixteen pedals on the board in any order, some after the amp on the POST lane; two cabinets and a mic you drag across the speaker; 70 level-matched presets on an odometer; and SET LEVEL, which sets your input from ten seconds of playing.',
    status: REVAMP_PRICE_ID ? 'live' : 'in-development',
    statusLabel: REVAMP_PRICE_ID ? 'Available now' : 'Coming soon',
    trialOpen: !!REVAMP_PRICE_ID,
    introPriceUsd: 49, // = the Paddle price ($49.00 USD, launch plan 2026-12-03); revamp.ts reads it from here
    regularPriceUsd: null,
    paddlePriceId: REVAMP_PRICE_ID,
    checkoutPaused: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'revamp-hero.jpg',
    galleryImages: [],
    features: [
      { name: 'Sixteen pedals', desc: 'The order on the board is the signal path; modulation, delay and reverb can go after the amp.' },
      { name: 'Two cabinets, one mic', desc: 'An open 1x10 or a closed 4x12. Drag the mic: brighter in the centre, warmer at the edge.' },
      { name: 'SET LEVEL', desc: 'Play for ten seconds and your guitar hits every preset at the level it was made for.' },
    ],
    audioDemos: [],
    // = revamp.ts fine.formats: RevAmp.iss ships the VST3 (no AAX until the PACE WrapConfig exists) and refuses a CPU
    // without AVX2; the Mac pkg = VST3 + AU, universal. No macOS version: the Safari 15 floor is open (README-MAC Risks).
    systemReq: { ...baseSystemReq, os: 'Windows 10/11 64-bit, macOS', cpu: 'Windows: a CPU with AVX2', formats: 'VST3 + AU on Mac, VST3 on Windows', daws: 'Any VST3 or AU host' },
    reviewsCount: 0,
    reviewsAvg: 0,
    library: {
      cats: ['guitar'],
      typeWord: 'guitar amp',
      words: [
        { w: 'Clean',  o: 0.5 },
        { w: 'Gritty', o: 0.72 },
        { w: 'Loud',   o: 1, hot: true },
        { w: 'Heavy',  o: 0.72 },
        { w: 'Spacey', o: 0.5 },
      ],
      blurb:
        'A worn tube combo with a sixteen-pedal garage and two cabinets. SET LEVEL listens to ten seconds of your playing and sets the input for every preset.',
      alt: 'RevAmp plugin: a worn black tube combo with ten knobs, a meter bridge with SET LEVEL and a preset odometer on top, the PEDAL GARAGE plate and a red pilot jewel',
    },
  },
  {
    slug: 'the-ac',
    name: 'The AC',
    category: 'saturation',
    tagline: 'An air-band exciter that brings the breeze',
    oneLiner:
      'Add clean air and shine to your top end.',
    plainHook: 'Cold for air. Hot for warmth.',
    plainWhat:
      'It opens the top of your mix with sparkle instead of harshness, all from one temperature dial.',
    longPitch:
      'An air-band specialist. The AC adds breeze and shine to the top of your mix with a harmonic exciter, tube saturation, and intelligent resonance taming, all set by a single car-AC temperature dial. Cold leans bright and airy, hot leans warm and saturated, the middle blends both.',
    status: 'in-development',
    statusLabel: 'In development',
    introPriceUsd: null,
    regularPriceUsd: null,
    checkoutPaused: false,
    demoUrl: null,
    releaseTarget: '2026',
    heroImage: 'coming-soon-plate.png',
    galleryImages: [],
    features: [
      { name: 'Air-band excitement', desc: 'Harmonic exciter focused on the top octaves. Openness and shine without harshness.' },
      { name: 'Tube saturation', desc: 'Warm valve-style saturation on the air band for density and sheen.' },
      { name: 'Smart resonance taming', desc: 'Dynamic EQ / resonance suppression keeps the boosted top smooth.' },
      { name: 'Temperature dial', desc: 'One car-AC temperature control blends exciter (cold) to tube (hot); mid is both.' },
    ],
    audioDemos: [],
    systemReq: baseSystemReq,
    reviewsCount: 0,
    reviewsAvg: 0,
  },
];

export const bySlug = (slug: string) => plugins.find((p) => p.slug === slug);

/** License-worker plugin id for the download gate — the worker's DL_PLUGINS
 *  key. Site slugs are kebab-case, worker ids are flat ('radio-roulette' →
 *  'radioroulette'); the flatten covers all current and conventional names. */
export const dlGateId = (p: Plugin) => p.slug.replace(/-/g, '');

export const isBuyable = (p: Plugin) => p.status === 'live' && !!p.paddlePriceId;

/** Value (USD) the Google Ads "Sign-up" conversion reports for one trial start:
 *  price × the assumed trial-to-sale rate, so a RevLimiter trial ($49 → $6)
 *  weighs more than a Radio Roulette one ($19 → $2). An assumption until the
 *  first trial cohorts are measured (Ads master plan, Oct 2026); free plugins → 0. */
const TRIAL_TO_SALE_RATE = 0.12;
export const trialConversionValueUsd = (p: Plugin) =>
  Math.round((p.introPriceUsd ?? 0) * TRIAL_TO_SALE_RATE);

export const fmtPrice = (usd: number | null) => (usd == null ? '—' : `$${usd}`);

export const discountPct = (p: Plugin): number | null => {
  if (p.regularPriceUsd == null || p.introPriceUsd == null) return null;
  if (p.regularPriceUsd <= p.introPriceUsd) return null;
  return Math.round(((p.regularPriceUsd - p.introPriceUsd) / p.regularPriceUsd) * 100);
};
