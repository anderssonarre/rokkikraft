# Somero (Somuran moottorirata, Somerniemi): spåras ur en skärmbild av Apple Kartor.
# Användning: python3 somero.py bild.jpg ut.json [kontroll.png]   (skriver GEO-posten för js/trackgeo.js)
#
# Skalan är uträknad, inte gissad: kartan byggs av 512 px stora rutor som i skärmbilden är förstorade 2,89 gånger
# (syns som ett periodiskt mönster i bildens andraderivata) = 1480 px per ruta. En zoom 15-ruta är 600,4 m bred här
# (lat 60,597), rutskarvarna i bilden (x 338, y 1421) stämmer med platsens läge → 0,406 m/px.
import sys, os, json, numpy as np, cv2
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter1d, median_filter
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vessingsboda.py'), encoding='utf8').read().split('img = np.asarray')[0])  # arclen, resample, crom, smooth_heading, smooth_open

S_PX = 600.4 / (512 * 2.89)
FINISH = (690, 1369)   # startlinjen på långa rakan, strax efter att startplattan gått ihop med banan; motsols på kartan
# grova punkter på banans mitt (px), i färdriktningen: långa rakan åt nordost, hårnålen, norra delen västerut, S-kurvan, västra hårnålen
GROV = [(660, 1392), (705, 1352), (755, 1307), (805, 1260), (855, 1210), (905, 1160), (955, 1115), (1005, 1075), (1050, 1035), (1080, 1000), (1093, 965), (1082, 932), (1052, 916),
        (1017, 922), (990, 947), (965, 975), (930, 994), (880, 1002), (830, 1010), (780, 1017), (730, 1030), (680, 1047), (640, 1075), (617, 1110), (613, 1150), (613, 1200), (612, 1250),
        (602, 1295), (575, 1322), (530, 1330), (480, 1329), (430, 1326), (380, 1325), (330, 1328), (295, 1352), (282, 1385), (282, 1420), (300, 1455), (330, 1480), (365, 1487), (405, 1475),
        (450, 1450), (495, 1437), (545, 1441), (585, 1442), (615, 1430)]
# lisälenkkin: slingan på insidan av långa rakan, tar av efter starten och går in på rakan igen före hårnålen
JOKER = [(716, 1341), (731, 1318), (737, 1290), (735, 1258), (739, 1220), (744, 1184), (758, 1153), (784, 1136), (812, 1129), (840, 1128), (866, 1134), (889, 1146), (913, 1150), (934, 1135)]
# utkörningen: småvägen som tar av åt höger på rakan, runt och tillbaka längs skogskanten, utanför startplattan, till depån
EXIT = [(899, 1184), (918, 1184), (929, 1198), (928, 1218), (914, 1240), (892, 1262), (862, 1290), (828, 1316), (795, 1338), (760, 1368), (728, 1396), (694, 1430), (660, 1460), (620, 1488), (584, 1518), (549, 1548), (518, 1574), (486, 1600), (452, 1617), (425, 1636), (396, 1660), (372, 1672)]
CHUTE = ((424, 1605), (604, 1449))  # startplattan (asfalt med målade rutor) bakom startlinjen
START = [(352, 1642), (387, 1632), (424, 1605), (474, 1562), (524, 1518), (574, 1475), (612, 1441), (640, 1414)]
FIELD = dict(c=(205, 1622), dir=(-0.862, -0.507), L=104, W=50)  # parkeringen/varikon: grusplanen sydväst om banan, infart i östra änden

img = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
bl = cv2.GaussianBlur(img, (0, 0), 1.5); lum = bl.mean(2); ex = 2 * bl[..., 1] - bl[..., 0] - bl[..., 2]
at = lambda A, X, Y: map_coordinates(A, [Y, X], order=1)
label = lambda p: (515 < p[:, 0]) & (p[:, 0] < 875) & (1240 < p[:, 1]) & (p[:, 1] < 1318)  # kartnålen och texten täcker banan där
P = crom(np.array(GROV, float), True, 1.0)
for _ in range(4):   # dra mittlinjen mot mitten mellan bankanterna (största ljusskillnaden på var sida)
    Q, _L = resample(P, 3.0, True); d = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); d /= np.hypot(*d.T)[:, None]; N = np.stack([-d[:, 1], d[:, 0]], 1); o = np.arange(-30, 30.1, .5); c = len(o) // 2
    X = Q[:, :1] + N[:, :1] * o; Y = Q[:, 1:] + N[:, 1:] * o; S = cv2.GaussianBlur((at(lum, X, Y) - 1.2 * at(ex, X, Y)).astype(np.float32), (0, 0), sigmaX=2, sigmaY=3)
    G = np.gradient(S, axis=1) * np.exp(-((np.abs(o) - 16) / 7) ** 2)
    li = o[np.argmax(G[:, :c - 12], 1)]; ri = o[np.argmin(G[:, c + 12:], 1) + c + 12]
    bad = label(Q); k = np.arange(len(Q)); li, ri = [np.interp(k, k[~bad], v[~bad]) for v in (li, ri)]
    li, ri = [median_filter(v, 15, mode='wrap') for v in (li, ri)]; mid = gaussian_filter1d((li + ri) / 2, 4, mode='wrap'); wd = gaussian_filter1d(ri - li, 5, mode='wrap')
    mid = np.where(bad, 0, mid); P = Q + N * gaussian_filter1d(mid, 3, mode='wrap')[:, None] * .7
