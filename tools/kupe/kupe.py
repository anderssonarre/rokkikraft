# Rokkikrafts egen kupé (cabin.glb) – byggd från grunden här i koden. Ingen annan modell används.
# Alla delar räknas fram ur enkla matematiska ytor: rundade lådor, svepta profiler, rotationskroppar och parameterytor.
# Texturerna ritas också här (tools/kupe/tex.py). Mörkare hörn (ambient occlusion) läggs som hörnfärger.
#   python3 -B tools/kupe/kupe.py /tmp/m/models/cabin.glb && node tools/pack/pak.mjs pack /tmp/m   (modellerna ligger krypterade i assets/pak)
# Spelets kupékoordinater: meter, x framåt, y uppåt, z åt höger. Föraren sitter till vänster (z ≈ −0,31), ögonen i (−0,30; 1,08)
# och rattens mitt i (0,16; 0,78; −0,31). Noderna som spelet känner igen (js/view3.js loadCabin):
#   shell      – karossen inifrån (golv, trösklar, tunnel, dörramar), får bilens lackfärg
#   hood       – en enkel motorhuv; visas bara när bilmodellens egen front inte finns
#   windshield – framrutans form (spelet lägger rutsmutsen på den; u = vänster → höger, v = nederkant → överkant)
#   wheel      – ratten i rattens eget system (mitten i origo, x = rattstången); vrids med rattutslaget
#   gauges     – mätartavlorna (spelets visare sitter framför dem)
#   allt annat – inredning som står still. Noderna 'roof' (innertak, stolpar, ramar) och 'cage' kan spelet anpassa efter bilens mått.
# Mätarnas visare ritas av spelet: hastighet (0,304; 0,769; −0,398), varv (0,31; 0,798; −0,215), temperatur
# (0,312; 0,806; −0,299) och oljetryck (0,312; 0,806; −0,133) – mätartavlorna ligger 6 mm bakom dem.
# Visarnas utslag: 0 nere till vänster, fullt nere till höger, medurs (270°).
# Handskarna sitter på rattkransen: mittradie 0,1495 m, rörradie 0,0155 m.
import json, math, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tex as TX

WHEEL_C = np.array([0.16, 0.78, -0.31]); TILT = -0.262; RIM_R = 0.1495; RIM_T = 0.0155
ZC = 0.04                                   # bilens mittlinje (vänster vägg −0,82, höger +0,90)
mirz = lambda z: 2 * ZC - z                 # spegling till passagerarsidan


def nrm(v):
    v = np.asarray(v, float); n = np.linalg.norm(v, axis=-1, keepdims=True); return v / np.maximum(n, 1e-12)


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Mesh:
    def __init__(s, raw=False):
        s.P = []; s.N = []; s.T = []; s.I = []; s.n = 0; s.raw = raw   # raw: UV är redan 0–1 (atlas); annars meter

    def add(s, P, N, T, I):
        P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3); T = np.asarray(T, float).reshape(-1, 2)
        s.P.append(P); s.N.append(nrm(N)); s.T.append(T); s.I.append(np.asarray(I, np.int64).reshape(-1) + s.n); s.n += len(P)


G = {}
RAW = {'gauge', 'switch', 'kill', 'belt', 'rim', 'speaker'}
def M(node, mat):
    d = G.setdefault(node, {})
    if mat not in d: d[mat] = Mesh(raw=mat in RAW)
    return d[mat]


# ---------------------------------------------------------------- grundformer
def grid(m, P, N=None, T=None, flip=False, wrap_u=False):
    """Yta ur ett rutnät P[nu, nv, 3]. Normaler ur derivatorna om N saknas, UV i meter längs ytan om T saknas."""
    P = np.asarray(P, float); nu, nv = P.shape[:2]
    if N is None:
        if wrap_u: du = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        else: du = np.gradient(P, axis=0)
        dv = np.gradient(P, axis=1); N = np.cross(du, dv)
        bad = np.linalg.norm(N, axis=2) < 1e-14
        if bad.any():  # urartade punkter (t.ex. en spets): ta grannens normal
            N2 = np.cross(np.gradient(P, axis=0, edge_order=1), np.gradient(P, axis=1, edge_order=1)); N[bad] = N2[bad] + 1e-9
    N = np.asarray(N, float)
    if flip: N = -N
    if T is None:
        lu = np.concatenate([np.zeros((1, nv)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), axis=0)], 0)
        lv = np.concatenate([np.zeros((nu, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), axis=1)], 1)
        T = np.dstack([lu, lv])
    idx = np.arange(nu * nv).reshape(nu, nv); I = []
    a = idx[:-1, :-1].ravel(); b = idx[1:, :-1].ravel(); c = idx[1:, 1:].ravel(); d = idx[:-1, 1:].ravel()
    if flip: I = np.stack([a, c, b, a, d, c], 1)
    else: I = np.stack([a, b, c, a, c, d], 1)
    m.add(P.reshape(-1, 3), N.reshape(-1, 3), np.asarray(T).reshape(-1, 2), I)


def rbox(m, c, ax, h, r, seg=2, mid=0):
    """Rundad låda: mitt c, axlar ax = (a, b, w) (enhetsvektorer), halva mått h, hörnradie r. Mjuka normaler över rundningarna."""
    c = np.asarray(c, float); A = [nrm(a) for a in ax]; h = np.asarray(h, float); r = min(r, *(h * 0.999))
    def samples(hh):
        core = hh - r; ang = np.linspace(math.pi / 4, 0, seg + 1)[:-1]
        left = -core - r * np.tan(ang)
        if core < 1e-6: return np.concatenate([left, [0.0], -left[::-1]])
        inner = np.linspace(-core, core, mid + 2)
        return np.concatenate([left, inner, -left[::-1]])
    S = [samples(hh) for hh in h]
    for k in range(3):                       # sidan med normal ±A[k]
        i, j = [q for q in range(3) if q != k]
        for sgn in (-1, 1):
            U, V = np.meshgrid(S[i], S[j], indexing='ij')
            loc = np.zeros(U.shape + (3,)); loc[..., i] = U; loc[..., j] = V; loc[..., k] = sgn * h[k]
            core = np.clip(loc, -(h - r), h - r); d = nrm(loc - core); loc2 = core + d * r
            P = c + loc2[..., 0:1] * A[0] + loc2[..., 1:2] * A[1] + loc2[..., 2:3] * A[2]
            N = d[..., 0:1] * A[0] + d[..., 1:2] * A[1] + d[..., 2:3] * A[2]
            T = np.dstack([loc2[..., i], loc2[..., j]])
            flip = (sgn < 0) != ((k == 1))   # håll trianglarna utåtvända
            grid(m, P, N, T, flip=bool(np.dot(np.cross(np.gradient(P, axis=0)[1, 1], np.gradient(P, axis=1)[1, 1]), N[1, 1]) < 0))


def box(m, x0, x1, y0, y1, z0, z1, r=0.004, seg=2):
    rbox(m, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), r, seg, 0)


def fillet(poly, radii, n=5, closed=True):
    """Rundar hörnen i en 2D-polygon (lista av punkter). radii: en radie per hörn (0 = skarpt)."""
    P = [np.asarray(p, float) for p in poly]; L = len(P); out = []
    if np.isscalar(radii): radii = [radii] * L
    for i in range(L):
        if not closed and (i == 0 or i == L - 1): out.append(P[i]); continue
        p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % L]; r = radii[i]
        a = nrm(p0 - p1); b = nrm(p2 - p1); cosang = np.clip(np.dot(a, b), -1, 1); ang = math.acos(cosang)
        if r <= 0 or ang < 1e-3 or abs(ang - math.pi) < 1e-3: out.append(p1); continue
        d = min(r / math.tan(ang / 2), 0.49 * np.linalg.norm(p0 - p1), 0.49 * np.linalg.norm(p2 - p1)); r2 = d * math.tan(ang / 2)
        t0 = p1 + a * d; t1 = p1 + b * d; cen = p1 + nrm(a + b) * math.sqrt(d * d + r2 * r2)
        a0 = math.atan2(*(t0 - cen)[::-1]); a1 = math.atan2(*(t1 - cen)[::-1]); da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        for k in range(n + 1): t = a0 + da * k / n; out.append(cen + r2 * np.array([math.cos(t), math.sin(t)]))
    return np.array(out)


