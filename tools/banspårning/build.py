import json, sys, numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter
sys.path.insert(0, '/tmp/trk'); from surf import feats
OLD = json.load(open('/tmp/trk/oldsurf.json')); OLDM = json.load(open('/tmp/trk/oldmap.json'))
CFG = {
 'tammisaari': dict(k='tam', finish=(800, 1430), L=800, asph=0.33, jw=7.5),
 'rantasalmi': dict(k='ran', finish=(600, 1510), L=950, asph=0.16, jw=11),
 'pihtipudas': dict(k='pih', finish=(330, 815), L=920, asph=0.20, legacy=dict(startFrac=0.80, endFrac=0.93, D=18.0, w=8.5)),
 'pieksamaki': dict(k='pie', finish=(870, 1145), L=994, asph=0.33, jw=9.5),
 'vilppula':   dict(k='vil', finish=(320, 880), s=13.0 / 45.2, asph=0.0, jw=9),
 'joutsa':     dict(k='jou', finish=(515, 1190), L=900, asph=0.60, jw=9, asphOld=True),
 'kouvola':    dict(k='kou', finish=(250, 1250), L=1060, asph=0.58, jw=9),
 'heinola':    dict(k='hei', finish=(790, 1765), rev=True, s=12.5 / 42.0, asph=0.0, jw=9),
 'karstula':   dict(k='kar', finish=(880, 868), L=766, asph=0.0, jw=8.5),
 'hyvinkaa':   dict(k='hyv', finish=(430, 1480), L=1450, asph=0.35, jw=9.5),
 'virtasalmi': dict(k='vir', finish=(715, 1020), L=1166, asph=1.0, jw=9),
 'akaa':       dict(k='aka', finish=(298, 1290), L=1000, asph=1.0, jw=8),
}
WCL = {'karstula': (10, 11), 'rantasalmi': (12, 22), 'pieksamaki': (12, 18), 'kouvola': (12, 18), 'pihtipudas': (12, 16), 'akaa': (8, 16), 'joutsa': (12, 12.5), 'tammisaari': (10, 14), 'hyvinkaa': (12, 16)}
def arclen(P, closed):
    Q = np.vstack([P, P[:1]]) if closed else P
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(Q, axis=0).T))])
def resample(P, step, closed, vals=None):
    cum = arclen(P, closed); L = cum[-1]; m = max(3, int(round(L / step)))
    s = np.linspace(0, L, m, endpoint=not closed)
    Q = np.vstack([P, P[:1]]) if closed else P
    out = np.stack([np.interp(s, cum, Q[:, 0]), np.interp(s, cum, Q[:, 1])], 1)
    if vals is None: return out, s, L
    V = np.concatenate([vals, vals[:1]]) if closed else vals
    return out, s, L, np.interp(s, cum, V)
