# Gör en spelbil av en Tripo AI-modell (en enda tät mesh, ofta flera miljoner trianglar, med EXT_meshopt_compression):
#   gcc -O3 -o /tmp/meshopt_dec tools/modeller/meshopt_dec.c -lm && gcc -O3 -o /tmp/qem tools/modeller/qem.c -lm
#   python3 -B tools/modeller/tripo_bil.py <modell.glb> <ut.glb> <längd i meter> [jobb.json]
# 1. modellen läggs med +X framåt, marken vid y = 0 och skalas till bilens riktiga längd
# 2. hjulen hittas där däcken står på marken; däck och fälg lyfts ut till noderna wheel_fl … (spelet byter dem mot sina egna)
# 3. karossen förenklas med kvadratiska felmått (qem.c) till ca 50 000 trianglar
# 4. en ny texturbild görs: ytan delas i plana bitar (efter normalens riktning), bitarna packas i en bild och varje
#    bildpunkt får färgen från närmaste punkt på originalets yta (originalets egen UV och textur)
# 5. märken och sponsortexter målas över (lådor i bilens koordinater, se jobbfilen)
import json, math, os, struct, subprocess, sys
import numpy as np, cv2
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import meshopt as INR                                     # avkodaren för EXT_meshopt_compression
QEM = os.environ.get('QEM', '/tmp/qem')
ATLAS = int(os.environ.get('ATLAS', 2048)); TARGET = int(os.environ.get('TARGET', 50000)); PAD = 4


def load(path, length):
    P, UV, N, I, imgs = INR.decode(path)
    s = length / (P[:, 0].max() - P[:, 0].min()); Q = P * s
    Q[:, 0] -= (Q[:, 0].max() + Q[:, 0].min()) / 2; Q[:, 2] -= (Q[:, 2].max() + Q[:, 2].min()) / 2; Q[:, 1] -= Q[:, 1].min()
    return Q, UV, N, I.astype(np.int64), cv2.cvtColor(imgs[0], cv2.COLOR_BGR2RGB)


def find_wheels(Q, r_fix=None):
    """Däcken: punkterna som står på marken, en grupp i varje hörn. Mitten i x och z ur kontaktytan, radien ur däckets
    översta punkt rakt ovanför (glappet upp till hjulhuset) – eller ur jobbfilen (wheel_r), där fälgen har ett hål i mitten."""
    g = Q[Q[:, 1] < 0.02]; W = []
    for name, sx, sz in (('wheel_fl', 1, -1), ('wheel_fr', 1, 1), ('wheel_rl', -1, -1), ('wheel_rr', -1, 1)):
        c = g[(np.sign(g[:, 0]) == sx) & (np.sign(g[:, 2]) == sz)]
        x0, x1 = np.percentile(c[:, 0], [1, 99]); z0, z1 = np.percentile(c[:, 2], [1, 99]); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        m = (np.abs(Q[:, 0] - cx) < 0.015) & (Q[:, 2] > min(z0, z1) + 0.03) & (Q[:, 2] < max(z0, z1) - 0.03) & (Q[:, 1] < 1.0)
        if r_fix: r = r_fix
        else: ys = np.sort(Q[m, 1]); ys = ys[ys > 0.25]; r = ys[np.argmax(np.diff(ys) > 0.05)] / 2   # första glappet ovanför däckets topp
        W.append({'name': name, 'c': np.array([cx, r, cz]), 'r': r, 'w': abs(z1 - z0), 'zo': max(abs(z0), abs(z1))})
    return W


def wheel_mask(Q, W):
    """Hörn inne i ett hjul: inom 1,06 radier från navet och från däckets ytterkant och ca 30 cm inåt (fälg, skiva, ok)."""
    m = np.zeros(len(Q), bool)
    for w in W:
        d = np.hypot(Q[:, 0] - w['c'][0], Q[:, 1] - w['c'][1]); az = np.abs(Q[:, 2]) * np.sign(w['c'][2]) * np.sign(Q[:, 2])
        m |= (d < w['r'] * 1.06) & (az > w['zo'] - w['w'] - 0.12) & (np.sign(Q[:, 2]) == np.sign(w['c'][2]))
    return m