def fillet3(pts, r, n=6):
    """Rundar böjarna i en 3D-linje (rör med böjda hörn, som en riktig bur)."""
    P = [np.asarray(p, float) for p in pts]; out = [P[0]]
    for i in range(1, len(P) - 1):
        p0, p1, p2 = P[i - 1], P[i], P[i + 1]; a = nrm(p0 - p1); b = nrm(p2 - p1); ang = math.acos(np.clip(np.dot(a, b), -1, 1))
        if ang > math.pi - 1e-3: out.append(p1); continue
        d = min(r / math.tan(ang / 2), 0.45 * np.linalg.norm(p0 - p1), 0.45 * np.linalg.norm(p2 - p1)); t0 = p1 + a * d; t1 = p1 + b * d
        for k in range(n + 1):  # kvadratisk Bézier genom hörnet ger en mjuk böj
            t = k / n; out.append((1 - t) ** 2 * t0 + 2 * (1 - t) * t * p1 + t * t * t1)
    out.append(P[-1]); return np.array(out)


def frames(path, up=None):
    """Parallellförflyttade ramar längs en linje: tangent, normal, binormal."""
    path = np.asarray(path, float); Tn = nrm(np.gradient(path, axis=0))
    u = np.asarray(up if up is not None else ((0, 1, 0) if abs(Tn[0][1]) < 0.9 else (1, 0, 0)), float)
    n0 = nrm(u - Tn[0] * np.dot(u, Tn[0])); Ns = [n0]
    for i in range(1, len(path)):
        n = Ns[-1] - Tn[i] * np.dot(Ns[-1], Tn[i]); Ns.append(nrm(n))
    Ns = np.array(Ns); return Tn, Ns, np.cross(Tn, Ns)


def sweep(m, path, prof, up=None, caps=True, closed_prof=True):
    """Sveper en 2D-profil (punkter (a, b) i ramens normal/binormal) längs en 3D-linje."""
    path = np.asarray(path, float); prof = np.asarray(prof, float)
    if closed_prof: prof = np.vstack([prof, prof[:1]])
    Tn, Nn, Bn = frames(path, up)
    P = path[None, :, :] + prof[:, 0, None, None] * Nn[None] + prof[:, 1, None, None] * Bn[None]
    # normaler: profilens utåtriktning (vinkelrät mot profilkurvan) i varje ram
    dp = np.gradient(prof, axis=0)
    if closed_prof: dp[0] = dp[-1] = prof[1] - prof[-2]
    on = np.stack([dp[:, 1], -dp[:, 0]], 1)
    cen = prof[:-1].mean(0) if closed_prof else prof.mean(0)
    if np.mean(np.sum(on * (prof - cen), 1)) < 0: on = -on
    N = on[:, 0, None, None] * Nn[None] + on[:, 1, None, None] * Bn[None]
    grid(m, P, N)
    if caps and closed_prof:
        for k, s in ((0, -1), (len(path) - 1, 1)):
            ring = P[:-1, k]; c = ring.mean(0); nn = Tn[k] * s
            Pc = np.vstack([c, ring]); Nc = np.repeat(nn[None], len(Pc), 0); I = []
            for i in range(len(ring)):
                j = (i + 1) % len(ring); I += [0, 1 + i, 1 + j] if s > 0 else [0, 1 + j, 1 + i]
            Tc = np.stack([np.dot(Pc - c, Nn[k]), np.dot(Pc - c, Bn[k])], 1); m.add(Pc, Nc, Tc, I)


def circle(r, n=14):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False); return np.stack([np.cos(t) * r, np.sin(t) * r], 1)


def tube(m, pts, r, n=14, bend=0.0, caps=True):
    path = fillet3(pts, bend) if bend > 0 and len(pts) > 2 else np.array([np.linspace(pts[0][k], pts[-1][k], 2) for k in range(3)]).T if len(pts) == 2 else np.asarray(pts, float)
    if len(path) == 2: path = np.array([path[0] + (path[1] - path[0]) * t for t in np.linspace(0, 1, 4)])
    sweep(m, path, circle(r, n), caps=caps)


def lathe(m, prof, c, axis, n=28, raw_uv=None):
    """Rotationskropp: prof = [(radie, längs axeln)], runt axeln genom c."""
    c = np.asarray(c, float); ax = nrm(axis); t = np.array([0, 1, 0]) if abs(ax[1]) < 0.9 else np.array([1, 0, 0])
    e1 = nrm(np.cross(ax, t)); e2 = np.cross(ax, e1); prof = np.asarray(prof, float)
    th = np.linspace(0, 2 * math.pi, n + 1)
    E = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
    P = c + prof[None, :, 0, None] * E[:, None, :] + prof[None, :, 1, None] * ax
    # normaler ur profilens lutning
    dp = np.gradient(prof, axis=0); on = np.stack([dp[:, 1], -dp[:, 0]], 1); on = nrm(on)
    N = on[None, :, 0, None] * E[:, None, :] + on[None, :, 1, None] * ax
    T = None
    if raw_uv is not None: T = raw_uv(th, prof)
    grid(m, P, N, T, flip=False)


def disc(m, c, nrm_, r, n=32, uv=None, up=(0, 1, 0)):
    """Platt skiva vänd åt nrm_. uv(x, y) → (u, v) med x åt höger och y uppåt sett framifrån."""
    c = np.asarray(c, float); d = nrm(nrm_); upv = np.asarray(up, float); upv = nrm(upv - d * np.dot(upv, d)); rt = np.cross(upv, d)
    th = np.linspace(0, 2 * math.pi, n, endpoint=False); xs = np.cos(th) * r; ys = np.sin(th) * r
    P = np.vstack([c, c + xs[:, None] * rt + ys[:, None] * upv]); N = np.repeat(d[None], len(P), 0)
    X = np.concatenate([[0], xs]); Y = np.concatenate([[0], ys])
    T = np.stack(uv(X, Y), 1) if uv else np.stack([X, Y], 1)
    I = []
    for i in range(n): I += [0, 1 + (i + 1) % n, 1 + i]
    # kontrollera vridningen: normalen ska vara d
    a, b, cc = P[I[0]], P[I[1]], P[I[2]]
    if np.dot(np.cross(b - a, cc - a), d) < 0: I = [I[k] for k in range(len(I)) for _ in [0]][::-1]
    m.add(P, N, T, I)


def quadpatch(m, p0, ex, ey, w, h, uv=(0, 0, 1, 1)):
    """Platt rektangel (atlasbild): hörn p0 (nere till vänster sett framifrån), ex åt höger, ey uppåt."""
    p0 = np.asarray(p0, float); ex = nrm(ex); ey = nrm(ey); n_ = np.cross(ex, ey)
    P = [p0, p0 + ex * w, p0 + ex * w + ey * h, p0 + ey * h]; u0, v0, u1, v1 = uv
    T = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]
    m.add(P, [n_] * 4, T, [0, 1, 2, 0, 2, 3])


