# Staden i stadskörningen ur Arvids isometric_city_3d_model.glb (Tripo): ett diorama av en stad som blir en körbar stad på
# ca 1,5 km. Modellen är gjord ur en isometrisk bild, så gatunätet är snett (gatorna möts i ca 70°): stadens plan rätas ut med
# en affin avbildning så att avenyerna går längs x och tvärgatorna längs z.
#   1. uppifrånbild (färg + högsta höjd per punkt, 4096 × 4096) och markens höjd (öppning med stor kärna, utjämnad)
#   2. vägarna = de lägsta stråken (modellens gator ligger under gräsmattorna); vinklarna mäts med Hough
#   3. rutnät 1 m: 0 utanför, 1 mark (gräs, torg), 2 väg, 3 vatten, 4 hinder (hus, träd) → city_map.png (värde × 50)
#   4. markbilden (färg uppifrån, 0,5 m per punkt) och husen/träden (allt som står mer än ca 3 m över marken) förenklade
#      till TARGET trianglar med färgerna i hörnen, i 6 × 6 bitar → city.glb (nät ground + b_i_j)
#   5. gator för trafiken (långa raka vägstråk) och stadens fyra hörn → city.json
#   python3 -B tools/modeller/stad.py <isometric_city.glb> <utmapp>
import os, sys, json, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_bil as TB, tripo_prop as TP, meshopt as INR

SIDE_M = 1500.0                      # stadens sida (det kvadratiska dioramat) i meter
NR = 4096                            # uppifrånbildens upplösning
TARGET = int(os.environ.get('TARGET', 220000))
ROAD_D, RAISE_D = 0.0016, 0.0032     # höjd över markytan (modellens enheter): vägarna lägst, hinder (hus, träd) högre än ca 3 m
CH = 6                               # husen i CH × CH bitar (bara de som syns ritas)


def raster(P, I, UV, tex):
    th, tw = tex.shape[:2]; x0, z0 = P[:, 0].min(), P[:, 2].min(); span = max(P[:, 0].max() - x0, P[:, 2].max() - z0) * 1.0001; R = span / NR
    H = np.full((NR, NR), -1.0, np.float32); C = np.zeros((NR, NR, 3), np.uint8)
    for b0 in range(0, len(I), 400000):
        T = I[b0:b0 + 400000]; A, B, Cc = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        ar = np.abs((B[:, 0] - A[:, 0]) * (Cc[:, 2] - A[:, 2]) - (Cc[:, 0] - A[:, 0]) * (B[:, 2] - A[:, 2])) / 2 / (R * R)
        n = np.clip((ar * 3).astype(int) + 1, 1, 400); tri = np.repeat(np.arange(len(T)), n)
        r1, r2 = np.random.rand(len(tri)), np.random.rand(len(tri)); sq = np.sqrt(r1); w0, w1, w2 = 1 - sq, sq * (1 - r2), sq * r2
        p = A[tri] * w0[:, None] + B[tri] * w1[:, None] + Cc[tri] * w2[:, None]
        uv = UV[T[tri, 0]] * w0[:, None] + UV[T[tri, 1]] * w1[:, None] + UV[T[tri, 2]] * w2[:, None]
        px = np.clip(((p[:, 0] - x0) / R).astype(int), 0, NR - 1); pz = np.clip(((p[:, 2] - z0) / R).astype(int), 0, NR - 1)
        col = tex[np.clip((uv[:, 1] * th).astype(int), 0, th - 1), np.clip((uv[:, 0] * tw).astype(int), 0, tw - 1)]
        h = p[:, 1].astype(np.float32); o = np.argsort(h); px, pz, h, col = px[o], pz[o], h[o], col[o]
        m = h > H[pz, px]; H[pz[m], px[m]] = h[m]; C[pz[m], px[m]] = col[m]
    return H, C, (x0, z0, R)