def weld(P, T, eps=1e-5):
    q = np.round(P / eps).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    T2 = inv[T]; ok = (T2[:, 0] != T2[:, 1]) & (T2[:, 1] != T2[:, 2]) & (T2[:, 0] != T2[:, 2]); T2 = T2[ok]
    s = np.sort(T2, 1); _, u = np.unique(s, axis=0, return_index=True); T2 = T2[np.sort(u)]
    used = np.unique(T2); re = -np.ones(len(first), np.int64); re[used] = np.arange(len(used))
    return P[first][used], re[T2]


def qem(P, T, target, tag):
    a, b = f'/tmp/_qem_{os.getpid()}_{tag}_in.bin', f'/tmp/_qem_{os.getpid()}_{tag}_ut.bin'   # processens id: flera körningar samtidigt
    with open(a, 'wb') as f: f.write(struct.pack('<ii', len(P), len(T))); f.write(P.astype('<f8').tobytes()); f.write(T.astype('<i4').tobytes())
    subprocess.run([QEM, a, b, str(target), '7'], check=True, stderr=subprocess.DEVNULL)
    d = open(b, 'rb').read(); nv, nt = struct.unpack('<ii', d[:8]); P2 = np.frombuffer(d, '<f8', nv * 3, 8).reshape(-1, 3).copy()
    T2 = np.frombuffer(d, '<i4', nt * 3, 8 + nv * 24).reshape(-1, 3).astype(np.int64); os.remove(a); os.remove(b)
    return P2, T2


def face_normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); a = np.linalg.norm(n, axis=1); return n / np.maximum(a, 1e-12)[:, None], a / 2


def adjacency(T):
    """Grannar över gemensamma kanter: par (f, g)."""
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); f = np.tile(np.arange(len(T)), 3); e = np.sort(e, 1)
    k = e[:, 0] * (T.max() + 1) + e[:, 1]; o = np.argsort(k, kind='stable'); k, f = k[o], f[o]
    same = k[1:] == k[:-1]; return np.stack([f[:-1][same], f[1:][same]], 1)


DIRS = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)] + [(a, b, c) for a in (1, -1) for b in (1, -1) for c in (1, -1)], float)
DIRS /= np.linalg.norm(DIRS, axis=1)[:, None]


def charts(P, T, Fn):
    """Plana bitar: varje triangel får den av 14 riktningar som ligger närmast normalen, grannar med samma riktning bildar en
    bit, och biten projiceras rakt längs riktningen. Trianglar som skulle hamna ovanpå en annan del av samma bit flyttas till
    en egen bit."""
    lab = np.argmax(Fn @ DIRS.T, 1); adj = adjacency(T)
    for _ in range(3):                                          # jämna ut lappar: byt till grannarnas riktning om den duger
        votes = np.zeros((len(T), len(DIRS))); np.add.at(votes, (adj[:, 0], lab[adj[:, 1]]), 1); np.add.at(votes, (adj[:, 1], lab[adj[:, 0]]), 1)
        best = votes.argmax(1); ok = (votes[np.arange(len(T)), best] >= 2) & ((Fn * DIRS[best]).sum(1) > 0.6); lab = np.where(ok, best, lab)
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    def components():
        same = adj[lab[adj[:, 0]] == lab[adj[:, 1]]]
        return cg.connected_components(sp.coo_matrix((np.ones(len(same)), (same[:, 0], same[:, 1])), shape=(len(T), len(T))), directed=False)
    # små lappar (ojämn AI-yta) går upp i grannbiten om normalen inte lutar för mycket mot dess riktning
    for small in (4, 12, 30, 60):
        for _ in range(3):
            ncomp, comp = components(); cnt = np.bincount(comp); sm = cnt[comp] < small
            votes = np.zeros((len(T), len(DIRS))); a, b = adj[:, 0], adj[:, 1]
            w = (lab[a] != lab[b]).astype(float); np.add.at(votes, (a, lab[b]), w * ~sm[b]); np.add.at(votes, (b, lab[a]), w * ~sm[a])
            best = votes.argmax(1); ok = sm & (votes[np.arange(len(T)), best] > 0) & ((Fn * DIRS[best]).sum(1) > 0.15)
            if not ok.any(): break
            lab = np.where(ok, best, lab)
    ncomp, comp = components()
    # bas per riktning
    B = []
    for d in DIRS:
        u = np.cross(d, [0, 1, 0] if abs(d[1]) < 0.9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); B.append((u, v))
    nbr = [[] for _ in range(len(T))]
    for a, b in adj: nbr[a].append(b); nbr[b].append(a)
    print('  riktningar efter utjämning:', np.bincount(lab, minlength=len(DIRS)).tolist(), '→', ncomp, 'sammanhängande delar')
    out, uv2 = [], np.zeros((len(T), 3, 2)); RES = 0.004
    order = np.argsort(comp, kind='stable'); bounds = np.flatnonzero(np.diff(comp[order])) + 1
    for faces in np.split(order, bounds):
        u, v = B[lab[faces[0]]]; X = np.stack([P[T[faces]] @ u, P[T[faces]] @ v], -1); uv2[faces] = X
        pending = set(faces.tolist())
        while pending:
            seed = min(pending); cur = [seed]; pending.discard(seed); queue = [seed]
            sub = uv2[list(pending | {seed})].reshape(-1, 2); o = sub.min(0); size = np.ceil((sub.max(0) - o) / RES).astype(int) + 3
            mask = np.zeros((size[1], size[0]), np.uint8)
            def tri_px(f): return (uv2[f] - o) / RES + 1
            def fits(f):
                # triangeln krymps ca 1,5 punkter mot mitten, så att den gemensamma kanten med grannen inte räknas som överlapp
                q = tri_px(f); c = q.mean(0); L = np.linalg.norm(q - np.roll(q, 1, 0), axis=1).sum(); A = abs((q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0])) / 2
                k = max(0.0, 1 - 1.5 / max(2 * A / max(L, 1e-9), 1e-9)); q = c + (q - c) * k
                x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int) + 1
                t = np.zeros((y1 - y0, x1 - x0), np.uint8); cv2.fillConvexPoly(t, np.round((q - [x0, y0]) * 4).astype(np.int32), 1, cv2.LINE_8, 2)
                return not (t & mask[y0:y1, x0:x1]).any()
            def put(f): cv2.fillConvexPoly(mask, np.round(tri_px(f) * 4).astype(np.int32), 1, cv2.LINE_8, 2)
            put(seed)
            while queue:
                f = queue.pop()
                for g in nbr[f]:
                    if g in pending and lab[g] == lab[seed] and fits(g):
                        pending.discard(g); put(g); cur.append(g); queue.append(g)
            out.append(np.array(cur))
    return out, uv2, lab


