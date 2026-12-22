/**
 * /revamp: the one place the RevAmp page reads its state and its words from (the widebeam.ts / obdtune.ts pattern).
 * RevAmp = revaudioplugins/RevAmp: a road-worn tube combo + a 16-pedal garage. Windows 1.0.0 is built (RevAmp main
 * f8c3e6b, pre-release v1.0.0-beta: dist/RevAmp_Windows.exe = VST3); the launch waits for the Mac 1.0.0 pkg (VST3 + AU,
 * no AAX until RevAmp's PACE WrapConfig exists), Yoni 2026-12-22: "Hold for Mac". Its licence worker revamp-license is
 * deployed; the hub entries (DL_PLUGINS.revamp, PADDLE_PRICE_MAP, LICENSE_TARGETS) are not, nor the Paddle price.
 *
 * Every pedal word here (name, type, description, knob labels, modes) is the plugin's own (Source/ui/public/index.html
 * PEDALS, read 2026-12-10 on main ba7b355; unchanged on 1.0.0); the presets come from Source/Presets.h via
 * tools/revamp/sync.py (src/data/revamp-presets.json), which rewords the few descriptions that name real gear. Never name
 * the amp, speaker or pedals the plugin is modelled on: the launch plan (R7) keeps those words off every customer surface.
 *
 * LAUNCH DAY (revaudio-a4), two flips, in this order:
 *  1. gateWired: true below, once the hub worker's DL_PLUGINS.revamp is deployed and R2 holds revamp-win + revamp-mac
 *     (the trial keys then post {email, plugin: 'revamp'} to /download/register, and /downloads lists RevAmp).
 *  2. REVAMP_PRICE_ID in src/data/plugins.ts = the live Paddle price (after the hub's PADDLE_PRICE_MAP has it). That
 *     one value puts RevAmp on sale everywhere: the Buy keys here, the cart, the home TV, /support, /buy/revamp, and
 *     indexes this page. The price and the price id are read from plugins.ts, never copied here.
 * assertRevampConfig() (this page's frontmatter) refuses a build with the price set and the gate not wired: the home
 * TV's trial key would post an id the worker doesn't know, and the worker treats an unknown id as RevLimiter.
 */
import { site } from './site';
import { bySlug } from './plugins';

const entry = bySlug('revamp');

export const revamp = {
  slug: 'revamp',
  name: 'RevAmp',
  /** plugins.ts introPriceUsd: launch plan 2026-12-03, Yoni's $49, one-time */
  priceUsd: (entry?.introPriceUsd ?? null) as number | null,
  /** plugins.ts REVAMP_PRICE_ID (null until launch day) */
  paddlePriceId: (entry?.paddlePriceId ?? null) as string | null,
  /** the licence worker has DL_PLUGINS.revamp + the R2 builds: the trial keys post to /download/register */
  gateWired: false, // launch day (revaudio-a4): true once the hub's DL_PLUGINS.revamp is live (step 1 above)
  gateId: 'revamp', // = dlGateId() of the plugins.ts entry, the licence worker's product id
  trialDays: 30, // the plugin's LicenseManager: 30 days, full version, then it plays dry
  presetCount: 70, // Presets.h on main ba7b355 (66 + the four v0.56.0 METAL chug presets); sync.py prints it
};

/** Buy + Add to cart only when Paddle sells it (the cart drops any slug without a plugins.ts paddlePriceId) */
export const buyable = () => revamp.priceUsd != null && !!revamp.paddlePriceId;
/** Without it the trial gate says the download goes live shortly and sends nothing (TrialGateModal) */
export const registerUrl = () => (revamp.gateWired ? site.downloadGate.workerUrl + '/download/register' : null);

export function assertRevampConfig() {
  if (!entry) throw new Error('revamp.ts: no revamp entry in src/data/plugins.ts (the cart sells only plugins.ts slugs)');
  if (revamp.paddlePriceId && !revamp.gateWired)
    throw new Error("revamp.ts: REVAMP_PRICE_ID is set but gateWired is false: the home TV's trial key would post 'revamp' to a worker that doesn't know it (it falls back to RevLimiter). Wire the hub's DL_PLUGINS.revamp first, then set gateWired.");
}

