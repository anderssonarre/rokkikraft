# Mark ur flygbild: fotot i spelets koordinater + bitmaskar (täckning, skog, grönt) – som Kouvolas skanning men ur en vanlig flygbild.
import cv2, numpy as np, json, re, sys, base64
G = json.load(open('/tmp/trk/geo.json'))
IMG = {'tammisaari':'467c971a','rantasalmi':'484dcee1','pihtipudas':'18afcfa1','joutsa':'6727e3b1','virtasalmi':'f60280af','vilppula':'d4b12732','pieksamaki':'1430f48f','karstula':'ab446bdb','heinola':'1c54b839'}
src = open('/home/claude/rokkikraft/js/trackgeo.js').read()
def geo(tid): m = re.search(r'^  ' + tid + r': (\{.*\}),?$', src, re.M); return json.loads(m.group(1).rstrip(','))
PAINT = [(230, 27, 27), (255, 230, 0), (0, 77, 230), (128, 214, 255), (252, 153, 252), (96, 0, 128), (38, 230, 0), (255, 132, 19), (187, 145, 103), (97, 61, 48), (142, 86, 46), (128, 130, 133), (167, 169, 172)]
def setup(tid):
    if tid == 'hyvinkaa':   # äldre skärmbild utan färgkod, inpassad (SIFT) på den färgkodade kartan → samma koordinater som fargkod
        S, cx, cz = json.load(open('/tmp/gr/hyvinkaa.json'))['px2m']; A = cv2.imread('/tmp/hyv/src.png'); C = cv2.imread('/mnt/user-data/uploads/d274c417-image.jpg'); M = np.load('/tmp/gr/reg_hyvinkaa.npy')
        v = np.zeros(C.shape[:2], np.uint8); v[250:C.shape[0] - 330] = 1; v[C.shape[0] - 700:, C.shape[1] - 190:] = 0
        Wc = cv2.warpAffine(C, M, (A.shape[1], A.shape[0])); Wv = cv2.warpAffine(v, M, (A.shape[1], A.shape[0]), flags=cv2.INTER_NEAREST)
        return Wc, S, np.array([cx, cz]), 'iphone', Wv
    if tid in ('tammisaari', 'akaa'):   # färgkodade kartor: fargkod-skriptens px2m
        k = {'hyvinkaa': 'hyv', 'tammisaari': 'tam', 'akaa': 'aka'}[tid]; S, cx, cz = json.load(open(f'/tmp/gr/{tid}.json'))['px2m']
        return cv2.imread(f'/tmp/{k}/src.png'), S, np.array([cx, cz]), 'fargkod', None
    if tid == 'vessingsboda':
        S = 0.56; ex = np.array(geo(tid)['paddock']['exit']); return cv2.imread('/tmp/ves/src.png'), S, np.array([322, 234]) * S - ex[-1], 'fargkod', None
    g = G[tid]; return cv2.imread(f'/mnt/user-data/uploads/{IMG[tid]}-image.jpg'), g['s'], np.array(g['cen']), 'iphone', None