def pack(chs, uv2, area_w, size):
    """Bitarna packas i hyllor (högst först). Tätheten (bildpunkter per meter) väljs så att allt får plats."""
    ext = []
    for c in chs:
        X = uv2[c].reshape(-1, 2); o = X.min(0); ext.append((o, X.max(0) - o, area_w[c].mean()))
    tot = sum((e[1][0] * e[2] + 0.01) * (e[1][1] * e[2] + 0.01) for e in ext)
    rho = math.sqrt(size * size * 0.62 / tot)
    while True:
        dims = [(np.ceil(e[1] * rho * e[2]).astype(int) + 2 * PAD) for e in ext]; idx = sorted(range(len(chs)), key=lambda i: -dims[i][1])
        x = y = rowh = 0; pos = [None] * len(chs); ok = True
        for i in idx:
            w, h = dims[i]
            if x + w > size: x = 0; y += rowh; rowh = 0
            if y + h > size: ok = False; break
            pos[i] = (x, y); x += w; rowh = max(rowh, h)
        if ok: break
        rho *= 0.96
    px = np.zeros_like(uv2)
    for i, c in enumerate(chs):
        o, _, k = ext[i]; px[c] = (uv2[c] - o) * rho * k + np.array(pos[i]) + PAD
    print(f'  {len(chs)} bitar, {rho:.0f} bildpunkter/m ({1000 / rho:.1f} mm per punkt)')
    return px