def strap(m, pts, w, side, t=0.003):
    """Bälte: band längs pts, bredd w; UV: u tvärs över (0–1), v längs bandet (en upprepning per 0,25 m)."""
    path = np.asarray(pts, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    Tn = nrm(np.gradient(path, axis=0)); s = np.asarray(side, float); S = nrm(s - Tn * np.sum(Tn * s, 1, keepdims=True)); Nn = np.cross(Tn, S)
    for sg, off in ((1, t), (-1, -t)):
        P = np.stack([path - S * w / 2 + Nn * off, path + S * w / 2 + Nn * off], 1)
        T = np.stack([np.stack([np.zeros_like(L), L / 0.25], 1), np.stack([np.ones_like(L), L / 0.25], 1)], 1)
        grid(m, P, np.repeat((Nn * sg)[:, None, :], 2, 1), T, flip=sg < 0)


def sphere(m, c, r, n=12):
    prof = [(r * math.sin(a), -r * math.cos(a)) for a in np.linspace(0, math.pi, n // 2 + 1)]
    prof[0] = (1e-5, -r); prof[-1] = (1e-5, r); lathe(m, prof, c, (0, 1, 0), n)


# ---------------------------------------------------------------- framrutan och greenhouse-måtten
WS_B = np.array([0.62, 0.80]); WS_T = np.array([0.13, 1.268])      # rutans nederkant och överkant (x, y)
WS_N = nrm(np.array([WS_B[1] - WS_T[1], WS_T[0] - WS_B[0]]) * -1)  # utåt/framåt
WS_N = np.array([abs(WS_N[0]), abs(WS_N[1])])
zl = lambda a: -0.76 + 0.06 * a; zr = lambda a: 0.84 - 0.06 * a
ROOF_Y = 1.288; ROOF_EDGE = 1.240; BELT = 0.80; XB = -0.52      # takets mitt, takkant, bältlinje, B-stolpe


def ws_pt(a, z, inset=0.0):
    p = WS_B + (WS_T - WS_B) * a; zz = (z - ZC) / 0.82
    bulge = 0.025 * (1 - zz * zz) + 0.012 * math.sin(math.pi * a)
    q = p + WS_N * (bulge - inset); return np.array([q[0], q[1], z])


# --- framrutan (glas, UV för rutsmutsen) ---
wsm = M('windshield', 'glass'); A_ = np.linspace(0, 1, 9); U_ = np.linspace(0, 1, 17)
P = np.array([[ws_pt(a, zl(a) + (zr(a) - zl(a)) * u) for a in A_] for u in U_])
T = np.array([[(u, a) for a in A_] for u in U_])
grid(wsm, P, None, T, flip=True)

# --- motorhuven (bara när bilmodellens egen front saknas) ---
hd = M('hood', 'paint'); xs = np.linspace(WS_B[0] - 0.02, 1.58, 12); zs = np.linspace(-0.82, 0.90, 19)
def hood_y(x, z):
    u = (x - 0.58) / 1.0; zz = (z - ZC) / 0.86
    return BELT - 0.004 - 0.075 * u ** 1.4 + 0.028 * (1 - zz * zz) + 0.018 * zz ** 8 - 0.05 * ss(0.85, 1.0, u)
P = np.array([[(x, hood_y(x, z), z) for z in zs] for x in xs]); grid(hd, P, flip=False)
nn = np.array([[0, 0, 0]])
P = np.array([[(1.58 + 0.03 * k, hood_y(1.58, z) - 0.05 * k, z) for z in zs] for k in (0, 1, 2)]); grid(hd, P, flip=False)
blk = M('hood', 'black')                                                  # torkarna vilar vid rutans nederkant
for z0, z1 in ((-0.62, 0.02), (0.06, 0.66)):
    a = np.array([WS_B[0] + 0.035, BELT + 0.022, z0]); b = np.array([WS_B[0] + 0.01, BELT + 0.04, z1])
    rbox(blk, (a + b) / 2, (b - a, (0, 1, 0.0), np.cross(b - a, (0, 1, 0))), (np.linalg.norm(b - a) / 2, 0.006, 0.010), 0.004, 2, 1)
    lathe(blk, [(1e-4, -0.012), (0.014, -0.012), (0.014, 0.004), (1e-4, 0.006)], a + np.array([0.02, -0.01, 0]), (0, 1, 0), 12)

# --- innertaket (klädsel) med solskydd, takbelysning och handtag ---
rf = M('roof', 'headliner')
xs = np.linspace(WS_T[0] - 0.03, -1.92, 16); zs = np.linspace(-0.785, 0.865, 19)
def roof_y(x, z):
    zz = (z - ZC) / 0.825; front = ss(0.0, 0.09, WS_T[0] - 0.03 - x)
    return ROOF_EDGE + (ROOF_Y - ROOF_EDGE) * (1 - zz ** 4) - 0.035 * (1 - front) - 0.03 * ss(-1.75, -1.92, -x) * 0
P = np.array([[(x, roof_y(x, z), z) for z in zs] for x in xs]); grid(rf, P, flip=True)
# överkanten av framrutan: rundad list som klädseln viker sig över
hdr = np.array([ws_pt(1.0, z, 0.01) + np.array([-0.015, -0.006, 0]) for z in np.linspace(zl(1) - 0.02, zr(1) + 0.02, 24)])
sweep(rf, hdr, fillet([(0.0, 0.012), (-0.035, 0.0), (-0.03, -0.045), (0.006, -0.04)], [0.006, 0.015, 0.012, 0.006], 3), up=(1, 0, 0), caps=True)
vs = M('roof', 'visor')
for z0, z1 in ((-0.66, -0.21), (0.29, 0.74)):                              # solskydden, uppfällda mot taket
    rbox(vs, (WS_T[0] - 0.095, ROOF_Y - 0.032 - 0.02 * abs((z0 + z1) / 2 - ZC), (z0 + z1) / 2), ((1, -0.08, 0), (0.08, 1, 0), (0, 0, 1)), (0.085, 0.009, (z1 - z0) / 2), 0.008, 2, 1)
    tube(M('roof', 'black'), [(WS_T[0] - 0.02, ROOF_Y - 0.03, z1 + (0.02 if z1 > 0 else 0.02)), (WS_T[0] - 0.02, ROOF_Y - 0.022, z1 + 0.04)], 0.005, 8)
    rbox(M('roof', 'visor'), (WS_T[0] - 0.03, ROOF_Y - 0.03, z0 - 0.025), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.012, 0.008, 0.012), 0.005, 2, 0)
rbox(M('roof', 'visor'), (-0.66, ROOF_Y - 0.012, ZC), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.07, 0.012, 0.11), 0.010, 2, 1)   # takbelysningen
rbox(M('roof', 'lens'), (-0.66, ROOF_Y - 0.023, ZC), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.05, 0.004, 0.08), 0.004, 2, 1)
gh = [(-0.08, ROOF_EDGE - 0.035, 0.80), (-0.06, ROOF_EDGE - 0.085, 0.79), (-0.30, ROOF_EDGE - 0.085, 0.79), (-0.28, ROOF_EDGE - 0.035, 0.80)]
tube(M('roof', 'visor'), gh, 0.011, 10, bend=0.03)                        # handtaget över passagerardörren
# backspegeln i rutans överkant
mp = ws_pt(0.96, ZC, 0.012); mb = np.array([mp[0] - 0.05, mp[1] - 0.075, ZC])
tube(M('roof', 'black'), [mp, mb + np.array([0.015, 0.02, 0])], 0.008, 10)
mdir = nrm(np.array([-1.0, 0.04, -0.34]))                                  # vänd mot föraren
mz = nrm(np.cross(mdir, (0, 1, 0))); my = np.cross(mz, mdir)
rbox(M('roof', 'black'), mb, (mdir, my, mz), (0.014, 0.030, 0.105), 0.012, 2, 1)
rbox(M('roof', 'mirror'), mb + mdir * 0.010, (mdir, my, mz), (0.006, 0.024, 0.097), 0.008, 2, 1)

