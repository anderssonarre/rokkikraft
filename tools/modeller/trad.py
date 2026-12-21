# Träden runt banorna ur Arvids finska_lövträd_och_barrträd_3dmodell.glb (Tripo): ett lövträd och en gran på en grästuva.
# Steg: (1) delar modellen i lövträdet och granen (granen = en kon runt sin stam) och tar bort grästuvan, (2) delar varje träd
# i stam/grenar (bruna) och barr/löv (gröna), (3) förenklar varje del för sig (qem) och bakar en gemensam färgbild ur den
# förenklade 60 000-triangelsversionen, (4) gör tre varianter av varje träd (andra proportioner och vridning),
# (5) ritar bilderna för skogen långt bort (sommar och vinter, 6 rutor à 256 × 512 px).
#   python3 -B tools/modeller/trad.py <trees.npz från tripo_prop.py (60 000 trianglar)> <utmapp>
# Utfiler: trees.glb (bark0–5, leaf0–5; stammens fot i origo, y upp, meter), trees_far.png, trees_far_winter.png, trees.json
# (kinds: 's' gran / 'b' lövträd per variant, farSize/farWinterSize i meter per ruta).
import os, sys, json, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_prop as TP, tripo_bil as TB, meshopt as INR

SPR_AXIS = (0.245, -0.14); DEC_AXIS = (-0.03, -0.01)
H_M = 12.0                                    # varje träd skalas till 12 m (spelet ställer in höjden per träd)
TARGET = {('b', 'bark'): 800, ('b', 'leaf'): 2600, ('s', 'bark'): 260, ('s', 'leaf'): 1700}
ATLAS = 2048
VARIANTS = [(1.0, 1.0, 0.0, False), (1.14, 0.9, 2.1, True), (0.9, 1.1, 4.2, False)]   # (höjd, bredd, vridning, spegling)