M, _ = resample(P * S_PX, 1.0, True); M = np.stack([gaussian_filter1d(M[:, i], 2.5, mode='wrap') for i in (0, 1)], 1); M = smooth_heading(M, 6.0)
i0 = int(np.argmin(np.hypot(*(M - np.array(FINISH) * S_PX).T))); M = np.roll(M, -i0, 0)
cen_m = M.mean(0); toG = lambda px: np.asarray(px, float) * S_PX - cen_m; M = M - cen_m
wp, L = resample(M, 6.0, True); nW = len(wp); py = (wp + cen_m) / S_PX
near = lambda px: int(np.argmin(np.hypot(*(py - px).T)))
W = np.array([wd[int(np.argmin(np.hypot(*(P - q).T)))] * S_PX for q in py]); W = np.clip(gaussian_filter1d(W, 1.2, mode='wrap'), 11.5, 16.5).round(1)
# underlag: asfalten är gråare (mindre rött än blått) än gruset; gränserna syns tydligt i bilden: västra hårnålen till och med starten, och nordöstra hårnålen
a0, a1 = near((392, 1327)), near((668, 1389)); b0, b1 = near((990, 1087)), near((866, 1004))
surf = ['asfalt' if i >= a0 or i <= a1 or b0 <= i <= b1 else 'grus' for i in range(nW)] if a0 > a1 and a1 < nW // 2 else ['asfalt' if a0 <= i <= a1 or b0 <= i <= b1 else 'grus' for i in range(nW)]
# höjden (uppskattad, kartbilden visar den inte): depån, startplattan och västra delen ligger plant, långa rakan stiger till nordöstra hårnålen och det går nerför på norra sidan
HOJD = [(FINISH, 0), ((770, 1293), 0.2), ((905, 1160), 2.4), ((1050, 1035), 4.4), ((1052, 916), 4.8), ((930, 994), 3.9), ((780, 1017), 2.6), ((640, 1075), 1.5), ((612, 1250), 0.5), ((430, 1326), 0)]
hi = np.array([near(p) for p, _ in HOJD] + [nW]); hi[0] = 0; elev = np.interp(np.arange(nW), hi, [h for _, h in HOJD] + [0]); elev = gaussian_filter1d(elev, 3, mode='wrap').round(2)
m2 = lambda pts: [[round(float(x), 1), round(float(z), 1)] for x, z in toG(pts)]
J, _ = resample(crom(toG(JOKER), False, 1.0), 1.0, False); J = smooth_open(J, 3.0); Jr, JL = resample(J, 3.0, False)
C = toG(FIELD['c']); (x0, z0), (x1, z1) = m2(CHUTE)
out = dict(waypoints=[[round(float(x), 2), round(float(z), 2), float(w), s] for (x, z), w, s in zip(wp, W, surf)],
           customJoker=dict(path=[[round(float(x), 1), round(float(z), 1)] for x, z in Jr], w=9.5, surface='grus'), elev=elev.tolist(),
           startChute=dict(x0=x0, z0=z0, x1=x1, z1=z1, w=16.0, surface='asfalt', label='LÄHTÖALUE'),
           paddock=dict(exit=m2(EXIT), field=dict(x=round(float(C[0]), 1), z=round(float(C[1]), 1), ang=round(float(np.arctan2(FIELD['dir'][1], FIELD['dir'][0])), 3), L=FIELD['L'], W=FIELD['W']), start=m2(START)))
def side_pt(px, lat):
    i = near(px); a = wp[(i - 1) % nW]; b = wp[(i + 1) % nW]; tx, tz = (b - a) / np.hypot(*(b - a)); return wp[i] + np.array([-tz, tx]) * (np.sign(lat) * (W[i] / 2 + abs(lat)))