# --- A-stolparnas klädsel, B-stolpar, takkantens list och dörrkarmarnas överkant ---
tr2 = M('roof', 'trim')
for side in (-1, 1):
    zf = zl if side < 0 else zr
    path = np.array([ws_pt(a, zf(a) + side * 0.006, 0.004) for a in np.linspace(-0.02, 1.0, 14)])
    prof = fillet([(-0.08, -0.004), (0.022, -0.004), (0.015, 0.035), (-0.03, 0.052), (-0.085, 0.03)], [0.004, 0.012, 0.025, 0.02, 0.012], 4)
    # profilen: a = åt sidan (ut mot dörren är negativt för vänster), b = in i kupén
    Tn, Nn, Bn = frames(path, up=(0, 0, 1))
    lat = np.array([0, 0, side]); inw = -np.array([WS_N[0], WS_N[1], 0])
    P = np.array([[p + (-pr[0]) * lat * 1 + pr[1] * inw for p in path] for pr in np.vstack([prof, prof[:1]])])
    grid(tr2, P, flip=side < 0)
    # B-stolpen (klädd) från bältlinjen upp till taket
    zb = -0.775 if side < 0 else mirz(-0.775)
    rbox(tr2, (XB, (BELT + ROOF_EDGE) / 2 - 0.01, zb + side * -0.012), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.06, (ROOF_EDGE - BELT) / 2 + 0.01, 0.022), 0.018, 2, 1)
    # takkanten ovanför dörren (klädd list) från A-stolpens topp till B-stolpen och bakåt
    zz = (-0.785 if side < 0 else 0.865)
    rail = np.array([(x, ROOF_EDGE - 0.012, zz - side * 0.004) for x in np.linspace(WS_T[0] - 0.02, -1.90, 12)])
    sweep(tr2, rail, fillet([(-0.03, 0.0), (0.02, 0.0), (0.02, 0.025), (-0.03, 0.03)], [0.006, 0.01, 0.01, 0.006], 3), up=(0, 1, 0))
    # dörrkarmens överkant (lackerad), synlig i sidorutan
    pf = [ws_pt(1.0, zf(1.0), 0.0) + np.array([-0.02, -0.05, side * 0.02]), (XB + 0.06, ROOF_EDGE - 0.055, zz + side * 0.02)]
    tube(M('shell', 'paint'), pf, 0.016, 10)

# --- golv, tunnel, trösklar, torpedvägg, bakre skott ---
sh = M('shell', 'paint')
xs = np.linspace(-1.95, 0.56, 12); zs = np.linspace(-0.80, 0.88, 22)
rib = lambda z: 0.006 * np.clip(np.sin((z - ZC) * 38), 0.3, 1) - 0.004
P = np.array([[(x, 0.21 + rib(z), z) for z in zs] for x in xs]); grid(sh, P, flip=True)
P = np.array([[(0.56 + 0.24 * t, 0.21 + 0.27 * t, z) for z in zs] for t in np.linspace(0, 1, 3)]); grid(sh, P, flip=True)   # fotutrymmets lutning
P = np.array([[(0.80, 0.48 + 0.16 * t, z) for z in zs] for t in np.linspace(0, 1, 3)]); grid(sh, P, flip=False)            # torpedväggen
tp = fillet([(-0.135, 0.0), (0.135, 0.0), (0.11, 0.13), (-0.11, 0.13)], [0.0, 0.04, 0.07, 0.07], 5)                        # kardantunneln
tpath = np.array([(x, 0.205 + 0.05 * ss(0.15, 0.55, x), ZC + 0.015) for x in np.linspace(-1.35, 0.70, 10)])
Tn, Nn, Bn = frames(tpath, up=(0, 1, 0))
P = np.array([[p + pr[0] * np.array([0, 0, 1]) + pr[1] * np.array([0, 1, 0]) for p in tpath] for pr in np.vstack([tp, tp[:1]])])
grid(sh, P, flip=True)
for side in (-1, 1):                                                                                                        # trösklarna
    zz = -0.79 if side < 0 else mirz(-0.79)
    sweep(sh, np.array([(x, 0.27, zz) for x in np.linspace(-1.95, 0.70, 10)]), fillet([(-0.06, -0.07), (0.06, -0.07), (0.06, 0.06), (-0.06, 0.06)], [0.01, 0.02, 0.035, 0.02], 4), up=(0, 1, 0))
    rbox(M('floor', 'tread'), (0.02, 0.334, zz - side * 0.005), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.50, 0.003, 0.045), 0.003, 2, 0)  # instegslisten
rbox(sh, (-1.90, 0.62, ZC), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.03, 0.42, 0.84), 0.03, 2, 1)                              # bakre skottet
rbox(sh, (-2.02, 0.92, ZC), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.10, 0.02, 0.84), 0.015, 2, 1)                             # hatthyllan
for x in (-0.80, 0.50):                                                                                                     # burens fästplattor
    for z in (-0.66, 0.74): rbox(M('floor', 'alu'), (x, 0.218, z), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.075, 0.006, 0.075), 0.004, 2, 0)
# gummimattor på förar- och passagerarsidan
for zc_ in (-0.31, 0.42):
    rbox(M('floor', 'mat'), (0.30, 0.218, zc_), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.25, 0.004, 0.21), 0.02, 2, 0)
    sl = nrm(np.array([0.24, 0.27, 0])); rbox(M('floor', 'mat'), (0.64, 0.30, zc_), (sl, np.cross((0, 0, 1), sl) * -1, (0, 0, 1)), (0.10, 0.004, 0.21), 0.02, 2, 1)
rbox(M('floor', 'tread'), (0.62, 0.30, -0.56), (sl, np.cross((0, 0, 1), sl) * -1, (0, 0, 1)), (0.08, 0.006, 0.045), 0.006, 2, 1)   # fotstödet

# --- instrumentbrädan ---
dk = M('dash', 'dash')
prof = fillet([(0.68, 0.58), (0.45, 0.58), (0.39, 0.605), (0.362, 0.70), (0.356, 0.775), (0.39, 0.815), (0.62, BELT + 0.008), (0.68, BELT + 0.004)],
              [0, 0.03, 0.04, 0.03, 0.035, 0.04, 0.012, 0], 4)
path = np.array([(0, 0, z) for z in np.linspace(-0.80, 0.88, 9)])
P = np.array([[(pr[0], pr[1], p[2]) for p in path] for pr in np.vstack([prof, prof[:1]])]); grid(dk, P, flip=False)
for z, s_ in ((-0.80, -1), (0.88, 1)):                                                                                       # gavlarna
    c = np.array([prof[:, 0].mean(), prof[:, 1].mean(), z]); Pc = np.vstack([c, [(p[0], p[1], z) for p in prof]]); I = []
    for i in range(len(prof)): j = (i + 1) % len(prof); I += [0, 1 + i, 1 + j] if s_ < 0 else [0, 1 + j, 1 + i]
    dk.add(Pc, np.repeat([[0, 0, s_]], len(Pc), 0), Pc[:, :2], I)
# instrumenthuset och skärmen över mätarna
rbox(dk, (0.366, 0.79, -0.27), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.040, 0.085, 0.215), 0.025, 2, 1)
vis = fillet([(0.285, 0.880), (0.292, 0.898), (0.36, 0.915), (0.46, 0.900), (0.46, 0.872), (0.335, 0.876)], [0.004, 0.006, 0.04, 0.01, 0.01, 0.02], 4)
path = np.array([(0, 0, z) for z in np.linspace(-0.505, -0.035, 18)])
taper = lambda z: ss(-0.505, -0.44, z) * ss(-0.035, -0.10, z)                 # skärmen avrundas mot ändarna
P = np.array([[(0.46 + (pr[0] - 0.46) * (0.35 + 0.65 * taper(p[2])), 0.872 + (pr[1] - 0.872) * (0.45 + 0.55 * taper(p[2])), p[2]) for p in path] for pr in np.vstack([vis, vis[:1]])])
grid(dk, P, flip=False)
# mittkonsolen med ventiler, brytarpanel och huvudströmbrytare
rbox(dk, (0.47, 0.60, ZC + 0.025), ((1, -0.12, 0), (0.12, 1, 0), (0, 0, 1)), (0.13, 0.23, 0.12), 0.035, 2, 1)
for zc_ in (ZC - 0.035, ZC + 0.085):
    rbox(M('dash', 'black'), (0.345, 0.775, zc_), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.012, 0.03, 0.052), 0.008, 2, 1)
    for k in range(5): rbox(M('dash', 'dash'), (0.336, 0.756 + k * 0.0095, zc_), ((1, 0.35, 0), (-0.35, 1, 0), (0, 0, 1)), (0.006, 0.0016, 0.046), 0.0012, 1, 0)
