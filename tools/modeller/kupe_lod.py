# Kupén (kupen.glb) i en lättare version: Tripo-filen har 5 miljoner trianglar och ritades i varje bildruta i förarvyn,
# vilket fick webbläsaren att krascha när loppet startade. Samma metod som bilarnas högdetaljversion (tripo_bil.py):
# förenkling (qem) till TARGET trianglar och ny färgbild (ATLAS px) bakad från originalet. Koordinaterna behålls i filens
# enheter, så manifestets fit (öga, ratt, framruta) gäller oförändrat.
#   python3 -B tools/modeller/kupe_lod.py <kupen.glb> <ut.glb> <meter per filenhet (fit.scale)>
import os, sys, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_bil as TB, meshopt as INR


def main(src, out, scale):
    P, UV, _, I, imgs = INR.decode(src); tex = cv2.cvtColor(imgs[0], cv2.COLOR_BGR2RGB)   # bild 0 = färgbilden (baseColorTexture)
    Q = P.astype(np.float64) * scale; I = I.astype(np.int64)                                # meter, samma origo som filen
    print('original:', len(Q), 'hörn,', len(I), 'trianglar')
    hi = (Q, I, UV, tex)
    Pw, T = TB.weld(Q, I); Pw, T = TB.qem(Pw, T, TB.TARGET, 'kupe'); print('förenklad:', len(Pw), 'hörn,', len(T), 'trianglar')
    Fn, Fa = TB.face_normals(Pw, T)
    chs, uv2, lab = TB.charts(Pw, T, Fn)
    px = TB.pack(chs, uv2, np.ones(len(T)), TB.ATLAS)
    img, pos, valid, nmap = TB.bake(Pw, T, px, hi, TB.ATLAS)
    img = TB.fill_empty(img, valid)
    ok, jpg = cv2.imencode('.jpg', cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, int(os.environ.get('JPGQ', 88))])
    nc = TB.smooth_normals(Pw, T, Fn, Fa, 45)
    chart_of = np.zeros(len(T), np.int64)
    for i, c in enumerate(chs): chart_of[c] = i
    key = np.concatenate([T.reshape(-1, 1), np.repeat(chart_of, 3)[:, None], np.round(nc.reshape(-1, 3) * 64).astype(np.int64)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    VP = Pw[T.reshape(-1)][first] / scale; VN = nc.reshape(-1, 3)[first]; VUV = (px.reshape(-1, 2)[first] + 0.5) / TB.ATLAS
    TB.write_glb(out, (VP, VN, VUV, inv.reshape(-1, 3)), [], bytes(jpg), {'title': 'Kupén (förenklad från kupen.glb)'})
    print(f'klart: {out} {os.path.getsize(out) / 1e6:.2f} MB, {len(T)} trianglar, {len(VP)} hörn, bild {len(jpg) / 1e6:.2f} MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], float(sys.argv[3]))