# returväg (px i flygbilden, från banan efter mål: U-sväng, förbi mållinjen, till depån) och depåplanen (riktning in i planen, mått i meter)
PAD = {
 'tammisaari': dict(exit=[[738,1238],[745,1214],[763,1204],[808,1211],[848,1232],[878,1266],[899,1306],[913,1349],[922,1394],[933,1438],[950,1470],[968,1500]], field=dict(dir=47, L=70, W=50)),
 'rantasalmi': dict(exit=[[901,1625],[880,1665],[846,1672],[811,1661],[763,1646],[714,1634],[666,1616],[621,1592],[587,1554],[552,1518],[514,1485],[474,1454],[432,1426],[400,1400]], field=dict(dir=-133, L=80, W=60)),
 'pihtipudas': dict(exit=[[255,826],[215,845],[175,850],[150,835],[155,805],[189,785],[236,753],[273,712],[314,674],[358,640],[399,602],[442,567],[493,545],[527,501],[576,474],[630,455],[686,442],[745,423],[757,385]], field=dict(dir=-80, L=70, W=50)),
 'pieksamaki': dict(exit=[[926,1168],[945,1140],[935,1105],[917,1086],[881,1060],[831,1050],[781,1047],[731,1047],[680,1047],[633,1060],[569,1065],[518,1066],[480,1050],[483,1010],[476,960],[446,919],[400,898],[350,891],[310,888]], field=dict(dir=180, L=70, W=50)),
 'vilppula':   dict(exit=[[197,858],[219,813],[261,784],[309,768],[325,720],[359,683],[404,657],[449,633],[497,616],[545,600],[596,585],[649,577],[698,589],[722,620],[730,655]], field=dict(dir=56, L=100, W=60)),
 'joutsa':     dict(exit=[[382,1045],[384,1010],[400,990],[441,987],[494,1005],[530,1048],[570,1087],[610,1125],[645,1168],[679,1212],[720,1249],[758,1289],[793,1333],[832,1373],[868,1415],[890,1450]], field=dict(dir=50, L=70, W=50)),
 'kouvola':    dict(exit=[[602,1124],[640,1120],[668,1100],[676,1078],[649,1041],[604,1034],[559,1030],[514,1030],[468,1030],[423,1027],[378,1021],[333,1016],[288,1012],[243,1009],[197,1006],[142,1020],[99,1037],[87,1081],[82,1126],[70,1169],[86,1209],[100,1252],[111,1296],[123,1340],[136,1384],[147,1428],[120,1468],[63,1476],[18,1466]], field=dict(dir=180, L=70, W=56)),
 'heinola':    dict(exit=[[805,1820],[835,1815],[858,1790],[866,1755],[865,1720],[863,1691],[859,1641],[832,1598],[807,1554],[778,1513],[752,1469],[722,1428],[684,1394],[668,1346],[655,1300]], field=dict(dir=-100, L=70, W=50)),
 'karstula':   dict(exit=[[815,911],[800,928],[815,942],[850,940],[908,951],[942,988],[972,1029],[985,1078]], field=dict(dir=130, L=70, W=50)),
 'hyvinkaa':   dict(exit=[[372,1420],[374,1403],[376,1370],[400,1358],[466,1365],[511,1369],[554,1384],[579,1423],[607,1459],[637,1494],[663,1531],[691,1567],[730,1592],[774,1605]], field=dict(dir=6, L=90, W=60)),
 'virtasalmi': dict(exit=[[678,963],[698,946],[722,958],[740,990],[753,1025],[768,1070],[790,1110],[806,1150],[800,1185],[790,1216],[815,1245],[851,1273],[862,1300]], field=dict(dir=46, L=90, W=44)),
 'akaa':       dict(exit=[[300,1188],[290,1165],[268,1162],[255,1180],[252,1215],[250,1255],[238,1285],[190,1290],[152,1277],[139,1239],[147,1199],[164,1162]], field=dict(dir=-90, L=70, W=56)),
}
res = {}
for tid, c in CFG.items():
    r = json.load(open(f"/tmp/trk/{c['k']}_out.json"))
    P = np.array(r['main']['pts'], float); wpx = np.array(r['main']['wpx'], float)
    fe = feats(c['k'])  # (warmth, brightness) per dense sample
    if c.get('rev'): P = P[::-1].copy(); wpx = wpx[::-1].copy(); fe = fe[::-1].copy()
    i0 = int(np.argmin(np.hypot(P[:, 0] - c['finish'][0], P[:, 1] - c['finish'][1])))
    P = np.roll(P, -i0, 0); wpx = np.roll(wpx, -i0); fe = np.roll(fe, -i0, 0)
    Lpx = arclen(P, True)[-1]
    s = c['L'] / Lpx if 'L' in c else c['s']
    M = P * s
    # utjämning i meter (sigma 1.6 m) mot små hack från spårningen
    step = Lpx / len(P) * s
    sg = 1.6 / step
    M = np.stack([gaussian_filter1d(M[:, 0], sg, mode='wrap'), gaussian_filter1d(M[:, 1], sg, mode='wrap')], 1)
    # jämn 1 m-sampling och utjämning av hack: punkter där kurvradien är under RMIN glättas lokalt tills den är borta
    M, _, _ = resample(M, 1.0, True)
    RMIN = c.get('rmin', 7.5)
    def curvK(Q):
        a = np.roll(Q, 3, 0); b = np.roll(Q, -3, 0)
        h1 = np.arctan2(Q[:, 1] - a[:, 1], Q[:, 0] - a[:, 0]); h2 = np.arctan2(b[:, 1] - Q[:, 1], b[:, 0] - Q[:, 0])
        return np.angle(np.exp(1j * (h2 - h1))) / 3.0
    for it in range(400):
        Kc = curvK(M); bad = np.abs(Kc) > 1 / RMIN
        if not bad.any(): break
        msk = np.convolve(np.concatenate([bad[-6:], bad, bad[:6]]).astype(float), np.ones(13), 'same')[6:-6] > 0
        Ms = (np.roll(M, 1, 0) + np.roll(M, -1, 0) + np.roll(M, 2, 0) + np.roll(M, -2, 0) + M) / 5
        M = np.where(msk[:, None], Ms, M)
    print('   kinks kvar:', int((np.abs(curvK(M)) > 1 / RMIN).sum()), 'efter', it, 'pass')
    step = 1.0
    if 'L' in c:  # utjämningen kortar banan lite: skala tillbaka till den angivna längden
        k = c['L'] / arclen(M, True)[-1]; M = M * k; s = s * k
    cen = M.mean(0); M = M - cen
    # bredd (m) och asfaltandel
    nn = len(M); fr = np.arange(nn) / nn; fo = np.arange(len(wpx)) / len(wpx)
    wpx = np.interp(fr, fo, wpx); fe = np.stack([np.interp(fr, fo, np.nan_to_num(fe[:, 0], nan=np.nanmedian(fe[:, 0]))), np.interp(fr, fo, np.nan_to_num(fe[:, 1], nan=np.nanmedian(fe[:, 1])))], 1)
    wm = median_filter(wpx * s, size=max(3, int(20 / step)), mode='wrap')
    lo, hi = WCL.get(tid, (10, 18))
    if np.median(wm) < max(9, lo) or tid in ('akaa', 'virtasalmi', 'karstula'): wm = np.full_like(wm, OLD[tid]['width'])  # vägmasken mäter inte bredden här: banans angivna bredd
    wm = np.clip(wm, lo, hi)
    n = len(M)
    if c['asph'] >= 0.999: A = np.ones(n, bool)
    elif c['asph'] <= 0.001: A = np.zeros(n, bool)
    elif c.get('asphOld'):
        S = np.array(OLD[tid]['S'], float); A = np.interp(np.arange(n) / n, np.arange(len(S)) / len(S), S) > 0.5
    else:
        w_, b_ = fe[:, 0], fe[:, 1]; ok = ~np.isnan(w_)
        sc = np.where(ok, -(np.nan_to_num(b_) - np.nanmedian(b_)) / (np.nanstd(b_) + 1e-6) - (np.nan_to_num(w_) - np.nanmedian(w_)) / (np.nanstd(w_) + 1e-6), -9)
        sc = median_filter(sc, size=max(3, int(25 / step)), mode='wrap')
        thr = np.quantile(sc, 1 - c['asph']); A = sc >= thr
        # minsta sträcka 25 m
        A = median_filter(A.astype(float), size=max(3, int(25 / step)), mode='wrap') > 0.5
    wp, sw, L = resample(M, 6.0, True)
    idx = np.clip(np.searchsorted(arclen(M, True)[:-1], sw), 0, n - 1)
    W = wm[idx]; SA = A[idx]
    surf0 = 'asfalt' if c['asph'] >= 0.999 else 'grus'
    wps = [[round(float(p[0]), 1), round(float(p[1]), 1), round(float(w), 1), 'asfalt' if a else 'grus'] for p, w, a in zip(wp, W, SA)]
    out = dict(len=L, s=s, cen=cen.tolist(), waypoints=wps, asphFrac=float(SA.mean()))
    if 'legacy' in c: out['customJoker'] = dict(c['legacy'], side=1)
    else:
        J = np.array(r['joker']['pts'], float)
        J = J * s - cen
        J = np.stack([gaussian_filter1d(J[:, 0], 1.2 / s, mode='nearest'), gaussian_filter1d(J[:, 1], 1.2 / s, mode='nearest')], 1)
        if c.get('rev'): J = J[::-1].copy()
        J, _, _ = resample(J, 1.0, False)
        def kOpen(Q):
            a = np.vstack([Q[:1].repeat(3, 0), Q[:-3]]); b = np.vstack([Q[3:], Q[-1:].repeat(3, 0)])
            h1 = np.arctan2(Q[:, 1] - a[:, 1], Q[:, 0] - a[:, 0]); h2 = np.arctan2(b[:, 1] - Q[:, 1], b[:, 0] - Q[:, 0])
            K = np.angle(np.exp(1j * (h2 - h1))) / 3.0; K[:3] = 0; K[-3:] = 0; return K
        for it in range(600):
            bad = np.abs(kOpen(J)) > 1 / 7.0
            if not bad.any(): break
            msk = np.convolve(bad.astype(float), np.ones(13), 'same') > 0; msk[0] = msk[-1] = False
            Js = J.copy(); Js[1:-1] = (J[:-2] + J[1:-1] + J[2:]) / 3
            J = np.where(msk[:, None], Js, J)
        Jr, _, JLn = resample(J, 3.0, False)
        out['customJoker'] = dict(path=[[round(float(x), 1), round(float(z), 1)] for x, z in Jr], w=c['jw'])
        out['jLen'] = JLn
    if OLD[tid]['elev']:
        E = np.array(OLD[tid]['elev']); o = np.argsort(E[:, 0]); fr = E[o, 0]; ev = E[o, 1]
        out['elev'] = [round(float(np.interp(q / len(wps), np.concatenate([fr - 1, fr, fr + 1]), np.concatenate([ev, ev, ev]))), 1) for q in range(len(wps))]
    if tid in PAD:
        pd = PAD[tid]; f = pd['field']
        ex = [[x * s - cen[0], y * s - cen[1]] for x, y in pd['exit']]; a = np.radians(f['dir']); E = ex[-1]
        out['paddock'] = dict(exit=[[round(x, 1), round(z, 1)] for x, z in ex],
                              field=dict(x=round(E[0] + np.cos(a) * (f['L'] / 2 + 2), 1), z=round(E[1] + np.sin(a) * (f['L'] / 2 + 2), 1), ang=round(float(a), 3), L=f['L'], W=f['W']))
    res[tid] = out
    print(f"{tid:11s} s={s:.3f} m/px len={L:.0f} wp={len(wps)} asph={SA.mean():.2f} w={np.median(W):.1f} [{W.min():.1f},{W.max():.1f}] joker={out.get('jLen', 0):.0f}")
json.dump(res, open('/tmp/trk/geo.json', 'w'))
