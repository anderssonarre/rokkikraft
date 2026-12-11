# Hyvinkää Vauhtipuisto (Rata D): spåras ur spelarens färgkodade skärmbild (Google Maps), 1670 × 892 px.
#   röd = huvudbanans kanter, gul = lisälenkkins kanter, ljusbrun = grus, grå (målad) = asfalt,
#   mörkblå = svag uppförsbacke, ljusblå = svag nerförsbacke (i färdriktningen), rosa = start- och mållinjen,
#   grön = startformationsområdet, orange = utkörningen från banan, lila = funktionären som visar straff,
#   brun = depån med depåplatserna.
# Användning: python3 hyvinkaa.py bild.png ut.json   (skriver GEO-posten för js/trackgeo.js)
# Färdriktning: moturs – från startlinjen nordväst uppför asfaltdiagonalen, väster längs norra rakan, söderut längs
# västra sidan, österut längs södra kanten, norrut genom innerslingan (lisälenkkin går runt norr om dess topp),
# sydost nedför innerdiagonalen, runt östra hårnålen och nordväst tillbaka till målet.
import sys, json, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d

LENGTH = 1450.0      # m: Hyvinkään Vauhtipuisto Rata D (skalan räknas fram ur den; ca 0,49 m/px)
GRADE = 0.045        # "svag" backe: 4,5 % lutning
# grova punkter längs mittlinjen (px) i färdriktningen, från startlinjen; förfinas mellan de röda kanterna nedan
MAIN = [(659,381),(620,350),(580,318),(540,285),(500,250),(468,220),(445,198),(425,186),
 (390,185),(360,190),(320,197),(285,205),(250,214),(210,225),(170,240),(140,252),
 (122,268),(116,295),(117,345),(128,378),(150,395),
 (190,410),(235,430),(275,447),(310,465),(332,482),
 (345,515),(355,555),(365,595),
 (368,640),(373,690),(385,740),(405,772),(435,795),(470,815),(510,830),
 (550,833),(580,822),(598,800),(602,770),(593,745),(575,725),
 (548,700),(520,672),(495,645),(470,612),(452,575),(440,540),(432,505),(430,475),
 (438,448),(460,428),(495,416),(530,423),(552,440),
 (575,465),(610,495),(650,525),(690,555),(730,595),(765,640),
 (790,670),(830,688),(875,688),(905,672),(920,640),(920,600),(905,565),(880,538),
 (845,515),(800,485),(760,458),(720,432),(690,408)]
JOKER = [(428,470),(410,440),(392,400),(386,360),(392,325),(410,300),(435,290),(462,295),(488,310),(510,335),(530,365),(545,395),(556,425)]
EXIT = [(497,195),(497,172),(512,164),(560,164),(605,167),(640,182),(680,208),(720,236),(760,265),(800,295),(840,325),(880,355),(910,380),(922,410),(926,445)]   # sista biten ner längs depåns västra kant till infarten
# startvägen: från depåns västra kant genom formationsområdets remsa in i rutan och snett upp på banan bakom startrutorna
START = [(905,448),(870,441),(835,431),(800,421),(768,413),(742,409),(722,409),(706,411)]
FINISH = (659, 381)
OFFICIAL = (622, 152)                                    # lila
DEPOT = dict(c=(1092, 462), L=330, W=170, ang=0.0)       # brun: planen med depåplatserna (rektangel, px)
BOX = dict(a=(746, 408), b=(674, 368), w=30)             # grön ruta vid banan (asfalterad formationsyta): från sydost till mållinjen, bredd px

img = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int); H_, W_ = img.shape[:2]
R, G, B = img[..., 0], img[..., 1], img[..., 2]
near = lambda col, tol: np.abs(img - np.array(col)).sum(-1) <= tol
RED = (R > 150) & (G < 100) & (B < 100) & (R - G > 90)
YEL = (R > 200) & (G > 180) & (B < 90)
BROWN = near((187, 145, 103), 30)          # grusmålning
GREYP = near((167, 169, 172), 16)          # asfaltmålning (ljusare än kartans vägar)
DBLUE = near((0, 77, 230), 120) & (B > 150) & (R < 90)
LBLUE = near((128, 214, 255), 70) & (B > 200) & (G > 170)

def arclen(P, closed):
    Q = np.vstack([P, P[:1]]) if closed else P
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(Q, axis=0).T))])
def resample(P, step, closed):
    cum = arclen(P, closed); L = cum[-1]; m = max(3, int(round(L / step)))
    s = np.linspace(0, L, m, endpoint=not closed); Q = np.vstack([P, P[:1]]) if closed else P
    return np.stack([np.interp(s, cum, Q[:, 0]), np.interp(s, cum, Q[:, 1])], 1), L