/** The hero's two keys (and the pass's): the trial = the site's TrialGateModal, Buy = the cart. */
export function keys() {
  const price = revamp.priceUsd != null ? `$${revamp.priceUsd}` : null;
  return {
    trial: { label: 'Start your free trial', sub: `${revamp.trialDays} days · full version · no card` },
    buy: buyable()
      ? { live: true, label: `Buy now · ${price}`, sub: 'one-time · yours to keep' }
      : { live: false, label: 'Buy now', sub: price ? `${price} · on sale at launch` : 'Price at launch' },
  };
}

/** The fine print under the keys: the plugin's own licence (its INFO letter: "Trial · N days left", "Trial over ·
 *  playing dry", "key in use on 2 computers") and what packaging ships (RevAmp.iss: VST3 on Windows, refuses a CPU
 *  without AVX2, Yoni 2026-12-03: "kept + stated"; README-MAC: VST3 + AU, universal). No macOS version yet: 10.13 in
 *  CMake, but the Safari 15 floor (README-MAC Risks) is open with Dan. */
export const fine = {
  terms: `After ${revamp.trialDays} days RevAmp lets your guitar through dry until you activate a key. One key, two computers.`,
  formats: 'Windows VST3 (AVX2 CPU) · Mac VST3 + AU',
};

export const hero = {
  title: ["The amp that's", 'been everywhere.'],
  sub: 'RevAmp is a road-worn tube combo with a sixteen-pedal garage underneath. Switch it on and play it right here.',
  power: 'Switch it on',
};

/** The browser rig's honest line: the page's sound is a Web Audio sketch, never the plugin's engine. */
export const sketchNote =
  "What you hear on this page is a quick sketch in your browser's own audio engine, using RevAmp's controls, pedals and presets. The plugin itself is a full tube-amp model. It sounds a lot better.";

export interface PedalDef {
  id: number; // Presets.h pedal id
  name: string;
  type: string;
  desc: string;
  on: string;
  ink?: 'dark';
  knobs: [param: string, label: string, def: number][];
  modes?: { param: string; list: string[] };
  /** the plugin's POST lane is allowed (after the amp): its POST_OK set */
  post?: boolean;
  sliders?: [param: string, label: string][];
}

