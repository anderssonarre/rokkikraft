# Eventaffischer: bygger om laddningsskärmens egna bilder (assets/loading/poster*.jpg) till varje events tema.
#   python3 -B tools/event/affischer.py [event ...]     → assets/loading/ev/<id>-w.jpg (16:9) och <id>-p.jpg (3:4)
# Kräver numpy, opencv-python och cairocffi. Himmel, mark och loggor hittas med masker; allt annat ritas här.
import cv2, numpy as np, cairocffi as cairo, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); L = os.path.join(HERE, '../../assets/loading/'); OUT = L + 'ev/'
f32 = np.float32
def hexc(h): return np.array([int(h[i:i+2], 16) / 255 for i in (5, 3, 1)], f32)   # BGR
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s):
    if s < 8: return cv2.GaussianBlur(a, (0, 0), s)
    h, w = a.shape[:2]; q = cv2.resize(a, (w // 4, h // 4), interpolation=cv2.INTER_AREA); return cv2.resize(cv2.GaussianBlur(q, (0, 0), s / 4), (w, h))

# basbilderna: översta delen där himlen finns, loggans polygon, bilar (skyddas från snö), strålkastare och nedre loggans ruta (i bildandelar)
B = {
  1: {'top': 0.4, 'logo': [(0.2679, 0.1035), (0.5008, 0.0635), (0.7349, 0.058), (0.7473, 0.0863), (0.7182, 0.207), (0.6561, 0.2622), (0.2853, 0.3078), (0.2686, 0.2657)], 'cars': [(0.1029, 0.4279, 0.2737, 0.6384), (0.2562, 0.4762, 0.5047, 0.7626), (0.4814, 0.4589, 0.7318, 0.7143), (0.6483, 0.4279, 0.9084, 0.6625), (0.2698, 0.3589, 0.394, 0.4796), (0.3824, 0.3865, 0.4988, 0.521), (0.4899, 0.3533, 0.5986, 0.461), (0.6009, 0.3471, 0.691, 0.4486)], 'lamp': [(0.6083, 0.6142, 2), (0.6238, 0.6163, 2), (0.7073, 0.5983, 2), (0.7189, 0.5949, 2), (0.3746, 0.6418, 0), (0.4899, 0.6163, 0)], 'by': (0.217, 0.76, 0.93, 0.975)},
  2: {'top': 0.42, 'logo': [(0.2737, 0.1139), (0.5008, 0.0676), (0.7189, 0.0594), (0.7228, 0.0897), (0.6949, 0.2036), (0.6444, 0.2553), (0.3106, 0.2981), (0.2814, 0.2657)], 'cars': [(0.1145, 0.4555, 0.2892, 0.6763), (0.3067, 0.4106, 0.4891, 0.6729), (0.4969, 0.4037, 0.7046, 0.6453), (0.6988, 0.4831, 0.8948, 0.6763), (0.6599, 0.3865, 0.7337, 0.4865), (0.7415, 0.3589, 0.8191, 0.4555)], 'lamp': [(0.1281, 0.5673, 2), (0.1425, 0.5673, 2), (0.2186, 0.5542, 2), (0.2333, 0.5535, 2), (0.3599, 0.5452, 0), (0.4639, 0.5224, 0), (0.5823, 0.5176, 0), (0.6891, 0.5224, 0)], 'by': (0.19, 0.71, 0.87, 0.97)},
  3: {'top': 0.36, 'logo': [(0.2764, 0.1208), (0.5008, 0.0828), (0.7228, 0.0718), (0.7252, 0.1001), (0.6988, 0.2243), (0.6366, 0.2761), (0.3261, 0.3161), (0.2826, 0.2726)], 'cars': [(0.0854, 0.4624, 0.3882, 0.7729), (0.3339, 0.4279, 0.5842, 0.7039), (0.5202, 0.4224, 0.7473, 0.6487), (0.6832, 0.4224, 0.854, 0.6039), (0.79, 0.4141, 0.9647, 0.5763), (0.2543, 0.3934, 0.3513, 0.5141), (0.1941, 0.3761, 0.262, 0.4624), (0.3766, 0.3589, 0.4445, 0.4313), (0.4425, 0.3727, 0.5415, 0.4624), (0.3047, 0.3589, 0.3668, 0.4279)], 'lamp': [(0.6444, 0.559, 0), (0.7337, 0.55, 0), (0.7811, 0.5314, 0), (0.8424, 0.521, 0), (0.4736, 0.6073, 0), (0.5648, 0.5935, 0)], 'by': (0.21, 0.73, 1.0, 0.97)},
  4: {'top': 0.4, 'logo': [(0.3346, 0.0814), (0.6716, 0.0814), (0.6716, 0.176), (0.6405, 0.2195), (0.3591, 0.2195), (0.3346, 0.176)], 'cars': [(0.0912, 0.4762, 0.363, 0.7246), (0.3998, 0.4865, 0.6134, 0.6901), (0.6929, 0.4589, 0.856, 0.6039), (0.7686, 0.528, 0.9783, 0.7522), (0.6308, 0.461, 0.7123, 0.5418), (0.3222, 0.5107, 0.3843, 0.7005), (0.5784, 0.5038, 0.6735, 0.6867)], 'lamp': [], 'by': (0.16, 0.73, 0.94, 0.965)},
  5: {'top': 0.42, 'logo': [(0.2593, 0.1187), (0.5008, 0.0773), (0.7407, 0.0676), (0.7473, 0.0966), (0.7182, 0.2139), (0.6599, 0.2657), (0.3416, 0.3216), (0.2648, 0.2816)], 'cars': [(.2504, .3416, .7298, .7626), (.57, .355, .727, .675), (.253, .44, .53, .72), (.40, .345, .66, .52)], 'lamp': [(0.2931, 0.5659, 0), (0.462, 0.5783, 0)], 'by': (0.265, 0.77, 0.795, 0.975)},
}
SQ = (.2255, .5625)   # kvadraten (stående telefon): samma utsnitt som i basbilder.py
def base(k, sq):
    b = B[k]
    if not sq: return dict(b, f=f'poster-wide{k}.jpg')
    X = lambda x: (x - SQ[0]) / SQ[1]; cl = lambda x: min(1, max(0, X(x)))
    return dict(f=f'poster-sq{k}.jpg', top=b['top'], logo=[(X(x), y) for x, y in b['logo']], cars=[(cl(a), c, cl(d), e) for a, c, d, e in b['cars'] if cl(d) - cl(a) > .02], lamp=[(X(x), y, q) for x, y, q in b['lamp'] if 0 < X(x) < 1], by=(cl(b['by'][0]), b['by'][1], cl(b['by'][2]), b['by'][3]))
def cut(im, seed, sure=None, it=5):   # GrabCut i halv skala: seed = trolig förgrund, sure = säker förgrund
    h, w = im.shape[:2]; q = cv2.resize(im, (w // 2, h // 2), interpolation=cv2.INTER_AREA); m = np.where(cv2.resize(seed, (w // 2, h // 2), interpolation=cv2.INTER_NEAREST) > 0, 3, 0).astype(np.uint8)
    if sure is not None: m[cv2.resize(sure, (w // 2, h // 2), interpolation=cv2.INTER_NEAREST) > 0] = 1
    cv2.grabCut(q, m, None, np.zeros((1, 65)), np.zeros((1, 65)), it, cv2.GC_INIT_WITH_MASK); return cv2.resize(((m == 1) | (m == 3)).astype(np.uint8) * 255, (w, h), interpolation=cv2.INTER_LINEAR)
def load(k, sq=False):
    b = base(k, sq); im = cv2.imread(L + b['f']); h, w = im.shape[:2]; g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); bl = cv2.GaussianBlur(im, (0, 0), 1.2)
    m = np.zeros((h + 2, w + 2), np.uint8); m[int(h * b['top']) + 1:] = 1; e = cv2.dilate(cv2.Canny(g, 60, 150), np.ones((2, 2), np.uint8)); m[1:-1, 1:-1][e > 0] = 1; m[1:-1, 1:-1][g < 95] = 1
    for y in (3, 10):
        for x in range(4, w, 24):
            if m[y + 1, x + 1] == 0: cv2.floodFill(bl, m, (x, y), 0, (5,) * 3, (5,) * 3, 4 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
    sky = cv2.morphologyEx((m[1:-1, 1:-1] == 255).astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    poly = np.zeros((h, w), np.uint8); cv2.fillPoly(poly, [np.array([(x * w, y * h) for x, y in b['logo']], np.int32)], 255)
    skd = cv2.dilate(sky, np.ones((4, 4), np.uint8)); skd[(poly > 0) & (sky == 0)] = 0
    core = cv2.erode(poly, np.ones((3, 3), np.uint8), iterations=int(h * .022)); lg = cut(im, cv2.dilate(poly, np.ones((9, 9), np.uint8)), core, 3); lg = cv2.morphologyEx(lg, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)); lg[sky > 0] = 0
    if k == 4: lg = cv2.dilate(np.where(sky > 0, 0, poly).astype(np.uint8), np.ones((3, 3), np.uint8))   # guldbokstäver direkt mot himlen
    logo = cv2.GaussianBlur(cv2.erode(lg, np.ones((3, 3), np.uint8)), (0, 0), .9).astype(f32) / 255
    skya = cv2.GaussianBlur(skd, (0, 0), 1.1).astype(f32) / 255
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(f32); H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    x0, y0, x1, y1 = b['by']; box = np.zeros((h, w), f32); box[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = 1
    by = box * np.maximum(ss(120, 165, V) * (1 - ss(28, 60, S)), ss(120, 165, S) * ss(130, 170, V) * ((H > 12) & (H < 32)))
    car = np.zeros((h, w), f32)
    for a, c, d, e2 in b['cars']:   # varje bil klipps ut ur sin ruta; mitten av rutan är säkert bil
        sd, sr = np.zeros((h, w), np.uint8), np.zeros((h, w), np.uint8); X0, X1, Y0, Y1 = int(a * w), int(d * w), int(c * h), int(e2 * h); sd[Y0:Y1, X0:X1] = 255; W_, H_ = X1 - X0, Y1 - Y0; sr[Y0 + int(.32 * H_):Y1 - int(.30 * H_), X0 + int(.18 * W_):X1 - int(.18 * W_)] = 255
        m = cut(im, sd, sr); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)); car = np.maximum(car, m.astype(f32) / 255)
    return dict(k=k, im=im.astype(f32) / 255, h=h, w=w, sky=skya, logo=logo, by=blur(by, 1.2), bybox=blur(box, 34), H=H, S=S, V=V, car=blur(car, 1.6), lamp=b['lamp'], rnd=np.random.RandomState(7), u=w / 1920 if w > h else .58, sq=sq)

class Ctx:   # cairo-yta (förmultiplicerad BGRA) ovanpå en bild
    def __init__(s, w, h): s.w, s.h = w, h; s.sf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); s.c = cairo.Context(s.sf)
    def arr(s): s.sf.flush(); return np.frombuffer(s.sf.get_data(), np.uint8).reshape(s.h, s.w, 4)
def rgb(h): return [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
def over(img, cx, sig=0, a=1):
    q = cx.arr().astype(f32) / 255
    if sig: q = blur(q, sig)
    return img * (1 - q[..., 3:] * a) + q[..., :3] * a
def add(img, cx, sig=(0,), k=(1,)):
    q = cx.arr()[..., :3].astype(f32) / 255
    for s, m in zip(sig, k): img = img + (blur(q, s) if s else q) * m
    return img
def radial(c, x, y, r, col, a=1, inner=0):
    g = cairo.RadialGradient(x, y, inner, x, y, r); g.add_color_stop_rgba(0, *col, a); g.add_color_stop_rgba(1, *col, 0); c.set_source(g); c.arc(x, y, r, 0, 7); c.fill()

def gradsky(P, cols, stars=0, tex=.0):
    h, w = P['h'], P['w']; hz = .36 if w >= h else .34; t = np.clip(np.arange(h) / (h * hz), 0, 1); st = np.linspace(0, 1, len(cols)); g = np.stack([np.interp(t, st, [hexc(c)[i] for c in cols]) for i in range(3)], -1).astype(f32)
    s = np.repeat(g[:, None], w, 1)
    if stars:
        r = P['rnd']; a = np.zeros((h, w), f32); n = int(stars * w * h * hz / 9000); ys = r.randint(0, int(h * hz), n); xs = r.randint(0, w, n); a[ys, xs] = r.rand(n) ** 3 * 5 + .4; s = s + (blur(a, .9 * P['u'] + .3) * 2.2)[..., None] * np.array([1, .95, .9], f32)
    if tex:   # originalets moln lyser igenom
        lum = P['im'].mean(-1); s = s * (1 + tex * (lum - blur(lum, 60))[..., None] * 3)
    return s
def grade(P, tint, gain=1, sat=1, con=1, lift=0):
    im = P['im']; g = im @ np.array([.114, .587, .299], f32); o = g[..., None] + (im - g[..., None]) * sat; o = (np.clip(o, 0, 1) - .5) * con + .5; return np.clip(o, 0, 1) * hexc(tint) * gain + lift
def snow(P, im, amt=1, tint='#dfeaf6', frost=.8):
    H, S, V = P['H'], P['S'], P['V']; h, w = P['h'], P['w']; yy = np.arange(h)[:, None] / h; lum = P['im'].mean(-1)
    grav = ((H > 4) & (H < 24)).astype(f32) * ss(28, 60, S) * (1 - ss(150, 190, S)) * ss(55, 90, V) * ss(.44, .56, yy if w >= h else yy + .02)
    grass = ((H >= 20) & (H < 52)).astype(f32) * ss(55, 85, S) * ss(40, 80, V) * ss(.36, .44, yy)
    gr = np.clip(blur(np.maximum(grav, grass), 5 * P['u']) * 1.5, 0, 1) * (1 - P['car'] * .93) * (1 - .82 * P['bybox'])
    d = lum - blur(lum, 9 * P['u']); base = .60 + .52 * blur(lum, 26); sn = np.clip(base + d * 1.15, 0, 1.05)[..., None] * hexc(tint) + np.clip(.25 - lum, 0, 1)[..., None] * np.array([.12, .03, 0], f32)
    im = im * (1 - gr[..., None] * amt) + sn * gr[..., None] * amt
    tr = ((H > 18) & (H < 62)).astype(f32) * ss(.10, .16, yy) * (1 - ss(.47, .56, yy)) * ss(62, 135, V) * (1 - P['sky']) * (1 - P['car'])
    tr = blur(tr, 1.1) * frost; return im * (1 - tr[..., None]) + (np.clip(.62 + d * 1.6, 0, 1)[..., None] * hexc(tint)) * tr[..., None]
def compose(P, scene, sky, logo=1, by=.92):
    s = P['sky'][..., None]; im = scene * (1 - s) + sky * s; l = P['logo'][..., None] * logo; im = im * (1 - l) + P['im'] * l; b = P['by'][..., None] * by; return im * (1 - b) + P['im'] * b
def lamps(P, im, k=1, col='#ffe9b8'):
    c = Ctx(P['w'], P['h']); w, h = P['w'], P['h']; u = P['u']
    for x, y, blue in P['lamp']: q = rgb('#ff8a2a' if blue == 2 else '#a9ccff' if blue else col); radial(c.c, x * w, y * h, 120 * u, q, .55 * k); radial(c.c, x * w, y * h, 34 * u, [1, 1, 1], .95 * k); c.c.set_source_rgba(*q, .16 * k); c.c.rectangle(x * w - 210 * u, y * h - 1.6 * u, 420 * u, 3.2 * u); c.c.fill()
    return add(im, c, (0, 16 * u), (1, .8))
def flakes(P, im, n=520, big=16, a=.95):
    r = P['rnd']; w, h, u = P['w'], P['h'], P['u']
    for sig, num, lo, hi in ((.7, n, 1.0, 2.6), (2.4 * u + .5, n // 5, 3, 6.5), (8 * u, big, 12, 26)):
        c = Ctx(w, h)
        for _ in range(num): c.c.set_source_rgba(1, 1, 1, a * (.45 + .55 * r.rand())); c.c.arc(r.rand() * w, r.rand() * h, r.uniform(lo, hi) * u, 0, 7); c.c.fill()
        im = over(im, c, sig)
    return im
def firework(c, x, y, R, col, r, col2=None):
    n = r.randint(38, 56); q = rgb(col); q2 = rgb(col2 or col); c.set_line_cap(cairo.LINE_CAP_ROUND)
    for i in range(n):
        a = i / n * 2 * math.pi + r.uniform(-.05, .05); l = R * r.uniform(.72, 1.0); sag = R * .13
        for k in range(9):
            t0, t1 = .16 + k * .092, .16 + (k + 1) * .092; p = lambda t: (x + math.cos(a) * l * t, y + math.sin(a) * l * t + sag * t * t); z = q if k < 5 else q2
            c.set_source_rgba(*[min(1, v + .35 * (k > 6)) for v in z], .16 + .8 * (k / 8) ** 1.4); c.set_line_width(R * .0085 * (.7 + k * .09)); c.move_to(*p(t0)); c.line_to(*p(t1)); c.stroke()
        px, py = p(1.0); c.set_source_rgba(1, 1, .92, .95); c.arc(px, py, R * .0125, 0, 7); c.fill()
    radial(c, x, y, R * .3, q, .55)
def bulbs(P, im, cols, y=0.0, n=17, sag=.05, glow=1.0, rows=1):   # ljusslinga längs överkanten
    w, h, u = P['w'], P['h'], P['u']; wire = Ctx(w, h); c = Ctx(w, h); c0 = wire.c; c0.set_source_rgba(.03, .05, .04, .95); c0.set_line_width(4 * u); segs = 3 if w >= h else 2; k = 0
    for s in range(segs):
        xa, xb = s / segs * w, (s + 1) / segs * w; f = lambda t: (xa + (xb - xa) * t, h * y + 4 * t * (1 - t) * sag * h + 6 * u); c0.move_to(*f(0)); [c0.line_to(*f(t / 40)) for t in range(41)]; c0.stroke()
        for i in range(n // segs + 1):
            t = (i + .5) / (n // segs + 1); px, py = f(t); q = rgb(cols[k % len(cols)]); k += 1; c0.rectangle(px - 5 * u, py - 1 * u, 10 * u, 12 * u); c0.fill()
            radial(c.c, px, py + 24 * u, 78 * u, q, .5 * glow); c.c.save(); c.c.translate(px, py + 25 * u); c.c.scale(1, 1.35); radial(c.c, 0, 0, 15 * u, q, 1, 6 * u); radial(c.c, 0, 0, 9 * u, [1, 1, .9], .95); c.c.restore()
    return add(over(im, wire), c, (0, 12 * u), (1, .7))
def fire(P, im, xs, k=1):
    w, h, u = P['w'], P['h'], P['u']; r = P['rnd']; c = Ctx(w, h); logs = Ctx(w, h)
    for x, y, s in xs:
        X, Y, R = x * w, y * h, s * u; radial(c.c, X, Y - R * .4, R * 3.4, [1, .42, .10], .42 * k); logs.c.set_source_rgba(.07, .04, .03, 1); logs.c.set_line_width(R * .13)
        for i in range(-4, 5): logs.c.move_to(X + i * R * .17, Y + R * .1); logs.c.line_to(X - i * R * .05, Y - R * .75); logs.c.stroke()
        for lay, (q, sc) in enumerate((((1, .30, .05), 1.0), ((1, .58, .12), .72), ((1, .9, .55), .42))):
            for i in range(26):
                a = r.uniform(-1, 1); fx = X + a * R * .55 * sc; fh = R * (1.75 - abs(a) * 1.0) * sc * r.uniform(.6, 1.15); fw = R * .17 * sc; c.c.set_source_rgba(*q, .30); c.c.move_to(fx - fw, Y); c.c.curve_to(fx - fw * 1.3, Y - fh * .5, fx - fw * .2, Y - fh * .6, fx + r.uniform(-1, 1) * fw, Y - fh); c.c.curve_to(fx + fw * .3, Y - fh * .55, fx + fw * 1.4, Y - fh * .45, fx + fw, Y); c.c.fill()
        for i in range(46): t = r.rand(); c.c.set_source_rgba(1, .62, .2, (1 - t) * .95); c.c.arc(X + r.normal(0, .45 + t * .8) * R, Y - R * (1 + t * 3.4), r.uniform(1.2, 3.4) * u, 0, 7); c.c.fill()
    return add(over(im, logs, 1), c, (1.2, 14 * u), (1, .55))
def vign(P, im, a=.5, col='#000000'):
    h, w = P['h'], P['w']; yy, xx = np.mgrid[0:h, 0:w].astype(f32); d = np.hypot((xx / w - .5) * 1.05, (yy / h - .48)) ; m = ss(.42, .82, d)[..., None] * a; return im * (1 - m) + hexc(col) * m
def fog(P, im, col, a=.6, y0=.3, y1=.75, seed=3):
    h, w = P['h'], P['w']; r = np.random.RandomState(seed); n = sum(cv2.resize(r.rand(2 ** k + 1, 2 ** (k + 1) + 1).astype(f32), (w, h), interpolation=cv2.INTER_CUBIC) / 2 ** (k - 2) for k in range(2, 6)) / 1.9; yy = np.arange(h)[:, None] / h
    m = (ss(y0 - .1, y0 + .12, yy) * (1 - ss(y1 - .1, y1 + .15, yy)) * np.clip(.25 + n * .85, 0, 1) * a * (1 - .45 * P['car']))[..., None]; return im * (1 - m) + hexc(col) * m
def ground_shadow(c, x, y, rx, ry, a=.55):
    c.save(); c.translate(x, y); c.scale(1, ry / rx); radial(c, 0, 0, rx, [0, 0, 0], a, rx * .3); c.restore()

# ----- föremål i förgrunden (lite oskarpa, som i ett foto) -----
def egg(c, x, y, R, col, col2, rot, r):
    ground_shadow(c, x + R * .15, y + R * 1.12, R * 1.25, R * .32); c.save(); c.translate(x, y); c.rotate(rot)
    path = lambda: (c.new_path(), c.move_to(0, -R * 1.3), c.curve_to(R * .75, -R * 1.3, R, -R * .1, R, R * .25), c.curve_to(R, R * .85, R * .5, R * 1.15, 0, R * 1.15), c.curve_to(-R * .5, R * 1.15, -R, R * .85, -R, R * .25), c.curve_to(-R, -R * .1, -R * .75, -R * 1.3, 0, -R * 1.3))
    path(); c.clip(); c.set_source_rgb(*rgb(col)); c.paint(); c.set_source_rgb(*rgb(col2))
    for yy, k in ((-.45, 0), (.12, 1), (.68, 0)):
        if k:
            for i in range(-3, 4): c.arc(i * R * .36, yy * R, R * .12, 0, 7); c.fill()
        else:
            c.set_line_width(R * .15); c.move_to(-R * 1.2, yy * R)
            for i in range(13): c.line_to(-R * 1.2 + i * R * .2, yy * R + (R * .12 if i % 2 else -R * .12))
            c.stroke()
    g = cairo.RadialGradient(-R * .35, -R * .55, R * .1, 0, 0, R * 1.5); g.add_color_stop_rgba(0, 1, 1, 1, .62); g.add_color_stop_rgba(.35, 1, 1, 1, .08); g.add_color_stop_rgba(.6, 0, 0, 0, 0); g.add_color_stop_rgba(1, 0, 0, .05, .62); c.set_source(g); c.paint(); c.restore()
def gift(c, x, y, s, col, rib, r):
    ground_shadow(c, x, y + s * .52, s * .95, s * .2); q, b = rgb(col), rgb(rib); d = s * .28
    c.set_source_rgb(*[v * .62 for v in q]); c.move_to(x + s * .5, y - s * .45); c.line_to(x + s * .5 + d, y - s * .45 - d * .6); c.line_to(x + s * .5 + d, y + s * .5 - d * .6); c.line_to(x + s * .5, y + s * .5); c.fill()
    g = cairo.LinearGradient(x - s * .5, y - s * .5, x + s * .5, y + s * .5); g.add_color_stop_rgb(0, *[min(1, v * 1.25 + .05) for v in q]); g.add_color_stop_rgb(1, *[v * .8 for v in q]); c.set_source(g); c.rectangle(x - s * .5, y - s * .45, s, s * .95); c.fill()
    c.set_source_rgb(*[min(1, v * 1.2 + .08) for v in q]); c.move_to(x - s * .5, y - s * .45); c.line_to(x - s * .5 + d, y - s * .45 - d * .6); c.line_to(x + s * .5 + d, y - s * .45 - d * .6); c.line_to(x + s * .5, y - s * .45); c.fill()
    c.set_source_rgb(*b); c.rectangle(x - s * .09, y - s * .45, s * .18, s * .95); c.fill(); c.rectangle(x - s * .5, y - s * .06, s, s * .15); c.fill(); c.set_line_width(s * .085); tx, ty = x + d * .5, y - s * .45 - d * .3
    for sd in (-1, 1): c.move_to(tx, ty); c.curve_to(tx + sd * s * .5, ty - s * .55, tx + sd * s * .62, ty + s * .02, tx, ty); c.stroke()
def pumpkin(P, lit, c, x, y, R):
    ground_shadow(c, x, y + R * .78, R * 1.5, R * .3, .7)
    for i in (-3, 3, -2, 2, -1, 1, 0): px = x + i * R * .27; g = cairo.RadialGradient(px - R * .1, y - R * .4, R * .05, px, y, R * .95); g.add_color_stop_rgb(0, 1, .60, .16); g.add_color_stop_rgb(.55, .86, .36, .05); g.add_color_stop_rgb(1, .30, .09, .01); c.save(); c.translate(px, y); c.scale(.42, .80); c.arc(0, 0, R, 0, 7); c.restore(); c.set_source(g); c.fill()
    c.set_source_rgb(.18, .24, .08); c.move_to(x - R * .09, y - R * .72); c.curve_to(x - R * .05, y - R, x + R * .12, y - R * 1.1, x + R * .2, y - R * 1.12); c.line_to(x + R * .27, y - R * 1.02); c.curve_to(x + R * .15, y - R * .95, x + R * .1, y - R * .85, x + R * .1, y - R * .7); c.fill()
    for q in (c, lit):
        q.set_source_rgb(1, .78, .25)
        for sd in (-1, 1): q.move_to(x + sd * R * .18, y - R * .08); q.line_to(x + sd * R * .56, y - R * .06); q.line_to(x + sd * R * .40, y - R * .42); q.fill()
        q.move_to(x - R * .66, y + R * .14); pts = [(-.42, .26), (-.3, .18), (-.14, .32), (0, .22), (.14, .32), (.3, .18), (.42, .26), (.66, .14), (.40, .52), (.24, .42), (.08, .58), (-.08, .46), (-.24, .56), (-.42, .48)]; [q.line_to(x + a * R, y + b * R) for a, b in pts]; q.fill()
def flower(c, x, y, R, col, n, mid, r):
    a0 = r.rand() * 6; q = rgb(col)
    for i in range(n): a = a0 + i / n * 2 * math.pi; c.save(); c.translate(x, y); c.scale(1, .82); c.rotate(a); c.translate(R * .56, 0); c.scale(1, .42); g = cairo.RadialGradient(-R * .3, 0, 0, 0, 0, R * .55); g.add_color_stop_rgb(0, *[v * .78 for v in q]); g.add_color_stop_rgb(1, *q); c.arc(0, 0, R * .5, 0, 7); c.set_source(g); c.fill(); c.restore()
    g = cairo.RadialGradient(x - R * .08, y - R * .1, 0, x, y, R * .26); m = rgb(mid); g.add_color_stop_rgb(0, *[min(1, v * 1.2) for v in m]); g.add_color_stop_rgb(1, *[v * .65 for v in m]); c.arc(x, y, R * .24, 0, 7); c.set_source(g); c.fill()
def leafs(c, x, y, R, r, n=14):
    for i in range(n): a = r.uniform(-math.pi, 0) + (.2 if i % 2 else -.2); l = R * r.uniform(.6, 1.2); v = r.uniform(.6, 1.1); c.save(); c.translate(x + r.normal(0, .35) * R, y + r.normal(0, .12) * R); c.rotate(a); c.set_source_rgb(.10 * v, .34 * v, .10 * v); c.move_to(0, 0); c.curve_to(l * .3, -l * .26, l * .8, -l * .18, l, 0); c.curve_to(l * .8, l * .18, l * .3, l * .26, 0, 0); c.fill(); c.restore()
def balloon(c, x, y, R, col, r, string=5):
    q = rgb(col); c.set_source_rgba(.95, .95, .95, .7); c.set_line_width(R * .03); c.move_to(x, y + R * 1.2); c.curve_to(x + R * .5, y + R * 2, x - R * .5, y + R * 3, x + R * .2, y + R * string); c.stroke()
    c.save(); c.translate(x, y); c.scale(1, 1.2); g = cairo.RadialGradient(-R * .35, -R * .4, R * .05, 0, 0, R * 1.05); g.add_color_stop_rgba(0, 1, 1, 1, .95); g.add_color_stop_rgba(.18, *[min(1, v * 1.1 + .15) for v in q], .97); g.add_color_stop_rgba(.7, *q, .97); g.add_color_stop_rgba(1, *[v * .55 for v in q], .97); c.arc(0, 0, R, 0, 7); c.set_source(g); c.fill(); c.restore()
    c.set_source_rgb(*[v * .6 for v in q]); c.move_to(x, y + R * 1.15); c.line_to(x - R * .12, y + R * 1.34); c.line_to(x + R * .12, y + R * 1.34); c.fill()
def candle(c, lit, x, y, s, col='#f4f1e6'):
    q = rgb(col); g = cairo.LinearGradient(x - s * .22, 0, x + s * .22, 0); g.add_color_stop_rgb(0, *[v * .55 for v in q]); g.add_color_stop_rgb(.4, *q); g.add_color_stop_rgb(1, *[v * .5 for v in q]); c.set_source(g); c.rectangle(x - s * .22, y - s * 1.6, s * .44, s * 1.6); c.fill()
    for k in (c, lit): k.set_source_rgba(1, .80, .36, 1); k.move_to(x, y - s * 2.35); k.curve_to(x + s * .24, y - s * 1.95, x + s * .16, y - s * 1.66, x, y - s * 1.66); k.curve_to(x - s * .16, y - s * 1.66, x - s * .24, y - s * 1.95, x, y - s * 2.35); k.fill()
    radial(lit, x, y - s * 1.9, s * 3.4, [1, .62, .22], .55)
def bat(c, x, y, s, a):
    c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.move_to(0, -.12)
    for sd in (1, -1): c.move_to(0, -.14); c.curve_to(sd * .15, -.3, sd * .5, -.42, sd * 1, -.18); c.curve_to(sd * .78, -.12, sd * .74, .02, sd * .70, .14); c.curve_to(sd * .58, .0, sd * .46, .02, sd * .40, .18); c.curve_to(sd * .28, .04, sd * .14, .08, 0, .28); c.close_path(); c.fill()
    for sd in (1, -1): c.move_to(sd * .02, -.12); c.line_to(sd * .09, -.32); c.line_to(sd * .13, -.1); c.fill()
    c.restore()
FG = lambda P: (lambda xs: [(x * P['w'], y * P['h']) for x, y in xs])
def corners(P, wide, tall):   # kvadraten: rekvisitan trycks ut i hörnen så att loggan syns
    return FG(P)([((x * .42 if x < .5 else 1 - (1 - x) * .42), y + (.985 - y) * .35 if y > .8 else y) for x, y in wide] if P['sq'] else wide)

# ----- teman -----
def T_jul(P):
    im = snow(P, grade(P, '#b9c6ee', .74, .8, 1.05)); im = np.where(P['car'][..., None] > .5, im * 1.06, im); im = compose(P, im, gradsky(P, ['#0b1436', '#26356e', '#a8688a', '#f0a679'], .8)); im = lamps(P, im, 1); u = P['u']; r = P['rnd']
    im = bulbs(P, im, ['#ff3b30', '#ffcf4a', '#38d06a', '#4aa8ff'], n=22 if P['w'] >= P['h'] else 13); c = Ctx(P['w'], P['h']); cols = [('#c0222e', '#ffd76a'), ('#1f7a3f', '#f4f1e6'), ('#e9e4d4', '#c0222e'), ('#244f9e', '#ffd76a')]
    for i, ((x, y), s) in enumerate(zip(corners(P, [(.045, .885), (.115, .945), (.955, .90), (.885, .95)], [(.07, .775), (.94, .755), (.175, .80), (.0, .80)]), (150, 105, 150, 100))): gift(c.c, x, y, s * u, *cols[i], r)
    return flakes(P, vign(P, over(im, c, 1.6 * u), .45, '#050a1c'), 620)
def T_nyar(P):
    im = compose(P, snow(P, grade(P, '#8f9ce0', .50, .8, 1.1), .9, '#7d8fd0', .45), gradsky(P, ['#03051a', '#0c1244', '#2b2170', '#5a3a86'], 1.3)); im = lamps(P, im, 1.15); c = Ctx(P['w'], P['h']); w, h = P['w'], P['h']; r = P['rnd']
    F = [(.13, .15, .15, '#ffcf5a', '#fff1c0'), (.86, .13, .13, '#ff5fa2', '#ffd0e4'), (.80, .30, .07, '#6fe3ff', None), (.23, .33, .07, '#8dff9a', None), (.50, .035, .10, '#a58bff', '#ffffff'), (.97, .32, .08, '#ffcf5a', None), (.025, .36, .07, '#ff7a4a', None)] if w >= h else [(.20, .07, .19, '#ffcf5a', '#fff1c0'), (.80, .06, .17, '#ff5fa2', '#ffd0e4'), (.10, .30, .11, '#6fe3ff', None), (.92, .27, .12, '#8dff9a', None), (.52, .03, .12, '#a58bff', None), (.5, .31, .08, '#ff7a4a', None)]
    for x, y, R, a, b in F: firework(c.c, x * w, y * h, R * w, a, r, b)
    im2 = add(im, c, (0, 5 * P['u'], 40 * P['u']), (1, .8, .55)); l = P['logo'][..., None]; im = im2 * (1 - l) + im * l
    return flakes(P, vign(P, im, .5, '#02030f'), 160, 4, .7)
def T_sport(P):
    im = compose(P, snow(P, grade(P, '#f2f8ff', 1.02, .95, 1.05), 1, '#f4faff', .95), gradsky(P, ['#2f86d6', '#74b9ee', '#cfeaff'], 0, .6)); u = P['u']; c = Ctx(P['w'], P['h']); r = P['rnd']
    # snöyra bakom hjulen + flaggband
    for _ in range(170): x, y = (r.normal(.17, .06), r.normal(.68, .06)) if r.rand() < .5 else (r.normal(.80, .06), r.normal(.62, .05)); radial(c.c, x * P['w'], y * P['h'], r.uniform(14, 70) * u, [1, 1, 1], .16)
    im = over(im, c, 3 * u); return flakes(P, vign(P, bunting(P, im, ['#1d6fc4', '#ffffff', '#ffd400']), .28, '#0a2a4a'), 420, 14)
def bunting(P, im, cols, n=26, sag=.045):
    w, h, u = P['w'], P['h'], P['u']; c = Ctx(w, h); k = c.c; segs = 3 if w >= h else 2; i0 = 0; k.set_line_width(3 * u)
    for s in range(segs):
        xa, xb = s / segs * w, (s + 1) / segs * w; f = lambda t: (xa + (xb - xa) * t, 4 * t * (1 - t) * sag * h + 5 * u); k.set_source_rgb(.95, .95, .95); k.move_to(*f(0)); [k.line_to(*f(t / 30)) for t in range(31)]; k.stroke(); m = n // segs + 1
        for i in range(m): x0, y0 = f((i + .12) / m); x1, y1 = f((i + .88) / m); q = rgb(cols[i0 % len(cols)]); i0 += 1; g = cairo.LinearGradient(x0, 0, x1, 0); g.add_color_stop_rgb(0, *q); g.add_color_stop_rgb(1, *[v * .72 for v in q]); k.set_source(g); k.move_to(x0, y0); k.line_to(x1, y1); k.line_to((x0 + x1) / 2, (y0 + y1) / 2 + (x1 - x0) * 1.15); k.fill()
    return over(im, c, .6)
def T_pask(P):
    im = compose(P, grade(P, '#fffbe6', 1.10, 1.18, 1.02), gradsky(P, ['#7cc3f2', '#c4e6fb', '#fff3cf'], 0, .8)); u = P['u']; r = P['rnd']; c = Ctx(P['w'], P['h']); E = [('#ffd83a', '#7a45b8'), ('#8e5ad0', '#fff3a8'), ('#58c26a', '#ffffff'), ('#ff8fb8', '#fff6da'), ('#4fb4ea', '#ffe14a'), ('#ff9a3a', '#ffffff')]
    pts = corners(P, [(.045, .84), (.105, .90), (.165, .945), (.955, .86), (.895, .92), (.835, .955)], [(.075, .74), (.18, .775), (.93, .715), (.83, .765), (.02, .79), (.985, .775)])
    for (x, y), s in zip(pts, (1, 1, 1, 1, 1, 1)): leafs(c.c, x, y + 62 * u, 92 * u, r, 16)
    for i, ((x, y), s) in enumerate(zip(pts, (78, 62, 50, 80, 60, 48))): egg(c.c, x, y, s * u, *E[i], r.uniform(-.35, .35), r)
    return vign(P, over(im, c, 1.5 * u), .22, '#3a2458')
def confetti(P, im, cols, n=260):
    r = P['rnd']; w, h, u = P['w'], P['h'], P['u']
    for sig, num, lo, hi in ((.6, n, 4, 9), (2.6 * u, n // 7, 11, 20), (8 * u, 12, 28, 44)):
        c = Ctx(w, h)
        for _ in range(num): q = rgb(cols[r.randint(len(cols))]); s = r.uniform(lo, hi) * u; c.c.save(); c.c.translate(r.rand() * w, r.rand() ** 1.3 * h); c.c.rotate(r.rand() * 6); c.c.scale(1, r.uniform(.3, 1)); c.c.set_source_rgba(*q, .95); c.c.rectangle(-s, -s * .55, 2 * s, 1.1 * s); c.c.fill(); c.c.restore()
        im = over(im, c, sig)
    return im
def T_vapp(P):
    im = compose(P, grade(P, '#fff2fa', 1.12, 1.22, 1.03), gradsky(P, ['#ff9ad0', '#ffc7dd', '#ffe9c4'], 0, .5)); u = P['u']; r = P['rnd']; w, h = P['w'], P['h']; A = ['#ff3d9a', '#ffd400', '#28b7f0', '#5fd45a', '#ff7a1f', '#9b59e8']
    far, near = Ctx(w, h), Ctx(w, h); back = corners(P, [(.06, .10), (.115, .17), (.165, .07), (.80, .10), (.86, .20), (.91, .08), (.96, .19), (.215, .19)], [(.07, .08), (.17, .05), (.90, .07), (.80, .04), (.30, .06), (.62, .05), (.95, .33), (.05, .33)])
    for i, (x, y) in enumerate(back): balloon(far.c, x, y, (44 + 12 * (i % 3)) * u, A[i % 6], r)
    for i, ((x, y), s) in enumerate(zip(corners(P, [(.03, .60), (.975, .55), (.095, .74)], [(.02, .60), (.99, .72), (.10, .72)]), (105, 112, 74))): balloon(near.c, x, y, s * u, A[(i * 2 + 1) % 6], r, 4)
    im2 = over(im, far, .8); l = P['logo'][..., None]; im = im2 * (1 - l) + im * l; return vign(P, confetti(P, over(im, near, 2.4 * u), A), .22, '#5a1846')
def T_midsommar(P):
    im = compose(P, grade(P, '#ffe2b0', 1.05, 1.12, 1.06), gradsky(P, ['#5b78b8', '#d99a86', '#ffc46a', '#ffe9a8'], 0, .7)); u = P['u']; r = P['rnd']; w, h = P['w'], P['h']; g = Ctx(w, h); sx, sy = (.885, .20) if w >= h else (.90, .24)
    radial(g.c, sx * w, sy * h, .62 * w, [1, .72, .30], .55); radial(g.c, sx * w, sy * h, .10 * w, [1, .95, .7], .8); im = add(im, g, (6 * u,), (.75,)); l = P['logo'][..., None]; im = im * (1 - l) + P['im'] * l
    c = Ctx(w, h); F = [('#ffffff', 13, '#ffc400'), ('#5a78e8', 8, '#ffe14a'), ('#ff6fa8', 6, '#ffe14a'), ('#ffd83a', 9, '#a05a10'), ('#ffffff', 13, '#ffc400')]
    for x, y in corners(P, [(.035, .90), (.10, .955), (.17, .985), (.965, .89), (.90, .95), (.835, .985)], [(.06, .765), (.16, .79), (.95, .745), (.86, .785), (.0, .79), (.99, .79)]): leafs(c.c, x, y, 120 * u, r, 18)
    for x, y in corners(P, [(.025, .84), (.075, .90), (.045, .955), (.125, .945), (.165, .98), (.975, .83), (.925, .895), (.96, .95), (.875, .95), (.83, .985)], [(.05, .725), (.13, .76), (.03, .785), (.20, .785), (.95, .70), (.87, .745), (.97, .765), (.80, .78), (.10, .79), (.91, .785)]): k = F[r.randint(5)]; flower(c.c, x, y, r.uniform(48, 74) * u, *k, r)
    return vign(P, over(im, c, 1.7 * u), .32, '#3a1c06')
def T_sommar(P):
    im = compose(P, grade(P, '#ffedcf', 1.13, 1.22, 1.05), gradsky(P, ['#1f8fd8', '#6cc4f0', '#ffe7ae'], 0, .9)); u = P['u']; w, h = P['w'], P['h']; g = Ctx(w, h); sx, sy = (.09, .07) if w >= h else (.13, .05)
    radial(g.c, sx * w, sy * h, .55 * w, [1, .85, .5], .55); radial(g.c, sx * w, sy * h, .075 * w, [1, 1, .9], 1, .03 * w)
    for t, R, q in ((.35, 34, [1, .7, .3]), (.52, 60, [.6, 1, .6]), (.72, 26, [1, .5, .3]), (.86, 84, [1, .8, .4])): x, y = (sx + (1 - 2 * sx) * t) * w, (sy + (.95 - sy) * t) * h; g.c.set_source_rgba(*q, .10); g.c.arc(x, y, R * u, 0, 7); g.c.fill()
    im = add(im, g, (2 * u, 30 * u), (.8, .3)); l = P['logo'][..., None]; im = im * (1 - l) + P['im'] * l; c = Ctx(w, h); r = P['rnd']
    def cone(x, y, s, rot, cols): # strutglass
        k = c.c; k.save(); k.translate(x, y); k.rotate(rot); g2 = cairo.LinearGradient(-s * .5, 0, s * .5, 0); g2.add_color_stop_rgb(0, .93, .66, .32); g2.add_color_stop_rgb(1, .62, .36, .12); k.move_to(-s * .5, 0); k.line_to(s * .5, 0); k.line_to(0, s * 1.7); k.close_path(); k.set_source(g2); k.fill_preserve(); k.clip(); k.set_source_rgba(.45, .24, .07, .55); k.set_line_width(s * .035)
        for i in range(-8, 14): k.move_to(-s + i * s * .2, 0); k.line_to(-s + i * s * .2 + s, s * 1.7); k.stroke(); k.move_to(s - i * s * .2, 0); k.line_to(s - i * s * .2 - s, s * 1.7); k.stroke()
        k.restore(); k.save(); k.translate(x, y); k.rotate(rot)
        for (bx, by), q in zip(((-.28, -.18), (.28, -.18), (0, -.62)), cols): q = rgb(q); g3 = cairo.RadialGradient((bx - .12) * s, (by - .16) * s, 0, bx * s, by * s, s * .44); g3.add_color_stop_rgb(0, *[min(1, v + .3) for v in q]); g3.add_color_stop_rgb(.6, *q); g3.add_color_stop_rgb(1, *[v * .66 for v in q]); k.arc(bx * s, by * s, s * .42, 0, 7); k.set_source(g3); k.fill()
        k.restore()
    P1 = corners(P, [(.065, .80), (.945, .79)], [(.08, .70), (.93, .675)]); cone(*P1[0], 125 * u, -.22, ['#ff8fb0', '#fff2d2', '#6b3a1c']); cone(*P1[1], 128 * u, .24, ['#8fdc8a', '#ffd257', '#ff6a5a']); return vign(P, over(im, c, 1.8 * u), .2, '#5a2408')
def T_forneld(P):
    im = compose(P, grade(P, '#ff9a6a', .62, .95, 1.12), gradsky(P, ['#0a1638', '#28356a', '#8c4a5e', '#ff8a3c'], .9)); im = lamps(P, im, .9); w, h = P['w'], P['h']
    im = fire(P, im, [(.05, .74, 60), (.955, .72, 56)] if P['sq'] else [(.055, .70, 118), (.945, .68, 112)], 1.05); l = P['logo'][..., None]; im = im * (1 - l) + P['im'] * l; return vign(P, im, .55, '#050a18')
def T_halloween(P):
    im = compose(P, grade(P, '#a98fd8', .52, .55, 1.15), gradsky(P, ['#0d0618', '#2a1348', '#5a2a78', '#d0662a'], .5)); w, h, u = P['w'], P['h'], P['u']; r = P['rnd']; m = Ctx(w, h); mx, my, mr = (.955, .085, 78) if P['sq'] else (.765, .075, 60); radial(m.c, mx * w, my * h, mr * 3.2 * u, [1, .75, .45], .5); mo = Ctx(w, h); g = cairo.RadialGradient(mx * w - 25 * u, my * h - 20 * u, 0, mx * w, my * h, mr * u); g.add_color_stop_rgb(0, 1, .95, .80); g.add_color_stop_rgb(1, .93, .72, .45); mo.c.set_source(g); mo.c.arc(mx * w, my * h, mr * u, 0, 7); mo.c.fill()
    for a, b, q in ((-.3, -.2, .2), (.25, .1, .26), (-.1, .42, .14), (.4, -.35, .12)): mo.c.set_source_rgba(.55, .38, .25, .22); mo.c.arc((mx * w) + a * mr * u, my * h + b * mr * u, q * mr * u, 0, 7); mo.c.fill()
    s = P['sky'][..., None]; im = im * (1 - s) + over(add(im, m), mo, .8) * s; im = fog(P, im, '#8f78b8', .62, .36, .72); im = lamps(P, im, 1.1, '#ffd79a'); b = Ctx(w, h); b.c.set_source_rgba(.03, .01, .05, 1)
    for x, y, q, a in ((.20, .10, 62, .15), (.255, .22, 34, -.2), (.80, .09, 70, -.15), (.90, .20, 46, .25), (.75, .20, 28, 0), (.05, .30, 38, .3)) if w >= h else ((.12, .07, 60, .2), (.35, .05, 40, -.1), (.93, .28, 46, .2), (.60, .08, 34, .1), (.06, .33, 34, -.2)): bat(b.c, x * w, y * h, q * u * 1.25, a)
    im = over(im, b, .7); l = P['logo'][..., None]; im = im * (1 - l) + P['im'] * l; c, lit = Ctx(w, h), Ctx(w, h)
    for (x, y), q in zip(corners(P, [(.075, .86), (.175, .945), (.93, .85), (.845, .945)], [(.09, .735), (.90, .70), (.22, .775), (.99, .77)]), (118, 72, 122, 70)): pumpkin(P, lit.c, c.c, x, y, q * u)
    im = add(over(im, c, 1.4 * u), lit, (0, 12 * u, 46 * u), (.25, .75, 1.3)); return vign(P, im, .6, '#07030d')
def T_sjalvst(P):
    im = compose(P, snow(P, grade(P, '#a9c0f2', .60, .7, 1.08), .92, '#a9c2ee', .6), gradsky(P, ['#050d28', '#123070', '#4a78bc', '#b8d2f0'], 1.1)); im = lamps(P, im, 1); w, h, u = P['w'], P['h'], P['u']; im = bunting(P, im, ['#ffffff', '#1a4fa6']); c, lit = Ctx(w, h), Ctx(w, h)
    for (x, y), q in zip(corners(P, [(.045, .95), (.095, .985), (.905, .985), (.955, .95)], [(.06, .775), (.15, .79), (.85, .785), (.94, .765)]), (92, 72, 72, 92)): candle(c.c, lit.c, x, y, q * u, '#ffffff')
    return flakes(P, vign(P, add(over(im, c, 1.4 * u), lit, (0, 10 * u), (.6, .8)), .5, '#030916'), 330, 7, .85)
BASE = dict(jul=1, nyar=3, sport=2, pask=1, vapp=3, midsommar=4, sommar=2, forneld=5, halloween=5, sjalvst=4)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); J = lambda q: [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_PROGRESSIVE, 1]
    for ev in sys.argv[1:] or BASE:
        for sq, sz, sfx in ((False, (1600, 900), 'w'), (True, (1000, 1000), 'p')):
            im = globals()['T_' + ev](load(BASE[ev], sq)); im = np.clip(im * 255, 0, 255).astype(np.uint8); cv2.imwrite(OUT + f'{ev}-{sfx}.jpg', cv2.resize(im, sz, interpolation=cv2.INTER_AREA), J(81))
            if not sq: cv2.imwrite(OUT + ev + '-t.jpg', cv2.resize(im, (480, 270), interpolation=cv2.INTER_AREA), J(78))   # liten bild i eventkalendern
        print(ev, *[os.path.getsize(OUT + ev + x) // 1024 for x in ('-w.jpg', '-p.jpg', '-t.jpg')], 'kB', flush=True)