def crom(V, closed, step=1.0):
    V = np.asarray(V, float); n = len(V); out = []
    for i in (range(n) if closed else range(n - 1)):
        p0 = V[(i - 1) % n] if closed or i > 0 else V[0]; p1 = V[i]; p2 = V[(i + 1) % n]; p3 = V[(i + 2) % n] if closed or i + 2 < n else V[-1]
        t0 = 0; t1 = t0 + np.hypot(*(p1 - p0)) ** 0.5 + 1e-6; t2 = t1 + np.hypot(*(p2 - p1)) ** 0.5 + 1e-6; t3 = t2 + np.hypot(*(p3 - p2)) ** 0.5 + 1e-6
        for t in np.linspace(t1, t2, max(2, int(np.hypot(*(p2 - p1)) / step)), endpoint=False):
            A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    if not closed: out.append(V[-1])
    return np.array(out)
def tangents(Q, closed):
    d = (np.roll(Q, -1, 0) - np.roll(Q, 1, 0)) if closed else np.gradient(Q, axis=0)
    if not closed: d[0] = Q[1] - Q[0]; d[-1] = Q[-1] - Q[-2]
    return d / np.maximum(1e-9, np.hypot(*d.T))[:, None]
def hit(p, n, edge, smax):
    for s in np.arange(1.5, smax, 0.5):
        x, y = int(round(p[0] + n[0] * s)), int(round(p[1] + n[1] * s))
        if not (0 <= x < W_ and 0 <= y < H_): return None
        if edge[y, x]: return s
    return None
def centre(P, closed, edge, smax=34, rounds=3, step=3.0):
    # mitt mellan kanterna: på varje punkt mäts avståndet till första kantpixeln åt båda håll vinkelrätt mot vägen
    Q = crom(P, closed, step)
    for _ in range(rounds):
        T = tangents(Q, closed); N = np.stack([-T[:, 1], T[:, 0]], 1); off = np.full(len(Q), np.nan); wid = np.full(len(Q), np.nan)
        for k, (p, nv) in enumerate(zip(Q, N)):
            a, b = hit(p, nv, edge, smax), hit(p, -nv, edge, smax)
            if a is not None and b is not None and 14 < a + b < 2 * smax: off[k] = (a - b) / 2; wid[k] = a + b
        idx = np.arange(len(Q)); ok = ~np.isnan(off)
        off = np.interp(idx, idx[ok], off[ok], period=len(Q) if closed else None); wid = np.interp(idx, idx[ok], wid[ok], period=len(Q) if closed else None)
        off = gaussian_filter1d(off, 2.0, mode='wrap' if closed else 'nearest'); Q = Q + N * off[:, None]
        Q, _ = resample(Q, step, closed)
    return Q, gaussian_filter1d(wid, 2.0, mode='wrap' if closed else 'nearest')
def smooth_heading(P, sig, k0=0.026):
    Q, L = resample(P, 1.0, True); n = len(Q); d = np.roll(Q, -1, 0) - Q; th = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
    tot = th[-1] + np.angle(np.exp(1j * (np.arctan2(d[0, 1], d[0, 0]) - th[-1]))) - th[0]
    s = np.arange(n) * (L / n); lin = th[0] + tot * s / L; th2 = lin + gaussian_filter1d(th - lin, sig / (L / n), mode='wrap'); ds = L / n
    K = np.diff(np.concatenate([th2, [th2[0] + tot]])) / ds
    a = np.clip((np.abs(K) - 0.45 * k0) / (0.55 * k0), 0, 1); Ks = gaussian_filter1d(K * a * a * (3 - 2 * a), 2.5 / ds, mode='wrap')
    Ks += (tot - Ks.sum() * ds) * np.abs(Ks) / (np.abs(Ks).sum() * ds)
    th2 = th2[0] + np.concatenate([[0], np.cumsum(Ks * ds)])[:-1]
    X = np.concatenate([[0], np.cumsum(np.cos(th2) * ds)])[:-1]; Z = np.concatenate([[0], np.cumsum(np.sin(th2) * ds)])[:-1]
    X -= ((X[-1] + np.cos(th2[-1]) * ds) - X[0]) * s / L; Z -= ((Z[-1] + np.sin(th2[-1]) * ds) - Z[0]) * s / L; Rr = np.stack([X, Z], 1)
    A = Rr - Rr.mean(0); Bm = Q - Q.mean(0); U, _, Vt = np.linalg.svd(A.T @ Bm); Rm = (U @ Vt).T
    if np.linalg.det(Rm) < 0: Vt[-1] *= -1; Rm = (U @ Vt).T
    Rr = (A @ Rm.T) + Q.mean(0)
    for _ in range(3):
        res = Q - Rr; Rr = Rr + np.stack([gaussian_filter1d(res[:, 0], 30 / (L / n), mode='wrap'), gaussian_filter1d(res[:, 1], 30 / (L / n), mode='wrap')], 1)
    return Rr

