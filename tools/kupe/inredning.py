# Kupé med Arvids AI-genererade inredning (race_car_interior_3d_model.glb, Tripo): instrumentbräda, bur, golv, väggar och
# passagerarstol ur den filen, resten (ruta, innertak, stolpar, motorhuv, ratt, mätare, förarstol, dörrsidor) ur Rokkikraft-kupén.
#   gcc -O3 -o /tmp/meshopt_dec tools/kupe/meshopt_dec.c -lm
#   python3 -B tools/kupe/inredning.py <race_car_interior_3d_model.glb> /tmp/m/models/cabin.glb && node tools/pack/pak.mjs pack /tmp/m
# Filen innehåller fyra kopior av samma inredning sedda från olika håll (som en referensbild i fyra vyer). Den mest
# kompletta kopian (med instrumentbräda och ratt) väljs, rätas upp, skalas så att dess ratt får spelets mått och flyttas
# dit spelets ratt sitter. Den egna ratten skärs bort (spelets ratt vrids med rattutslaget och har handskarna) och nätet
# förenklas från 5 miljoner trianglar genom att hörn i samma lilla ruta slås ihop (vertexklustring).
import json, os, struct, subprocess, sys, math
import numpy as np, cv2
import scipy.sparse as sp, scipy.sparse.csgraph as cg
from scipy.cluster.vq import kmeans2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
DEC = os.environ.get('MESHOPT_DEC', '/tmp/meshopt_dec')
CELL = float(os.environ.get('CELL', '0.005'))         # klustringsruta i filens enheter (≈ 1,9 cm i spelet)


def decode(path):
    b = open(path, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L]); bo = 20 + L + 8
    prim = j['meshes'][0]['primitives'][0]; out = {}
    for name, ai in [('pos', prim['attributes']['POSITION']), ('nrm', prim['attributes']['NORMAL']), ('uv', prim['attributes']['TEXCOORD_0']), ('idx', prim['indices'])]:
        a = j['accessors'][ai]; e = j['bufferViews'][a['bufferView']]['extensions']['EXT_meshopt_compression']
        filt = {'EXPONENTIAL': 'E', 'OCTAHEDRAL': 'O'}.get(e.get('filter', 'NONE'), 'N'); tmp = f'/tmp/_inr_{name}.bin'
        subprocess.run([DEC, path, str(bo + e['byteOffset']), str(e['byteLength']), str(e['count']), str(e['byteStride']), e['mode'][0], filt, tmp], check=True)
        out[name] = (np.fromfile(tmp, np.uint8), e['byteStride'])
    P = out['pos'][0].view(np.float32).reshape(-1, 3).astype(np.float64); UV = out['uv'][0].view(np.float32).reshape(-1, 2)
    N = out['nrm'][0].view(np.int8).reshape(-1, out['nrm'][1])[:, :3].astype(np.float32) / 127; I = out['idx'][0].view(np.uint32).reshape(-1, 3)
    imgs = []
    for k in ('baseColorTexture',):
        t = j['materials'][0]['pbrMetallicRoughness'][k]['index']; v = j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]
        imgs.append(cv2.imdecode(np.frombuffer(b[bo + v['byteOffset']: bo + v['byteOffset'] + v['byteLength']], np.uint8), 1))
    t = j['materials'][0]['normalTexture']['index']; v = j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]
    imgs.append(cv2.imdecode(np.frombuffer(b[bo + v['byteOffset']: bo + v['byteOffset'] + v['byteLength']], np.uint8), 1))
    return P, UV, N, I, imgs


