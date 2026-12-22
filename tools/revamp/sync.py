#!/usr/bin/env python3
"""Sync the /revamp page's data and art from the RevAmp plugin repo.

    python3 tools/revamp/sync.py [~/RevAmp] [amp-shot.png]

Reads (never writes) the plugin repo:
  * Source/Presets.h        -> src/data/revamp-presets.json (every factory preset: set, name, board, params, desc)
  * Source/ui/public/assets -> public/revamp/pedal-<id>.webp (the garage's own enclosure art, ids as Presets.h),
                               knob / stomp sprites
  * Source/ui/public/fonts  -> public/revamp/fonts (Special Elite = the pedal stencil, Permanent Marker = the setlist)
  * Source/dsp/ir/synth_close.wav -> public/revamp/cab.wav (RevAmp's own synthetic cab IR, never the licensed bank)
The optional amp shot (the plugin's UI rendered headless, welcome note closed) becomes public/revamp/amp.webp.

Re-run when the plugin's presets or pedal art change.
"""
import json, re, shutil, sys
from pathlib import Path
from PIL import Image

SITE = Path(__file__).resolve().parents[2]
REPO = Path(sys.argv[1] if len(sys.argv) > 1 else '~/RevAmp').expanduser()
SHOT = Path(sys.argv[2]).expanduser() if len(sys.argv) > 2 else None
OUT = SITE / 'public' / 'revamp'
OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'fonts').mkdir(exist_ok=True)

# Presets.h pedal ids (its header comment) -> the garage art index (PEDALS[].png in the plugin UI)
PNG_OF = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 9, 9: 10, 10: 11, 11: 12, 12: 13, 13: 14, 14: 15, 15: 17}

# ---- presets
src = (REPO / 'Source' / 'Presets.h').read_text()
src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
src = re.sub(r'//[^\n]*', '', src)
arrays = {}
for m in re.finditer(r'static const Preset (\w+)\[\]\s*=\s*\{(.*?)\n\};', src, re.S):
    body, items = m.group(2), []
    for p in re.finditer(r'\{\s*((?:"(?:[^"\\]|\\.)*"\s*,?\s*)+)\}', body):
        # adjacent C string literals concatenate: rebuild the logical strings by splitting on top-level commas
        lits = re.findall(r'"((?:[^"\\]|\\.)*)"|(,)', p.group(1))
        vals, cur = [], None
        for lit, comma in lits:
            if comma:
                vals.append(cur or ''); cur = None
            else:
                cur = (cur or '') + lit
        if cur is not None: vals.append(cur)
        if len(vals) < 3: continue
        name, board, params = vals[0], vals[1], vals[2]
        desc = vals[3] if len(vals) > 3 else ''
        pairs = {}
        for kv in filter(None, (x.strip() for x in params.split(','))):
            k, v = kv.split(':'); pairs[k.strip()] = float(v)
        items.append({'name': name.replace("\\'", "'"), 'board': [int(x.strip().rstrip('pP')) for x in board.split(',') if x.strip()], 'params': pairs, 'desc': desc})
    arrays[m.group(1)] = items
cats = re.findall(r'\{\s*"(\w+)",\s*(\w+),', src[src.index('categories[]'):])
sets = [{'set': label, 'presets': arrays[arr]} for label, arr in cats]
# The page names no real amp, speaker or pedal brand or model (launch plan R7), but some Presets.h descriptions still do
# (RevAmp 1.0.0): reword them here in the plugin's own words (GREENLINE = the overdrive those presets put on the board).
SCRUB = {
    'Polished blackface clean': 'Polished vintage clean',
    'TS into a clean Fender': 'GREENLINE into a clean amp',
    'TS-boosted djent': 'GREENLINE-boosted djent',
}
BANNED = re.compile(r'princeton|fender|blackface|marshall|celestion|vintage ?30|mesa|boogie|\bvox\b|orange|\bTS\d*\b|tube ?screamer', re.I)
for s in sets:
    for p in s['presets']:
        for old, new in SCRUB.items():
            p['desc'] = p['desc'].replace(old, new)
        if BANNED.search(p['desc']):
            sys.exit(f"sync: a brand name in {p['name']!r}: {p['desc']!r} - add a SCRUB line")
n = sum(len(s['presets']) for s in sets)
(SITE / 'src' / 'data' / 'revamp-presets.json').write_text(json.dumps({'count': n, 'sets': sets}, indent=1) + '\n')
print(f'presets: {n} in {len(sets)} sets ->', ', '.join(f"{s['set']} {len(s['presets'])}" for s in sets))

# ---- pedal art
A = REPO / 'Source' / 'ui' / 'public' / 'assets'
for pid, png in PNG_OF.items():
    im = Image.open(A / f'fd-pedal-{png}.png').convert('RGBA')
    im = im.crop(im.getbbox())
    im = im.resize((320, round(320 * im.height / im.width)), Image.LANCZOS)
    im.save(OUT / f'pedal-{pid}.webp', 'WEBP', quality=84, method=6)
for name, size in (('fd-miniknob.png', 128), ('fd-stomp-cap-v51.png', 128)):
    im = Image.open(A / name).convert('RGBA')
    im.resize((size, size), Image.LANCZOS).save(OUT / (name[3:].replace('.png', '.webp').replace('-v51', '')), 'WEBP', quality=86, method=6)
# the patch: the garage's straight 1/4" TS plug (tip right) and the jack nut, at 2x their deck size
Image.open(A / 'fd-plug-ts.png').convert('RGBA').resize((250, 44), Image.LANCZOS).save(OUT / 'plug-ts.webp', 'WEBP', quality=88, method=6)
Image.open(A / 'fd-nut.png').convert('RGBA').resize((36, 101), Image.LANCZOS).save(OUT / 'nut.webp', 'WEBP', quality=88, method=6)
print('art: 16 pedals + mini knob / stomp / plug / nut sprites')

# ---- fonts + the synthetic cab IR
for f in ('SpecialElite-Regular.ttf', 'PermanentMarker-Regular.ttf', 'GochiHand-Regular.ttf'):
    shutil.copy2(REPO / 'Source' / 'ui' / 'public' / 'fonts' / f, OUT / 'fonts' / f)
shutil.copy2(REPO / 'Source' / 'dsp' / 'ir' / 'synth_close.wav', OUT / 'cab.wav')

# ---- the amp
if SHOT:
    im = Image.open(SHOT).convert('RGB')
    im.save(OUT / 'amp.webp', 'WEBP', quality=86, method=6)
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(OUT / 'amp-1400.webp', 'WEBP', quality=84, method=6)
    print('amp:', im.size)
