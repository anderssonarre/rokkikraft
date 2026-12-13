import cv2, numpy as np, json, base64
from scipy import ndimage as ndi
X = json.load(open('/tmp/kv/xform.json')); A = np.array(X['A']); t = np.array(X['t']); mu = X['mu']; Ai = np.linalg.inv(A)
O = cv2.imread('/tmp/kv/ortho_f.png'); d = np.load('/tmp/kv/hgt.npz'); ymin, ymax, cnt = d['ymin'], d['ymax'], d['cnt']; R = 700.0; lo = np.array([-1.03, -1.36])
cov = (cnt > 0).astype(np.uint8); cov = cv2.morphologyEx(cov, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); cov = ndi.binary_fill_holes(cov).astype(np.uint8)
cov = cv2.erode(cov, np.ones((15, 15), np.uint8))  # skanningens fransiga kant bort
# täckning i spelets koordinater
ys, xs = np.nonzero(cov); sx = xs / R + lo[0]; sz = ys / R + lo[1]; G = A @ np.vstack([sx, sz]) + t[:, None]
gx0, gx1, gz0, gz1 = G[0].min(), G[0].max(), G[1].min(), G[1].max(); S = float(np.ceil(max(gx1 - gx0, gz1 - gz0) / 16) * 16); x0 = float(np.floor((gx0 + gx1 - S) / 2)); z0 = float(np.floor((gz0 + gz1 - S) / 2))
print('spelområde', round(gx0), round(gx1), round(gz0), round(gz1), 'ruta', x0, z0, S)
def to_scan_px(N):
    g = (np.arange(N) + 0.5) / N * S; GX, GZ = np.meshgrid(x0 + g, z0 + g); P = Ai @ (np.vstack([GX.ravel(), GZ.ravel()]) - t[:, None])
    return ((P[0] - lo[0]) * R).reshape(N, N).astype(np.float32), ((P[1] - lo[1]) * R).reshape(N, N).astype(np.float32)
N = 2048; mx, my = to_scan_px(N)
img = cv2.remap(O, mx, my, cv2.INTER_LINEAR, borderValue=(0, 0, 0)); cv2.imwrite('/tmp/kv/out/kouvola_mark.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 84])
# marken (utan träd): ymin med luckor fyllda, sedan grå öppning (tar bort buskar/träd/bilar) över ca 14 m
H = np.where(cnt > 0, ymin, np.nan); Hf = H.copy(); m = np.isnan(Hf); idx = ndi.distance_transform_edt(m, return_distances=False, return_indices=True); Hf = Hf[tuple(idx)]
ground = ndi.grey_opening(Hf, size=(51, 51)); ground = ndi.gaussian_filter(ground, 6)
canopy = (np.where(cnt > 0, ymax, -9) - ground) * mu  # meter över marken
trees = ((canopy > 2.5) & (cov > 0)).astype(np.uint8); trees = cv2.morphologyEx(trees, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
# grövre rutnät (2 m) för träd och täckning: bitmaskar i trackgeo (läses direkt när skogen byggs)
C = 2.0; n = int(S / C); cx = (np.arange(n) + 0.5) * C
GX, GZ = np.meshgrid(x0 + cx, z0 + cx); P = Ai @ (np.vstack([GX.ravel(), GZ.ravel()]) - t[:, None]); px = ((P[0] - lo[0]) * R).astype(int); pz = ((P[1] - lo[1]) * R).astype(int)
ok = (px >= 0) & (px < cov.shape[1]) & (pz >= 0) & (pz < cov.shape[0])
tg = np.zeros(n * n, np.uint8); cg = np.zeros(n * n, np.uint8)
tdil = cv2.dilate(trees, np.ones((5, 5), np.uint8)); tg[ok] = tdil[pz[ok], px[ok]]; cg[ok] = cov[pz[ok], px[ok]]
b_, g_, r_ = [cv2.GaussianBlur(O, (0, 0), 3)[:, :, i].astype(int) for i in range(3)]; veg = ((g_ > r_ + 4) & (g_ > b_ + 4)).astype(np.uint8)
vg = np.zeros(n * n, np.uint8); vg[ok] = veg[pz[ok], px[ok]]
enc = lambda a: base64.b64encode(np.packbits(a).tobytes()).decode()
json.dump({'x0': x0, 'z0': z0, 'size': S, 'n': n, 'cell': C, 'trees': enc(tg), 'cov': enc(cg), 'veg': enc(vg)}, open('/tmp/kv/out/ground.json', 'w'))
print('rutnät', n, 'x', n, 'träd', int(tg.sum()), 'täckt', int(cg.sum()), 'bytes', len(enc(tg)) + len(enc(cg)))
vis = cv2.resize(img, (800, 800)); tv = cv2.resize(tg.reshape(n, n) * 255, (800, 800), interpolation=cv2.INTER_NEAREST); vis[tv > 0] = (vis[tv > 0] * 0.4 + np.array([0, 160, 0]) * 0.6).astype(np.uint8)
cv = cv2.resize(cg.reshape(n, n) * 255, (800, 800), interpolation=cv2.INTER_NEAREST); vis[cv == 0] = vis[cv == 0] // 3; cv2.imwrite('/tmp/kv/out/vis.png', vis)
import os; print('bild', os.path.getsize('/tmp/kv/out/kouvola_mark.jpg') // 1024, 'kB')