# ---- huvudbanan: mitt mellan de röda kanterna, mjukad och skalad till meter ----
Cpx, Wpx = centre(MAIN, True, RED)
i0 = int(np.argmin(np.hypot(*(Cpx - FINISH).T))); Cpx = np.roll(Cpx, -i0, 0); Wpx = np.roll(Wpx, -i0)
# skalan: banans kända längd (Rata D: 1 450 m) – bilden har ingen skalstock
M, _ = resample(Cpx, 1.0, True); M = smooth_heading(M, 6.0 / 0.46)
S_PX = LENGTH / arclen(M, True)[-1]; M = M * S_PX
i0 = int(np.argmin(np.hypot(*(M - np.array(FINISH) * S_PX).T))); M = np.roll(M, -i0, 0)
cen_m = M.mean(0); toG = lambda px: np.asarray(px, float) * S_PX - cen_m; M = M - cen_m
wp, L = resample(M, 6.0, True); nW = len(wp); py = (wp + cen_m) / S_PX   # waypointens läge i bilden (px)

def nearest(Q, px): return int(np.argmin(np.hypot(*(np.asarray(Q) - px).T)))
# bredd: uppmätt mellan de röda linjerna (insidan av linjerna; linjerna är ritade strax utanför vägkanten)
Wm = np.array([Wpx[nearest(Cpx, p)] for p in py]) * S_PX * 0.92   # linjerna är ritade strax utanför vägkanten
Wm = np.clip(gaussian_filter1d(Wm, 1.2, mode='wrap'), 10.5, 17.5).round(1)
# underlag och backar: målningen nära mittlinjen
def count(mask, p, r):
    x0, x1, y0, y1 = max(0, int(p[0] - r)), min(W_, int(p[0] + r + 1)), max(0, int(p[1] - r)), min(H_, int(p[1] + r + 1))
    yy, xx = np.mgrid[y0:y1, x0:x1]; m = (xx - p[0]) ** 2 + (yy - p[1]) ** 2 <= r * r; return int(mask[y0:y1, x0:x1][m].sum())
surfv = np.array([count(BROWN, p, 7) - count(GREYP, p, 7) for p in py], float)
for _ in range(3):   # luckor mellan penseldragen: ta grannarnas underlag
    z = surfv == 0; surfv[z] = (np.roll(surfv, 1) + np.roll(surfv, -1))[z]
surf = ['grus' if v > 0 else 'asfalt' for v in surfv]
# enstaka avvikande punkter (penseldragens ändar) jämnas bort
for i in range(nW):
    if surf[i] != surf[i - 1] and surf[i] != surf[(i + 1) % nW]: surf[i] = surf[i - 1]
slope = np.zeros(nW)
for i, p in enumerate(py):
    r = Wm[i] / S_PX / 2 + 6; d, l = count(DBLUE, p, r), count(LBLUE, p, r)
    if d > 6 and d > l: slope[i] = 1
    elif l > 6 and l > d: slope[i] = -1
# höjden: uppför/nerför med samma lutning, nerförsbackarna skalas så att varvet sluter sig (samma höjd vid mål)
ds = L / nW; up = (slope > 0).sum() * ds; dn = (slope < 0).sum() * ds
gr = np.where(slope > 0, GRADE, np.where(slope < 0, -GRADE * up / max(dn, 1e-6), 0.0))
h = np.concatenate([[0], np.cumsum(gr[:-1] * ds)]); h -= h.min(); elev = gaussian_filter1d(h, 1.0, mode='wrap').round(2)

# ---- lisälenkki: mitt mellan de gula kanterna, från avtaget (innerslingans topp, västra sidan) till påfarten ----
Jpx, _ = centre(JOKER, False, YEL, smax=26, step=2.0)
J = toG(Jpx); J, JL = resample(J, 3.0, False)