def pick_instance(P, I):
    """De fyra kopiorna: sammanhängande delar grupperas i fyra kluster; den med flest trianglar (den kompletta) väljs."""
    n = len(P); e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]])
    _, lab = cg.connected_components(sp.coo_matrix((np.ones(len(e), np.int8), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    cnt = np.bincount(lab); C = np.zeros((len(cnt), 3)); np.add.at(C, lab, P); C /= cnt[:, None]
    best = None
    for s in range(8):
        cent, _ = kmeans2(np.repeat(C, np.maximum(1, cnt // 2000), 0), 4, seed=s, minit='++'); d = ((C[:, None] - cent[None]) ** 2).sum(2); g = d.argmin(1)
        inert = (d.min(1) * cnt).sum()
        if best is None or inert < best[0]: best = (inert, g)
    vg = best[1][lab]; tg = vg[I[:, 0]]; k = np.bincount(tg, minlength=4).argmax(); return tg == k


def cluster(P, N, C, T, cell):
    """Vertexklustring: hörn i samma ruta slås ihop (läge, normal och färg blir medelvärden); trianglar som kollapsar tas bort.
    Färgen kommer ur filens textur (avläst i varje ursprungligt hörn) och läggs som hörnfärg, så att inget blir blockigt
    när trianglarna blir större."""
    key = np.floor((P - P.min(0)) / cell).astype(np.int64)
    k = (key[:, 0] * 73856093) ^ (key[:, 1] * 19349663) ^ (key[:, 2] * 83492791)
    _, inv, cnt = np.unique(k, return_inverse=True, return_counts=True); M = len(cnt)
    Pc = np.zeros((M, 3)); np.add.at(Pc, inv, P); Pc /= cnt[:, None]
    Nc = np.zeros((M, 3)); np.add.at(Nc, inv, N); Nc /= np.maximum(1e-9, np.linalg.norm(Nc, axis=1))[:, None]
    Cc = np.zeros((M, 3)); np.add.at(Cc, inv, C); Cc /= cnt[:, None]
    Tc = inv[T]; ok = (Tc[:, 0] != Tc[:, 1]) & (Tc[:, 1] != Tc[:, 2]) & (Tc[:, 0] != Tc[:, 2]); Tc = Tc[ok]
    Ts = np.sort(Tc, 1); _, first = np.unique(Ts[:, 0] * M * M + Ts[:, 1] * M + Ts[:, 2], return_index=True); Tc = Tc[np.sort(first)]
    used = np.unique(Tc); re = -np.ones(M, np.int64); re[used] = np.arange(len(used))
    return Pc[used], Nc[used], Cc[used], re[Tc]


def rot_to(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); s = np.linalg.norm(v); c = np.dot(a, b)
    if s < 1e-9: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K * ((1 - c) / (s * s))


def wheel_fit(Q):
    """Rattkransen: en cirkel i ett plan genom punkterna runt rattens ungefärliga läge (iterativt)."""
    c = np.array([-0.07, 0.008, -0.055])
    for _ in range(6):
        d = np.linalg.norm(Q - c, axis=1); m = (d > 0.032) & (d < 0.058) & (Q[:, 2] < -0.01) & (Q[:, 2] > -0.10) & (Q[:, 0] < -0.005) & (Q[:, 0] > -0.14)
        X = Q[m]; mu = X.mean(0); w, V = np.linalg.eigh(np.cov((X - mu).T)); e1, e2, n = V[:, 2], V[:, 1], V[:, 0]
        u = (X - mu) @ e1; v = (X - mu) @ e2; A = np.stack([2 * u, 2 * v, np.ones_like(u)], 1); (cu, cv, kk), *_ = np.linalg.lstsq(A, u * u + v * v, rcond=None)
        c = mu + cu * e1 + cv * e2
    r = np.sqrt(((X - c) @ e1) ** 2 + ((X - c) @ e2) ** 2); R = np.percentile(r, 80)
    return c, n * np.sign(n[2]), R


def interior(path):
    P, UV, N, I, imgs = decode(path)
    sel = pick_instance(P, I); T = I[sel]; used = np.unique(T); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    P, UV, N, T = P[used], UV[used], N[used], remap[T]
    # räta upp: längsaxeln längs z (gir) och golvet vågrätt
    Q = P - (P.min(0) + P.max(0)) / 2; xz = Q[:, [0, 2]] - Q[:, [0, 2]].mean(0); w, V = np.linalg.eigh(np.cov(xz.T)); ax = V[:, np.argmax(w)]
    yaw = -math.atan2(ax[0], ax[1]); Ry = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]]); Q = Q @ Ry.T; N = N @ Ry.T
    low = Q[Q[:, 1] < np.percentile(Q[:, 1], 8)]; w, V = np.linalg.eigh(np.cov((low - low.mean(0)).T)); n = V[:, 0] * np.sign(V[1, 0]); R2 = rot_to(n, np.array([0, 1, 0])); Q = Q @ R2.T; N = N @ R2.T
    c, axis, R = wheel_fit(Q)
    # skala: filens rattkrans (radie R) = spelets (0,1495 m mitt i röret); framåt = −z, höger = +x
    s = 0.1495 / R; target = np.array([0.16, 0.78, -0.31])
    G = np.stack([-Q[:, 2], Q[:, 1], Q[:, 0]], 1) * s; cg_ = np.array([-c[2], c[1], c[0]]) * s; G += target - cg_
    Ng = np.stack([-N[:, 2], N[:, 1], N[:, 0]], 1)
    # skär bort filens ratt (navet och kransen): punkter nära rattens axel, i rattens plan
    ag = np.array([-axis[2], axis[1], axis[0]]); ag /= np.linalg.norm(ag); rel = G - target; ax_d = rel @ ag; rad = np.linalg.norm(rel - np.outer(ax_d, ag), axis=1)
    cut = (rad < 0.205) & (np.abs(ax_d) < 0.055)
    keepT = ~(cut[T].any(1)); T = T[keepT]
    # instrumentbrädan i filen sitter högre än kupéns ruta: hela inredningen sänks så att brädans överkant hamnar vid rutans fot
    near = (G[:, 0] > 0.42) & (G[:, 0] < 0.66) & (np.abs(G[:, 2] + 0.05) < 0.45) & (G[:, 1] < 1.05)
    top = np.percentile(G[near, 1], 97) if near.any() else 0.8; dy = float(np.clip(0.812 - top, -0.06, 0.0)); G[:, 1] += dy
    print('brädans överkant', round(top, 3), '→ sänkt', round(dy, 3))
    # buren i filen lutar: takrören på vänster sida ligger ca 0,18 m lägre än på höger sida och kommer ner i ögonhöjd.
    # Allt ovanför instrumentbrädan skjuvas uppåt på vänster sida så att taket blir vågrätt (höger sida står kvar).
    def rail_top(z0, z1):
        s = G[(G[:, 2] > z0) & (G[:, 2] < z1) & (G[:, 0] < 0) & (G[:, 0] > -0.8), 1]; return np.percentile(s, 99.5)
    zl, zr = -0.55, 0.35; yl, yr = rail_top(zl - 0.05, zl + 0.05), rail_top(zr - 0.05, zr + 0.05); k = (yr - yl) / (zr - zl)
    wy = np.clip((G[:, 1] - 0.88) / 0.20, 0, 1); wy = wy * wy * (3 - 2 * wy); G[:, 1] += wy * k * np.clip(zr - G[:, 2], 0, None)
    lim = 1.262; over = G[:, 1] > lim - 0.02; G[over, 1] = lim - 0.02 + np.tanh((G[over, 1] - lim + 0.02) / 0.02) * 0.02  # under innertaket
    print('takets lutning', round(k, 3), '(vänster', round(yl, 3), 'höger', round(yr, 3), ')')
    # röret tvärs över vindrutans överkant skärs bort (stumparna vid stolparna och fästena för takkrysset blir kvar)
    c3 = G[T].mean(1); bar = (c3[:, 0] > -0.04) & (c3[:, 0] < 0.17) & (c3[:, 2] > -0.45) & (c3[:, 2] < 0.14) & (c3[:, 1] > 1.0)
    T = T[~bar]; print('röret över vindrutan:', int(bar.sum()), 'trianglar bort')
    print('vald kopia:', len(P), 'hörn; skala', round(s, 3), '; ratt R', round(R, 4), 'axel', ag.round(3), '; bortskurna trianglar', int((~keepT).sum()))
    tex = cv2.cvtColor(imgs[0], cv2.COLOR_BGR2RGB).astype(np.float32) / 255; h, w = tex.shape[:2]
    n = len(UV); pad = (-n) % 1024; mx = np.pad(UV[:, 0] * w - 0.5, (0, pad)).astype(np.float32).reshape(-1, 1024); my = np.pad(UV[:, 1] * h - 0.5, (0, pad)).astype(np.float32).reshape(-1, 1024)
    col = cv2.remap(tex, mx, my, cv2.INTER_LINEAR).reshape(-1, 3)[:n]
    col = np.clip(col ** 0.8 * 1.12, 0, 1) ** 2.2                       # lite ljusare (kupén lyses bara upp av himlen), linjärt för hörnfärgerna
    Pn, Nn, Cn, Tn = cluster(G, Ng, col, T, CELL * s)
    print('förenklad:', len(Pn), 'hörn,', len(Tn), 'trianglar; mått', Pn.min(0).round(3), Pn.max(0).round(3))
    return Pn, Nn, Cn, Tn


if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    Pn, Nn, Cn, Tn = interior(src)
    src_k = open(os.path.join(HERE, 'kupe.py')).read().replace("if __name__ == '__main__':", "if False:")
    K = {'__name__': 'kupe', '__file__': os.path.join(HERE, 'kupe.py')}; exec(compile(src_k, 'kupe.py', 'exec'), K)
    G = K['G']
    for node in ('dash', 'cage', 'misc', 'floor'): G.pop(node, None)       # instrumentbrädan, buren, pedaler/spakar och mattorna finns i filen
    m = K['Mesh'](raw=True); m.add(Pn, Nn, np.zeros((len(Pn), 2)), Tn.ravel()); m.color = Cn; G['inredning'] = {'inredning': m}
    K['MAT']['inredning'] = ((1, 1, 1, 1), 0, 0.85, None, 1, 0)         # färgen sitter i hörnen
    K['EXTRAS'].update({'net': True, 'interior': 'race_car_interior_3d_model.glb (Arvid Andersson, Tripo AI)'})  # filen har ett eget fönsternät
    K['build'](out)