quadpatch(M('dash', 'switch'), (0.3395, 0.618, ZC - 0.075), (0, 0, 1), (0.12, 1, 0), 0.20, 0.05)
for i in range(6):                                                                                                         # vippbrytarna
    z = ZC - 0.075 + 0.20 * (i + 0.5) / 6; p0 = np.array([0.336, 0.652, z])
    tube(M('dash', 'alu'), [p0, p0 + np.array([-0.022, 0.006, 0])], 0.0025, 8); sphere(M('dash', 'black'), p0 + np.array([-0.023, 0.006, 0]), 0.004, 8)
kp = np.array([0.329, 0.545, ZC + 0.025])
disc(M('dash', 'kill'), kp, (-1, 0, 0), 0.032, 32, uv=lambda X, Y: (0.5 + X / 0.064, 0.5 - Y / 0.064))
lathe(M('dash', 'red'), [(1e-4, -0.004), (0.016, -0.004), (0.016, -0.016), (0.012, -0.022), (1e-4, -0.022)], kp, (1, 0, 0), 20)
rbox(M('dash', 'red'), kp + np.array([-0.03, 0, 0]), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.008, 0.024, 0.007), 0.005, 2, 1)
# runda ventiler i brädans ändar och handskfacket
for z in (-0.715, mirz(-0.715) - 0.02):
    vc = np.array([0.358, 0.785, z])
    lathe(dk, [(0.026, 0.004), (0.040, 0.0), (0.043, -0.008), (0.036, -0.012), (0.028, -0.004)], vc, (-1, 0.05, 0), 28)
    disc(M('dash', 'black'), vc + np.array([0.012, 0, 0]), (-1, 0, 0), 0.028, 24)
    for k in (-1, 0, 1): rbox(M('dash', 'black'), vc + np.array([0.004, k * 0.012, 0]), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.008, 0.0015, 0.026), 0.001, 1, 0)
rbox(M('dash', 'dash2'), (0.376, 0.715, 0.50), ((1, 0.25, 0), (-0.25, 1, 0), (0, 0, 1)), (0.010, 0.058, 0.215), 0.012, 2, 1)
rbox(M('dash', 'alu'), (0.364, 0.752, 0.50), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.006, 0.008, 0.035), 0.004, 2, 1)
# rattstångens kåpa och spakarna
cd = np.array([math.cos(TILT), math.sin(TILT), 0]); cz = np.array([0, 0, 1]); cy = np.cross(cz, cd)
tube(M('dash', 'black'), [WHEEL_C + cd * 0.05, WHEEL_C + cd * 0.20], 0.022, 14)
rbox(dk, WHEEL_C + cd * 0.19, (cd, cy, cz), (0.075, 0.048, 0.058), 0.035, 3, 1)
for s_ in (-1, 1):
    a = WHEEL_C + cd * 0.135 + cz * s_ * 0.055; b = a + cz * s_ * 0.10 + cy * -0.02 + cd * -0.02
    tube(M('dash', 'black'), [a, b], 0.0055, 8); lathe(M('dash', 'black'), [(1e-4, 0), (0.009, 0.004), (0.009, 0.03), (1e-4, 0.036)], b, cz * s_, 12)

# mätartavlorna (atlas: hastighet, varv, temperatur, olja), infattningar och djupa ringar ned i instrumenthuset
GZ = ((0.304, 0.769, -0.398, 0.050), (0.31, 0.798, -0.215, 0.060), (0.312, 0.806, -0.299, 0.034), (0.312, 0.806, -0.133, 0.034))
for k, (x, y, z, r) in enumerate(GZ):
    fx = x + 0.006; c = np.array([fx, y, z])
    disc(M('gauges', 'gauge'), c, (-1, 0, 0), r, 40, uv=lambda X, Y, k=k, r=r: ((k + 0.5 + X / (2 * r) * 0.94) / 4, 0.5 - Y / (2 * r) * 0.94))
    lathe(M('gauges', 'bezel'), [(r - 0.001, -0.002), (r + 0.005, -0.003), (r + 0.007, 0.0), (r + 0.006, 0.006), (r + 0.004, 0.326 - fx)], c, (1, 0, 0), 28)
    lathe(M('gauges', 'black'), [(r + 0.0005, 0.0005), (r + 0.0005, 0.326 - fx + 0.002)], c, (1, 0, 0), 28)

# --- dörrarnas insida ---
for side in (-1, 1):
    zw = -0.792 if side < 0 else mirz(-0.792); s_ = -side                          # s_ = inåt i kupén
    def zin(d): return zw + s_ * d
    rbox(M('trim', 'trim'), (0.02, 0.555, zin(0.0)), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.55, 0.29, 0.022), 0.02, 2, 1)
    rail = np.array([(x, BELT - 0.006, zin(0.004)) for x in np.linspace(XB - 0.02, 0.60, 12)])
    sweep(M('trim', 'dash'), rail, fillet([(-0.025, -0.03), (0.025, -0.03), (0.02, 0.02), (-0.03, 0.01)], [0.006, 0.012, 0.015, 0.01], 3), up=(0, 1, 0))
    rbox(M('trim', 'dash'), (-0.04, 0.605, zin(0.035)), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.21, 0.026, 0.035), 0.022, 2, 1)          # armstödet
    rbox(M('trim', 'dash'), (0.22, 0.345, zin(0.022)), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.30, 0.035, 0.018), 0.014, 2, 1)          # kartfacket
    rbox(M('trim', 'alu'), (0.30, 0.68, zin(0.024)), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.035, 0.010, 0.005), 0.004, 2, 1)           # dörröppnaren
    rbox(M('trim', 'black'), (0.30, 0.68, zin(0.020)), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.05, 0.020, 0.003), 0.008, 2, 1)
    wc = np.array([0.06, 0.47, zin(0.024)])                                                                                          # fönstervevar
    lathe(M('trim', 'black'), [(1e-4, 0), (0.022, 0), (0.024, 0.008), (0.012, 0.014), (1e-4, 0.016)], wc, (0, 0, s_), 18)
    arm = wc + np.array([0, 0, s_ * 0.012]); end = arm + np.array([0.075, 0.03, 0])
    rbox(M('trim', 'black'), (arm + end) / 2, (end - arm, (-(end - arm)[1], (end - arm)[0], 0), (0, 0, 1)), (np.linalg.norm(end - arm) / 2, 0.009, 0.004), 0.004, 2, 1)
    lathe(M('trim', 'black'), [(1e-4, 0), (0.010, 0.002), (0.011, 0.03), (0.008, 0.038), (1e-4, 0.04)], end, (0, 0, s_), 14)
    disc(M('trim', 'speaker'), (0.40, 0.42, zin(0.0235)), (0, 0, s_), 0.062, 32, uv=lambda X, Y: (X / 0.05, Y / 0.05))
    lathe(M('trim', 'dash'), [(0.060, 0), (0.068, 0.004), (0.068, 0.008), (0.060, 0.006)], (0.40, 0.42, zin(0.021)), (0, 0, s_), 32)

