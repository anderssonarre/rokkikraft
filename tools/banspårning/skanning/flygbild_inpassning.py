import cv2, numpy as np, sys
pairs = {'hyvinkaa': ('d274c417', '/tmp/hyv/src.png'), 'tammisaari': ('467c971a', '/tmp/tam/src.png'), 'akaa': ('3e7e1d5a', '/tmp/aka/src.png')}
for tid, (cid, sp) in pairs.items():
    C = cv2.imread(f'/mnt/user-data/uploads/{cid}-image.jpg'); A = cv2.imread(sp)
    hsvA = cv2.cvtColor(A, cv2.COLOR_BGR2HSV); mA = cv2.erode(((hsvA[:, :, 1] < 120)).astype(np.uint8) * 255, np.ones((7, 7), np.uint8))
    hsvC = cv2.cvtColor(C, cv2.COLOR_BGR2HSV); mC = np.zeros(C.shape[:2], np.uint8); mC[250:C.shape[0] - 330] = 255; mC[(hsvC[:, :, 1] > 120)] = 0
    sift = cv2.SIFT_create(10000); kc, dc = sift.detectAndCompute(cv2.cvtColor(C, cv2.COLOR_BGR2GRAY), mC); ka, da = sift.detectAndCompute(cv2.cvtColor(A, cv2.COLOR_BGR2GRAY), mA)
    m = cv2.BFMatcher().knnMatch(dc, da, k=2); good = [x for x, y in m if x.distance < 0.75 * y.distance]
    src = np.float32([kc[g.queryIdx].pt for g in good]); dst = np.float32([ka[g.trainIdx].pt for g in good])
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=4, maxIters=20000, confidence=0.999)
    n = int(inl.sum()) if inl is not None else 0; sc = np.hypot(M[0, 0], M[1, 0]) if M is not None else 0
    print(tid, 'matchningar', len(good), 'inliers', n, 'skala', round(sc, 4), 'vinkel', round(np.degrees(np.arctan2(M[1, 0], M[0, 0])), 2) if M is not None else None)
    if M is not None: np.save(f'/tmp/gr/reg_{tid}.npy', M); W = cv2.warpAffine(C, M, (A.shape[1], A.shape[0])); cv2.imwrite(f'/tmp/gr/reg_{tid}.png', cv2.resize(np.hstack([A, cv2.addWeighted(A, 0.5, W, 0.5, 0)]), None, fx=0.45, fy=0.45))
