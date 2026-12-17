# Tar bort riktiga märken och sponsorlogotyper ur 3D-modellerna (visuellt), utan att ändra formerna.
#   node tools/pack/pak.mjs unpack /tmp/m && python3 -B tools/modeller/logos.py /tmp/m && node tools/pack/pak.mjs pack /tmp/m
# Vad som görs per modell står i JOBB längst ned:
#   livery  – rallybilarnas sponsordekor: karossens delar av texturen (hittas ur modellens egna UV-koordinater) målas i bilens
#             grundfärg; rutor, lampor, underrede och däck står kvar. Mörk text på rutornas solskydd fylls igen.
#   blank   – en hel bild som bara är ett märke (t.ex. emblemet på grillen) byts mot en neutral metallplatta
#   rects   – rektanglar (delar av bilden, 0–1) som målas över med omgivningens färg (inpaint)
#   gray    – material som är märken i form (emblem i 3D) får en neutral grå färg
#   recolor – mättade logofärger byts mot närmaste av några få grundfärger (tält, dräkter)
import io, json, math, os, struct, sys
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glbtex import read_glb, write_glb

CHANGE = 'Märken och sponsorlogotyper borttagna'


def views_of(j, b): return [bytes(b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in j['bufferViews']]


def acc(j, views, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
    raw = views[a['bufferView']]; off = a.get('byteOffset', 0); stride = v.get('byteStride', 0); sz = np.dtype(dt).itemsize * n
    if stride and stride != sz:
        arr = np.array([np.frombuffer(raw, dt, n, off + k * stride) for k in range(a['count'])])
    else:
        arr = np.frombuffer(raw, dt, a['count'] * n, off).reshape(-1, n) if n > 1 else np.frombuffer(raw, dt, a['count'], off)
    if a.get('normalized') and dt != np.float32: arr = arr.astype(np.float32) / np.iinfo(dt).max
    return arr


def decode(data):
    a = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_UNCHANGED)
    if a.ndim == 2: a = cv2.cvtColor(a, cv2.COLOR_GRAY2BGR)
    return a


def encode(a, mime):
    ok, b = cv2.imencode('.png' if mime == 'image/png' else '.jpg', a, [] if mime == 'image/png' else [cv2.IMWRITE_JPEG_QUALITY, 90]); return bytes(b)


def uv_masks(j, views, img_index, skip=('wheel', 'fanali', 'light', 'lamp')):
    """Rastrerar UV-trianglarna för de delar som använder bilden: (kaross, underrede). Hjulen och lamporna räknas inte."""
    tex_of = {i: t['source'] for i, t in enumerate(j.get('textures', []))}; im = j['images'][img_index]
    h, w = decode(views[im['bufferView']]).shape[:2]; body = np.zeros((h, w), np.uint8); under = np.zeros((h, w), np.uint8)
    names = {n['mesh']: n.get('name', '') for n in j['nodes'] if 'mesh' in n}
    for mi, m in enumerate(j['meshes']):
        nm = (m.get('name', '') + ' ' + names.get(mi, '')).lower()
        if any(k in nm for k in skip): continue
        for p in m['primitives']:
            mat = j['materials'][p['material']] if 'material' in p else {}; t = mat.get('pbrMetallicRoughness', {}).get('baseColorTexture')
            if not t or tex_of.get(t['index']) != img_index or 'TEXCOORD_0' not in p['attributes']: continue
            P = acc(j, views, p['attributes']['POSITION']).astype(np.float64); UV = acc(j, views, p['attributes']['TEXCOORD_0']).astype(np.float64)
            I = acc(j, views, p['indices']).astype(np.int64).reshape(-1, 3) if 'indices' in p else np.arange(len(P)).reshape(-1, 3)
            n = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
            up = np.argmax(np.abs(P.max(0) - P.min(0)) * [0, 1, 0] + [0, 1e-9, 0])  # y uppåt (modellerna är y-upp)
            px = np.stack([np.mod(UV[:, 0], 1.0) * w, np.mod(UV[:, 1], 1.0) * h], 1)
            for k, tri in enumerate(I):
                poly = np.round(px[tri] * 8).astype(np.int32).reshape(-1, 1, 2)
                cv2.fillPoly(under if n[k][1] < -0.55 else body, [poly], 255, cv2.LINE_8, 3)
    body = cv2.dilate(body, np.ones((3, 3), np.uint8)); body[under > 0] = 0
    return body > 0, under > 0


def wipe_livery(a, body):
    """Karossens delar av bilden målas i grundfärgen; stora mörka ytor (rutor) och ljusgrå lampglas står kvar."""
    hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2HSV); S = hsv[..., 1] / 255.0; V = hsv[..., 2].astype(float); h, w = V.shape
    dark = (V < 110) & (S < 0.40) & body
    n, lab, st, _ = cv2.connectedComponentsWithStats(dark.astype(np.uint8), 8); big = np.zeros(n, bool); big[1:] = st[1:, cv2.CC_STAT_AREA] > 0.0012 * h * w
    win = big[lab]
    # fyll hål i rutorna (ljus text på solskydd o.d.) med rutans egen färg
    filled = np.zeros((h, w), np.uint8)
    cs, _ = cv2.findContours(win.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); cv2.drawContours(filled, cs, -1, 255, -1)
    holes = (filled > 0) & ~win
    lens = (S < 0.10) & (V > 115) & (V < 215) & body
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(lens.astype(np.uint8), 8); bl = np.zeros(n2, bool); bl[1:] = st2[1:, cv2.CC_STAT_AREA] > 0.0006 * h * w; lens = bl[lab2] & ~holes
    paint = body & ~win & ~lens & ~holes
    if paint.sum() < 50: return a, None
    q = (a[..., :3][paint] // 24).astype(int); key = q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2]; vals, cnt = np.unique(key, return_counts=True)
    base = np.median(a[..., :3][paint][key == vals[np.argmax(cnt)]], 0).astype(np.uint8)
    out = a.copy(); out[..., :3][paint] = base
    if holes.any(): out[..., :3] = cv2.inpaint(out[..., :3], holes.astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA)
    return out, base


def blank_plate(a):
    """En neutral metallplatta i bildens storlek (för emblem som är en egen bild)."""
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w] / max(h, w); g = (150 + 60 * (1 - y) + 10 * np.sin(x * 9)).clip(0, 255)
    out = np.repeat(g[..., None], 3, 2).astype(np.uint8)
    if a.shape[2] == 4: out = np.dstack([out, a[..., 3]])
    return out