# --- stolen (skålstol) och bältena ---
ZS = -0.31
sp = fillet3([(-0.03, 0.385, 0), (-0.57, 0.315, 0), (-0.74, 1.045, 0)], 0.16, 8)
sp = np.array([sp[0] + (sp[1] - sp[0]) * t for t in np.linspace(0, 1, 5)][:-1] + list(sp[1:-1]) + [sp[-2] + (sp[-1] - sp[-2]) * t for t in np.linspace(0, 1, 7)])
Ls = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sp, axis=0), axis=1))]); Ls /= Ls[-1]
tg = nrm(np.gradient(sp, axis=0)); up_ = np.stack([tg[:, 1], -tg[:, 0], np.zeros(len(sp))], 1); up_ = up_ * np.sign(up_[:1, 1])
def seat_w(t): return 0.235 + 0.025 * ss(0.30, 0.55, t) - 0.045 * ss(0.85, 1.0, t)
def seat_h(t): return 0.085 + 0.07 * ss(0.35, 0.6, t) + 0.04 * ss(0.85, 1.0, t)
def seat_pt(i, s, off=0.0, wk=1.0):
    t = Ls[i]; w = seat_w(t) * wk; bol = max(0.0, abs(s) - 0.52) / 0.48
    return sp[i] + up_[i] * (seat_h(t) * bol ** 1.7 - 0.02 * (1 - bol) * ss(0.0, 0.2, t) + off) + np.array([0, 0, ZS + s * w])
for mat, s0, s1 in (('fabric', -0.5, 0.5), ('seat', 0.5, 1.0), ('seat', -1.0, -0.5)):
    ss_ = np.linspace(s0, s1, 9 if mat == 'fabric' else 8)
    P = np.array([[seat_pt(i, s) for i in range(len(sp))] for s in ss_]); grid(M('seat', mat), P, flip=True)
P = np.array([[seat_pt(i, s, -0.045, 1.06) for i in range(len(sp))] for s in np.linspace(-1, 1, 17)]); grid(M('seat', 'seat'), P, flip=False)   # skalets baksida
for s in (-1, 1):                                                                                                                      # kanterna
    P = np.array([[seat_pt(i, s * (1 - 0.0 * k), -0.045 * k, 1 + 0.06 * k) for i in range(len(sp))] for k in np.linspace(0, 1, 4)])
    grid(M('seat', 'seat'), P, flip=s > 0)
for i in (0, len(sp) - 1):                                                                                                             # framkant och topp
    P = np.array([[seat_pt(i, s, -0.045 * k, 1 + 0.06 * k) for s in np.linspace(-1, 1, 17)] for k in np.linspace(0, 1, 4)])
    grid(M('seat', 'seat'), P, flip=i == 0)
it = len(sp) - 3
for s in (-0.13, 0.13):                                                                                                                # bältesslitsarna
    c = seat_pt(it, s, 0.004); rbox(M('seat', 'black'), c, (tg[it], up_[it], (0, 0, 1)), (0.03, 0.004, 0.022), 0.004, 2, 1)
for s in (-1, 1):                                                                                                                      # stolens fästen
    rbox(M('seat', 'alu'), (-0.32, 0.30, ZS + s * 0.255), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.20, 0.07, 0.004), 0.01, 2, 0)
    rbox(M('seat', 'black'), (-0.32, 0.225, ZS + s * 0.255), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.26, 0.012, 0.02), 0.006, 2, 0)
belt = M('seat', 'belt'); buckle = np.array([-0.30, 0.44, ZS]); top = seat_pt(len(sp) - 2, 0, 0.02)
for s in (-1, 1):
    strap(belt, [(-0.80, 0.95, ZS + s * 0.10), top + np.array([0.0, 0.01, s * 0.10]), top + np.array([0.16, -0.12, s * 0.105]), (-0.36, 0.74, ZS + s * 0.10), buckle + np.array([0.0, 0.05, s * 0.05])], 0.048, (0, 0, 1))
    strap(belt, [(-0.52, 0.36, ZS + s * 0.25), (-0.42, 0.42, ZS + s * 0.17), buckle + np.array([0.0, 0.0, s * 0.045])], 0.048, (0, 1, 0))
    rbox(M('seat', 'alu'), top + np.array([0.11, -0.08, s * 0.105]), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.014, 0.024, 0.03), 0.004, 2, 1)
strap(belt, [(-0.18, 0.37, ZS), (-0.25, 0.40, ZS), buckle], 0.048, (0, 0, 1))
lathe(M('seat', 'alu'), [(1e-4, -0.008), (0.032, -0.008), (0.034, 0.0), (0.03, 0.008), (1e-4, 0.01)], buckle + np.array([0.012, 0.004, 0]), (1, 0.4, 0), 24)

# --- störtburen: böjda rör, svetsknutar, skumgummiskydd ---
cg = M('cage', 'cage'); R = 0.021
def apil(a, z): p = WS_B + (WS_T - WS_B) * a - WS_N * (0.075 - 0.032 * a); return (p[0], p[1], z)
FRONT = [(0.50, 0.215, -0.66), apil(0.12, -0.66), apil(1.0, -0.62), apil(1.0, 0.70), apil(0.12, 0.74), (0.50, 0.215, 0.74)]
MAIN = [(-0.80, 0.215, -0.66), (-0.80, 1.205, -0.64), (-0.80, 1.205, 0.72), (-0.80, 0.215, 0.74)]
tube(cg, FRONT, R, 12, bend=0.10, caps=False); tube(cg, MAIN, R, 12, bend=0.14, caps=False)
FL, FR, ML, MR = np.array(FRONT[2]), np.array(FRONT[3]), np.array(MAIN[1]), np.array(MAIN[2])
for a, b in ((FL, ML), (FR, MR), (FR, ML), ((-0.80, 0.215, -0.66), MR),
             ((-0.80, 0.30, -0.70), (0.48, 0.64, -0.70)), ((-0.80, 0.64, -0.70), (0.48, 0.30, -0.70)), ((-0.80, 0.47, 0.78), (0.48, 0.47, 0.78)),
             ((-0.80, 0.95, -0.645), (-0.80, 0.95, 0.725)), (ML, (-1.60, 0.40, -0.62)), (MR, (-1.60, 0.40, 0.70))):
    tube(cg, [a, b], R, 12, caps=False)
for p in (FL, FR, ML, MR, (-0.80, 0.30, -0.70), (-0.80, 0.64, -0.70), (0.48, 0.30, -0.70), (0.48, 0.64, -0.70), (-0.80, 0.47, 0.78), (0.48, 0.47, 0.78),
          (-0.80, 0.95, -0.645), (-0.80, 0.95, 0.725), (-0.68, 0.58, -0.70) , (-1.60, 0.40, -0.62), (-1.60, 0.40, 0.70)):
    sphere(cg, p, R * 1.22, 10)
fm = M('cage', 'foam')                                                                                                    # skumgummiskydd vid huvudet
tube(fm, [FL + (ML - FL) * 0.06, FL + (ML - FL) * 0.92], 0.034, 16)
a0 = np.array(apil(0.55, -0.66)); a1 = np.array(apil(0.93, -0.625)); tube(fm, [a0, a1], 0.034, 16)
for p, d in ((FL + (ML - FL) * 0.06, ML - FL), (FL + (ML - FL) * 0.92, ML - FL), (a0, a1 - a0), (a1, a1 - a0)):
    lathe(M('cage', 'black'), [(0.0355, -0.012), (0.0355, 0.012)], p, d, 18)

# --- pedaler, växelspak, handbroms, brandsläckare ---
for z, tall in ((-0.44, 0), (-0.33, 0), (-0.215, 1)):
    tube(M('misc', 'black'), [(0.70, 0.62, z), (0.68, 0.50, z), (0.615, 0.36 + 0.02 * tall, z)], 0.008, 8, bend=0.05)
    n_ = nrm(np.array([-1, 0.35, 0])); up2 = np.cross((0, 0, 1), n_) * -1
    rbox(M('misc', 'tread'), (0.606, 0.335 + 0.03 * tall, z), (n_, -up2, (0, 0, 1)), (0.006, 0.042 + 0.035 * tall, 0.034), 0.005, 2, 0)