def hue_of(img, UV, I):
    h, w = img.shape[:2]; uv = UV[I].mean(1)
    col = img[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
    return cv2.cvtColor(col[None].astype(np.uint8), cv2.COLOR_RGB2HSV)[0].astype(int)


def crown(P, T, target, vox=0.2, sigma=0.38, level=0.16):
    """Lövkronan som en sluten knölig yta: punkter på löven → täthet i ett rutnät (utjämnad) → marching cubes vid en nivå
    som lindar in lövverket → förenkling (qem). Färgbilden bakas sedan från de riktiga löven (närmaste yta)."""
    from skimage import measure
    from scipy.ndimage import gaussian_filter
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; area = np.linalg.norm(np.cross(B - A, C - A), axis=1) / 2
    n = np.clip((area / (vox * vox * 0.05)).astype(int), 1, 200); tri = np.repeat(np.arange(len(T)), n)
    r1, r2 = np.random.rand(len(tri)), np.random.rand(len(tri)); sq = np.sqrt(r1)
    pts = A[tri] * (1 - sq)[:, None] + B[tri] * (sq * (1 - r2))[:, None] + C[tri] * (sq * r2)[:, None]
    lo = pts.min(0) - 1.5; hi = pts.max(0) + 1.5; dims = np.ceil((hi - lo) / vox).astype(int) + 1
    g = np.zeros(dims, np.float32); ix = ((pts - lo) / vox).astype(int); np.add.at(g, (ix[:, 0], ix[:, 1], ix[:, 2]), 1)
    g = gaussian_filter(np.minimum(g, 1.0), sigma / vox)
    V, F, _, _ = measure.marching_cubes(g, level * g.max())
    V = V * vox + lo; F = F[:, ::-1].astype(np.int64)        # utåtriktade trianglar
    # bara de stora delarna (lösa klumpar, t.ex. granbarr som hamnat utanför granens kon, tas bort)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nv_ = len(V); Aj = coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(nv_, nv_))
    _, lab_ = connected_components(Aj, directed=False); fl = lab_[F[:, 0]]; cnt = np.bincount(fl); F = F[cnt[fl] > 0.12 * cnt.max()]
    Pw, Tw = TB.weld(V, F)
    if len(Tw) > target: Pw, Tw = TB.qem(Pw, Tw, target, 'trad_krona')
    return Pw, Tw


def main(src, outdir):
    d = np.load(src); P = d['VP'].astype(np.float64); I = d['idx'].astype(np.int64); UV = d['VUV']; img = d['img']
    c = P[I].mean(1); hsv = hue_of(img, UV, I); hue = hsv[:, 0]
    base = c[:, 1] < 0.036
    r_s = np.hypot(c[:, 0] - SPR_AXIS[0], c[:, 2] - SPR_AXIS[1])
    Rc = 0.03 + 0.12 * np.clip((0.66 - c[:, 1]) / 0.52, 0, 1)
    spr = ~base & (c[:, 1] < 0.70) & (r_s < Rc) & ((c[:, 1] < 0.48) | (hue >= 50) | (r_s < 0.03))
    dec = ~base & ~spr
    bark = (hue < 28) | ((hsv[:, 1] < 50) & (hsv[:, 2] < 120))
    print('grästuva', base.sum(), 'gran', spr.sum(), 'lövträd', dec.sum(), '| stam/grenar', (bark & ~base).sum())
    # varje träd: stammens fot i origo, skalat till H_M meter; granen flyttas 40 m åt sidan medan färgbilden bakas
    trees = {}
    for kind, sel, ax, off in (('b', dec, DEC_AXIS, 0.0), ('s', spr, SPR_AXIS, 40.0)):
        T = I[sel]; y0 = P[T][:, :, 1].min(); y1 = P[T][:, :, 1].max(); k = H_M / (y1 - y0)
        trees[kind] = dict(sel=sel, k=k, ax=ax, y0=y0, off=off)
    # varje träd får egna hörn (där granen skars ut delar träden annars hörn)
    hP, hI, hU, sub = [], [], [], {}; nh = 0
    for kind in ('b', 's'):
        t = trees[kind]; T = I[t['sel']]; used, inv = np.unique(T, return_inverse=True); Pt = P[used]
        Pt = np.c_[(Pt[:, 0] - t['ax'][0]) * t['k'] + t['off'], (Pt[:, 1] - t['y0']) * t['k'], (Pt[:, 2] - t['ax'][1]) * t['k']]
        Tt = inv.reshape(-1, 3); hP.append(Pt); hI.append(Tt + nh); hU.append(UV[used]); nh += len(Pt)
        sub[kind] = (Pt, Tt, bark[t['sel']], hue[t['sel']])
    hi = (np.concatenate(hP), np.concatenate(hI), np.concatenate(hU), img)
    # förenkla varje del
    lowP, lowT, lab = [], [], []; nv = 0
    for kind in ('b', 's'):
        Pt, Tt, bk, _ = sub[kind]
        for part, psel in (('bark', bk), ('leaf', ~bk)):
            if (kind, part) == ('b', 'leaf'):   # bara lövträdets egna löv: inte granens blågröna barr eller grästuvans rester vid foten
                hv = sub[kind][3]; psel = psel & (hv < 50) & (Pt[Tt][:, :, 1].min(1) > 1.5)
            T = Tt[psel]; used, inv = np.unique(T, return_inverse=True); Pp = Pt[used]; Tp = inv.reshape(-1, 3)
            tgt = TARGET[(kind, part)]
            if (kind, part) == ('b', 'leaf'):   # lövkronan: en sluten, knölig yta runt lövverket (se crown) i stället för förenklade lösa löv
                Pw, Tw = crown(Pp, Tp, tgt); print(f'{kind} {part}: krona {len(Tw)} trianglar'); lowP.append(Pw); lowT.append(Tw + nv); lab += [(kind, part)] * len(Tw); nv += len(Pw); continue
            Pw, Tw = TB.weld(Pp, Tp)
            if len(Tw) > tgt: Pw, Tw = TB.qem(Pw, Tw, tgt, f'trad_{kind}_{part}')
            cell = 0.12   # lövverket är tusentals lösa bitar som qem inte slår ihop: vertexklustring i allt större rutor först
            while len(Tw) > tgt * 1.15 and cell < 1.0:
                Pc, _, _, Tc = INR.cluster(Pp, np.zeros_like(Pp), np.zeros_like(Pp), Tp, cell); Pw, Tw = TB.weld(Pc, Tc)
                if len(Tw) > tgt: Pw, Tw = TB.qem(Pw, Tw, tgt, f'trad_{kind}_{part}')
                cell *= 1.3
            print(f'{kind} {part}: {len(Tp)} → {len(Tw)} trianglar')
            lowP.append(Pw); lowT.append(Tw + nv); lab += [(kind, part)] * len(Tw); nv += len(Pw)
    Pl = np.concatenate(lowP); Tl = np.concatenate(lowT); lab = np.array([f'{a}_{b}' for a, b in lab])
    Fn, Fa = TB.face_normals(Pl, Tl); chs, uv2, _ = TB.charts(Pl, Tl, Fn); px = TB.pack(chs, uv2, np.ones(len(Tl)), ATLAS)
    bimg, pos, valid, nmap = TB.bake(Pl, Tl, px, hi, ATLAS); bimg = TB.fill_empty(bimg, valid)
    nc = TB.smooth_normals(Pl, Tl, Fn, Fa, 60)
    ok, jpg = cv2.imencode('.jpg', cv2.cvtColor(bimg, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 86])
    parts = {}
    for key in np.unique(lab):
        s = lab == key; T = Tl[s]; nT = nc[s]; pT = px[s]
        flat = T.reshape(-1); P3 = Pl[flat].copy(); N3 = nT.reshape(-1, 3); U3 = (pT.reshape(-1, 2) + 0.5) / ATLAS
        kk = np.concatenate([flat[:, None], np.round(U3 * 8192).astype(np.int64), np.round(N3 * 64).astype(np.int64)], 1)
        _, first, inv = np.unique(kk, axis=0, return_index=True, return_inverse=True)
        Pv = P3[first]; kind = key[0]
        if kind == 's': Pv[:, 0] -= trees['s']['off']
        parts[key] = (Pv, N3[first], U3[first], inv.ravel().reshape(-1, 3))
    # varianter
    meshes, kinds, info = [], [], []
    vi = 0
    for kind in ('s', 'b'):
        for (hy, wx, rot, mir) in VARIANTS:
            co, si = np.cos(rot), np.sin(rot)
            def xf(Pv, Nv):
                Pq = Pv * [wx, hy, wx]; Nq = Nv / [wx, hy, wx]
                if mir: Pq[:, 0] *= -1; Nq[:, 0] *= -1
                Pr = np.c_[Pq[:, 0] * co - Pq[:, 2] * si, Pq[:, 1], Pq[:, 0] * si + Pq[:, 2] * co]
                Nr = np.c_[Nq[:, 0] * co - Nq[:, 2] * si, Nq[:, 1], Nq[:, 0] * si + Nq[:, 2] * co]; Nr /= np.linalg.norm(Nr, axis=1, keepdims=True) + 1e-12
                return Pr, Nr
            for part in ('bark', 'leaf'):
                Pv, Nv, Uv, Iv = parts[f'{kind}_{part}']; Pr, Nr = xf(Pv, Nv); Ix = Iv[:, ::-1] if mir else Iv
                meshes.append({'name': f'{part}{vi}', 'P': Pr, 'N': Nr, 'UV': Uv, 'idx': Ix, 'mat': 0 if part == 'bark' else 1})
            kinds.append(kind); vi += 1
    TP.write_glb(os.path.join(outdir, 'trees.glb'), meshes, [bytes(jpg)],
                 [{'name': 'bark', 'image': 0, 'rough': 0.95}, {'name': 'leaf', 'image': 0, 'rough': 0.9, 'double': True}],
                 {'title': 'Granar och lövträd (finska_lövträd_och_barrträd_3dmodell.glb)', 'author': 'Arvid Andersson', 'license': 'Tripo AI (https://www.tripo3d.ai)', 'source': '', 'changes': 'Granen och lövträdet delade och förenklade (ca 2 000 resp. 3 400 trianglar) med ny texturbild, tre varianter av varje; lövträdets krona förenklad till en sluten yta; förrenderade bilder för skogen långt bort.'})
    # bilder för skogen långt bort: sidovy, ortografisk, 4× upplösning som skalas ner (mjuka kanter)
    def impostor(ms, winter, kind):
        pts, cols = [], []
        for m in ms:
            if winter and kind == 'b' and m['name'].startswith('leaf'): continue
            Pm, Im, Um = m['P'], m['idx'], m['UV']; A, B, C = Pm[Im[:, 0]], Pm[Im[:, 1]], Pm[Im[:, 2]]
            area = np.linalg.norm(np.cross(B - A, C - A), axis=1) / 2; n = np.clip((area / 0.0009).astype(int), 3, 400)
            tri = np.repeat(np.arange(len(Im)), n); r1, r2 = np.random.rand(len(tri)), np.random.rand(len(tri)); sq = np.sqrt(r1)
            w0, w1, w2 = 1 - sq, sq * (1 - r2), sq * r2
            pts.append(A[tri] * w0[:, None] + B[tri] * w1[:, None] + C[tri] * w2[:, None])
            uv = Um[Im[tri, 0]] * w0[:, None] + Um[Im[tri, 1]] * w1[:, None] + Um[Im[tri, 2]] * w2[:, None]
            col = bimg[np.clip((uv[:, 1] * ATLAS).astype(int), 0, ATLAS - 1), np.clip((uv[:, 0] * ATLAS).astype(int), 0, ATLAS - 1)].astype(np.float32)
            if winter and kind == 's' and m['name'].startswith('leaf'): col = col * 0.72 + np.array([200, 210, 220]) * 0.28   # frost på granen
            cols.append(col)
        p = np.concatenate(pts); cl = np.concatenate(cols)
        Hh = p[:, 1].max() * 1.02; Ww = max(np.abs(p[:, 0]).max() * 2 * 1.04, Hh / 2); Hh = Ww * 2
        S = 4; Wp, Hp = 256 * S, 512 * S; px_ = ((p[:, 0] / Ww + 0.5) * Wp).astype(int); py_ = (Hp - 1 - p[:, 1] / Hh * Hp).astype(int)
        ok_ = (px_ >= 0) & (px_ < Wp) & (py_ >= 0) & (py_ < Hp); o = np.argsort(-p[ok_, 2])   # bortre först, närmaste sist
        im = np.zeros((Hp, Wp, 3), np.float32); al = np.zeros((Hp, Wp), np.float32)
        im[py_[ok_][o], px_[ok_][o]] = cl[ok_][o]; al[py_[ok_][o], px_[ok_][o]] = 1
        k3 = np.ones((3, 3), np.uint8); al = cv2.morphologyEx(al, cv2.MORPH_CLOSE, k3)
        im = cv2.resize(im, (256, 512), interpolation=cv2.INTER_AREA); a2 = cv2.resize(al, (256, 512), interpolation=cv2.INTER_AREA)
        im = im / np.maximum(a2[:, :, None], 1e-3)   # färgen utan den genomskinliga kanten
        # fyll de genomskinliga punkterna med närmaste färg (annars mörka kanter vid alphaTest och mipmappar)
        msk = (a2 < 0.05).astype(np.uint8); fill = cv2.inpaint(np.clip(im, 0, 255).astype(np.uint8), msk, 3, cv2.INPAINT_TELEA)
        return np.dstack([fill, np.clip(a2 * 255, 0, 255).astype(np.uint8)]), [round(float(Ww), 2), round(float(Hh), 2)]
    for winter, fn in ((False, 'trees_far.png'), (True, 'trees_far_winter.png')):
        cells, sizes = [], []
        for v in range(6):
            ms = [m for m in meshes if m['name'] in (f'bark{v}', f'leaf{v}')]; im, sz = impostor(ms, winter, kinds[v]); cells.append(im); sizes.append(sz)
        cv2.imwrite(os.path.join(outdir, fn), cv2.cvtColor(np.hstack(cells), cv2.COLOR_RGBA2BGRA))
        info.append(sizes)
    json.dump({'kinds': kinds, 'farSize': info[0], 'farWinterSize': info[1]}, open(os.path.join(outdir, 'trees.json'), 'w'))
    print('klart:', kinds, 'farSize', info[0], 'farWinterSize', info[1], f'{os.path.getsize(os.path.join(outdir, "trees.glb")) / 1e6:.2f} MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