def bake(P, T, px, hi, size):
    """Varje bildpunkt i en triangel: läget på den förenklade ytan → närmaste triangel i originalet (med normal åt samma
    håll) → originalets UV → färgen ur originalets textur."""
    HP, HT, HUV, tex = hi
    ids = np.zeros((size, size), np.float32)
    for f in range(len(T)): cv2.fillConvexPoly(ids, np.round(px[f] * 16).astype(np.int32), float(f + 1), cv2.LINE_8, 4)
    core = ids > 0
    for _ in range(2):                                        # kanten runt varje bit (bilinjär läsning och mipmappar)
        d = cv2.dilate(ids, np.ones((3, 3), np.uint8)); ids = np.where(ids > 0, ids, d)
    yy, xx = np.nonzero(ids > 0); f = ids[yy, xx].astype(np.int64) - 1
    A, Bv, C = px[f, 0], px[f, 1], px[f, 2]; v0, v1 = Bv - A, C - A; v2 = np.stack([xx, yy], 1) - A
    den = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; den = np.where(np.abs(den) < 1e-12, 1e-12, den)
    b1 = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / den; b2 = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / den; b0 = 1 - b1 - b2
    pt = b0[:, None] * P[T[f, 0]] + b1[:, None] * P[T[f, 1]] + b2[:, None] * P[T[f, 2]]
    Fn, _ = face_normals(P, T); nrm = Fn[f]
    Hn, _ = face_normals(HP, HT); cen = HP[HT].mean(1); tree = cKDTree(cen)
    dist, nb = tree.query(pt, k=8, workers=2)
    good = (Hn[nb] * nrm[:, None, :]).sum(2) > 0.1; score = np.where(good, dist, dist + 1.0); pick = nb[np.arange(len(nb)), score.argmin(1)]
    # punkten projiceras på originaltriangeln; barycentriska koordinater (inom triangeln) → UV
    a, b, c = HP[HT[pick, 0]], HP[HT[pick, 1]], HP[HT[pick, 2]]; e0, e1, ep = b - a, c - a, pt - a
    d00, d01, d11 = (e0 * e0).sum(1), (e0 * e1).sum(1), (e1 * e1).sum(1); d20, d21 = (ep * e0).sum(1), (ep * e1).sum(1)
    dn = np.maximum(d00 * d11 - d01 * d01, 1e-18); w1 = (d11 * d20 - d01 * d21) / dn; w2 = (d00 * d21 - d01 * d20) / dn
    w1, w2 = np.clip(w1, 0, 1), np.clip(w2, 0, 1); s = w1 + w2; w1, w2 = np.where(s > 1, w1 / s, w1), np.where(s > 1, w2 / s, w2); w0 = 1 - w1 - w2
    uv = w0[:, None] * HUV[HT[pick, 0]] + w1[:, None] * HUV[HT[pick, 1]] + w2[:, None] * HUV[HT[pick, 2]]
    th, tw = tex.shape[:2]; n = len(uv); pad = (-n) % 1024
    mx = np.pad(uv[:, 0] * tw - 0.5, (0, pad)).astype(np.float32).reshape(-1, 1024); my = np.pad(uv[:, 1] * th - 0.5, (0, pad)).astype(np.float32).reshape(-1, 1024)
    col = cv2.remap(tex, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT).reshape(-1, 3)[:n]
    img = np.zeros((size, size, 3), np.uint8); img[yy, xx] = col
    pos = np.zeros((size, size, 3), np.float32); pos[yy, xx] = pt; valid = np.zeros((size, size), bool); valid[yy, xx] = True
    nmap = np.zeros((size, size, 3), np.float32); nmap[yy, xx] = nrm
    return img, pos, valid, nmap


