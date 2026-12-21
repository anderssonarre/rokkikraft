# Vakiofälgen på alla bilar: fälgen ur en av Arvids egna Tripo-bilar (originalfilen, 5 miljoner trianglar). Vänster framhjul
# letas upp (tripo_bil.find_wheels), fälgens yttersida (innanför däcket) skärs ut, förenklas och får en egen liten färgbild.
# Navkapseln i mitten blir ett eget nät utan textur (ingen märkeslogga). Måtten görs om till spelets hjul: axeln längs z,
# yttersidan mot +z, fälgkanten på radien RIM (där spelets däck börjar, view3.js tyreGeo).
#   python3 -B tools/modeller/falg.py <tripo-jobbfil.json> <ut rim.glb> [förhandsbild.png]
# Utfilen: noderna spoke0/badge0 (nära) och spoke1/badge1 (på avstånd).
import os, sys, json, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_bil as TB, tripo_prop as TP

RIM = 0.197; DEPTH = 0.10           # fälgkanten i spelets hjul (m, hjulets radie 0,312) och hur djupt fälgen får gå inåt
CAP = 0.17                          # navkapseln: innanför 17 % av fälgens radie


def main(job, out, preview=None):
    J = json.load(open(job)); src = os.path.join('/mnt/user-data/uploads', J['src'])
    Q, UV, _, I, tex = TB.load(src, J['length']); I = I.astype(np.int64)
    W = TB.find_wheels(Q, J.get('wheel_r')); w = next(x for x in W if x['name'] == 'wheel_fl'); c = w['c']; r = w['r']
    # fälgens radie: där däckets svarta gummi slutar (medianljusheten per radie på yttersidan)
    d = np.hypot(Q[:, 0] - c[0], Q[:, 1] - c[1]); outer = Q[:, 2] < c[2]; zo = Q[:, 2].min() if False else c[2] - w['w'] / 2
    h, wd = tex.shape[:2]; col = tex[np.clip((UV[:, 1] % 1) * (h - 1), 0, h - 1).astype(int), np.clip((UV[:, 0] % 1) * (wd - 1), 0, wd - 1).astype(int)].astype(float)
    lum = col @ [0.3, 0.59, 0.11]; zmin = np.percentile(Q[(d < r) & (np.abs(Q[:, 0] - c[0]) < r), 2], 0.5)
    face = (d < r) & (Q[:, 2] < zmin + 0.08)
    prof = [(rr, np.median(lum[face & (d >= rr) & (d < rr + 0.01)]) if (face & (d >= rr) & (d < rr + 0.01)).sum() > 30 else np.nan) for rr in np.arange(0.3 * r, r, 0.01)]
    rr = np.array([p[0] for p in prof]); lm = np.array([p[1] for p in prof]); ok = ~np.isnan(lm)
    dark = rr[ok][lm[ok] < 0.55 * np.nanmax(lm[ok][rr[ok] < 0.6 * r])] if ok.any() else []
    r_rim = float(dark[dark > 0.45 * r].min()) if len(dark[dark > 0.45 * r]) else 0.66 * r
    print(f'hjul r {r:.3f} m, fälg r {r_rim:.3f} m, yttersida z {zmin:.3f}')
    # fälgens trianglar: innanför fälgkanten, från yttersidan och DEPTH (skalat) inåt
    k = RIM / r_rim; cen = Q[I].mean(1); dc = np.hypot(cen[:, 0] - c[0], cen[:, 1] - c[1])
    sel = (dc < r_rim * 1.02) & (cen[:, 2] < zmin + DEPTH / k) & (cen[:, 2] > zmin - 0.03)
    T = I[sel]; used, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3)
    P = Q[used].copy(); P[:, 0] -= c[0]; P[:, 1] -= c[1]; P[:, 2] = -(P[:, 2] - zmin)    # yttersidan mot +z (vänster hjul speglas i z)
    P *= k; P[:, 2] += 0.07; T = T[:, ::-1]                                                # speglingen vänder trianglarna; fälgytan strax innanför däckets sida
    hi = (P, T, UV[used], tex)
    meshes = []; ok_, jpg = None, None
    for lvl, tgt in ((0, 3000), (1, 700)):
        Pw, Tw = TB.weld(P, T); Pw, Tw = TB.qem(Pw, Tw, tgt, f'falg{lvl}')
        cen2 = Pw[Tw].mean(1); cap = np.hypot(cen2[:, 0], cen2[:, 1]) < CAP * RIM
        Fn, Fa = TB.face_normals(Pw, Tw); nc = TB.smooth_normals(Pw, Tw, Fn, Fa, 40)
        if lvl == 0:
            chs, uv2, _ = TB.charts(Pw, Tw, Fn); px = TB.pack(chs, uv2, np.ones(len(Tw)), 512)
            img, pos, valid, nmap = TB.bake(Pw, Tw, px, hi, 512); img = TB.fill_empty(img, valid)
            ok_, jpg = cv2.imencode('.jpg', cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
            uvt = (px + 0.5) / 512
        for name, s_ in (('spoke', ~cap), ('badge', cap)):
            if not s_.any(): continue
            TT = Tw[s_]; flat = TT.reshape(-1); N3 = nc[s_].reshape(-1, 3)
            if lvl == 0 and name == 'spoke': U3 = uvt[s_].reshape(-1, 2); kk = np.concatenate([flat[:, None], np.round(U3 * 4096).astype(np.int64), np.round(N3 * 64).astype(np.int64)], 1)
            else: U3 = None; kk = np.concatenate([flat[:, None], np.round(N3 * 64).astype(np.int64)], 1)
            _, first, inv2 = np.unique(kk, axis=0, return_index=True, return_inverse=True)
            meshes.append({'name': f'{name}{lvl}', 'P': Pw[flat][first], 'N': N3[first], 'UV': U3[first] if U3 is not None else None, 'idx': inv2.ravel().reshape(-1, 3), 'mat': 0 if (lvl == 0 and name == 'spoke') else 1})
    TP.write_glb(out, meshes, [bytes(jpg)], [{'name': 'falg', 'image': 0, 'rough': 0.4, 'metal': 0.3, 'double': True}, {'name': 'nav', 'color': [0.1, 0.1, 0.11, 1], 'rough': 0.4, 'metal': 0.2}],
                 {'title': 'Fälgen (ur ' + J['src'] + ')', 'author': 'Arvid Andersson', 'license': 'Tripo AI (https://www.tripo3d.ai)', 'source': '',
                  'changes': 'Fälgen utskuren ur bilmodellen, förenklad (3 000 trianglar nära, 700 på avstånd) med ny texturbild; navkapseln utan logga.'})
    print('klart:', out, f'{os.path.getsize(out) / 1e3:.0f} kB', [(m['name'], len(m['idx'])) for m in meshes])
    if preview:
        import importlib.util; spec = importlib.util.spec_from_file_location('gv', '/tmp/nb/glbview.py'); G = importlib.util.module_from_spec(spec); spec.loader.exec_module(G)
        parts = G.load(out); p, cc = G.render([q for q in parts if q[4].endswith('0')], 0.0008); x, y, z = p[:, 0], p[:, 1], p[:, 2]
        cv2.imwrite(preview, np.hstack([G.view(p, cc, x, y, z, 0.0008, W=400, H=400), G.view(p, cc, -z, y, x, 0.0008, W=400, H=400)]))


if __name__ == '__main__':
    main(*sys.argv[1:])
