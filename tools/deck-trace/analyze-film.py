#!/usr/bin/env python3
"""Run from film.cjs's output folder. Reads the per-frame poses film.cjs logged (Dan's path: wheel input through Lenis, frame-exact 30 fps clock) and
prints, per motion and engine: tag speed against the scroll, stop-to-still times, height above the pile after a stop,
and the second landing. Writes lenis-path.json for the comparison page."""
import json, math, sys
FPS = 30
out = {}
for pre, eng in (('', 'chromium'), ('webkit-', 'webkit')):
    for k in ('today', 'a', 'b', 'c'):
        try:
            P = json.load(open(f'{pre}{k}-poses.json')); M = json.load(open(f'{pre}{k}-marks.json'))
        except FileNotFoundError:
            continue
        marks = M['marks'] + [['end', M['frames'] / FPS]]
        seg = [(marks[i][0], round(marks[i][1] * FPS), round(marks[i + 1][1] * FPS)) for i in range(len(marks) - 1)]
        def tags(f): return {t[0]: t for t in P[f]['tags']}
        def moved(f):
            a, b = tags(f - 1), tags(f)
            if set(a) != set(b): return True
            return any(math.hypot(b[i][1] - a[i][1], b[i][2] - a[i][2]) > 0.25 or abs(b[i][3] - a[i][3]) > 5e-4 or abs(b[i][4] - a[i][4]) > 0.01 for i in b)
        # speed during the steady push 'deal two'
        name, s0, s1 = next(x for x in seg if x[0] == 'deal two')
        ratios, pxs = [], []
        for f in range(s0 + 1, s1 + 30):
            a, b = tags(f - 1), tags(f); dsy = abs(P[f]['sy'] - P[f - 1]['sy'])
            d = max([math.hypot(b[i][1] - a[i][1], b[i][2] - a[i][2]) for i in b if i in a] or [0])
            pxs.append(d * FPS)
            if dsy >= 4: ratios.append(d / dsy)
        ratios.sort(); r = {'ratioMax': round(max(ratios), 2), 'ratioP95': round(ratios[int(0.95 * len(ratios))], 2), 'pxsMax': round(max(pxs))}
        # each stop: from the scroll's last move to the last frame any tag moves; height above the pile meanwhile
        stops = {}
        for i, (name, a0, a1) in enumerate(seg):
            if name == 'still' or i + 1 >= len(seg): continue
            nxt = seg[i + 2][1] if i + 2 < len(seg) else len(P)
            last_scroll = max([f for f in range(a0 + 1, nxt) if abs(P[f]['sy'] - P[f - 1]['sy']) > 0.5] or [a1])
            last_move = max([f for f in range(last_scroll, nxt) if moved(f)] or [last_scroll])
            above = 0
            for f in range(last_scroll + 1, nxt):
                t = P[f]['tags'][-1] if P[f]['tags'] else None
                if t: above = max(above, -t[2])
            stops[name] = {'still': round((last_move - last_scroll) * 1000 / FPS), 'above': round(above, 1)}
        # second landing: the top tag when 'on the same way' starts; how far it rises during that push
        name, b0, b1 = next(x for x in seg if x[0] == 'on the same way')
        top = P[b0]['tags'][-1]; relift = 0
        for f in range(b0, b1 + 20):
            t = tags(f).get(top[0])
            if t: relift = max(relift, top[2] - t[2])
        res = {**r, 'stops': stops, 'relift': round(relift, 1)}
        out[f'{k}-{eng}'] = res
        worst_still = max(v['still'] for v in stops.values()); worst_above = max(v['above'] for v in stops.values())
        print(f'{eng:8} {k:5} | card/scroll max {r["ratioMax"]} p95 {r["ratioP95"]} | top {r["pxsMax"]} px/s | still after a stop: worst {worst_still} ms {json.dumps({n: v["still"] for n, v in stops.items()})} | above the pile after a stop: worst {worst_above} px | rises again {res["relift"]} px')
json.dump(out, open('lenis-path.json', 'w'), indent=1)