/** The garage, word for word from the plugin (defaults from PluginProcessor.cpp createLayout, on the 0..10 dial). */
export const PEDALS: PedalDef[] = [
  { id: 0, name: 'GREENLINE', type: 'OVERDRIVE', on: 'od_on', desc: 'Warm, mid-pushed drive that cleans up when you play softer.',
    knobs: [['od_drive', 'DRIVE', 3], ['od_tone', 'TONE', 5], ['od_level', 'LEVEL', 5]] },
  { id: 1, name: 'BLUESHIFT', type: 'CHORUS', on: 'ch_on', post: true, desc: 'Thickens and widens the tone with a gentle shimmer.',
    knobs: [['ch_rate', 'RATE', 3], ['ch_depth', 'DEPTH', 5], ['ch_mix', 'MIX', 5]] },
  { id: 2, name: 'TAILLIGHT', type: 'ANALOG DELAY', on: 'dl_on', ink: 'dark', post: true, desc: 'Analog echoes that fade darker with every repeat. Syncs to tempo.',
    knobs: [['dl_time', 'TIME', 4], ['dl_fb', 'REPEATS', 3], ['dl_tone', 'TONE', 5], ['dl_mix', 'MIX', 3]] },
  { id: 3, name: 'CAMSHAFT', type: 'PHASER', on: 'ph_on', post: true, desc: 'Swooshing, swirling sweep. Push RESO for a vocal whoosh.',
    knobs: [['ph_rate', 'RATE', 3], ['ph_depth', 'DEPTH', 10], ['ph_reso', 'RESO', 4]] },
  { id: 4, name: 'REDLINE', type: 'DISTORTION', on: 'mt_on', desc: 'High-gain metal distortion with scooped mids.',
    knobs: [['mt_gain', 'GAIN', 5], ['mt_scoop', 'SCOOP', 5], ['mt_level', 'LEVEL', 5]] },
  { id: 5, name: 'NITRO', type: 'BOOSTER', on: 'bo_on', ink: 'dark', desc: 'Clean volume boost that slams the amp harder. Bright switch.',
    knobs: [['bo_boost', 'BOOST', 4], ['bo_bright', 'BRIGHT', 0]] },
  { id: 6, name: 'TUNNEL', type: 'REVERB', on: 'rv_on', post: true, desc: 'Space and ambience: plate, hall, room or shimmer.',
    knobs: [['rv_decay', 'DECAY', 4], ['rv_mix', 'MIX', 3], ['rv_tone', 'TONE', 5]], modes: { param: 'rv_mode', list: ['PLATE', 'HALL', 'ROOM', 'SHIM'] } },
  { id: 7, name: 'CRUISE', type: 'SUSTAIN COMP', on: 'cp_on', desc: 'Evens out your picking and adds long sustain.',
    knobs: [['cp_sustain', 'SUSTAIN', 5], ['cp_level', 'LEVEL', 5]] },
  { id: 8, name: 'BACKFIRE', type: 'FUZZ', on: 'fz_on', desc: 'Vintage germanium fuzz, thick to sputtering. Put it first on the board.',
    knobs: [['fz_fuzz', 'FUZZ', 6], ['fz_bias', 'BIAS', 5], ['fz_level', 'LEVEL', 5]] },
  { id: 9, name: 'GEARBOX', type: 'OCTAVER', on: 'oc_on', ink: 'dark', desc: 'Adds an octave below and above. Plays single notes best: chords glitch on purpose.',
    knobs: [['oc_down', 'DOWN', 5], ['oc_up', 'UP', 0], ['oc_dry', 'DRY', 7]] },
  { id: 10, name: 'THROTTLE', type: 'AUTO FILTER', on: 'af_on', ink: 'dark', desc: 'Wah that follows your picking: dig in harder for more quack.',
    knobs: [['af_sens', 'SENS', 5], ['af_reso', 'RESO', 6], ['af_range', 'RANGE', 6]], modes: { param: 'af_mode', list: ['LP', 'BP', 'HP'] } },
  { id: 11, name: 'MIRAGE', type: 'PSYCHEDELIC', on: 'ps_on', ink: 'dark', post: true, desc: 'HAZE wobbles the pitch, SWIRL is ring-mod shimmer, MELT plays reverse swells.',
    knobs: [['ps_trip', 'TRIP', 5], ['ps_drift', 'DRIFT', 4], ['ps_mix', 'MIX', 5]], modes: { param: 'ps_mode', list: ['HAZE', 'SWIRL', 'MELT'] } },
  { id: 12, name: 'WIPERS', type: 'TREMOLO', on: 'tr_on', ink: 'dark', post: true, desc: 'Rhythmic volume pulsing, smooth to choppy. Syncs to tempo.',
    knobs: [['tr_rate', 'RATE', 4], ['tr_depth', 'DEPTH', 6]], modes: { param: 'tr_mode', list: ['SINE', 'TRI', 'SQUARE'] } },
  { id: 13, name: 'HEAT HAZE', type: 'OPTO VIBE', on: 'vb_on', ink: 'dark', post: true, desc: 'Throbbing, liquid 60s vibe swirl.',
    knobs: [['vb_speed', 'SPEED', 3], ['vb_intensity', 'INTENSITY', 6]], modes: { param: 'vb_mode', list: ['CHORUS', 'VIBRATO'] } },
  { id: 14, name: 'RIMS', type: 'ROTARY', on: 'ro_on', post: true, desc: 'Spinning-speaker cabinet: slow, fast, or brake.',
    knobs: [['ro_ramp', 'RAMP', 4], ['ro_depth', 'DEPTH', 7], ['ro_mix', 'MIX', 10]], modes: { param: 'ro_mode', list: ['SLOW', 'FAST', 'BRAKE'] } },
  { id: 15, name: 'DYNO', type: '7-BAND EQ', on: 'dy_on', ink: 'dark', post: true, desc: '7-band EQ: boost or cut exactly where the tone needs it.',
    knobs: [['dy_level', 'LEVEL', 5], ['dy_width', 'WIDTH', 5]] },
];