def street_lines(rd, wx0, wz0, gap=14, minlen=200):
    """Raka gator ur vägrutnätet: för varje rad den längsta vägsträckan (luckor upp till gap m, t.ex. korsningar och fläckar);
    rader i följd med långa sträckor som ligger ungefär på samma ställe är en gata (mitt, bredd och gemensam sträcka)."""
    def longest(row):
        idx = np.nonzero(row)[0]
        if not len(idx): return (0, 0)
        best = (0, 0); s0 = p0 = idx[0]
        for q in list(idx[1:]) + [10 ** 9]:
            if q - p0 > gap:
                if p0 - s0 > best[1] - best[0]: best = (s0, p0)
                s0 = q
            p0 = q
        return best
    out = []; dz = 5   # gatorna är inte exakt raka i rutnätet (vinkelfel, ojämna kanter): vidga dem ±dz m tvärs över
    for axis, M in (('x', rd), ('z', rd.T)):
        M = cv2.dilate(M.astype(np.uint8), np.ones((2 * dz + 1, 1), np.uint8)) > 0
        R = [longest(M[r]) for r in range(M.shape[0])]; ln = np.array([b - a for a, b in R]); r = 0
        while r < len(R):   # grupper av rader i följd med långa sträckor; gatans sträcka = den längsta radens, bredden = raderna som täcker den
            if ln[r] < minlen: r += 1; continue
            r0 = r
            while r + 1 < len(R) and ln[r + 1] >= minlen: r += 1
            rb = r0 + int(np.argmax(ln[r0:r + 1])); lo, hi = R[rb]
            cov = [q for q in range(r0, r + 1) if min(hi, R[q][1]) - max(lo, R[q][0]) >= 0.6 * (hi - lo)]
            w = cov[-1] - cov[0] + 1 - 2 * dz
            if w >= 5:
                c = (cov[0] + cov[-1] + 1) / 2 + (wz0 if axis == 'x' else wx0); base = wx0 if axis == 'x' else wz0
                out.append({'axis': axis, 'c': round(float(c), 1), 'lo': round(float(base + lo + 4), 1), 'hi': round(float(base + hi - 4), 1), 'w': int(min(max(w, 6), 30))})
            r += 1
    return out


def clean_map(cm):
    """Små fläckar bort: hinder under 20 m² (enstaka buskar, brus) och vatten under 1 500 m² (blåaktiga tak och skuggor) blir mark."""
    for c, lim in ((4, 20), (3, 1500)):
        m = (cm == c).astype(np.uint8); n_, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=4); small = np.zeros(n_, bool); small[1:] = st[1:, 4] < lim; cm[small[lab] & (m > 0)] = 1
    return cm


