# Vessingsboda ring (ÅMK Folkrace, Lemland, Åland): spåras ur spelarens skärmbild (Google Maps) med röda markeringar:
# streckad linje = banan, heldragen = lisälenkki, inringat = depån, pilar = startvägen (från depån) och utkörningsvägen (till depån).
# Användning: python3 vessingsboda.py bild.png ut.json   (skriver GEO-posten för js/trackgeo.js)
import sys, json, numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter1d

S_PX = 0.56          # m/px: banan är ca 13 m bred = 23 px i bilden
FINISH = (265, 232)  # start/mål på östra rakan (bilarna kör söderut, medurs på kartan)
ELEV = 9.0           # höjdskillnad (m): uppför söderut, nedför norrut

def arclen(P, closed):
    Q = np.vstack([P, P[:1]]) if closed else P
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(Q, axis=0).T))])
def resample(P, step, closed):
    cum = arclen(P, closed); L = cum[-1]; m = max(3, int(round(L / step)))
    s = np.linspace(0, L, m, endpoint=not closed); Q = np.vstack([P, P[:1]]) if closed else P
    return np.stack([np.interp(s, cum, Q[:, 0]), np.interp(s, cum, Q[:, 1])], 1), L
def crom(V, closed, step=1.0):
    n = len(V); out = []
    for i in (range(n) if closed else range(n - 1)):
        p0 = V[(i - 1) % n] if closed or i > 0 else V[0]; p1 = V[i]; p2 = V[(i + 1) % n]; p3 = V[(i + 2) % n] if closed or i + 2 < n else V[-1]
        t0 = 0; t1 = t0 + np.hypot(*(p1 - p0)) ** 0.5 + 1e-6; t2 = t1 + np.hypot(*(p2 - p1)) ** 0.5 + 1e-6; t3 = t2 + np.hypot(*(p3 - p2)) ** 0.5 + 1e-6
        for t in np.linspace(t1, t2, max(2, int(np.hypot(*(p2 - p1)) / step)), endpoint=False):
            A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    if not closed: out.append(V[-1])
    return np.array(out)
def smooth_heading(P, sig, k0=0.026):
    # samma som build.py: riktningen jämnas ut, små svängar (spårningsbrus) bort, kurvorna behålls, passas tillbaka på spåret
    Q, L = resample(P, 1.0, True); n = len(Q); d = np.roll(Q, -1, 0) - Q; th = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
    tot = th[-1] + np.angle(np.exp(1j * (np.arctan2(d[0, 1], d[0, 0]) - th[-1]))) - th[0]
    s = np.arange(n) * (L / n); lin = th[0] + tot * s / L; th2 = lin + gaussian_filter1d(th - lin, sig / (L / n), mode='wrap'); ds = L / n
    K = np.diff(np.concatenate([th2, [th2[0] + tot]])) / ds
    a = np.clip((np.abs(K) - 0.45 * k0) / (0.55 * k0), 0, 1); Ks = gaussian_filter1d(K * a * a * (3 - 2 * a), 2.5 / ds, mode='wrap')
    Ks += (tot - Ks.sum() * ds) * np.abs(Ks) / (np.abs(Ks).sum() * ds)
    th2 = th2[0] + np.concatenate([[0], np.cumsum(Ks * ds)])[:-1]
    X = np.concatenate([[0], np.cumsum(np.cos(th2) * ds)])[:-1]; Z = np.concatenate([[0], np.cumsum(np.sin(th2) * ds)])[:-1]
    X -= ((X[-1] + np.cos(th2[-1]) * ds) - X[0]) * s / L; Z -= ((Z[-1] + np.sin(th2[-1]) * ds) - Z[0]) * s / L; R = np.stack([X, Z], 1)
    A = R - R.mean(0); B = Q - Q.mean(0); U, _, Vt = np.linalg.svd(A.T @ B); Rm = (U @ Vt).T
    if np.linalg.det(Rm) < 0: Vt[-1] *= -1; Rm = (U @ Vt).T
    R = (A @ Rm.T) + Q.mean(0)
    for _ in range(3):
        res = Q - R; R = R + np.stack([gaussian_filter1d(res[:, 0], 30 / (L / n), mode='wrap'), gaussian_filter1d(res[:, 1], 30 / (L / n), mode='wrap')], 1)
    return R
