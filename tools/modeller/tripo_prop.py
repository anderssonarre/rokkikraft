# Föremål från Tripo AI (förare, tält, träd, stad) i en lätt version, samma metod som bilarna (tripo_bil.py):
# förenkling (qem) till ett visst antal trianglar och en ny färgbild bakad från originalet. Resultatet sparas som .npz
# (hörn, normaler, UV, trianglar och färgbilden) så att varje föremål kan bearbetas vidare i ett eget steg (pose, delning,
# färger) och skrivas som GLB med write_glb.
#   python3 -B tools/modeller/tripo_prop.py <in.glb> <ut.npz> <trianglar> <bild px> [höjd m | längd m] [axel y|x]
import os, sys, json, struct, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_bil as TB, meshopt as INR


def lod(src, target, atlas, size=None, axis='y', tag='prop'):
    """Läser filen, skalar så att höjden (axis y) eller längden (axis x) blir size meter, ställer underkanten på 0 och
    centrerar x och z. Returnerar dict med VP, VN, VUV, idx (per hörn) och img (RGB)."""
    P, UV, _, I, imgs = INR.decode(src); tex = cv2.cvtColor(imgs[0], cv2.COLOR_BGR2RGB); del imgs
    Q = P.astype(np.float64); del P
    if size:
        k = 1 if axis == 'y' else 0; Q *= size / (Q[:, k].max() - Q[:, k].min())
    Q[:, 0] -= (Q[:, 0].max() + Q[:, 0].min()) / 2; Q[:, 2] -= (Q[:, 2].max() + Q[:, 2].min()) / 2; Q[:, 1] -= Q[:, 1].min()
    I = I.astype(np.int64); print('original:', len(Q), 'hörn,', len(I), 'trianglar', flush=True)
    hi = (Q, I, UV, tex)
    Pw, T = TB.weld(Q, I); Pw, T = TB.qem(Pw, T, target, tag); print('förenklad:', len(Pw), 'hörn,', len(T), 'trianglar', flush=True)
    Fn, Fa = TB.face_normals(Pw, T)
    chs, uv2, _ = TB.charts(Pw, T, Fn)
    px = TB.pack(chs, uv2, np.ones(len(T)), atlas)
    img, pos, valid, nmap = TB.bake(Pw, T, px, hi, atlas); del hi, Q, I, UV, tex
    img = TB.fill_empty(img, valid)
    nc = TB.smooth_normals(Pw, T, Fn, Fa, 45)
    chart_of = np.zeros(len(T), np.int64)
    for i, c in enumerate(chs): chart_of[c] = i
    key = np.concatenate([T.reshape(-1, 1), np.repeat(chart_of, 3)[:, None], np.round(nc.reshape(-1, 3) * 64).astype(np.int64)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    return {'VP': Pw[T.reshape(-1)][first], 'VN': nc.reshape(-1, 3)[first], 'VUV': (px.reshape(-1, 2)[first] + 0.5) / atlas,
            'idx': inv.reshape(-1, 3), 'img': img}


def write_glb(out, meshes, images, materials, extras=None):
    """meshes = [{'name', 'P', 'N', 'UV' (eller None), 'C' (hörnfärger eller None), 'idx', 'mat', 'pos' (valfri nodposition)}]
    images = [jpg/png-bytes], materials = [{'name', 'image' (index eller None), 'color' [r,g,b,a], 'rough', 'metal', 'alpha'}]."""
    bin_ = bytearray(); views, accs = [], []
    def view(b, target=None):
        while len(bin_) % 4: bin_.append(0)
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(b), **({'target': target} if target else {})}); bin_.extend(b); return len(views) - 1
    def acc(arr, ctype, typ, norm=False, mm=False):
        a = {'bufferView': view(arr.tobytes(), 34963 if typ == 'SCALAR' else 34962), 'componentType': ctype, 'count': len(arr), 'type': typ}
        if norm: a['normalized'] = True
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accs.append(a); return len(accs) - 1
    gm, nodes = [], []
    for m in meshes:
        P = np.asarray(m['P'], np.float32); at = {'POSITION': acc(P, 5126, 'VEC3', mm=True)}
        n8 = np.zeros((len(P), 4), np.int8); n8[:, :3] = np.round(np.clip(m['N'], -1, 1) * 127); at['NORMAL'] = acc(n8, 5120, 'VEC3', norm=True)
        views[accs[at['NORMAL']]['bufferView']]['byteStride'] = 4
        if m.get('UV') is not None: at['TEXCOORD_0'] = acc(np.round(np.clip(m['UV'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', norm=True)
        if m.get('C') is not None:   # hörnfärger (RGB 0–255), som VEC4 för 4-byte-justering
            c4 = np.full((len(P), 4), 255, np.uint8); c4[:, :3] = np.asarray(m['C'], np.uint8); at['COLOR_0'] = acc(c4, 5121, 'VEC4', norm=True)
        ix = np.asarray(m['idx']).astype(np.uint16 if len(P) < 65536 else np.uint32).ravel()
        gm.append({'name': m['name'], 'primitives': [{'attributes': at, 'indices': acc(ix, 5123 if ix.dtype == np.uint16 else 5125, 'SCALAR'), 'material': m.get('mat', 0)}]})
        nd = {'name': m['name'], 'mesh': len(gm) - 1}
        if m.get('pos') is not None: nd['translation'] = [float(x) for x in m['pos']]
        nodes.append(nd)
    imv = [view(b) for b in images]
    mats = []
    for mt in materials:
        pbr = {'metallicFactor': mt.get('metal', 0.0), 'roughnessFactor': mt.get('rough', 0.8)}
        if mt.get('image') is not None: pbr['baseColorTexture'] = {'index': mt['image']}
        if mt.get('color'): pbr['baseColorFactor'] = mt['color']
        d = {'name': mt['name'], 'pbrMetallicRoughness': pbr, 'doubleSided': bool(mt.get('double', False))}
        if mt.get('alpha'): d['alphaMode'] = mt['alpha']
        mats.append(d)
    j = {'asset': {'version': '2.0', 'generator': 'Rokkikraft tools/modeller/tripo_prop.py', 'extras': extras or {}},
         'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
         'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': gm, 'accessors': accs, 'bufferViews': views,
         'buffers': [{'byteLength': 0}], 'materials': mats}
    if images:
        j['images'] = [{'bufferView': v, 'mimeType': 'image/png' if images[i][:4] == b'\x89PNG' else 'image/jpeg'} for i, v in enumerate(imv)]
        j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
        j['textures'] = [{'source': i, 'sampler': 0} for i in range(len(images))]
    while len(bin_) % 4: bin_.append(0)
    j['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)


if __name__ == '__main__':
    a = sys.argv; r = lod(a[1], int(a[3]), int(a[4]), float(a[5]) if len(a) > 5 else None, a[6] if len(a) > 6 else 'y', os.path.basename(a[2]).split('.')[0])
    np.savez_compressed(a[2], **{k: v for k, v in r.items()})
    print('klart:', a[2], len(r['idx']), 'trianglar,', len(r['VP']), 'hörn', flush=True)
