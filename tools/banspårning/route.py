# Följer vägen mellan grova klickpunkter: kostnadskarta från vägmask + avståndstransform, billigaste väg (MCP)
import sys, json, numpy as np, cv2
from skimage.graph import route_through_array
from scipy.ndimage import gaussian_filter1d
from PIL import Image, ImageDraw

def load(img, T=140):
    a = np.asarray(Image.open(img).convert('RGB')).astype(np.float32)
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(-1); mn = a.min(-1); chroma = mx - mn
    blue = ((B > R + 25) & (B > G + 10)) | ((R > 150) & (G < 100) & (B < 100) & (R > G + 70))
    grey = (np.abs(R - B) < 13) & (np.abs(G - R) < 12) & (mx > 70) & (mx < 200)
    n_, lab_, st_, _ = cv2.connectedComponentsWithStats(blue.astype(np.uint8), 8)
    small = np.zeros(n_, bool); small[1:] = (st_[1:, 4] < 4000) & (np.maximum(st_[1:, 2], st_[1:, 3]) < 140)
    dash = small[lab_] & blue
    road = ((chroma < 50) & (mx > T) & (G < R + 18)) | grey | dash
    road = road.astype(np.uint8)
    road = cv2.morphologyEx(road, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    road = cv2.morphologyEx(road, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    return a, road, blue

def cost_map(road, dmax):
    d = cv2.distanceTransform(road, cv2.DIST_L2, 5)
    c = np.where(road > 0, 1 + 30 * (1 - np.minimum(d, dmax) / dmax) ** 2, 90.0)
    return c, d

def snap(d, pts, r=28):
    out = []
    for (x, y) in pts:
        x, y = int(x), int(y)
        ys, xs = np.mgrid[y - r:y + r + 1, x - r:x + r + 1]
        win = d[y - r:y + r + 1, x - r:x + r + 1]
        sc = win - 0.35 * np.hypot(xs - x, ys - y)
        k = np.unravel_index(np.argmax(sc), sc.shape)
        out.append((int(xs[k]), int(ys[k])))
    return out

DIRECT = set()
def trace(c, pts, closed):
    out = []
    P = pts + ([pts[0]] if closed else [])
    for k in range(len(P) - 1):
        (x0, y0), (x1, y1) = P[k], P[k + 1]
        if (int(x0), int(y0)) in DIRECT:
            L = max(1, int(np.hypot(x1 - x0, y1 - y0))); seg = [(x0 + (x1 - x0) * t / L, y0 + (y1 - y0) * t / L) for t in range(L + 1)]
        else:
            path, _ = route_through_array(c, (int(y0), int(x0)), (int(y1), int(x1)), fully_connected=True, geometric=True)
            seg = [(p[1], p[0]) for p in path]
        out += seg if k == 0 else seg[1:]
    if closed: out = out[:-1]
    return np.array(out, dtype=np.float64)

def resample(P, step, closed, sigma):
    if closed: Q = np.vstack([P, P[:1]])
    else: Q = P
    seg = np.hypot(*np.diff(Q, axis=0).T); cum = np.concatenate([[0], np.cumsum(seg)]); L = cum[-1]
    n = max(4, int(round(L / 1.0)))
    s = np.linspace(0, L, n, endpoint=not closed)
    x = np.interp(s, cum, Q[:, 0]); y = np.interp(s, cum, Q[:, 1])
    mode = 'wrap' if closed else 'nearest'
    x = gaussian_filter1d(x, sigma, mode=mode); y = gaussian_filter1d(y, sigma, mode=mode)
    S = np.vstack([x, y]).T
    seg = np.hypot(*np.diff(np.vstack([S, S[:1]]) if closed else S, axis=0).T); cum = np.concatenate([[0], np.cumsum(seg)]); L = cum[-1]
    m = max(3, int(round(L / step)))
    s = np.linspace(0, L, m, endpoint=not closed)
    return np.vstack([np.interp(s, cum, np.append(S[:, 0], S[0, 0]) if closed else S[:, 0]), np.interp(s, cum, np.append(S[:, 1], S[0, 1]) if closed else S[:, 1])]).T, L

if __name__ == '__main__':
    spec = json.load(open(sys.argv[1])); img = spec['img']
    a, road, blue = load(img, spec.get('T', 140))
    c, d = cost_map(road, spec.get('dmax', 12))
    res = {}; res_snap = {}
    for key in ['main', 'joker', 'road']:
        if key not in spec: continue
        closed = key == 'main'
        for p in spec[key]:
            if len(p) > 2 and p[2]: DIRECT.add((int(p[0]), int(p[1])))
        sr = spec.get('snapj', spec.get('snap', 28)) if key != 'main' else spec.get('snap', 28)
        sp = snap(d, [tuple(p[:2]) for p in spec[key]], sr) if sr else [tuple(p[:2]) for p in spec[key]]
        res_snap[key] = sp
        if spec.get(key + 'Direct'):
            P = np.array(sp, dtype=np.float64); raw = []
            for k in range(len(P) - 1):
                L = max(1, int(np.hypot(*(P[k + 1] - P[k]))))
                for t in range(L): raw.append(P[k] + (P[k + 1] - P[k]) * t / L)
            raw.append(P[-1]); raw = np.array(raw)
        elif spec.get(key + 'Blue'):
            bm = blue.astype(np.uint8); bd = cv2.distanceTransform(bm, cv2.DIST_L2, 5)
            cb = np.where(bm > 0, 1 + 30 * (1 - np.minimum(bd, 20) / 20) ** 2, 200.0)
            raw = trace(cb, sp, closed)
        else:
            raw = trace(c, sp, closed)
        res_snap[key] = sp
        dense, L = resample(raw, 1.0, closed, spec.get('sigma', 4))
        H_, W_ = d.shape
        cl = lambda p: (min(H_ - 1, max(0, int(round(p[1])))), min(W_ - 1, max(0, int(round(p[0])))))
        wid = [2 * float(d[cl(p)]) for p in dense]
        # ljushet (asfalt mörkare) utan blå markeringar
        br = []
        for p in dense:
            y, x = cl(p); r = 3
            win = a[y - r:y + r + 1, x - r:x + r + 1]; bm = blue[y - r:y + r + 1, x - r:x + r + 1]
            v = win[~bm].mean() if (~bm).sum() > 4 else -1
            br.append(float(v))
        res[key] = {'pts': dense.round(2).tolist(), 'Lpx': L, 'wpx': wid, 'br': br}
    json.dump(res, open(sys.argv[2], 'w'))
    # overlay
    im = Image.open(img).convert('RGB'); im = Image.blend(im, Image.new('RGB', im.size, (0, 0, 0)), 0.25)
    dr = ImageDraw.Draw(im)
    cols = {'main': (255, 40, 40), 'joker': (255, 230, 0), 'road': (0, 255, 255)}
    for k, v in res.items():
        P = [tuple(p) for p in v['pts']]
        dr.line(P + ([P[0]] if k == 'main' else []), fill=cols[k], width=3)
    for k in ['main', 'joker', 'road']:
        for i, p in enumerate(res_snap.get(k, [])):
            dr.ellipse([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5], outline=(255, 255, 255), width=2)
            dr.text((p[0] + 6, p[1] - 6), str(i), fill=(255, 255, 255))
    if 'main' in res:
        P = res['main']['pts']; dr.ellipse([P[0][0] - 9, P[0][1] - 9, P[0][0] + 9, P[0][1] + 9], fill=(0, 255, 0))
        dr.line([tuple(P[0]), tuple(P[12])], fill=(0, 255, 0), width=5)
    bb = spec.get('crop')
    if bb: im = im.crop(bb)
    im.save(sys.argv[3])
    for k, v in res.items(): print(k, 'Lpx', round(v['Lpx']), 'n', len(v['pts']))