def smooth_open(P, sig):
    Q, L = resample(P, 1.0, False); n = len(Q); d = np.diff(Q, axis=0); th = gaussian_filter1d(np.unwrap(np.arctan2(d[:, 1], d[:, 0])), sig, mode='nearest'); ds = L / (n - 1)
    R = np.vstack([[0, 0], np.cumsum(np.stack([np.cos(th), np.sin(th)], 1) * ds, 0)])
    v0 = R[-1] - R[0]; v1 = Q[-1] - Q[0]; a = np.arctan2(v1[1], v1[0]) - np.arctan2(v0[1], v0[0]); k = np.hypot(*v1) / (np.hypot(*v0) or 1)
    return (R - R[0]) @ (np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]) * k).T + Q[0]

img = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int); Rc, Gc, Bc = img[..., 0], img[..., 1], img[..., 2]
red = ((Rc > 150) & (Gc < 90) & (Bc < 90) & (Rc > Gc + 80)).astype(np.uint8)
n, lab, st, cen = cv2.connectedComponentsWithStats(red, 8)
comp = [(i, st[i], cen[i]) for i in range(1, n) if st[i][4] >= 4]
dash = np.array([c for i, s, c in comp if max(s[2], s[3]) <= 40])
big = {i: (s, c) for i, s, c in comp if max(s[2], s[3]) > 40}
pick = lambda f: next(i for i, (s, c) in big.items() if f(s, c))
J_ID = pick(lambda s, c: 130 < c[0] < 180 and c[1] > 400)       # lisälenkki: heldragen linje nere till vänster
X_ID = pick(lambda s, c: c[0] > 290 and c[1] > 300)              # utkörningsvägen: lång lodrät linje öster om banan (under depån)
S_ID = pick(lambda s, c: c[1] < 100 and s[2] < 60)               # startvägen: pilen från depån ner mot banan

# banan: strecken i ordning (närmaste granne), medurs på kartan, mjuk kurva genom dem
order = [int(np.argmin(np.hypot(*(dash - [240, 160]).T)))]; left = set(range(len(dash))) - set(order)
while left: c = dash[order[-1]]; k = min(left, key=lambda q: np.hypot(*(dash[q] - c))); order.append(k); left.remove(k)
P = dash[order][::-1]
P = crom(P, True, 1.0)
i0 = int(np.argmin(np.hypot(*(P - FINISH).T))); P = np.roll(P, -i0, 0)
M, _ = resample(P * S_PX, 1.0, True)
M = np.stack([gaussian_filter1d(M[:, 0], 2.5, mode='wrap'), gaussian_filter1d(M[:, 1], 2.5, mode='wrap')], 1)
M = smooth_heading(M, 8.0)
i0 = int(np.argmin(np.hypot(*(M - np.array(FINISH) * S_PX).T))); M = np.roll(M, -i0, 0)
cen_m = M.mean(0); toG = lambda px: np.asarray(px, float) * S_PX - cen_m; M = M - cen_m
wp, L = resample(M, 6.0, True); nW = len(wp)
py = (wp + cen_m) / S_PX   # waypointens läge i bilden (px)

# underlag och bredd längs varvet (andel t från mål, medurs)
t = np.arange(nW) / nW
def near(px):  # närmaste waypoint till en punkt i bilden
    return int(np.argmin(np.hypot(*(py - px).T)))
a0, a1 = near((143, 205)), near((272, 278))      # sista kurvan mot start (norra kurvan) + startrakan
b0, b1 = near((130, 717)), near((129, 360))      # nedre vänstra kurvan upp till där lisälenkkin slutar (på riktiga banan)
inA = lambda i, lo, hi: (lo <= i <= hi) if lo <= hi else (i >= lo or i <= hi)
surf = ['asfalt' if inA(i, a0, a1) or inA(i, b0, b1) else 'grus' for i in range(nW)]
W = np.full(nW, 13.0)
for i in range(nW):
    if inA(i, near((150, 160)), near((270, 262))): W[i] = 16.5      # startrakan och norra kurvan är breda
    elif inA(i, near((110, 714)), near((178, 590))): W[i] = 14.0    # nedre vänstra hårnålen
    elif inA(i, near((165, 556)), near((125, 380))): W[i] = 12.0    # slingan förbi lisälenkkin
