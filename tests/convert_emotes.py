# KosmX/Emotecraft-emotes (CC0) -> Bedrock animations. usage: python3 convert_emotes.py <repo_dir>
import json, glob, math, os, sys
SKIP = {'twerk', 'do_eternal_rest_and_respawn'}
FIRST = ['floss', 'floss_dance3', 'orange justice', 'take the l', 'club_penguin_dance', 'dab', 'BPS_bloop', 'jumping jacks', 'penguin', 'narutonew', 'make_gestures', 'jump', 'shake']
DEF = {'head': (0, 0, 0), 'torso': (0, 0, 0), 'rightArm': (-5, 2, 0), 'leftArm': (5, 2, 0), 'rightLeg': (-1.9, 12, 0.1), 'leftLeg': (1.9, 12, 0.1)}
BONE = {'torso': 'root'}
def ease(name, t):
    n = (name or 'linear').lower()
    if 'constant' in n: return 0
    if 'inout' in n: return (1 - math.cos(math.pi * t)) / 2
    if 'easein' in n: return t * t
    if 'easeout' in n: return 1 - (1 - t) ** 2
    return t
def value(keys, t, default):
    prev = (0, default, 'linear')
    for k in keys:
        if k[0] >= t:
            if k[0] == t: return k[1]
            f = ease(prev[2], (t - prev[0]) / (k[0] - prev[0]))
            return prev[1] + (k[1] - prev[1]) * f
        prev = k
    return prev[1]
def convert(e):
    end = max([m['tick'] for m in e['moves']] + [1])
    end = max(end, min(e.get('endTick', end), end + 20))
    tracks = {}
    for m in sorted(e['moves'], key=lambda m: m['tick']):
        for part, v in m.items():
            if part in DEF:
                for axis, val in v.items():
                    if axis in ('x', 'y', 'z', 'pitch', 'yaw', 'roll'):
                        tracks.setdefault((part, axis), []).append((m['tick'], float(val), m.get('easing')))
    bones = {}
    for part in DEF:
        for chan, axes in (('rotation', ('pitch', 'yaw', 'roll')), ('position', ('x', 'y', 'z'))):
            if not any((part, a) in tracks for a in axes): continue
            ticks = {0, end}
            for a in axes:
                ks = tracks.get((part, a), [])
                ticks |= {k[0] for k in ks}
                for p, n in zip(ks, ks[1:]):
                    if p[1] != n[1]: ticks |= set(range(p[0], n[0], 2))
            frames = {}
            for t in sorted(ticks):
                out = []
                for i, a in enumerate(axes):
                    d = 0.0 if chan == 'rotation' or part == 'torso' else DEF[part][i]
                    x = value(tracks.get((part, a), []), t, d)
                    if chan == 'rotation': x = x if e.get('degrees', True) else math.degrees(x)
                    elif part == 'torso': x = x * 16
                    else: x = (x - d) * (-1 if i == 1 else 1)
                    out.append(round(x, 2))
                frames[f'{t / 20:.2f}'] = out
            bones.setdefault(BONE.get(part, part), {})[chan] = frames
    return {'loop': True, 'animation_length': round((end + 1) / 20, 2), 'override_previous_animation': True, 'bones': bones}
if __name__ == '__main__':
    files = {os.path.basename(f)[:-5]: f for f in glob.glob(sys.argv[1] + '/emotes/*.json')}
    names = [n for n in FIRST if n in files] + sorted(n for n in files if n not in FIRST and n not in SKIP)
    path = 'emote_rp/animations/farm.animation.json'
    data = json.load(open(path)); old = data['animations']
    mine = [old[f'animation.farm.dance{i}'] for i in range(1, 101)]
    real = [convert(json.load(open(files[n]))['emote']) for n in names]
    new = {f'animation.farm.dance{i + 1}': a for i, a in enumerate((real + mine)[:100])}
    new['animation.farm.lay'] = old['animation.farm.lay']; new['animation.farm.stop'] = old['animation.farm.stop']
    data['animations'] = new
    json.dump(data, open(path, 'w'), separators=(',', ':'))
    json.dump({'source': 'github.com/KosmX/Emotecraft-emotes (CC0)', 'dance': {i + 1: n for i, n in enumerate(names)}}, open('emote_rp/credits.json', 'w'), indent=1)
    print(len(real), 'real emotes;', {i + 1: n for i, n in enumerate(names[:13])})