gb = np.array([0.08, 0.37, ZC + 0.03])                                                                                    # växelspaken
lathe(M('misc', 'leather'), [(0.075, 0.0), (0.072, 0.012), (0.060, 0.03), (0.050, 0.045), (0.044, 0.06), (0.034, 0.08), (0.026, 0.10), (0.017, 0.125), (0.012, 0.135)], gb, (-0.2, 1, 0), 24)
rbox(M('misc', 'dash'), gb + np.array([0, -0.004, 0]), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.095, 0.01, 0.085), 0.01, 2, 0)
gt = gb + nrm(np.array([-0.2, 1, 0])) * 0.27
tube(M('misc', 'alu'), [gb + nrm(np.array([-0.2, 1, 0])) * 0.12, gt], 0.0075, 10)
lathe(M('misc', 'black'), [(1e-4, -0.028), (0.016, -0.026), (0.026, -0.012), (0.028, 0.004), (0.022, 0.02), (1e-4, 0.029)], gt + np.array([0, 0.02, 0]), (0, 1, 0), 20)
hb0 = np.array([-0.12, 0.37, ZC - 0.075]); hb1 = np.array([-0.03, 0.80, ZC - 0.075])                                     # hydraulisk handbroms
lathe(M('misc', 'alu'), [(1e-4, -0.06), (0.02, -0.06), (0.02, 0.07), (1e-4, 0.07)], hb0 + np.array([0.04, 0.0, 0]), (1, 0, 0), 16)
lathe(M('misc', 'lens'), [(1e-4, 0), (0.017, 0), (0.018, 0.045), (0.012, 0.05), (1e-4, 0.052)], hb0 + np.array([0.08, 0.015, 0]), (0, 1, 0), 16)
tube(M('misc', 'alu'), [hb0, hb1], 0.011, 12)
hd_ = nrm(hb1 - hb0); lathe(M('misc', 'black'), [(0.016, -0.13), (0.019, -0.12), (0.019, -0.01), (0.016, 0.0)], hb1, hd_, 18)
lathe(M('misc', 'red'), [(1e-4, 0.0), (0.012, 0.0), (0.012, 0.01), (1e-4, 0.016)], hb1, hd_, 14)
ec = np.array([-0.12, 0.29, 0.40])                                                                                         # brandsläckaren
lathe(M('misc', 'red'), [(1e-4, -0.20), (0.03, -0.195), (0.05, -0.17), (0.056, -0.13), (0.056, 0.13), (0.05, 0.16), (0.03, 0.175), (1e-4, 0.18)], ec, (1, 0, 0), 24)
lathe(M('misc', 'black'), [(1e-4, 0.17), (0.02, 0.17), (0.022, 0.21), (0.012, 0.23), (1e-4, 0.235)], ec, (1, 0, 0), 16)
rbox(M('misc', 'black'), ec + np.array([0.21, 0.035, 0]), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.03, 0.006, 0.012), 0.004, 2, 1)
for dx in (-0.09, 0.09):
    lathe(M('misc', 'alu'), [(0.058, -0.012), (0.059, -0.012), (0.059, 0.012), (0.058, 0.012)], ec + np.array([dx, 0, 0]), (1, 0, 0), 24)
rbox(M('misc', 'alu'), ec + np.array([0, -0.06, 0]), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), (0.13, 0.004, 0.05), 0.004, 2, 1)

# ---------------------------------------------------------------- ratten (egen nod, i rattens system)
def rim_uv(th, prof):
    u = th[:, None] * RIM_R / 0.05 + 0 * prof[None, :, 0]; v = np.linspace(0, 1, len(prof))[None, :] * (2 * math.pi * RIM_T / 0.05) + 0 * th[:, None]; return np.dstack([u, v])
ring = [(RIM_R + RIM_T * math.cos(a), RIM_T * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 11)]
lathe(M('wheel', 'rim'), ring, (0, 0, 0), (1, 0, 0), 48, raw_uv=rim_uv)
mk = [(RIM_R + (RIM_T + 0.0008) * math.cos(a), (RIM_T + 0.0008) * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 15)]   # gul markering överst
for k in range(6):
    a0 = math.radians(84 + k * 2); a1 = a0 + math.radians(2); pts = []
    th = np.linspace(a0, a1, 2)
    P = np.array([[(p[1], math.cos(t) * p[0], math.sin(t) * p[0]) for p in mk] for t in th]); grid(M('wheel', 'yellow'), P, flip=True)
for ang in (math.radians(90 + 28), math.radians(90 - 28), math.radians(270)):                                           # tre ekrar, djup skål
    e = np.array([0, math.cos(ang), math.sin(ang)]); a = np.array([0.048, 0, 0]) + e * 0.032; b = e * (RIM_R - 0.004) + np.array([0.004, 0, 0])
    d = nrm(b - a); sd = nrm(np.cross(d, (1, 0, 0))); th = np.cross(d, sd)
    rbox(M('wheel', 'spoke'), (a + b) / 2, (d, sd, th), (np.linalg.norm(b - a) / 2, 0.019, 0.0032), 0.003, 2, 0)
    for f in (0.35, 0.62):                                                                                              # urfräsningar
        p = a + (b - a) * f; disc(M('wheel', 'black'), p - th * 0.0034, -th, 0.0075, 16)
lathe(M('wheel', 'spoke'), [(0.040, 0.035), (0.046, 0.045), (0.046, 0.07), (0.03, 0.085), (0.024, 0.09), (0.024, 0.12)], (0, 0, 0), (1, 0, 0), 28)
lathe(M('wheel', 'black'), [(1e-4, 0.024), (0.030, 0.025), (0.034, 0.032), (0.034, 0.04)], (0, 0, 0), (1, 0, 0), 28)
lathe(M('wheel', 'red'), [(0.020, 0.0238), (0.024, 0.0238)], (0, 0, 0), (1, 0, 0), 28)
lathe(M('wheel', 'alu'), [(0.022, 0.09), (0.026, 0.095), (0.026, 0.125), (0.02, 0.13)], (0, 0, 0), (1, 0, 0), 20)

# ---------------------------------------------------------------- material, hörnskugga och GLB
TEXF = {'fabric': TX.fabric, 'headliner': TX.headliner, 'grain': TX.grain, 'suede': TX.suede, 'mat': TX.rubber_mat, 'alu': TX.brushed,
        'tread': TX.tread, 'foam': TX.foam, 'paint': TX.paint, 'webbing': TX.webbing, 'gauges': TX.gauges, 'switch': TX.switch_panel,
        'kill': TX.killswitch, 'speaker': TX.speaker}