def main(src, out):
    os.makedirs(out, exist_ok=True)
    P, UV, _, I, imgs = INR.decode(src); tex = cv2.cvtColor(imgs[0], cv2.COLOR_BGR2RGB); del imgs
    P = P.astype(np.float64); I = I.astype(np.int64)
    a = np.radians(45); co, si = np.cos(a), np.sin(a)          # dioramat står på spets: vrid 45° så att kanterna går längs x och z
    x, z = P[:, 0] - (P[:, 0].max() + P[:, 0].min()) / 2, P[:, 2] - (P[:, 2].max() + P[:, 2].min()) / 2
    P[:, 0], P[:, 2] = x * co - z * si, x * si + z * co; P[:, 1] -= P[:, 1].min()
    side = (P[:, 0].max() - P[:, 0].min() + P[:, 2].max() - P[:, 2].min()) / 2; K = SIDE_M / side
    print('trianglar', len(I), 'sida', round(side, 4), 'm/enhet', round(K, 1), flush=True)
    cache = os.environ.get('STAD_CACHE')   # mellanlager för raster (bara vid utveckling)
    if cache and os.path.exists(cache + '_H.npy'): H = np.load(cache + '_H.npy'); C = np.load(cache + '_C.npy'); rx0, rz0, R = np.load(cache + '_f.npy')
    else:
        H, C, (rx0, rz0, R) = raster(P, I, UV, tex)
        if cache: np.save(cache + '_H.npy', H); np.save(cache + '_C.npy', C); np.save(cache + '_f.npy', np.array([rx0, rz0, R]))
    valid = H > 0.003
    # markytan: öppning (min- sedan maxfilter, större än kvarteren) på en nedskalad höjdbild, utjämnad
    s = cv2.resize(np.where(valid, H, 0).astype(np.float32), (1024, 1024), interpolation=cv2.INTER_AREA); vs = s > 0.003; s2 = s.copy(); s2[~vs] = np.median(s[vs])
    k = np.ones((121, 121), np.uint8); G1 = cv2.GaussianBlur(cv2.dilate(cv2.erode(s2, k), k), (0, 0), 18)
    G = cv2.resize(G1, (NR, NR), interpolation=cv2.INTER_LINEAR); D = cv2.medianBlur((H - G).astype(np.float32), 5)
    hsv = cv2.cvtColor(C, cv2.COLOR_RGB2HSV)
    raised = (D > RAISE_D) & valid
    water = valid & ~raised & (hsv[:, :, 0] > 92) & (hsv[:, :, 0] < 128) & (hsv[:, :, 1] > 70)
    d2 = cv2.resize(D, (2048, 2048), interpolation=cv2.INTER_AREA); v2 = cv2.resize(valid.astype(np.uint8), (2048, 2048), interpolation=cv2.INTER_NEAREST) > 0
    low = cv2.morphologyEx(((d2 < ROAD_D) & v2).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n_, lab, st, _ = cv2.connectedComponentsWithStats(low); keep = np.zeros(n_, bool); keep[1:] = st[1:, 4] > 1500; low = keep[lab].astype(np.uint8)
    road = (cv2.resize(low, (NR, NR), interpolation=cv2.INTER_NEAREST) > 0) & ~raised & ~water
    # gatornas riktningar (Hough på vägarnas mittlinjer)
    from skimage.morphology import skeletonize
    sk = skeletonize(cv2.resize(low, (1024, 1024), interpolation=cv2.INTER_NEAREST) > 0).astype(np.uint8) * 255
    L = cv2.HoughLinesP(sk, 1, np.pi / 720, 25, minLineLength=40, maxLineGap=8).reshape(-1, 4)
    ang = np.degrees(np.arctan2(L[:, 3] - L[:, 1], L[:, 2] - L[:, 0])) % 180; w = np.hypot(L[:, 2] - L[:, 0], L[:, 3] - L[:, 1])
    hst, e = np.histogram(ang, bins=180, range=(0, 180), weights=w); a1 = e[np.argmax(hst)] + 0.5
    near1 = np.abs(((ang - a1 + 90) % 180) - 90) < 6; a1 = a1 + np.average(((ang[near1] - a1 + 90) % 180) - 90, weights=w[near1])
    far = np.abs(((ang - a1 + 90) % 180) - 90) > 35; hst2, _ = np.histogram(ang[far], bins=180, range=(0, 180), weights=w[far]); a2 = e[np.argmax(hst2)] + 0.5
    near2 = np.abs(((ang - a2 + 90) % 180) - 90) < 6; a2 = a2 + np.average(((ang[near2] - a2 + 90) % 180) - 90, weights=w[near2])
    print(f'gatornas vinklar {a1:.2f}° och {a2:.2f}° (skillnad {abs(((a2 - a1 + 90) % 180) - 90):.1f}°)', flush=True)
    u1 = np.array([np.cos(np.radians(a1)), np.sin(np.radians(a1))]); u2 = np.array([np.cos(np.radians(a2)), np.sin(np.radians(a2))])
    if u1[0] < 0: u1 = -u1
    if u2[1] < 0: u2 = -u2
    if np.linalg.det(np.c_[u1, u2]) < 0: u1, u2 = u2, u1
    A = np.linalg.inv(np.c_[u1, u2]) * K                        # planet (x, z) → världen (meter): avenyerna längs x, tvärgatorna längs z
    # världens utsträckning (dioramats fyra hörn)
    cx, cz = (P[:, 0].max() + P[:, 0].min()) / 2, (P[:, 2].max() + P[:, 2].min()) / 2
    corners45 = np.array([[P[:, 0].min(), P[:, 2].min()], [P[:, 0].max(), P[:, 2].min()], [P[:, 0].max(), P[:, 2].max()], [P[:, 0].min(), P[:, 2].max()]]) - [cx, cz]
    cw = corners45 @ A.T; wx0, wz0 = np.floor(cw.min(0)) - 10; wx1, wz1 = np.ceil(cw.max(0)) + 10
    nx, nz = int(wx1 - wx0), int(wz1 - wz0); print('världen', nx, '×', nz, 'm', flush=True)
    # avbildning världens rutnät (1 m) → uppifrånbildens punkter (för cv2.warpAffine): punkt = ((inv(A)·(w) + c) − r0) / R
    Ai = np.linalg.inv(A)
    def warp(img, cell, interp, border=0):
        n1, n2 = int(nx / cell), int(nz / cell)
        M = np.zeros((2, 3)); M[:, :2] = Ai * cell / R; M[:, 2] = (Ai @ np.array([wx0 + cell / 2, wz0 + cell / 2]) + [cx, cz] - [rx0, rz0]) / R
        return cv2.warpAffine(img, M, (n1, n2), flags=interp | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_CONSTANT, borderValue=border)
    cls = np.zeros((NR, NR), np.uint8); cls[valid] = 1; cls[road] = 2; cls[water] = 3; cls[raised] = 4
    cm = warp(cls, 1.0, cv2.INTER_NEAREST)
    # små hinderfläckar (enstaka pixlar, buskar) bort, små hål i husen fylls
    cm = clean_map(cm)
    cv2.imwrite(os.path.join(out, 'city_map.png'), cm * 50)
    print('rutnät: mark', (cm == 1).mean().round(3), 'väg', (cm == 2).mean().round(3), 'vatten', (cm == 3).mean().round(3), 'hinder', (cm == 4).mean().round(3), flush=True)
    # markbilden (0,5 m per punkt, högst 4096)
    cell = max(0.5, max(nx, nz) / 4096); gimg = warp(C, cell, cv2.INTER_LINEAR, (44, 72, 92))
    ok, gjpg = cv2.imencode('.jpg', cv2.cvtColor(gimg, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 82])
    small = cv2.resize(gimg, (1024, int(1024 * gimg.shape[0] / gimg.shape[1])), interpolation=cv2.INTER_AREA); cv2.imwrite(os.path.join(out, 'ground_preview.jpg'), cv2.cvtColor(small, cv2.COLOR_RGB2BGR))
    # husen och träden: hörnens höjd över marken (markytan + gräsmattans nivå); bara trianglar som når mer än ca 3 m upp
    gx = np.clip(((P[:, 0] - rx0) / R).astype(int), 0, NR - 1); gz = np.clip(((P[:, 2] - rz0) / R).astype(int), 0, NR - 1)
    hv = P[:, 1] - G[gz, gx] - 0.0019
    keepT = (hv[I].max(1) > 0.0015) & (hv[I].min(1) > -0.004)
    W = np.empty_like(P); xy = (P[:, [0, 2]] - [cx, cz]) @ A.T; W[:, 0] = xy[:, 0]; W[:, 2] = xy[:, 1]; W[:, 1] = np.maximum(hv, 0) * K
    Ik = I[keepT]; print('hus och träd:', len(Ik), 'trianglar', flush=True)
    del G, D, H, raised, water, road, cls
    used, inv = np.unique(Ik, return_inverse=True); Pw, Tw = TB.weld(W[used], inv.reshape(-1, 3)); Pw, Tw = TB.qem(Pw, Tw, TARGET, 'stad')
    print('förenklad:', len(Tw), 'trianglar', flush=True)
    # färgerna: originalets textur är bara 4096 px för hela stan (ca 1 punkt per meter på husen), så en ny färgbild ger inget
    # mer än hörnfärger – varje hörn får medelfärgen av de närmaste originalhörnen
    from scipy.spatial import cKDTree
    th, tw = tex.shape[:2]; hv_ = np.unique(Ik); col = tex[np.clip((UV[hv_, 1] * th).astype(int), 0, th - 1), np.clip((UV[hv_, 0] * tw).astype(int), 0, tw - 1)].astype(np.float32)
    tree = cKDTree(W[hv_]); _, nn = tree.query(Pw, k=8); vcol = np.clip(col[nn].mean(1), 0, 255).astype(np.uint8); del tree, col
    Fn, Fa = TB.face_normals(Pw, Tw); nc = TB.smooth_normals(Pw, Tw, Fn, Fa, 50)
    meshes = [{'name': 'ground', 'P': np.array([[wx0, 0, wz0], [wx1, 0, wz0], [wx1, 0, wz1], [wx0, 0, wz1]]), 'N': np.array([[0, 1, 0]] * 4),
               'UV': np.array([[0, 0], [1, 0], [1, 1], [0, 1]]), 'idx': np.array([[0, 2, 1], [0, 3, 2]]), 'mat': 1}]
    cen = Pw[Tw].mean(1); bi = np.clip(((cen[:, 0] - wx0) / (wx1 - wx0) * CH).astype(int), 0, CH - 1); bj = np.clip(((cen[:, 2] - wz0) / (wz1 - wz0) * CH).astype(int), 0, CH - 1)
    for i in range(CH):
        for j in range(CH):
            sel = (bi == i) & (bj == j)
            if not sel.any(): continue
            T = Tw[sel]; flat = T.reshape(-1); N3 = nc[sel].reshape(-1, 3)
            kk = np.concatenate([flat[:, None], np.round(N3 * 64).astype(np.int64)], 1)
            _, first, inv2 = np.unique(kk, axis=0, return_index=True, return_inverse=True)
            meshes.append({'name': f'b_{i}_{j}', 'P': Pw[flat][first], 'N': N3[first], 'UV': None, 'C': vcol[flat][first], 'idx': inv2.ravel().reshape(-1, 3), 'mat': 0})
    TP.write_glb(os.path.join(out, 'city.glb'), meshes, [bytes(gjpg)],
                 [{'name': 'hus', 'color': [1, 1, 1, 1], 'rough': 0.85}, {'name': 'mark', 'image': 0, 'rough': 0.95}],
                 {'title': 'Staden (isometric_city_3d_model.glb)', 'author': 'Arvid Andersson', 'license': 'Tripo AI (https://www.tripo3d.ai)', 'source': '',
                  'changes': f'Uppskalad till en körbar stad på ca 1,5 km med uträtat gatunät; husen och träden förenklade till {len(Tw) // 1000} 000 trianglar med färgerna i hörnen, marken som en bild uppifrån.'})
    # gator för trafiken: långa raka vägstråk längs x (rader) och z (kolumner)
    rd = (cm == 2); lines = street_lines(rd, wx0, wz0)
    # stadens hörn (för Stora diagonalen): närmaste väg till dioramats fyra hörn
    ys, xs = np.nonzero(rd); corners = []
    for (qx, qz) in cw:
        d = (xs + wx0 + 0.5 - qx) ** 2 + (ys + wz0 + 0.5 - qz) ** 2; k_ = np.argmin(d); corners.append([round(float(xs[k_] + wx0 + 0.5), 1), round(float(ys[k_] + wz0 + 0.5), 1)])
    meta = {'x0': float(wx0), 'z0': float(wz0), 'nx': nx, 'nz': nz, 'cell': 1, 'lines': lines, 'corners': corners, 'outline': [[round(float(a_), 1), round(float(b_), 1)] for a_, b_ in cw]}
    json.dump(meta, open(os.path.join(out, 'city.json'), 'w'))
    print('klart:', len(lines), 'gator', f'city.glb {os.path.getsize(os.path.join(out, "city.glb")) / 1e6:.1f} MB', flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
