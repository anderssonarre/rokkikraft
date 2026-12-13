import cv2, numpy as np, json
res = json.load(open('/tmp/kv/fit4.json'))[0]; _, mir, mu, ang, lx, ly, NW, NH = res; D = 3; mA = 0.311 * D
O = cv2.imread('/tmp/kv/ortho_f.png'); sO = (700 / mu) * mA
w, h = cv2.resize(O[:, :, 0], None, fx=1 / sO, fy=1 / sO, interpolation=cv2.INTER_AREA).shape[::-1]
M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, 1.0); M[0, 2] += NW / 2 - w / 2 + lx; M[1, 2] += NH / 2 - h / 2 + ly
G = json.load(open('/tmp/kou/kou.json')); S, cx, cz = G['px2m']
lo = np.array([-1.03, -1.36])
def scan2game(x, z):
    c, r = (x - lo[0]) * 700 / sO, (z - lo[1]) * 700 / sO
    u, v = M[0, 0] * c + M[0, 1] * r + M[0, 2], M[1, 0] * c + M[1, 1] * r + M[1, 2]
    return u * D * S - cx, v * D * S - cz
# invers: spel → skanning (affin 2D)
A = np.array([[M[0, 0], M[0, 1]], [M[1, 0], M[1, 1]]]) * (700 / sO) * D * S; t = np.array([M[0, 2], M[1, 2]]) * D * S - [cx, cz] - A @ lo
Ai = np.linalg.inv(A)
def game2scan(gx, gz): q = Ai @ (np.array([gx, gz]) - t[:, None] if np.ndim(gx) else np.array([gx, gz]) - t); return q
chk = scan2game(0.1, -0.2); print('kontroll', chk, game2scan(*chk))
json.dump({'A': A.tolist(), 't': t.tolist(), 'mu': mu, 'note': 'spel (x,z) = A·skanning(x,z) + t; höjd: skanning y · mu'}, open('/tmp/kv/xform.json', 'w'))
d = np.load('/tmp/kv/hgt.npz'); ymin, cnt = d['ymin'], d['cnt']
WP = np.array([[p[0], p[1], p[2]] for p in G['waypoints']], float)
Q = Ai @ (WP[:, :2] - t).T; px = ((Q[0] - lo[0]) * 700).astype(int); pz = ((Q[1] - lo[1]) * 700).astype(int)
H = []; inside = 0
for i in range(len(WP)):
    r = 4; a = ymin[max(0, pz[i] - r):pz[i] + r + 1, max(0, px[i] - r):px[i] + r + 1]; c = cnt[max(0, pz[i] - r):pz[i] + r + 1, max(0, px[i] - r):px[i] + r + 1]
    v = a[c > 0]; H.append(np.median(v) * mu if len(v) > 5 else np.nan); inside += len(v) > 5
H = np.array(H); print('punkter inne i skanningen', inside, 'av', len(WP)); print('höjd (m) min/max', np.nanmin(H), np.nanmax(H))
old = np.array(G['elev']); print('nuvarande elev 0–', old.max())
np.save('/tmp/kv/Hraw.npy', H); print(' '.join(f'{x:.1f}' for x in (H - np.nanmin(H))))