/** The default board (the plugin's fresh garage, as its UI opens): CRUISE, GREENLINE, REDLINE, NITRO, CAMSHAFT,
 *  BLUESHIFT, TAILLIGHT, TUNNEL, all off. */
export const DEFAULT_BOARD = [7, 0, 4, 5, 3, 1, 2, 6];
export const BOARD_SLOTS = 8;

/** The amp's faceplate, left to right (the plugin's knob row), on the 0..10 dial. `range` maps the dial to the
 *  parameter's own unit (PluginProcessor.cpp createLayout); the browser rig reads the parameter value. */
export const AMP_KNOBS = [
  { param: 'drive', label: 'DRIVE', group: 'Preamp', range: [0, 10], def: 0 },
  { param: 'gain', label: 'VOLUME', group: 'Preamp', range: [0, 36], def: 18 },
  { param: 'treble', label: 'TREBLE', group: 'Preamp', range: [-12, 12], def: 0 },
  { param: 'mid', label: 'MID', group: 'Preamp', range: [-12, 12], def: 0 },
  { param: 'bass', label: 'BASS', group: 'Preamp', range: [-12, 12], def: 0 },
  { param: 'reverb', label: 'REVERB', group: 'Reverb', range: [0, 10], def: 0 },
  { param: 'speed', label: 'SPEED', group: 'Tremolo', range: [0, 10], def: 5 },
  { param: 'intensity', label: 'INTENSITY', group: 'Tremolo', range: [0, 10], def: 0 },
  { param: 'gate', label: 'GATE', group: 'Output', range: [-80, -30], def: -80 },
  { param: 'master', label: 'MASTER', group: 'Output', range: [-12, 12], def: 3 },
] as const;

/** The riffs the page's guitar plays (the setlist picks one per set). */
export const RIFFS = [
  { id: 'chords', label: 'Chords', key: '1' },
  { id: 'blues', label: 'Blues', key: '2' },
  { id: 'chug', label: 'Chug', key: '3' },
  { id: 'arps', label: 'Arps', key: '4' },
] as const;
export const RIFF_FOR_SET: Record<string, string> = { CLEAN: 'chords', DIRTY: 'blues', METAL: 'chug', EXPERIMENTAL: 'arps', SPACEY: 'arps', BEGINNER: 'chords' };

/** The road case: what's in it (each line true of main ba7b355 and of 1.0.0 f8c3e6b: the UI's own help texts, the
 *  Background setting, FloatWindow; Mac = ROOM while REVAMP_MAC_FLOAT is off, packaging/README-MAC.md). */
export const CASE = [
  { stencil: 'THE AMP', title: 'A combo that has done the miles', body: 'Drive, volume, a three-band tone stack, spring reverb and tremolo on one worn faceplate. A gate and a master on the end, undo, redo and A/B taped to the grille.' },
  { stencil: 'NO WINDOW', title: 'It floats on your session', body: 'On Windows the amp sits right on your DAW with a real shadow under it, no window around it. Want a backdrop? Set the background to ROOM, a lamp-lit room. On a Mac it opens in the ROOM.' },
  { stencil: '2 CABS', title: 'Open 1x10 or closed 4x12', body: "The amp's own open 1x10, or a closed 4x12 for heavy tones. Drag the mic across the speaker: brighter in the centre, warmer towards the edge." },
  { stencil: '16 PEDALS', title: 'The order is the signal path', body: 'Drag a pedal and the sound follows. Modulation, delay and reverb can sit after the amp, on the POST lane. A tuner too, standard or drop D.' },
  { stencil: `${revamp.presetCount} PRESETS`, title: 'Rolled on an odometer', body: 'Six sets, from clean to metal to spacey, all level-matched so a switch never jumps you out of the mix. The Service Log on the grille lists them all and saves your own.' },
  { stencil: 'SET LEVEL', title: 'Play ten seconds, done', body: 'Click SET LEVEL on the meter and play like you play for ten seconds. RevAmp sets the input so your guitar hits every preset at the level it was made for.' },
];
