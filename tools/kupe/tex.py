# Texturerna till Rokkikraft-kupén, ritade från grunden här (brus, vävmönster, text). Inga bilder från någon annan används.
# Varje funktion ger (färgbild RGB uint8, normalkarta RGB uint8 eller None). Alla mönster är sömlösa (går att upprepa).
# Texten på mätare och brytare ritas med typsnittet DejaVu Sans (fri licens) – bara generiska ord, inga märken.
import math
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

RNG = np.random.default_rng(1337)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONTB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def noise(n, scale, seed=None):
    """Sömlöst brus: vitt brus filtrerat i frekvensplanet (periodiskt av sig självt). scale = ungefärlig kornstorlek i pixlar."""
    r = np.random.default_rng(seed) if seed is not None else RNG
    w = r.standard_normal((n, n))
    f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None, :] ** 2
    g = np.exp(-f * (math.pi * scale) ** 2)
    out = np.real(np.fft.ifft2(np.fft.fft2(w) * g))
    out -= out.mean(); out /= out.std() + 1e-9
    return out


def normal_from_height(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * k
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * k
    n = np.dstack([-gx, gy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return np.clip((n * 0.5 + 0.5) * 255 + 0.5, 0, 255).astype(np.uint8)


def to_rgb(gray, tint):
    g = np.clip(gray, 0, 1)[..., None]
    return np.clip(g * np.array(tint)[None, None, :] * 255 + 0.5, 0, 255).astype(np.uint8)


def fabric(n=256):
    """Stolens vävda mittparti: tät korgvävnad med lite fibrer."""
    y, x = np.mgrid[0:n, 0:n] / n
    k = 32
    wx = np.sin(2 * math.pi * k * x) ** 2; wy = np.sin(2 * math.pi * k * y) ** 2
    chk = (np.floor(k * x * 2) + np.floor(k * y * 2)) % 2
    h = np.where(chk > 0, wx, wy) * 0.7 + 0.3 * noise(n, 1.2, 3)
    c = 0.84 + 0.10 * (np.where(chk > 0, wx, wy) - 0.5) + 0.025 * noise(n, 6, 4)
    return to_rgb(c, (1, 1, 1)), normal_from_height(h, 2.2)


def headliner(n=256):
    """Innertakets klädsel: ljus filt med små perforeringshål i rutnät och mjuk flammighet."""
    y, x = np.mgrid[0:n, 0:n]
    p = 16; dx = (x % p) - p / 2 + 0.5; dy = (y % p) - p / 2 + 0.5
    hole = np.exp(-(dx * dx + dy * dy) / 2.2)
    h = -hole + 0.25 * noise(n, 1.5, 7)
    c = 0.94 + 0.015 * noise(n, 24, 8) + 0.015 * noise(n, 2, 9) - 0.22 * hole
    return to_rgb(c, (1, 1, 1)), normal_from_height(h, 1.6)


def grain(n=256):
    """Instrumentbrädans och dörrarnas plast: fin läderliknande narvning."""
    a = noise(n, 3.5, 11); b = noise(n, 1.2, 12)
    cells = np.abs(a) ** 0.6 * np.sign(a)
    h = cells * 0.8 + 0.2 * b
    c = 0.90 + 0.035 * cells + 0.015 * noise(n, 30, 13)
    return to_rgb(c, (1, 1, 1)), normal_from_height(h, 1.0)


def suede(n=256):
    """Rattkransens mocka: korta fibrer åt olika håll."""
    a = noise(n, 0.8, 21); b = noise(n, 8, 22)
    c = 0.82 + 0.10 * a + 0.06 * b
    return to_rgb(c, (1, 1, 1)), normal_from_height(0.6 * a + 0.4 * b, 1.0)


def rubber_mat(n=256):
    """Gummimattan på golvet: räfflor på tvären och lite smuts."""
    y, x = np.mgrid[0:n, 0:n] / n
    rib = np.clip(np.sin(2 * math.pi * 16 * y) * 3, -1, 1)
    h = rib + 0.15 * noise(n, 2, 31)
    dirt = np.clip(noise(n, 20, 32), 0, None)
    c = 0.84 + 0.10 * rib - 0.06 * dirt + 0.02 * noise(n, 1.5, 33)
    return to_rgb(c, (1, 1, 1)), normal_from_height(h, 2.0)


def brushed(n=256):
    """Borstad aluminium: långa streck i en riktning."""
    s = noise(n, 1, 41)
    s = cv2.blur(np.tile(s, (1, 3)), (61, 1))[:, n:2 * n]
    c = 0.82 + 0.10 * s / (s.std() + 1e-9) * 0.5 + 0.03 * noise(n, 40, 42)
    return to_rgb(c, (1, 1, 1)), None


def tread(n=256):
    """Pedalernas och fotstödets halkskydd: upphöjda ruter."""
    y, x = np.mgrid[0:n, 0:n] / n
    k = 8
    d = np.abs(((x * k + y * k) % 1) - 0.5) + np.abs(((x * k - y * k) % 1) - 0.5)
    h = np.clip((0.5 - d) * 6, 0, 1)
    c = 0.62 + 0.30 * h + 0.04 * noise(n, 3, 43)
    return to_rgb(c, (1, 1, 1)), normal_from_height(h * 3, 1.0)


def foam(n=128):
    """Burens skumgummiskydd: matt, finporigt."""
    a = noise(n, 0.7, 51)
    return to_rgb(0.85 + 0.12 * a, (1, 1, 1)), normal_from_height(a, 1.2)


def paint(n=256):
    """Lackerad plåt inifrån (golv, stolpar): svag apelsinhud och lite damm. Tonas av bilens lackfärg i spelet."""
    a = noise(n, 4, 61); d = np.clip(noise(n, 30, 62), 0, None)
    c = 0.95 + 0.02 * a - 0.03 * d
    return to_rgb(c, (1, 1, 1)), normal_from_height(a, 0.25)


def webbing(n=256):
    """Bältesband: tät diagonalväv på längden, stygn nära kanten. u = tvärs över bandet, v = längs bandet."""
    y, x = np.mgrid[0:n, 0:n] / n
    tw = np.sin(2 * math.pi * (48 * y + 24 * x)) * 0.5 + 0.5
    edge = (np.abs(x - 0.5) > 0.42).astype(float)
    stitch = ((np.abs(x - 0.5) > 0.36) & (np.abs(x - 0.5) < 0.39) & ((y * 40) % 1 < 0.6)).astype(float)
    c = 0.86 + 0.10 * tw - 0.25 * edge + 0.25 * stitch
    return to_rgb(c, (1, 1, 1)), normal_from_height(tw * 0.6 - edge + stitch, 1.4)


# ---------------------------------------------------------------- mätartavlor och brytarpanel (text)
def _font(sz, bold=False):
    return ImageFont.truetype(FONTB if bold else FONT, sz)


def _dial(sz, ticks, labels, red=None, title='', sub='', thick=1.0):
    """En mätartavla: svart med vita streck. ticks = [(u, längd, bredd)], labels = [(u, text)], red = (u0, u1).
    u = 0 är visarens läge vid noll (nere till vänster), u = 1 fullt utslag (nere till höger), medurs."""
    S = sz * 2; im = Image.new('RGB', (S, S), (10, 10, 12)); d = ImageDraw.Draw(im); c = S / 2; R = S * 0.47
    ang = lambda u: math.radians(-135 + 270 * u)
    pt = lambda u, r: (c + r * math.sin(ang(u)), c - r * math.cos(ang(u)))
    # svag ljusring längs kanten (som bakgrundsbelysning)
    for i in range(40):
        r = R * (1.02 - i * 0.004); col = int(10 + 22 * (1 - i / 40) ** 3)
        d.ellipse([c - r, c - r, c + r, c + r], outline=(col, col, col + 2), width=2)
    if red:
        for k in range(60):
            u0 = red[0] + (red[1] - red[0]) * k / 60; u1 = red[0] + (red[1] - red[0]) * (k + 1) / 60
            d.polygon([pt(u0, R * 0.80), pt(u1, R * 0.80), pt(u1, R * 0.93), pt(u0, R * 0.93)], fill=(200, 30, 24))
    for u, L, w in ticks:
        d.line([pt(u, R * (0.93 - L)), pt(u, R * 0.93)], fill=(238, 238, 232), width=max(1, int(w * thick * S / 256)))
    f = _font(int(S * 0.105), True)
    for u, t in labels:
        x, y = pt(u, R * 0.62); b = d.textbbox((0, 0), t, font=f); d.text((x - (b[2] - b[0]) / 2, y - (b[3] - b[1]) / 2 - b[1]), t, font=f, fill=(240, 240, 235))
    if title:
        f2 = _font(int(S * 0.075)); b = d.textbbox((0, 0), title, font=f2); d.text((c - (b[2] - b[0]) / 2, c + R * 0.30), title, font=f2, fill=(200, 200, 195))
    if sub:
        f3 = _font(int(S * 0.06)); b = d.textbbox((0, 0), sub, font=f3); d.text((c - (b[2] - b[0]) / 2, c + R * 0.46), sub, font=f3, fill=(150, 150, 146))
    d.ellipse([c - S * 0.035, c - S * 0.035, c + S * 0.035, c + S * 0.035], fill=(40, 40, 44))
    a = np.asarray(im); return cv2.resize(a, (sz, sz), interpolation=cv2.INTER_AREA)


def gauges(sz=256):
    """Fyra mätartavlor i en rad (atlas 4·sz × sz): hastighet 0–200, varvräknare, temperatur, oljetryck."""
    sp = _dial(sz, [(i / 40, 0.10 if i % 2 == 0 else 0.05, 3 if i % 2 == 0 else 2) for i in range(41)], [(i / 10, str(i * 20)) for i in range(0, 11)], title='km/h')
    rp = _dial(sz, [(i / 16, 0.12 if i % 2 == 0 else 0.06, 4 if i % 2 == 0 else 2) for i in range(17)], [(i / 8, str(i)) for i in range(9)], red=(0.84, 1.0), title='r/min', sub='x1000')
    tp = _dial(sz, [(i / 8, 0.14 if i % 4 == 0 else 0.07, 5 if i % 4 == 0 else 3) for i in range(9)], [(0, 'C'), (1, 'H')], red=(0.86, 1.0), title='TEMP', thick=1.4)
    ol = _dial(sz, [(i / 10, 0.14 if i % 5 == 0 else 0.07, 5 if i % 5 == 0 else 3) for i in range(11)], [(0, '0'), (0.5, '5'), (1, '10')], title='OIL', sub='bar', thick=1.4)
    return np.hstack([sp, rp, tp, ol]), None


def switch_panel(w=512, h=128):
    """Brytarpanelen på mittkonsolen: borstad aluminium med sex brytare och etiketter."""
    S = 2; im = Image.new('RGB', (w * S, h * S)); a = brushed(256)[0]
    bg = cv2.resize(np.tile(a, (1, 2, 1)), (w * S, h * S), interpolation=cv2.INTER_LINEAR); im.paste(Image.fromarray(bg))
    d = ImageDraw.Draw(im); f = _font(int(h * S * 0.13), True)
    names = ['IGN', 'START', 'FUEL', 'FAN', 'LIGHTS', 'WIPER']
    for i, t in enumerate(names):
        cx = (i + 0.5) * w * S / len(names); cy = h * S * 0.40
        r = h * S * 0.17; d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(30, 30, 32), outline=(90, 90, 92), width=3)
        b = d.textbbox((0, 0), t, font=f); d.text((cx - (b[2] - b[0]) / 2, h * S * 0.70), t, font=f, fill=(20, 20, 22))
        if t in ('IGN', 'START'): d.rectangle([cx - r * 1.3, cy - r * 1.6, cx + r * 1.3, cy - r * 1.35], fill=(200, 40, 30) if t == 'START' else (40, 150, 60))
    for x in (8, w * S - 8):
        for y in (8, h * S - 8): d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(110, 110, 112))
    return cv2.resize(np.asarray(im), (w, h), interpolation=cv2.INTER_AREA), None


def killswitch(n=128):
    """Huvudströmbrytarens skylt: blå triangel med blixt på vitt (standardsymbolen), röd ring."""
    S = 2; im = Image.new('RGB', (n * S, n * S), (230, 230, 226)); d = ImageDraw.Draw(im); c = n * S / 2
    d.ellipse([4, 4, n * S - 4, n * S - 4], fill=(205, 30, 26)); d.ellipse([c - n * 0.62, c - n * 0.62, c + n * 0.62, c + n * 0.62], fill=(236, 236, 232))
    tr = [(c, c - n * 0.48), (c - n * 0.52, c + n * 0.40), (c + n * 0.52, c + n * 0.40)]; d.polygon(tr, fill=(30, 70, 170))
    d.polygon([(c + 4, c - n * 0.30), (c - n * 0.14, c + 6), (c + 2, c + 6), (c - 6, c + n * 0.30), (c + n * 0.16, c - 6), (c, c - 6)], fill=(250, 250, 250))
    return cv2.resize(np.asarray(im), (n, n), interpolation=cv2.INTER_AREA), None


def speaker(n=128):
    """Högtalargaller i dörren: små hål i rutnät."""
    y, x = np.mgrid[0:n, 0:n]; p = 6
    hole = (((x % p) - p / 2) ** 2 + ((y % p) - p / 2) ** 2) < 3.2
    c = np.where(hole, 0.25, 0.85) + 0.03 * noise(n, 2, 71)
    return to_rgb(c, (1, 1, 1)), normal_from_height(-hole.astype(float), 1.5)


def jpeg(a, q=88):
    ok, b = cv2.imencode('.jpg', cv2.cvtColor(a, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, q]); return bytes(b)