def paint_rects(a, rects):
    """rects: (x0, y0, x1, y1) i 0–1 målas över med omgivningen (inpaint), eller (x0, y0, x1, y1, (b, g, r)) med en fast färg."""
    h, w = a.shape[:2]; m = np.zeros((h, w), np.uint8); out = a.copy()
    box = lambda r: ((int(r[0] * w), int(r[1] * h)), (int(math.ceil(r[2] * w)) - 1, int(math.ceil(r[3] * h)) - 1))
    for r in rects:
        p0, p1 = box(r)
        if len(r) > 4: cv2.rectangle(out, p0, p1, tuple(int(c) for c in r[4]), -1)
        else: cv2.rectangle(m, p0, p1, 255, -1)
    if m.any(): out[..., :3] = cv2.inpaint(out[..., :3], m, 7, cv2.INPAINT_TELEA)
    return out


def recolor(a, palette, smooth=0):
    """Varje bildpunkt får närmaste färg ur paletten (BGR); småsaker (text, logotyper) försvinner med en medianfiltrering."""
    P = np.array(palette, np.float32); A = a[..., :3].astype(np.float32).reshape(-1, 3)
    d = ((A[:, None, :] - P[None]) ** 2).sum(2); idx = d.argmin(1).reshape(a.shape[:2]).astype(np.uint8)
    if smooth: idx = cv2.medianBlur(idx, smooth)
    out = a.copy(); out[..., :3] = P[idx].astype(np.uint8); return out


