/**
 * /revamp: the one place the RevAmp page reads its state and its words from (the widebeam.ts / obdtune.ts pattern).
 * RevAmp = revaudioplugins/RevAmp: a road-worn tube combo + a 16-pedal garage. Not released: the launch plan
 * (RevAmp research/10-LAUNCH-PLAN-2026-12-03.md) is open, with the York IR licence in writing as its blocker, no Mac
 * build yet, and the licence port on branch v1/licence. So the page is pre-open: one ask, the launch email.
 *
 * Every pedal word here (name, type, description, knob labels, modes) is the plugin's own (Source/ui/public/index.html
 * PEDALS, read 2026-12-10 on main ba7b355); the presets come from Source/Presets.h via tools/revamp/sync.py
 * (src/data/revamp-presets.json). Never name the amp the plugin is modelled on: the launch plan (R7) keeps that word off
 * every customer surface.
 *
 * Gil 2026-12-10: the page reads as LIVE (phase 'released', $49 per the launch plan). The page's words and keys are
 * live; the money chain behind them is not yet: the Buy / Add to cart keys need paddlePriceId here AND a plugins.ts
 * entry with the same id (Cart.astro only sells plugins.ts slugs with a paddlePriceId), and the trial key needs the
 * licence worker's DL_PLUGINS.revamp (the TrialGateModal posts {email, plugin:'revamp'} to /download/register).
 */
import { site } from './site';

export type RevampPhase = 'preopen' | 'open' | 'released';

export const revamp = {
  slug: 'revamp',
  name: 'RevAmp',
  phase: 'released' as RevampPhase, // Gil 2026-12-10: treat it as live
  /** launch plan: Yoni's $49 (2026-12-03). Shown only once Paddle sells it. */
  priceUsd: 49 as number | null, // launch plan 2026-12-03 (Yoni: $49)
  paddlePriceId: null as string | null,
  trialDays: 30,
  listed: true,
  presetCount: 70, // Presets.h on main ba7b355 (66 + the four v0.56.0 METAL chug presets); sync.py prints it
};

/** The hero's two keys. Pre-open both lead to the launch email (the trial gate needs the licence worker's
 *  DL_PLUGINS.revamp, the buy key a Paddle price + a plugins.ts entry); they go live with the phase. */
export function keys() {
  const trialLive = revamp.phase !== 'preopen';
  // live with the phase; checkout itself needs paddlePriceId + the plugins.ts entry (see the header)
  const buyLive = revamp.phase === 'released' && revamp.priceUsd != null;
  const price = revamp.priceUsd != null ? `$${revamp.priceUsd}` : null;
  return {
    trial: { live: trialLive, label: 'Start your free trial', sub: trialLive ? `${revamp.trialDays} days · full version · no card` : `${revamp.trialDays} days free · opens at launch` },
    buy: { live: buyLive, label: buyLive ? `Buy now · ${price}` : 'Buy now', sub: buyLive ? 'one-time · yours to keep' : 'Price at launch' },
  };
}

export const onceUrl = () => site.downloadGate.workerUrl + '/form-once';

/** The page's one ask while pre-open (the widebeam.ts askFor('preopen') words, for RevAmp). */
export const ask = {
  label: 'Get the 30-day trial the day it opens',
  key: 'Email me at launch',
  consent: 'One email when RevAmp is out. You join our list · unsubscribe anytime',
  ok: "You're on the list. We'll email you the day RevAmp opens.",
  already: "You're already on our list. Email info@revaudio.net, subject RevAmp, and we'll tell you the day it opens.",
  source: 'revamp-notify',
  note: 'RevAmp is in final testing. Price, formats and details are set at launch.',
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
  { id: 13, name: 'HEAT HAZE', type: 'UNI-VIBE', on: 'vb_on', ink: 'dark', post: true, desc: 'Throbbing, liquid 60s vibe swirl.',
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

/** The road case: what's in it (each line true of main ba7b355). */
export const CASE = [
  { stencil: 'THE AMP', title: 'A combo that has done the miles', body: 'Drive, volume, a three-band tone stack, spring reverb and bias tremolo on one worn faceplate. A gate and a master on the end.' },
  { stencil: '2 CABS', title: 'Open 1x10 or closed 4x12', body: 'Swap the speaker cabinet, then slide the mic across the cone to place it.' },
  { stencil: '16 PEDALS', title: 'The order is the signal path', body: 'Drag a pedal and the sound follows. Modulation, delay and reverb can sit after the amp, on the POST lane.' },
  { stencil: `${revamp.presetCount} PRESETS`, title: 'Rolled on an odometer', body: 'Six sets, from clean to metal to spacey, all level-matched so a switch never jumps you out of the mix.' },
  { stencil: 'SET LEVEL', title: 'Play ten seconds, done', body: 'Click SET LEVEL on the meter, play, and RevAmp sets your guitar into the amp at the right level.' },
  { stencil: 'TAGS', title: 'Undo, redo, A/B', body: 'Taped to the grille, where your hand already is. Plus a tuner on the board, standard or drop D.' },
];