out['posts'] = [dict(n=str(k + 1), x=round(float(q[0]), 1), z=round(float(q[1]), 1)) for k, q in enumerate(side_pt(p, l) for p, l in
                [((960, 1112), 6), ((1092, 950), 7), ((985, 955), 6), ((760, 1022), 6), ((613, 1180), -6), ((560, 1327), 6), ((283, 1385), 7), ((450, 1450), 6)])]
bygg = lambda namn, px, sx, sz, sy, col: dict(name=namn, x=round(float(toG(px)[0]), 1), z=round(float(toG(px)[1]), 1), sx=sx, sz=sz, sy=sy, col=col)
out['buildings'] = [bygg('TUOMARITORNI', (738, 1422), 5, 5, 6.0, [0.78, 0.22, 0.16, 1]), bygg('KATSASTUS / TOIMISTO', (262, 1530), 30, 12, 4.0, [0.86, 0.86, 0.88, 1]),
                    bygg('KIOSKI', (349, 1694), 11, 10, 3.4, [0.84, 0.84, 0.88, 1]), bygg('SELOSTAMO', (832, 962), 14, 4, 3.0, [0.9, 0.88, 0.84, 1])]
out['px2m'] = [S_PX, *map(float, cen_m)]   # för flygbild_mark.py; tas bort ur trackgeo
json.dump(out, open(sys.argv[2], 'w'))
asp = np.array([s == 'asfalt' for s in surf]); rb = np.array([float(at(bl[..., 0] - bl[..., 2], np.array([q[0]]), np.array([q[1]]))[0]) for q in py])
print(f'längd {L:.0f} m, {nW} punkter, asfalt {asp.mean() * 100:.0f} % ({asp.sum() * L / nW:.0f} m), bredd {W.min()}–{W.max()} m, lisälenkki {JL:.0f} m, {S_PX:.4f} m/px | färg (rött − blått) asfalt {np.median(rb[asp]):.0f}, grus {np.median(rb[~asp]):.0f}')
if len(sys.argv) > 3:   # kontrollbild
    k = 1.5; v = cv2.resize(img.astype(np.uint8)[860:1860, 0:1179], None, fx=k, fy=k); T = lambda m: (((np.asarray(m, float) + cen_m) / S_PX - [0, 860]) * k).astype(np.int32).reshape(-1, 1, 2)
    for i in range(nW): cv2.line(v, tuple(map(int, T([wp[i]])[0, 0])), tuple(map(int, T([wp[(i + 1) % nW]])[0, 0])), (40, 60, 255) if asp[i] else (255, 40, 40), 2)
    t = np.roll(wp, -1, 0) - np.roll(wp, 1, 0); t /= np.hypot(*t.T)[:, None]; nn = np.stack([-t[:, 1], t[:, 0]], 1) * W[:, None] / 2
    for s in (1, -1): cv2.polylines(v, [T(wp + nn * s)], True, (0, 255, 255), 1)
    cv2.polylines(v, [T(Jr)], False, (255, 0, 255), 2); cv2.polylines(v, [T(out['paddock']['exit'])], False, (255, 160, 0), 2); cv2.polylines(v, [T(out['paddock']['start'])], False, (0, 255, 0), 2)
    f = out['paddock']['field']; u = np.array([np.cos(f['ang']), np.sin(f['ang'])]); w_ = np.array([-u[1], u[0]]); c_ = np.array([f['x'], f['z']])
    cv2.polylines(v, [T([c_ + u * a * f['L'] / 2 + w_ * b * f['W'] / 2 for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))])], True, (255, 255, 255), 2)
    for b in out['buildings']: cv2.rectangle(v, tuple(map(int, T([[b['x'] - b['sx'] / 2, b['z'] - b['sz'] / 2]])[0, 0])), tuple(map(int, T([[b['x'] + b['sx'] / 2, b['z'] + b['sz'] / 2]])[0, 0])), (255, 255, 0), 1)
    for p in out['posts']: cv2.circle(v, tuple(map(int, T([[p['x'], p['z']]])[0, 0])), 5, (255, 255, 0), -1); cv2.putText(v, p['n'], tuple(map(int, T([[p['x'], p['z']]])[0, 0])), 0, .6, (255, 255, 0), 2)
    cv2.circle(v, tuple(map(int, T([wp[0]])[0, 0])), 7, (0, 255, 0), -1); Image.fromarray(v).save(sys.argv[3])