def flatten(a, palette, dark=45):
    """Varje sammanhängande ljus yta (t.ex. tältdukens trianglar mellan de svarta sömmarna) får sin vanligaste färg ur paletten."""
    hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2HSV); light = (hsv[..., 2] > dark).astype(np.uint8)
    P = np.array(palette, np.float32); A = a[..., :3].astype(np.float32).reshape(-1, 3); near = ((A[:, None, :] - P[None]) ** 2).sum(2).argmin(1).reshape(a.shape[:2])
    n, lab, st, _ = cv2.connectedComponentsWithStats(light, 4); out = a.copy(); out[..., :3] = (10, 10, 10)
    for k in range(1, n):
        m = lab == k
        if st[k, cv2.CC_STAT_AREA] < 30: continue
        out[..., :3][m] = P[np.bincount(near[m], minlength=len(P)).argmax()].astype(np.uint8)
    return out


def suit(a, keep_skin=True, color=(0.27, 0.17, 0.13)):
    """Förardräkt utan märken: dräkten blir enfärgad (mörkblå) med bara veck och skuggor kvar; hud (ansikte, händer) står kvar."""
    hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2HSV).astype(float); H, S, V = hsv[..., 0], hsv[..., 1] / 255, hsv[..., 2] / 255
    skin = ((H >= 3) & (H <= 20) & (S > 0.18) & (S < 0.55) & (V > 0.45)) if keep_skin else np.zeros(H.shape, bool)
    skin = cv2.morphologyEx(skin.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    lum = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255; blur = cv2.GaussianBlur(lum, (0, 0), max(4, a.shape[1] // 100))
    shade = np.clip(0.55 + 0.9 * (blur - blur.mean()) / max(1e-3, blur.std() * 3) + 0.25, 0.35, 1.25)
    out = a.copy(); dr = (shade[..., None] * np.array(color) * 1.25 * 255).clip(0, 255)
    m = cv2.GaussianBlur(skin.astype(np.float32), (5, 5), 0)[..., None]; out[..., :3] = (a[..., :3] * m + dr * (1 - m)).astype(np.uint8); return out


def process(path, job):
    j, b = read_glb(path); views = views_of(j, b); changed = False
    for op in job:
        kind = op[0]
        if kind == 'gray':
            for m in j.get('materials', []):
                if m.get('name') in op[1]:
                    pbr = m.setdefault('pbrMetallicRoughness', {}); pbr['baseColorFactor'] = [0.55, 0.56, 0.58, 1]; pbr.pop('baseColorTexture', None); pbr['metallicFactor'] = 0.6; pbr['roughnessFactor'] = 0.4; changed = True
            continue
        ii = op[1]; im = j['images'][ii]; a = decode(views[im['bufferView']]); mime = im.get('mimeType', 'image/jpeg')
        if kind == 'livery':
            body, under = uv_masks(j, views, ii); a2, base = wipe_livery(a, body)
            if base is None: print('  ingen kaross hittad i bild', ii); continue
        elif kind == 'blank': a2 = blank_plate(a)
        elif kind == 'rects': a2 = paint_rects(a, op[2])
        elif kind == 'recolor': a2 = recolor(a, op[2], op[3] if len(op) > 3 else 0)
        elif kind == 'flatten': a2 = flatten(a, op[2])
        elif kind == 'suit': a2 = suit(a, op[2] if len(op) > 2 else True)
        views[im['bufferView']] = encode(a2, mime); changed = True
    if changed:
        ex = j.setdefault('asset', {}).setdefault('extras', {}); ch = ex.get('changes', '')
        if CHANGE not in ch: ex['changes'] = (ch.rstrip('. ') + '; ' if ch else '') + CHANGE + '.'
        write_glb(path, j, views)
    return changed


RALLY = ['rally_alpine_a110', 'rally_audi_quattro', 'rally_bmw_m3_e30', 'rally_escort_cosworth', 'rally_escort_rs1800', 'rally_fiat_131', 'rally_ford_rs200',
         'rally_lancer_evo', 'rally_lancia_delta', 'rally_lancia_fulvia', 'rally_lancia_s4', 'rally_lancia_stratos', 'rally_mini_cooper', 'rally_peugeot_205',
         'rally_porsche_911', 'rally_renault5_turbo', 'rally_subaru_impreza', 'rally_toyota_celica']
JOBB = {f'models/{r}.glb': [('livery', 0)] for r in RALLY}
YEL, WHT, BLK, GRY = (0, 190, 250), (245, 245, 245), (10, 10, 10), (225, 225, 225)
JOBB.update({
    'models/ford_escort_mk2.glb': [('livery', 0), ('rects', 0, [(0.72, 0.81, 0.90, 0.87)])],
    'models/rally_peugeot_206.glb': [('livery', 0)],
    'models/bmw_116.glb': [('blank', 0)],                                                     # emblemet på grillen och bakluckan
    'models/ford_mondeo.glb': [('blank', 1)],
    'models/bmw_e36.glb': [('rects', 2, [(0.60, 0.33, 0.97, 0.97)]), ('rects', 3, [(0.60, 0.33, 0.97, 0.97)]),
                           ('rects', 6, [(0.02, 0.08, 0.38, 0.28), (0.55, 0.75, 0.88, 1.0)]), ('rects', 7, [(0.02, 0.08, 0.38, 0.28), (0.55, 0.75, 0.88, 1.0)])],
    'models/ford_racing_puma.glb': [('rects', 1, [(0.22, 0.0, 0.30, 0.06), (0.36, 0.55, 0.47, 0.64), (0.90, 0.39, 0.995, 0.48)])],
    'models/opel_astra_g.glb': [('rects', 3, [(0.69, 0.0, 0.995, 0.125), (0.84, 0.115, 0.97, 0.215), (0.245, 0.655, 0.315, 0.725), (0.83, 0.285, 0.99, 0.365),
                                              (0.075, 0.255, 0.29, 0.295, (235, 235, 235))]), ('rects', 2, [(0.89, 0.90, 0.95, 0.96)])],
    'models/lada_2107.glb': [('rects', 0, [(0.77, 0.50, 0.995, 0.74), (0.46, 0.77, 0.995, 0.96)])],
    'models/vw_passat_variant.glb': [('rects', 2, [(0.87, 0.87, 0.995, 0.995)])],
    'models/mazda3.glb': [('rects', 0, [(0.77, 0.37, 1.0, 0.47), (0.40, 0.57, 0.56, 0.66)]), ('rects', 3, [(0.77, 0.37, 1.0, 0.47), (0.40, 0.57, 0.56, 0.66)])],
    'models/bmw_e90.glb': [('gray', ['logo_blue', 'logo_white'])],
    'models/ford_sierra.glb': [('gray', ['badge', 'badge_001'])],
    'models/rim.glb': [('gray', ['badge'])],
    'models/driver_stand.glb': [('suit', 0, True), ('suit', 1, False)],
    'models/pit/tents_small.glb': [('recolor', 0, [YEL, WHT, BLK], 31), ('recolor', 1, [WHT, BLK, GRY, YEL], 15)],     # fantasilogotyper på tältduken
    'models/pit/camper_van.glb': [('rects', 0, [(0.829, 0.215, 0.851, 0.31)])],                            # stjärnan på grillen
})

if __name__ == '__main__':
    root = sys.argv[1]; only = sys.argv[2:]
    for rel, job in JOBB.items():
        if only and not any(o in rel for o in only): continue
        p = os.path.join(root, rel)
        if not os.path.exists(p): print('saknas', rel); continue
        print(rel, 'ändrad' if process(p, job) else 'oförändrad')