def build(tid, out):
    I, S, cen, kind, V0 = setup(tid); H, W = I.shape[:2]; d = geo(tid)
    valid = np.ones((H, W), np.uint8) if V0 is None else V0.copy()
    if kind == 'iphone' and V0 is None:   # Apple Kartor-skärmbild: statusrad, sökfält, knappar och miniatyrbild bort
        valid[:250] = 0; valid[H - 330:] = 0; valid[H - 700:, W - 190:] = 0; valid[H - 700:, :450] = 0
    hsv = cv2.cvtColor(I, cv2.COLOR_BGR2HSV); h, s_, v = [hsv[:, :, i].astype(int) for i in range(3)]
    paint = np.zeros((H, W), bool)
    if kind == 'iphone':
        paint |= (h >= 100) & (h <= 128) & (s_ > 85) & (v > 70)          # blå markeringar
        paint |= ((h < 8) | (h > 170)) & (s_ > 110) & (v > 110)           # röda kantlinjer
        paint |= (h >= 135) & (h <= 170) & (s_ > 70) & (v > 90)           # rosa/lila
    else:
        # färgkoden är helt platta färger: exakt kulör OCH ingen struktur (riktig sand/grus har struktur)
        flat = np.zeros((H, W), bool); Fi = I.astype(np.float32)
        sd = np.sqrt(np.maximum(cv2.blur(Fi * Fi, (5, 5)) - cv2.blur(Fi, (5, 5)) ** 2, 0)).max(2); flat = sd < 7
        for c in [(230, 27, 27), (255, 230, 0), (0, 77, 230), (128, 214, 255), (252, 153, 252), (96, 0, 128), (38, 230, 0), (255, 132, 19)]: paint |= (np.abs(I.astype(int) - c[::-1]).max(2) < 40)
        for c in [(97, 61, 48), (142, 86, 46)]: paint |= (np.abs(I.astype(int) - c[::-1]).max(2) < 12) & flat   # depåns bruna klotter
        # ljusbrunt (grus) och grått (asfalt) ligger på själva banan, under vägen – de får vara kvar
    paint = cv2.morphologyEx(paint.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    paint = cv2.dilate(paint, np.ones((7, 7), np.uint8)) if kind == 'iphone' else cv2.dilate(paint, np.ones((5, 5), np.uint8))
    clean = cv2.inpaint(I, paint, 5, cv2.INPAINT_TELEA)
    cov = (valid & (1 - paint)).astype(np.uint8); cov = cv2.erode(cov, np.ones((5, 5), np.uint8))
    # skog: mörkt, grönt och strukturerat; grönt: gräs och skog
    b, g, r = [cv2.GaussianBlur(clean, (0, 0), 2)[:, :, i].astype(int) for i in range(3)]
    gray = cv2.cvtColor(clean, cv2.COLOR_BGR2GRAY).astype(np.float32); std = np.sqrt(np.maximum(cv2.GaussianBlur(gray * gray, (0, 0), 3) - cv2.GaussianBlur(gray, (0, 0), 3) ** 2, 0))
    lum = (r + g + b) / 3; forest = (lum < 62) & (g + 3 >= r) & (std > 11)
    forest = cv2.morphologyEx(forest.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)); forest = cv2.morphologyEx(forest, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    veg = ((g > r + 3) & (g > b - 2) | (forest > 0)).astype(np.uint8)
    # utsnitt: banan ± 200 m (inom bilden och det giltiga området)
    P = [p[:2] for p in d['waypoints']] + (d.get('customJoker') or {}).get('path', []) + [p for p in (d.get('paddock') or {}).get('exit', [])]
    P = (np.array(P) + cen) / S; m = 200 / S
    x0p, x1p = int(max(0, P[:, 0].min() - m)), int(min(W, P[:, 0].max() + m)); y0p, y1p = int(max(0, P[:, 1].min() - m)), int(min(H, P[:, 1].max() + m))
    ys, xs = np.nonzero(cov[y0p:y1p, x0p:x1p]); x0p, x1p, y0p, y1p = x0p + xs.min(), x0p + xs.max() + 1, y0p + ys.min(), y0p + ys.max() + 1
    crop = clean[y0p:y1p, x0p:x1p]; ch, cw = crop.shape[:2]
    pot = lambda n: 1 << int(round(np.log2(max(256, min(2048, n)))))
    OW, OH = pot(cw), pot(ch); cv2.imwrite(out + '.jpg', cv2.resize(crop, (OW, OH), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 82])
    gx0, gz0 = x0p * S - cen[0], y0p * S - cen[1]; sx, sz = cw * S, ch * S
    C = 3.0; nx, nz = int(np.ceil(sx / C)), int(np.ceil(sz / C))
    def grid(M):
        out_ = np.zeros((nz, nx), np.uint8)
        for j in range(nz):
            py = np.clip(((gz0 + (j + 0.5) * C) + cen[1]) / S, 0, H - 1).astype(int)
            pxs = np.clip(((gx0 + (np.arange(nx) + 0.5) * C) + cen[0]) / S, 0, W - 1).astype(int); out_[j] = M[py, pxs]
        return out_
    cg, tg, vg = grid(cov), grid(cv2.dilate(forest, np.ones((3, 3), np.uint8))), grid(veg)
    enc = lambda a: base64.b64encode(np.packbits(a.ravel()).tobytes()).decode()
    meta = dict(x0=round(float(gx0), 2), z0=round(float(gz0), 2), sx=round(float(sx), 2), sz=round(float(sz), 2), nx=nx, nz=nz, cell=C, trees=enc(tg), cov=enc(cg), veg=enc(vg))
    # kontrollbild: foto, banan, skog (grön), ej täckt (mörk)
    vis = cv2.resize(crop, (int(cw * 900 / max(cw, ch)), int(ch * 900 / max(cw, ch)))); f = vis.shape[1] / cw
    Wp = (np.array([p[:2] for p in d['waypoints']]) + cen) / S; Wp = ((Wp - [x0p, y0p]) * f).astype(np.int32); cv2.polylines(vis, [Wp.reshape(-1, 1, 2)], True, (0, 0, 255), 2)
    tv = cv2.resize(tg, (vis.shape[1], vis.shape[0]), interpolation=cv2.INTER_NEAREST); cvv = cv2.resize(cg, (vis.shape[1], vis.shape[0]), interpolation=cv2.INTER_NEAREST)
    vis[tv > 0] = (vis[tv > 0] * 0.5 + np.array([0, 150, 0]) * 0.5).astype(np.uint8); vis[cvv == 0] = vis[cvv == 0] // 3; cv2.imwrite(out + '_vis.png', vis)
    print(tid, kind, 'utsnitt', cw, 'x', ch, 'px →', OW, 'x', OH, '|', round(sx), 'x', round(sz), 'm | täckt', round(cg.mean() * 100), '% skog', round(tg.mean() * 100), '%')
    return meta
if __name__ == '__main__':
    res = {}
    for tid in sys.argv[1].split(','): res[tid] = build(tid, f'/tmp/gr/{tid}_mark')
    json.dump(res, open(sys.argv[2], 'w'))