def fill_empty(img, valid):
    """Tomrummet mellan bitarna fylls med medelfärger utifrån (drag–tryck), så att mipmapparna inte blir svarta i kanterna."""
    lv = [(img.astype(np.float32) * valid[..., None], valid.astype(np.float32))]
    while lv[-1][1].shape[0] > 4:
        c, w = lv[-1]; lv.append((cv2.resize(c, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA), cv2.resize(w, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)))
    c, w = lv[-1]; acc = c / np.maximum(w, 1e-6)[..., None]
    for c, w in reversed(lv[:-1]):
        up = cv2.resize(acc, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(w, 0, 1)[..., None]
        acc = np.where(w[..., None] > 1e-6, c / np.maximum(w, 1e-6)[..., None] * k + up * (1 - k), up)
    out = np.clip(acc, 0, 255).astype(np.uint8); out[valid] = img[valid]; return out


def scrub(img, pos, valid, nmap, job):
    """Märken och sponsortexter: bildpunkter vars läge ligger i en låda (lo/hi, utökad med grow, 2 cm) eller ett rör (p0/p1/r)
    målas över. fill = 'smooth' (standard: färgerna strax utanför lådan på ytor som vetter åt samma håll sprids jämnt in över
    märket), 'ring' (deras medianfärg), 'inpaint' (omgivningen i bilden) eller en färg [r, g, b] (t.ex. en tom registreringsskylt)."""
    for b in job.get('scrub', []):
        g = b.get('grow', 0.02)
        if 'p0' in b:                                          # ett rör: punkter närmare sträckan p0–p1 än r (t.ex. en sned list)
            a, c = np.array(b['p0'], np.float32), np.array(b['p1'], np.float32); d = c - a
            t = np.clip(((pos - a) @ d) / float(d @ d), 0, 1); dist = np.linalg.norm(pos - a - t[..., None] * d, axis=2)
            m = valid & (dist <= b['r'] + g); ring = valid & (dist <= b['r'] + g + 0.04) & ~m
        else:
            lo, hi = np.array(b['lo'], np.float32), np.array(b['hi'], np.float32)
            m = valid & np.all((pos >= lo - g) & (pos <= hi + g), axis=2); ring = valid & np.all((pos >= lo - g - 0.04) & (pos <= hi + g + 0.04), axis=2) & ~m
        if 'facing' in b: m &= (nmap @ np.array(b['facing'], np.float32)) > b.get('cos', 0.7)   # bara ytor som vetter åt det hållet
        if b.get('whites'):                                    # bara ljusa, gråa punkter (lappar och dekalrester), inte lacken runt om
            hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV); m &= (hsv[..., 2] > b['whites']) & (hsv[..., 1] < 60)
        if 'only' in b:                                        # bara punkter i den färgen ([r, g, b] ± tol), t.ex. gula stjärnor på blå lack
            col = np.array(b['only'], np.float32); tol = b.get('tol', 70)
            def match(msk): iy, ix = np.nonzero(msk); ok = np.linalg.norm(img[iy, ix].astype(np.float32) - col, axis=1) < tol; r = np.zeros_like(msk); r[iy[ok], ix[ok]] = True; return r
            if b.get('maxblob'):                               # bara små fläckar (märket), inte stora fält i samma färg (dekoren) – storleken räknas
                bg = b.get('blobgrow', 0.3); big = valid & np.all((pos >= lo - g - bg) & (pos <= hi + g + bg), axis=2) if 'lo' in b else m   # även utanför lådan
                cm = match(big); n, lab, st, _ = cv2.connectedComponentsWithStats(cm.astype(np.uint8), connectivity=8)
                small = st[:, cv2.CC_STAT_AREA] <= b['maxblob']; small[0] = False; m = m & cm & small[lab]
            else: m = match(m)
        if not m.any(): print('  (tom låda)', b.get('what')); continue
        k = 1 + 2 * b.get('dil', 1)                            # dil: så många bildpunkter till runt märket (kantpunkter som är blandade med lacken)
        m8 = cv2.dilate(m.astype(np.uint8), np.ones((k, k), np.uint8)); mb = m8.astype(bool)
        f = b.get('fill', 'smooth')
        if f == 'inpaint': img[:] = cv2.inpaint(img, m8, 6, cv2.INPAINT_TELEA)
        elif f == 'smooth':
            # normaliserad faltning: bildpunkterna i ringen runt lådan (samma håll) sprids in över märket med allt bredare
            # oskärpa, så att lackens skuggning och reflexer fortsätter jämnt över platsen; det som inte nås får ringens median
            nm = nmap[m].mean(0); nm /= max(np.linalg.norm(nm), 1e-6); rr = ring & ((nmap @ nm.astype(np.float32)) > 0.5)
            if rr.sum() < 50: rr = ring
            # bara lack som liknar det mesta runt märket (inte rutan, listerna eller lampor som råkar ligga i ringen)
            iy, ix = np.nonzero(rr); cc = img[iy, ix].astype(np.float32); med = np.array(b['like'], np.float32) if 'like' in b else np.median(cc, 0)   # like: fyll med den färgen ur ringen
            ok = np.linalg.norm(cc - med, axis=1) < b.get('near', 55)
            if ok.sum() > (50 if 'like' in b else 0.3 * len(cc)): rr = np.zeros_like(rr); rr[iy[ok], ix[ok]] = True   # angiven färg (like): bara den
            ys, xs = np.nonzero(mb); pad = 260; y0, y1 = max(0, ys.min() - pad), min(img.shape[0], ys.max() + pad + 1); x0, x1 = max(0, xs.min() - pad), min(img.shape[1], xs.max() + pad + 1)
            sub, W, todo = img[y0:y1, x0:x1].astype(np.float32), rr[y0:y1, x0:x1].astype(np.float32), mb[y0:y1, x0:x1].copy()
            out = sub.copy(); num0 = sub * W[..., None]
            hh, ww = W.shape
            def blur(a, sg):                                   # stor oskärpa görs i en nedskalad bild (snabbt även för hela texturen)
                f = max(1, int(sg // 4)); sm = cv2.resize(a, (max(1, ww // f), max(1, hh // f)), interpolation=cv2.INTER_AREA) if f > 1 else a
                sm = cv2.GaussianBlur(sm, (0, 0), sg / f); return cv2.resize(sm, (ww, hh), interpolation=cv2.INTER_LINEAR) if f > 1 else sm
            for sg in (6, 16, 40, 90):
                den = blur(W, sg); num = blur(num0, sg); ok = todo & (den > 0.02)
                out[ok] = num[ok] / den[ok][:, None]; todo &= ~ok
                if not todo.any(): break
            if todo.any(): out[todo] = np.median(img[rr], 0) if rr.any() else np.median(img[m], 0)
            img[y0:y1, x0:x1][mb[y0:y1, x0:x1]] = np.clip(out[mb[y0:y1, x0:x1]], 0, 255).astype(np.uint8)
        elif f in ('ring', 'median'):
            nm = nmap[m].mean(0); nm /= max(np.linalg.norm(nm), 1e-6); rr = ring & ((nmap @ nm.astype(np.float32)) > 0.5)
            if rr.sum() < 50: rr = ring
            c = np.median(img[rr], 0) if rr.any() else np.median(img[m], 0)
            img[mb] = c.astype(np.uint8)
        else: img[mb] = np.array(f, np.uint8)
        print('  övermålat:', b.get('what'), int(m.sum()), 'punkter')
    return img


def smooth_normals(P, T, Fn, Fa, crease=45):
    """Normal per hörn i varje triangel: medel av grannytorna runt hörnet som ligger inom vinkeln (skarpa kanter behålls)."""
    c = math.cos(math.radians(crease)); nc = np.zeros((len(T), 3, 3))
    vt = [[] for _ in range(len(P))]
    for f, t in enumerate(T):
        for k in range(3): vt[t[k]].append(f)
    for v, fs in enumerate(vt):
        if not fs: continue
        fs = np.array(fs); n = Fn[fs]; w = Fa[fs][:, None]; ok = (n @ n.T) > c; s = ok.astype(float) @ (n * w)
        s /= np.maximum(np.linalg.norm(s, axis=1), 1e-12)[:, None]
        for i, f in enumerate(fs): nc[f, list(T[f]).index(v)] = s[i]
    return nc


def write_glb(out, body, wheels, jpg, extras):
    """body = (P, N, UV, idx) per hörn; wheels = [(namn, P, N, idx, mitt)]. Kvantiserat (KHR_mesh_quantization)."""
    bin_ = bytearray(); views, accs = [], []
    def view(b, target=None):
        while len(bin_) % 4: bin_.append(0)
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(b), **({'target': target} if target else {})}); bin_.extend(b); return len(views) - 1
    def acc(arr, ctype, typ, norm=False, mm=False):
        a = {'bufferView': view(arr.tobytes(), 34963 if typ == 'SCALAR' else 34962), 'componentType': ctype, 'count': len(arr), 'type': typ}
        if norm: a['normalized'] = True
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    def prim(P, N, idx, UV=None, mat=0):
        at = {'POSITION': acc(P.astype(np.float32), 5126, 'VEC3', mm=True)}
        n8 = np.zeros((len(N), 4), np.int8); n8[:, :3] = np.round(np.clip(N, -1, 1) * 127); at['NORMAL'] = acc(n8, 5120, 'VEC3', norm=True)
        views[accs[at['NORMAL']]['bufferView']]['byteStride'] = 4
        if UV is not None: at['TEXCOORD_0'] = acc(np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', norm=True)
        ix = idx.astype(np.uint16 if len(P) < 65536 else np.uint32).ravel(); return {'attributes': at, 'indices': acc(ix, 5123 if ix.dtype == np.uint16 else 5125, 'SCALAR'), 'material': mat}
    img_view = view(jpg)
    meshes = [{'name': 'kaross', 'primitives': [prim(*body[:2], body[3], body[2], 0)]}]
    nodes = [{'name': 'kaross', 'mesh': 0}]
    for name, WP, WN, WI, c in wheels:
        meshes.append({'name': name, 'primitives': [prim(WP - c, WN, WI, None, 1)]}); nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': c.tolist()})
    j = {'asset': {'version': '2.0', 'generator': 'Rokkikraft tools/modeller/tripo_bil.py', 'extras': extras},
         'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
         'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views,
         'buffers': [{'byteLength': 0}], 'images': [{'bufferView': img_view, 'mimeType': 'image/jpeg'}],
         'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'textures': [{'source': 0, 'sampler': 0}],
         'materials': [{'name': 'kaross_tex', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.7}, 'doubleSided': True},
                       {'name': 'tire', 'pbrMetallicRoughness': {'baseColorFactor': [0.05, 0.05, 0.05, 1], 'metallicFactor': 0, 'roughnessFactor': 0.9}}]}
    while len(bin_) % 4: bin_.append(0)
    j['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)


def main(src, out, length, jobfile=None):
    job = json.load(open(jobfile)) if jobfile else {}
    Q, UV, _, I, tex = load(src, length); print('original:', len(Q), 'hörn,', len(I), 'trianglar; mått', (Q.max(0) - Q.min(0)).round(3))
    W = find_wheels(Q, job.get('wheel_r'))
    for w in W: print(f"  {w['name']}: mitt {w['c'].round(3)}, radie {w['r']:.3f}, bredd {w['w']:.3f}")
    wm = wheel_mask(Q, W); inW = wm[I].all(1)
    # hjulen (spelet tar bort dem och sätter sina egna på samma ställe, med samma storlek)
    wheels = []
    for w in W:
        sel = I[inW & (np.sign(Q[I[:, 0], 0]) == np.sign(w['c'][0])) & (np.sign(Q[I[:, 0], 2]) == np.sign(w['c'][2]))]
        wp, wt = weld(Q, sel); wp, wt = qem(wp, wt, 1200, w['name']); fn, fa = face_normals(wp, wt); nc = smooth_normals(wp, wt, fn, fa, 40)
        wheels.append((w['name'], wp[wt].reshape(-1, 3), nc.reshape(-1, 3), np.arange(len(wt) * 3).reshape(-1, 3), w['c']))
    hi = (Q, I[~inW], UV, tex)
    P, T = weld(Q, I[~inW]); print('kaross (sammanfogad):', len(P), 'hörn,', len(T), 'trianglar')
    P, T = qem(P, T, TARGET, 'kaross'); print('förenklad:', len(P), 'hörn,', len(T), 'trianglar')
    Fn, Fa = face_normals(P, T)
    chs, uv2, lab = charts(P, T, Fn)
    wgt = np.where(Fn[:, 1] < -0.7, 0.35, 1.0)                                 # underredet får färre bildpunkter
    px = pack(chs, uv2, wgt, ATLAS)
    img, pos, valid, nmap = bake(P, T, px, hi, ATLAS)
    img = fill_empty(img, valid)                                              # först: övermålningen ska inte hämta svart ur tomrummen
    img = scrub(img, pos, valid, nmap, job)
    ok, jpg = cv2.imencode('.jpg', cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, int(os.environ.get('JPGQ', 87))])
    nc = smooth_normals(P, T, Fn, Fa, 45)
    # hörn per (hörn, bit, normal)
    chart_of = np.zeros(len(T), np.int64)
    for i, c in enumerate(chs): chart_of[c] = i
    key = np.concatenate([T.reshape(-1, 1), np.repeat(chart_of, 3)[:, None], np.round(nc.reshape(-1, 3) * 64).astype(np.int64)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    VP = P[T.reshape(-1)][first]; VN = nc.reshape(-1, 3)[first]; VUV = (px.reshape(-1, 2)[first] + 0.5) / ATLAS
    extras = dict(job.get('extras', {}))
    write_glb(out, (VP, VN, VUV, inv.reshape(-1, 3)), wheels, bytes(jpg), extras)
    cv2.imwrite(out + '.atlas.jpg', cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
    np.save(out + '.pos.npy', pos.astype(np.float16)); np.save(out + '.valid.npy', valid)
    print(f'klart: {out} {os.path.getsize(out) / 1e6:.2f} MB, {len(T) + sum(len(w[3]) for w in wheels)} trianglar, {len(VP)} hörn i karossen, bild {len(jpg) / 1e6:.2f} MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4] if len(sys.argv) > 4 else None)