# namn: (färg RGBA, metallic, roughness, textur, meter per upprepning, normalstyrka)
MAT = {
    'paint': ((1, 1, 1, 1), 0.2, 0.45, 'paint', 0.6, 0.4), 'glass': ((1, 1, 1, 0.08), 0, 0.05, None, 1, 0),
    'headliner': ((0.80, 0.79, 0.76, 1), 0, 0.95, 'headliner', 0.16, 0.8), 'visor': ((0.66, 0.65, 0.62, 1), 0, 0.9, 'headliner', 0.16, 0.6),
    'trim': ((0.30, 0.30, 0.31, 1), 0, 0.8, 'grain', 0.16, 0.7), 'dash2': ((0.19, 0.19, 0.20, 1), 0, 0.75, 'grain', 0.16, 0.8), 'dash': ((0.13, 0.13, 0.14, 1), 0, 0.75, 'grain', 0.16, 0.8),
    'gauge': ((1, 1, 1, 1), 0, 0.4, 'gauges', 1, 0), 'bezel': ((0.78, 0.79, 0.81, 1), 0.9, 0.25, None, 1, 0),
    'black': ((0.045, 0.045, 0.05, 1), 0, 0.6, None, 1, 0), 'switch': ((1, 1, 1, 1), 0.5, 0.4, 'switch', 1, 0), 'kill': ((1, 1, 1, 1), 0, 0.5, 'kill', 1, 0),
    'red': ((0.78, 0.07, 0.05, 1), 0, 0.45, None, 1, 0), 'yellow': ((0.95, 0.78, 0.10, 1), 0, 0.5, None, 1, 0),
    'seat': ((0.10, 0.10, 0.11, 1), 0, 0.7, 'grain', 0.12, 0.9), 'fabric': ((0.20, 0.24, 0.36, 1), 0, 0.95, 'fabric', 0.09, 1.0),
    'belt': ((0.12, 0.32, 0.80, 1), 0, 0.9, 'webbing', 1, 0.8), 'alu': ((0.80, 0.80, 0.82, 1), 0.7, 0.35, 'alu', 0.22, 0),
    'tread': ((0.72, 0.72, 0.74, 1), 0.6, 0.4, 'tread', 0.07, 0.8), 'mat': ((0.12, 0.12, 0.13, 1), 0, 0.9, 'mat', 0.30, 1.0),
    'cage': ((0.82, 0.83, 0.85, 1), 0.55, 0.35, None, 1, 0), 'foam': ((0.07, 0.07, 0.08, 1), 0, 0.95, 'foam', 0.06, 1.0),
    'rim': ((0.11, 0.11, 0.12, 1), 0, 0.95, 'suede', 1, 0.8), 'spoke': ((0.16, 0.16, 0.17, 1), 0.6, 0.35, 'alu', 0.15, 0),
    'leather': ((0.07, 0.07, 0.075, 1), 0, 0.6, 'grain', 0.08, 1.0), 'lens': ((0.92, 0.92, 0.88, 1), 0, 0.3, None, 1, 0),
    'mirror': ((0.55, 0.60, 0.66, 1), 0.9, 0.08, None, 1, 0), 'speaker': ((0.30, 0.30, 0.31, 1), 0, 0.7, 'speaker', 1, 0.6),
}


def ao(P, node):
    """Mörkare hörn: nära golvet, under instrumentbrädan, i fotutrymmet och i takets hörn (enkel uppskattning ur läget)."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; a = np.ones(len(P))
    a *= 0.52 + 0.48 * ss(0.20, 0.62, y)
    a *= 1 - 0.38 * ss(0.33, 0.62, x) * (1 - ss(0.50, 0.66, y))
    a *= 1 - 0.15 * ss(0.70, 0.84, np.abs(z - ZC)) * (1 - ss(0.35, 0.6, y))
    a *= 1 - 0.18 * ss(1.15, 1.26, y) * ss(0.62, 0.80, np.abs(z - ZC))
    a *= 1 - 0.25 * ss(0.30, 0.38, x) * ss(0.70, 0.76, y) * (1 - ss(0.86, 0.90, y)) * ss(-0.55, -0.45, -np.abs(z + 0.27)) * (node == 'dash')
    return np.clip(a, 0.32, 1)


def build(out):
    mats = list(MAT); bin_ = bytearray(); views, accs, meshes, nodes = [], [], [], []
    def add_view(data, target=None):
        while len(bin_) % 4: bin_.append(0)
        v = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data)}
        if target: v['target'] = target
        views.append(v); bin_.extend(data); return len(views) - 1
    def acc(arr, typ, comp=5126, target=34962, mm=False, norm=False, stride=None):
        vi = add_view(arr.tobytes(), target); a = {'bufferView': vi, 'componentType': comp, 'count': len(arr), 'type': typ}
        if stride: views[vi]['byteStride'] = stride
        if norm: a['normalized'] = True
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    # mindre fil (KHR_mesh_quantization): normaler som int8, UV 0–1 som uint16 och hörnskuggor som uint8
    def q_norm(N): q = np.zeros((len(N), 4), np.int8); q[:, :3] = np.clip(np.round(N * 127), -127, 127); return acc(q, 'VEC3', 5120, norm=True, stride=4)
    def q_col(C): q = np.zeros((len(C), 4), np.uint8); q[:, :3] = np.clip(np.round(C * 255), 0, 255); return acc(q, 'VEC3', 5121, norm=True, stride=4)
    tris = 0; stat = {}
    for node, parts in G.items():
        prims = []
        for mat, m in parts.items():
            if not m.I: continue
            P = np.concatenate(m.P).astype(np.float32); N = np.concatenate(m.N).astype(np.float32); T = np.concatenate(m.T).astype(np.float64)
            I = np.concatenate(m.I).astype(np.uint32); tris += len(I) // 3; stat[node] = stat.get(node, 0) + len(I) // 3
            if not m.raw: T = T / MAT[mat][4]
            uvq = T.min() >= 0 and T.max() <= 1
            att = {'POSITION': acc(P, 'VEC3', mm=True), 'NORMAL': q_norm(N),
                   'TEXCOORD_0': acc(np.round(T * 65535).astype(np.uint16), 'VEC2', 5123, norm=True) if uvq else acc(T.astype(np.float32), 'VEC2')}
            if getattr(m, 'color', None) is not None: att['COLOR_0'] = q_col(np.asarray(m.color)); del att['TEXCOORD_0']  # färg i hörnen (inredningen ur Arvids fil)
            elif node not in ('windshield', 'wheel'):
                att['COLOR_0'] = q_col(np.repeat(ao(P, node)[:, None], 3, 1))
            Iq = I.astype(np.uint16) if len(P) < 65536 else I
            prims.append({'attributes': att, 'indices': acc(Iq, 'SCALAR', 5123 if Iq.dtype == np.uint16 else 5125, 34963), 'material': mats.index(mat)})
        meshes.append({'name': node, 'primitives': prims}); nodes.append({'name': node, 'mesh': len(meshes) - 1})
    images, textures, tex_ix = [], [], {}
    def texture(key, normal=False):
        k = (key, normal)
        if k in tex_ix: return tex_ix[k]
        col, nm = TEXF[key]() if key not in CACHE else CACHE[key]; CACHE[key] = (col, nm)
        img = nm if normal else col
        vi = add_view(TX.jpeg(img, 92 if normal else 88)); images.append({'bufferView': vi, 'mimeType': 'image/jpeg'})
        clamp = key in ('gauges', 'switch', 'kill')
        textures.append({'sampler': 1 if clamp else 0, 'source': len(images) - 1}); tex_ix[k] = len(textures) - 1; return tex_ix[k]
    materials = []
    for k in mats:
        c, met, rough, tk, tile, ns = MAT[k]
        pbr = {'baseColorFactor': list(c), 'metallicFactor': met, 'roughnessFactor': rough}
        mt = {'name': k, 'pbrMetallicRoughness': pbr, 'doubleSided': True}
        if tk: pbr['baseColorTexture'] = {'index': texture(tk)}
        if tk and ns > 0 and TEXF[tk]()[1] is not None if tk not in CACHE else (tk and ns > 0 and CACHE[tk][1] is not None):
            mt['normalTexture'] = {'index': texture(tk, True), 'scale': ns}
        if c[3] < 1: mt['alphaMode'] = 'BLEND'
        materials.append(mt)
    gl = {'asset': {'version': '2.0', 'generator': 'rokkikraft tools/kupe/kupe.py',
                    'extras': {'title': 'Rokkikraft-kupé', 'author': 'Rokkikraft (egen modell, byggd från grunden i tools/kupe/kupe.py)', 'license': 'Rokkikraft – egen', 'wheelTilt': TILT,
                               **EXTRAS, 'greenhouse': {'belt': BELT, 'roof': ROOF_Y, 'roofEdge': ROOF_EDGE, 'wsBase': WS_B.tolist(), 'wsTop': WS_T.tolist(), 'zLeft': -0.80, 'zRight': 0.88, 'xB': XB}}},
          'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
          'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': materials,
          'textures': textures, 'images': images, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}, {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
          'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    js = json.dumps(gl, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    while len(bin_) % 4: bin_.append(0)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bytes(bin_))
    print(out, f'{total // 1024} KB', tris, 'trianglar', stat)

CACHE = {}
EXTRAS = {}
if __name__ == '__main__': build(sys.argv[1] if len(sys.argv) > 1 else '/tmp/m/models/cabin.glb')