W = gaussian_filter1d(W, 1.5, mode='wrap').round(1)
# höjd: uppför söderut (större y i bilden), nedför norrut
yy = py[:, 1]; u = np.clip((yy - 135) / (715 - 135), 0, 1); elev = (ELEV * (u * u * (3 - 2 * u) * 0.6 + u * 0.4)).round(1)

# lisälenkki: den heldragna linjen, från söder (där den lämnar banan) mot norr
ys, xs = np.nonzero(lab == J_ID); J = [(xs[ys == y].mean(), y) for y in range(ys.max(), ys.min() - 1, -1) if (ys == y).any()]
J = toG(np.array(J)); J = np.stack([gaussian_filter1d(J[:, 0], 2.0, mode='nearest'), gaussian_filter1d(J[:, 1], 2.0, mode='nearest')], 1)
J, _ = resample(J, 1.0, False); J = smooth_open(J, 4.0); Jr, JL = resample(J, 3.0, False)

# utkörningsvägen: från banan österut och norrut till depåns södra kant; startvägen: från depåns norra ände ner till banans norra kurva
ys, xs = np.nonzero(lab == X_ID)
horiz = [(x, ys[(xs == x)].mean()) for x in range(266, 316, 7) if ((xs == x) & (ys > 500)).any()]
vert = [(xs[(ys == y)].mean(), y) for y in range(500, 240, -16) if (ys == y).any()]
EX = [(262, 516)] + [(x, y) for x, y in horiz[1:]] + vert + [(322, 234)]
F_DIR, F_L, F_W, F_C = -90.0, 90, 60, (355, 151)   # depåplanen: 90 × 60 m i den inringade åkern, infarten i södra kanten, längs nord–syd
C = toG(F_C); fa = np.radians(F_DIR)
field = dict(x=round(float(C[0]), 1), z=round(float(C[1]), 1), ang=round(float(fa), 3), L=F_L, W=F_W)
START = [(290, 46), (262, 38), (249, 47), (244, 64), (241, 82), (239, 104), (243, 128)]

out = dict(waypoints=[[round(float(x), 2), round(float(z), 2), float(w), s] for (x, z), w, s in zip(wp, W, surf)],
           customJoker=dict(path=[[round(float(x), 1), round(float(z), 1)] for x, z in Jr], w=9.5, surface='grus'), elev=elev.tolist(),
           paddock=dict(exit=[[round(float(x), 1), round(float(z), 1)] for x, z in toG(np.array(EX, float))], field=field,
                        start=[[round(float(x), 1), round(float(z), 1)] for x, z in toG(np.array(START, float))]))
# flaggposter (utanför banan) och byggnader: tornet vid mål på insidan, kansliet i det vita huset öster om banan
def side_pt(px, lat_px):
    i = near(px); a = wp[(i - 1) % nW]; b = wp[(i + 1) % nW]; tx, tz = (b - a) / np.hypot(*(b - a)); return wp[i] + np.array([-tz, tx]) * lat_px
out['posts'] = []
for k, (px, lat) in enumerate([((150, 140), -14), ((270, 330), 14), ((300, 600), 15), ((200, 700), 13), ((90, 680), -14), ((175, 600), 14), ((100, 460), -14), ((140, 260), -13)]):
    x, z = side_pt(px, lat); out['posts'].append(dict(n=str(k + 1), x=round(float(x), 1), z=round(float(z), 1)))
T = toG((222, 228)); H = toG((292, 449))
out['buildings'] = [dict(name='TORNET', x=round(float(T[0]), 1), z=round(float(T[1]), 1), sx=6, sz=6, sy=6.0, col=[0.78, 0.22, 0.16, 1]),
                    dict(name='KANSLI / KIOSK', x=round(float(H[0]), 1), z=round(float(H[1]), 1), sx=9, sz=7, sy=3.2, col=[0.92, 0.92, 0.9, 1])]
json.dump(out, open(sys.argv[2], 'w'))
asp = np.array([s == 'asfalt' for s in surf])
print(f'längd {L:.0f} m, {nW} punkter, asfalt {asp.mean() * 100:.0f} % ({asp.sum() * L / nW:.0f} m), bredd {W.min()}–{W.max()} m, lisälenkki {JL:.0f} m, höjd {elev.min()}–{elev.max()} m')
print('asfalt index', a0, a1, b0, b1, 'av', nW)
