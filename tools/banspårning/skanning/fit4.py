import cv2, numpy as np, time, json, sys
def roadmask(img):
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV); b, g, r = [img[:, :, i].astype(int) for i in range(3)]
    return ((hsv[:, :, 1] < 75) & (hsv[:, :, 2] > 60) & ~((g > r + 5) & (g > b + 5))).astype(np.float32)
A = cv2.imread('/tmp/kou/src.png'); O = cv2.imread('/tmp/kv/ortho_f.png')
hsvA = cv2.cvtColor(A, cv2.COLOR_BGR2HSV); paint = cv2.dilate(((hsvA[:, :, 1] > 150) & (hsvA[:, :, 2] > 80)).astype(np.uint8), np.ones((7, 7), np.uint8))
rA = roadmask(A); vA = (1 - paint).astype(np.float32)
rO = roadmask(O); vO = (O.sum(2) > 20).astype(np.float32)
D = 3; mA = 0.311 * D  # meter per px i nedskalad flygbild
rA = cv2.resize(rA, None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA); vA = cv2.resize(vA, None, fx=1 / D, fy=1 / D, interpolation=cv2.INTER_AREA)
mus = np.arange(*map(float, sys.argv[1:4])); angs = np.arange(*map(float, sys.argv[4:7])); mirs = [int(x) for x in sys.argv[7].split(',')]
res = []; t0 = time.time()
for mu in mus:
    print("mu", mu, round(time.time() - t0), "s", flush=True)
    sO = (700 / mu) * mA  # skanningspx per nedskalad flygbildspx
    o = cv2.resize(rO, None, fx=1 / sO, fy=1 / sO, interpolation=cv2.INTER_AREA); ov = cv2.resize(vO, None, fx=1 / sO, fy=1 / sO, interpolation=cv2.INTER_AREA)
    for mir in mirs:
        o1 = o[:, ::-1] if mir else o; v1 = ov[:, ::-1] if mir else ov
        for ang in angs:
            h, w = o1.shape; M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, 1.0); c, s = abs(M[0, 0]), abs(M[0, 1]); nw, nh = int(h * s + w * c) + 2, int(h * c + w * s) + 2
            M[0, 2] += nw / 2 - w / 2; M[1, 2] += nh / 2 - h / 2
            tr = cv2.warpAffine(o1, M, (nw, nh)); tv = cv2.warpAffine(v1, M, (nw, nh))
            # flygbilden i en stor ram så att skanningen kan ligga var som helst
            H, Wd = rA.shape; PH, PW = nh + 2, nw + 2; big = np.zeros((H + 2 * PH, Wd + 2 * PW), np.float32); bv = np.zeros_like(big)
            big[PH:PH + H, PW:PW + Wd] = rA; bv[PH:PH + H, PW:PW + Wd] = vA
            m = tv * 1.0; t = tr * m
            # normerad korrelation över gemensamt giltigt område: sum(a*b)/sqrt(sum(a²)sum(b²)) med masker
            num = cv2.matchTemplate(big * bv, t, cv2.TM_CCORR); nA = cv2.matchTemplate(big * big * bv, m, cv2.TM_CCORR); nB = cv2.matchTemplate(bv, t * t, cv2.TM_CCORR); ov_ = cv2.matchTemplate(bv, m, cv2.TM_CCORR)
            # medelvärdeskorrigerad (Pearson) på överlappet
            sA = cv2.matchTemplate(big * bv, m, cv2.TM_CCORR); sB = cv2.matchTemplate(bv, t, cv2.TM_CCORR)
            n = np.maximum(ov_, 1); cov = num / n - (sA / n) * (sB / n); va = nA / n - (sA / n) ** 2; vb = nB / n - (sB / n) ** 2
            r = cov / np.sqrt(np.maximum(va * vb, 1e-9)); r[ov_ < 0.25 * m.sum()] = -1
            _, mx, _, loc = cv2.minMaxLoc(r); res.append((float(mx), mir, float(mu), float(ang), loc[0] - PW, loc[1] - PH, nw, nh))
res.sort(key=lambda x: -x[0]); json.dump(res[:30], open("/tmp/kv/fit4.json", "w")); print('tid', round(time.time() - t0), 's')
for x in res[:8]: print([round(v, 3) if isinstance(v, float) else v for v in x])
json.dump(res[:30], open('/tmp/kv/fit4.json', 'w'))
