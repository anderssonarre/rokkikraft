# Publiken runt banorna – Rokkikrafts egen modell (ersätter Sketchfab-publiken). 16 åskådare byggda av enkla former:
# ben, kropp, armar, huvud, frisyr eller mössa/keps, hörselskydd, väst, halsduk, mobil eller finsk flagga. Olika längd,
# kläder och poser (armarna nere, jubel, vinkar, händerna i sidan, armarna i kors, filmar, händerna i fickorna).
# Samma format som spelet väntar sig (ModelLoader.crowdScene): noder p0–p15, fötterna i origo, ansiktet mot +x, meter,
# en gemensam färgbild (palett + flagga) som alla personer delar.
#   python3 -B tools/modeller/publik.py <ut crowd.glb> [förhandsbild.png]
import os, sys, math, io, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_prop as TP
from PIL import Image, ImageDraw

# ---------- färgbilden: 16×16-rutor i en palett, finsk flagga nere till höger ----------
W = 256; CELL = 16; COLS = W // CELL   # stora rutor så att färgerna inte blandas i mipmap-nivåerna på avstånd
PAL = {}
def col(rgb):
    if rgb not in PAL: PAL[rgb] = len(PAL)
    i = PAL[rgb]; cx, cy = i % COLS, i // COLS
    return ((cx + 0.5) * CELL / W, (cy + 0.5) * CELL / W)   # uv i rutans mitt (v nedåt, glTF)
FLAG = (128, 192, 224, 256)   # x0, y0, x1, y1 i bilden (flaggan, 96×64 px)

