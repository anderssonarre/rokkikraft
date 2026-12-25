# Laddningsskärmens basbilder ur Arvids fem originalbilder (2576 × 1449): bilmärken målas bort, sparas som 16:9 och kvadrat (stående telefon).
#   python3 -B tools/event/basbilder.py <mapp med 1.jpg … 5.jpg>   → assets/loading/poster-wide{1..5}.jpg, poster-sq{1..5}.jpg och suddiga bakgrunder
import cv2, numpy as np, os, sys
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/loading/'); SQ = (.2255, .5625)   # kvadratens vänsterkant och bredd (andel av bredden)
BADGE = {1: [(583, 789, 17, 11), (1715, 839, 12, 9), (1191, 685, 11, 11)], 2: [(462, 777, 16, 8), (1972, 609, 11, 9), (1758, 648, 11, 11)], 3: [(833, 667, 12, 10), (2111, 772, 14, 9)], 4: [(2143, 961, 13, 8)], 5: []}
def clean(i, im):
    m = np.zeros(im.shape[:2], np.uint8)
    for x, y, a, b in BADGE[i]: cv2.ellipse(m, (x, y), (a, b), 0, 0, 360, 255, -1)
    im = cv2.inpaint(im, m, 4, cv2.INPAINT_TELEA) if m.any() else im
    if i == 2:   # gula bilens emblem: blank gul platta med ljus uppifrån
        x, y, r = 1658, 756, 21; yy, xx = np.mgrid[y - 30:y + 30, x - 30:x + 30].astype(np.float32); d = np.hypot((xx - x) / 1.08, yy - y); a = np.clip(r - d, 0, 1.5)[..., None] / 1.5
        c = np.array([48, 190, 232], np.float32) * (1.10 - .22 * ((yy - y + r) / (2 * r)))[..., None] * (1 - .45 * np.clip((d - r + 4) / 4, 0, 1))[..., None]; q = im[y - 30:y + 30, x - 30:x + 30].astype(np.float32); im[y - 30:y + 30, x - 30:x + 30] = np.clip(q * (1 - a) + c * a, 0, 255).astype(np.uint8)
    return im
J = lambda q: [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_PROGRESSIVE, 1]
if __name__ == '__main__':
    for i in range(1, 6):
        im = clean(i, cv2.imread(os.path.join(sys.argv[1], f'{i}.jpg'))); h, w = im.shape[:2]; sq = im[:, int(SQ[0] * w):int(SQ[0] * w) + h]
        cv2.imwrite(OUT + f'poster-wide{i}.jpg', cv2.resize(im, (1920, 1080), interpolation=cv2.INTER_AREA), J(84)); cv2.imwrite(OUT + f'poster-sq{i}.jpg', cv2.resize(sq, (1080, 1080), interpolation=cv2.INTER_AREA), J(82))
        cv2.imwrite(OUT + f'poster-wide{i}-blur.jpg', cv2.GaussianBlur(cv2.resize(im, (320, 180), interpolation=cv2.INTER_AREA), (0, 0), 5), J(70))