# ---- utkörningen (orange), startvägen (grön), depån (brun), funktionären (lila), formationsrutan ----
EX = toG(crom(EXIT, False, 6.0)); ST = toG(crom(START, False, 6.0))
Cd = toG(DEPOT['c']); field = dict(x=round(float(Cd[0]), 1), z=round(float(Cd[1]), 1), ang=DEPOT['ang'], L=round(DEPOT['L'] * S_PX), W=round(DEPOT['W'] * S_PX))
Of = toG(OFFICIAL); Ba, Bb = toG(BOX['a']), toG(BOX['b'])
r2 = lambda P: [[round(float(x), 1), round(float(z), 1)] for x, z in P]
out = dict(waypoints=[[round(float(x), 2), round(float(z), 2), float(w), s] for (x, z), w, s in zip(wp, Wm, surf)],
           customJoker=dict(path=r2(J), w=round(float(np.median(Wm)) * 0.72, 1), surface='grus'), elev=[float(e) for e in elev],
           paddock=dict(exit=r2(EX), field=field, start=r2(ST), official=[round(float(Of[0]), 1), round(float(Of[1]), 1)]),
           startChute=dict(x0=round(float(Ba[0]), 1), z0=round(float(Ba[1]), 1), x1=round(float(Bb[0]), 1), z1=round(float(Bb[1]), 1), w=round(BOX['w'] * S_PX, 1), surface='asfalt', label='LÄHTÖALUE'))
# flaggposter på kurvornas utsida och byggnaderna där kartan visar hus
def side_pt(px, lat):
    i = nearest(py, px); a = wp[(i - 1) % nW]; b = wp[(i + 1) % nW]; tx, tz = (b - a) / np.hypot(*(b - a)); return wp[i] + np.array([-tz, tx]) * lat
posts = [('1', (452, 205), 13), ('2', (250, 214), 12), ('3', (118, 330), -13), ('4', (300, 462), -12), ('5', (372, 690), -12), ('6', (598, 800), 13),
         ('7', (452, 575), 12), ('P', (720, 432), 13), ('8', (920, 610), 13), ('9', (690, 555), 12)]
out['posts'] = []
for nm, px, lat in posts: x, z = side_pt(px, lat); out['posts'].append(dict(n=nm, x=round(float(x), 1), z=round(float(z), 1)))
bl = lambda nm, px, sx, sz, sy, col: (lambda c: dict(name=nm, x=round(float(c[0]), 1), z=round(float(c[1]), 1), sx=sx, sz=sz, sy=sy, col=col))(toG(px))
out['buildings'] = [bl('KATSASTUS / TOIMISTO', (926, 338), 22, 20, 4.2, [0.82, 0.8, 0.74, 1]), bl('HYVINKÄÄN MOOTTORIKERHO', (942, 262), 14, 30, 4.0, [0.72, 0.7, 0.66, 1]),
                    bl('VARIKKO', (760, 352), 10, 14, 3.2, [0.72, 0.7, 0.66, 1])]
json.dump(out, open(sys.argv[2], 'w'))
asp = np.array([s == 'asfalt' for s in surf])
print(f'längd {L:.0f} m, {nW} punkter, asfalt {asp.mean() * 100:.0f} % ({asp.sum() * L / nW:.0f} m), bredd {Wm.min()}–{Wm.max()} m (median {np.median(Wm)}), lisälenkki {JL:.0f} m')
print(f'backar: uppför {up:.0f} m, nerför {dn:.0f} m, höjd 0–{elev.max():.1f} m')

if len(sys.argv) > 3:   # kontrollbild: vad skriptet läste ur bilden
    from PIL import ImageDraw
    im = Image.open(sys.argv[1]).convert('RGB'); d = ImageDraw.Draw(im)
    for i in range(nW):
        a, b = py[i], py[(i + 1) % nW]; d.line([tuple(a), tuple(b)], fill=(120, 70, 20) if surf[i] == 'grus' else (40, 40, 40), width=5)
        if slope[i]: d.ellipse([a[0] - 4, a[1] - 4, a[0] + 4, a[1] + 4], fill=(0, 0, 160) if slope[i] > 0 else (0, 220, 255))
    gp = lambda P: [tuple((np.asarray(q) + cen_m) / S_PX) for q in P]
    d.line(gp(J), fill=(255, 0, 255), width=3); d.line(gp(EX), fill=(0, 255, 255), width=3); d.line(gp(ST), fill=(0, 120, 0), width=3)
    c = (np.array([field['x'], field['z']]) + cen_m) / S_PX; hl, hw = DEPOT['L'] / 2, DEPOT['W'] / 2; d.rectangle([c[0] - hl, c[1] - hw, c[0] + hl, c[1] + hw], outline=(90, 40, 0), width=3)
    o = OFFICIAL; d.ellipse([o[0] - 6, o[1] - 6, o[0] + 6, o[1] + 6], fill=(150, 0, 200))
    for q in out['posts']: x, y = (np.array([q['x'], q['z']]) + cen_m) / S_PX; d.text((x - 3, y - 6), q['n'], fill=(255, 255, 0))
    d.text(tuple(py[0] + 6), 'START/MÅL', fill=(255, 255, 255))
    for k in range(0, nW, 15): d.text(tuple(py[k] + [8, -4]), str(k), fill=(255, 255, 255))
    im.crop((60, 120, 1290, 870)).save(sys.argv[3])