def atlas():
    im = Image.new('RGB', (W, W), (128, 128, 128)); d = ImageDraw.Draw(im)
    for rgb, i in PAL.items():
        cx, cy = i % COLS, i // COLS; d.rectangle([cx * CELL, cy * CELL, cx * CELL + CELL - 1, cy * CELL + CELL - 1], fill=rgb)
    x0, y0, x1, y1 = FLAG; d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=(246, 246, 246))
    w, h = x1 - x0, y1 - y0; d.rectangle([x0, y0 + h * 0.39, x1 - 1, y0 + h * 0.61], fill=(0, 53, 128)); d.rectangle([x0 + w * 0.28, y0, x0 + w * 0.42, y1 - 1], fill=(0, 53, 128))
    assert len(PAL) <= COLS * (FLAG[1] // CELL), 'paletten är full'
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue(), im

# ---------- former ----------
class Mesh:
    def __init__(s): s.P, s.N, s.UV, s.T = [], [], [], []
    def add(s, P, T, uv, N=None):
        P = np.asarray(P, float); T = np.asarray(T, int); o = sum(len(p) for p in s.P)
        if N is None:   # utåtvända normaler: vänd trianglarna om delen råkar vara vänd inåt
            N = vnormals(P, T)
            if np.mean(np.sum(N * (P - P.mean(0)), 1)) < 0: T = T[:, ::-1]; N = vnormals(P, T)
        uv = np.broadcast_to(np.asarray(uv, float), (len(P), 2)) if np.asarray(uv).ndim == 1 else np.asarray(uv, float)
        s.P.append(P); s.N.append(N); s.UV.append(uv); s.T.append(T + o)
    def arrays(s): return np.vstack(s.P), np.vstack(s.N), np.vstack(s.UV), np.vstack(s.T)

def vnormals(P, T):
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

def frame(d):
    d = d / np.linalg.norm(d); a = np.array([1.0, 0, 0]) if abs(d[0]) < 0.9 else np.array([0, 0, 1.0])
    u = np.cross(d, a); u /= np.linalg.norm(u); return u, np.cross(d, u)

def capsule(m, a, b, ra, rb, uv, seg=8, cap=3):
    """Rör med rundade ändar från a till b (radie ra → rb)."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); ax = d / L; u, v = frame(d)
    rings = [(-ra * math.cos(math.pi / 2 * i / cap), ra * math.sin(math.pi / 2 * i / cap)) for i in range(cap)]   # (läge längs axeln, radie)
    rings += [(0, ra), (L, rb)] + [(L + rb * math.sin(math.pi / 2 * i / cap), rb * math.cos(math.pi / 2 * i / cap)) for i in range(1, cap)]
    P = [a - ax * ra]; ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    for t, r in rings:
        for q in ang: P.append(a + ax * t + (u * math.cos(q) + v * math.sin(q)) * r)
    P.append(b + ax * rb); P = np.array(P); n = len(rings); T = []
    for j in range(seg): T.append([0, 1 + (j + 1) % seg, 1 + j])
    for i in range(n - 1):
        for j in range(seg):
            p0, p1 = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg; q0, q1 = p0 + seg, p1 + seg; T += [[p0, p1, q1], [p0, q1, q0]]
    e = len(P) - 1
    for j in range(seg): T.append([e, 1 + (n - 1) * seg + j, 1 + (n - 1) * seg + (j + 1) % seg])
    m.add(P, T, uv)

def loft(m, rings, uv, seg=10, top=True, bottom=True):
    """Sluten kropp längs y: rings = [(y, rx (fram/bak), rz (sida), x-förskjutning)]."""
    P, T = [], []; ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    for y, rx, rz, x0 in rings:
        for q in ang: P.append([x0 + rx * math.cos(q), y, rz * math.sin(q)])
    n = len(rings)
    for i in range(n - 1):
        for j in range(seg):
            p0, p1 = i * seg + j, i * seg + (j + 1) % seg; q0, q1 = p0 + seg, p1 + seg; T += [[p0, q1, p1], [p0, q0, q1]]
    if bottom: c = len(P); P.append([rings[0][3], rings[0][0], 0]); T += [[c, j, (j + 1) % seg] for j in range(seg)]
    if top: c = len(P); P.append([rings[-1][3], rings[-1][0], 0]); T += [[c, (n - 1) * seg + (j + 1) % seg, (n - 1) * seg + j] for j in range(seg)]
    m.add(P, T, uv)

def ellipsoid(m, c, r, uv, seg=10, rings=7, cut=None, rot=None):
    """Ellipsoid; cut = bara överdelen ovanför den relativa höjden cut (−1…1), t.ex. en mössa."""
    c = np.asarray(c, float); P, T = [], []; v0 = -math.pi / 2 if cut is None else math.asin(cut)
    vs = np.linspace(v0, math.pi / 2, rings + 1); ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    for v in vs[:-1]:
        for q in ang: P.append([math.cos(v) * math.cos(q), math.sin(v), math.cos(v) * math.sin(q)])
    P.append([0, 1, 0]); P = np.array(P) * r
    if rot is not None: P = P @ rot.T
    P += c; n = rings
    for i in range(n - 1):
        for j in range(seg):
            p0, p1 = i * seg + j, i * seg + (j + 1) % seg; q0, q1 = p0 + seg, p1 + seg; T += [[p0, q1, p1], [p0, q0, q1]]
    e = len(P) - 1; T += [[e, (n - 1) * seg + (j + 1) % seg, (n - 1) * seg + j] for j in range(seg)]
    m.add(P, T, uv)

def box(m, lo, hi, uv):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); P, N, UV, T = [], [], [], []
    for ax in range(3):
        for sgn in (-1, 1):
            n = np.zeros(3); n[ax] = sgn; a1, a2 = [k for k in range(3) if k != ax]; base = len(P)
            for s1, s2 in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = np.where(n > 0, hi, lo).astype(float).copy(); p[a1] = (lo, hi)[s1][a1]; p[a2] = (lo, hi)[s2][a2]; P.append(p); N.append(n)
                UV.append(uv)
            t = [[base, base + 1, base + 2], [base, base + 2, base + 3]]
            if np.dot(np.cross(P[base + 1] - P[base], P[base + 2] - P[base]), n) < 0: t = [[x[0], x[2], x[1]] for x in t]
            T += t
    m.add(P, T, np.array(UV), np.array(N))

# ---------- färger ----------
SKIN = [(236, 196, 164), (222, 176, 138), (196, 146, 108), (150, 102, 72), (110, 72, 50)]
HAIR = [(48, 34, 24), (90, 62, 38), (196, 160, 100), (30, 26, 24), (150, 150, 150), (160, 82, 40)]
TOPS = [(196, 36, 32), (32, 86, 170), (238, 236, 228), (250, 206, 20), (28, 126, 66), (30, 32, 36), (240, 110, 24), (96, 58, 150),
        (128, 134, 140), (18, 56, 110), (190, 40, 90), (70, 110, 60)]
PANTS = [(46, 72, 120), (34, 36, 40), (88, 92, 98), (150, 130, 96), (60, 64, 52), (28, 46, 84)]
SHOES = [(30, 30, 32), (240, 240, 240), (110, 70, 40), (70, 70, 76)]
HIVIS, MUFF, PHONE, POLE = (220, 240, 30), (210, 40, 30), (20, 22, 26), (200, 200, 200)

# ---------- en person ----------
def person(i, rnd):
    m = Mesh(); kid = i in (6, 13); s = (0.70 if kid else 1.0) * (0.92 + rnd.random() * 0.16)
    skin, hair, top, pants, shoe = (col(rnd.choice(L)) for L in (SKIN, HAIR, TOPS, PANTS, SHOES))
    top2 = col(rnd.choice(TOPS)); long_sleeve = rnd.random() < 0.8; wide = 1.0 + (rnd.random() - 0.35) * 0.25
    sp = 0.08 + rnd.random() * 0.05; lean = (rnd.random() - 0.5) * 0.06          # fötternas avstånd, viktförskjutning
    J = lambda x, y, z: np.array([x, y, z]) * s
    hipY, kneeY, ankY = 0.92, 0.50, 0.09
    for side in (-1, 1):   # ben och skor
        hz = 0.09 * side; fz = (0.09 + sp) * side
        capsule(m, J(0, hipY, hz), J(0.02, kneeY, (hz + fz) / 2 + lean), 0.086 * s * wide, 0.066 * s, pants, seg=7, cap=2)
        capsule(m, J(0.02, kneeY, (hz + fz) / 2 + lean), J(0, ankY, fz + lean), 0.066 * s, 0.05 * s, pants, seg=7, cap=2)
        box(m, J(-0.06, 0, fz + lean - 0.05), J(0.19, 0.085, fz + lean + 0.05), shoe)
    rings = [(0.82, 0.135, 0.19), (1.00, 0.13, 0.185), (1.18, 0.145, 0.2), (1.34, 0.14, 0.215), (1.45, 0.095, 0.175), (1.49, 0.05, 0.08)]
    loft(m, [(y * s, rx * s * wide, rz * s * wide, 0) for y, rx, rz in rings], top, seg=10)
    vest = rnd.random() < 0.15
    if vest: loft(m, [(y * s, (rx + 0.012) * s * wide, (rz + 0.012) * s * wide, 0) for y, rx, rz in rings[1:4]], col(HIVIS), seg=10)
    if rnd.random() < 0.2: capsule(m, J(0.02, 1.47, -0.09), J(0.02, 1.47, 0.09), 0.045 * s, 0.045 * s, top2, seg=6, cap=2)   # halsduk
    capsule(m, J(0, 1.47, 0), J(0, 1.55, 0), 0.045 * s, 0.045 * s, skin, seg=6, cap=1)
    head = J(0.01, 1.655, 0); ellipsoid(m, head, np.array([0.098, 0.118, 0.088]) * s, skin)
    ellipsoid(m, head + J(0.085, -0.005, 0), np.array([0.025, 0.03, 0.02]) * s, skin, seg=6, rings=4)   # näsa
    hat = rnd.random()
    if hat < 0.3:   # mössa
        ellipsoid(m, head + J(-0.005, 0.005, 0), np.array([0.106, 0.13, 0.096]) * s, col(rnd.choice(TOPS)), cut=0.05)
    elif hat < 0.55:   # keps med skärm framåt
        ellipsoid(m, head + J(-0.005, 0.01, 0), np.array([0.104, 0.118, 0.095]) * s, top2, cut=0.25)
        box(m, head + J(0.05, 0.035, -0.07), head + J(0.19, 0.05, 0.07), top2)
    else:   # frisyr
        ellipsoid(m, head + J(-0.01, 0.01, 0), np.array([0.104, 0.124, 0.094]) * s, hair, cut=0.0 if rnd.random() < 0.5 else -0.3)
        if rnd.random() < 0.3: capsule(m, head + J(-0.07, -0.02, 0), head + J(-0.08, -0.16, 0), 0.06 * s, 0.045 * s, hair, seg=6, cap=2)   # långt hår
    if rnd.random() < 0.3:   # hörselskydd
        mc = col(rnd.choice([MUFF, (250, 206, 20), (30, 32, 36)]))
        for side in (-1, 1): capsule(m, head + J(0, 0.0, 0.085 * side), head + J(0, 0.0, 0.11 * side), 0.045 * s, 0.045 * s, mc, seg=7, cap=2)
        capsule(m, head + J(0, 0.0, -0.1), head + J(0, 0.0, 0.1), 0.012 * s, 0.012 * s, mc, seg=5, cap=1)
    # armar efter pose: axel S, armbåge E, handled W (sida −1 = vänster z−, 1 = höger z+)
    pose = POSES[i % len(POSES)]; sh = 1.41
    for side in (-1, 1):
        S = J(0, sh, 0.22 * side * wide); E, Wr, extra = pose(side, S / s, s)
        E, Wr = E * s, Wr * s
        capsule(m, S, E, 0.062 * s, 0.052 * s, top, seg=7, cap=2)
        capsule(m, E, Wr, 0.052 * s, 0.043 * s, top if long_sleeve else skin, seg=7, cap=2)
        ellipsoid(m, Wr + (Wr - E) / np.linalg.norm(Wr - E) * 0.045 * s, np.array([0.05, 0.055, 0.04]) * s, skin, seg=6, rings=4)
        if extra == 'phone': box(m, Wr + J(0.03, 0.02, -0.035), Wr + J(0.045, 0.16, 0.035), col(PHONE))
        if extra == 'flag':   # flaggstång och finsk flagga
            top_ = Wr + J(0, 0.75, 0); capsule(m, Wr - J(0, 0.12, 0), top_, 0.012 * s, 0.012 * s, col(POLE), seg=5, cap=1)
            x0, y0, x1, y1 = (v / W for v in FLAG); fl = [top_ + J(0, -0.02, 0), top_ + J(0, -0.02, 0.48 * side), top_ + J(0, -0.34, 0.48 * side), top_ + J(0, -0.34, 0)]
            uvq = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) if side > 0 else np.array([[x1, y0], [x0, y0], [x0, y1], [x1, y1]])
            m.add(np.array(fl), np.array([[0, 1, 2], [0, 2, 3]]), uvq, np.tile([[1.0, 0, 0]], (4, 1)))
    return m

def relaxed(side, S, s): return S + [0.02, -0.29, 0.05 * side], S + [0.06, -0.56, 0.06 * side], None
def cheer(side, S, s): return S + [0.04, 0.25, 0.12 * side], S + [0.06, 0.52, 0.16 * side], None
def wave(side, S, s): return (S + [0.02, 0.18, 0.2 * side], S + [0.05, 0.44, 0.25 * side], None) if side > 0 else relaxed(side, S, s)
def hips(side, S, s): return S + [-0.12, -0.2, 0.16 * side], S + [-0.02, -0.44, -0.03 * side], None
def crossed(side, S, s): return S + [0.08, -0.27, 0.04 * side], S + [0.2, -0.24, -0.2 * side], None
def filming(side, S, s): return S + [0.18, -0.17, -0.02 * side], S + [0.36, -0.02, -0.16 * side], ('phone' if side > 0 else None)
def pockets(side, S, s): return S + [-0.03, -0.29, 0.03 * side], S + [0.03, -0.52, -0.03 * side], None
def flag(side, S, s): return (S + [0.06, -0.12, 0.16 * side], S + [0.12, 0.12, 0.22 * side], 'flag') if side > 0 else hips(side, S, s)
def fist(side, S, s): return (S + [0.06, 0.15, 0.08 * side], S + [0.02, 0.43, 0.02 * side], None) if side < 0 else relaxed(side, S, s)
POSES = [relaxed, cheer, hips, filming, wave, pockets, crossed, flag, relaxed, cheer, fist, pockets, filming, hips, cheer, crossed]

def main(out, preview=None):
    rnd = __import__('random').Random(265); people = [person(i, rnd) for i in range(16)]
    png, im = atlas(); meshes = []
    for i, m in enumerate(people):
        P, N, UV, T = m.arrays(); meshes.append({'name': f'p{i}', 'P': P, 'N': N, 'UV': UV, 'idx': T, 'mat': 0})
    TP.write_glb(out, meshes, [png], [{'name': 'publik', 'image': 0, 'rough': 0.9, 'metal': 0.0, 'double': True}],
                 {'title': 'Publiken', 'author': 'Arvid Andersson', 'license': 'Rokkikraft', 'source': '',
                  'changes': 'Egen modell: 16 åskådare byggda av enkla former i tools/modeller/publik.py.'})
    print('klart:', out, f'{os.path.getsize(out) / 1e3:.0f} kB,', sum(len(m['idx']) for m in meshes), 'trianglar,', len(PAL), 'färger')
    if preview: render(meshes, im, preview)

def render(meshes, im, path):
    """Enkel förhandsbild: alla 16 i rad, sedda snett framifrån (z-buffert i numpy)."""
    tex = np.asarray(im, float) / 255; Wd, H = 1600, 420; img = np.full((H, Wd, 3), 0.55); zb = np.full((H, Wd), 1e9); L = np.array([0.5, 0.7, 0.4]); L /= np.linalg.norm(L)
    for k, m in enumerate(meshes):
        P = m['P'] + [0, 0, 0]; c, s_ = math.cos(-0.5), math.sin(-0.5); R = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]]); Q = P @ R.T
        sx = (k + 0.5) * Wd / 16 + Q[:, 2] * 180; sy = H - 20 - Q[:, 1] * 200; dep = -Q[:, 0]
        Nn = m['N'] @ R.T; sh = 0.35 + 0.65 * np.clip(Nn @ L, 0, 1)
        for t in m['idx']:
            xs, ys = sx[t], sy[t]; x0, x1 = int(max(0, xs.min())), int(min(Wd - 1, xs.max() + 1)); y0, y1 = int(max(0, ys.min())), int(min(H - 1, ys.max() + 1))
            if x1 <= x0 or y1 <= y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); d = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            if abs(d) < 1e-9: continue
            a = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / d; b = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / d; cc = 1 - a - b
            ins = (a >= 0) & (b >= 0) & (cc >= 0); z = a * dep[t[0]] + b * dep[t[1]] + cc * dep[t[2]]; uv = a[..., None] * m['UV'][t[0]] + b[..., None] * m['UV'][t[1]] + cc[..., None] * m['UV'][t[2]]
            shd = a * sh[t[0]] + b * sh[t[1]] + cc * sh[t[2]]; zz = zb[y0:y1, x0:x1]; upd = ins & (z < zz); zz[upd] = z[upd]
            px = tex[np.clip((uv[..., 1] * W).astype(int), 0, W - 1), np.clip((uv[..., 0] * W).astype(int), 0, W - 1)] * shd[..., None]
            img[y0:y1, x0:x1][upd] = px[upd]
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(path)

if __name__ == '__main__':
    main(*sys.argv[1:])
