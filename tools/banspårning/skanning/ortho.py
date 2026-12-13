import sys, io, numpy as np, json
sys.path.insert(0, '/tmp/glb'); from proc import read_glb, acc_read, world_mats
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
j, b = read_glb(sys.argv[1]); W = world_mats(j); R = float(sys.argv[2])  # pixlar per enhet
lo = np.array([-1.03, -1.36]); hi = np.array([1.03, 0.84]); nx, nz = int((hi[0] - lo[0]) * R), int((hi[1] - lo[1]) * R)
col = np.zeros((nz, nx, 3), np.float64); cnt = np.zeros((nz, nx)); ymin = np.full((nz, nx), 9.0); ymax = np.full((nz, nx), -9.0)
tex = {}
def texof(mi):
    ti = j['materials'][mi]['pbrMetallicRoughness']['baseColorTexture']['index']; si = j['textures'][ti]['source']
    if si not in tex:
        bv = j['bufferViews'][j['images'][si]['bufferView']]; o = bv.get('byteOffset', 0); im = Image.open(io.BytesIO(b[o:o + bv['byteLength']])); print('textur', si, im.size, flush=True)
        im.draft('RGB', (im.size[0] // 4, im.size[1] // 4)); tex[si] = np.asarray(im.convert('RGB'))
    return tex[si]
for ni, n in enumerate(j['nodes']):
    if 'mesh' not in n or ni not in W: continue
    for pr in j['meshes'][n['mesh']]['primitives']:
        pos = acc_read(j, b, pr['attributes']['POSITION']); P = (np.c_[pos, np.ones(len(pos))] @ W[ni].T)[:, :3]
        uv = acc_read(j, b, pr['attributes']['TEXCOORD_0']); T = texof(pr.get('material', 0)); h, w = T.shape[:2]
        tx = np.clip((uv[:, 0] % 1) * w, 0, w - 1).astype(int); ty = np.clip((uv[:, 1] % 1) * h, 0, h - 1).astype(int); C = T[ty, tx]
        # även triangelmittpunkter för tätare täckning
        if 'indices' in pr:
            F = acc_read(j, b, pr['indices']).reshape(-1, 3).astype(np.int64); Pm = P[F].mean(1); Um = uv[F].mean(1)
            tx = np.clip((Um[:, 0] % 1) * w, 0, w - 1).astype(int); ty = np.clip((Um[:, 1] % 1) * h, 0, h - 1).astype(int); P = np.vstack([P, Pm]); C = np.vstack([C, T[ty, tx]])
        ix = ((P[:, 0] - lo[0]) * R).astype(int); iz = ((P[:, 2] - lo[1]) * R).astype(int); ok = (ix >= 0) & (ix < nx) & (iz >= 0) & (iz < nz)
        ix, iz, y, C = ix[ok], iz[ok], P[ok, 1], C[ok]
        np.add.at(cnt, (iz, ix), 1); [np.add.at(col[:, :, k], (iz, ix), C[:, k]) for k in range(3)]
        np.minimum.at(ymin, (iz, ix), y); np.maximum.at(ymax, (iz, ix), y)
img = (col / np.maximum(cnt, 1)[:, :, None]).astype(np.uint8); Image.fromarray(img).save('/tmp/kv/ortho.png')
np.savez_compressed('/tmp/kv/hgt.npz', ymin=ymin, ymax=ymax, cnt=cnt, lo=lo, R=R)
v = ymax.copy(); v[cnt == 0] = np.nan; a, c = np.nanpercentile(v, 1), np.nanpercentile(v, 99); g = np.nan_to_num((v - a) / (c - a), nan=0); Image.fromarray((np.clip(g, 0, 1) * 255).astype(np.uint8)).save('/tmp/kv/hgt.png')
print('klart', img.shape, 'höjd p1/p99', a, c)
