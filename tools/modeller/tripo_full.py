# Fullversionen av en Tripo AI-bil: originalfilen oförändrad (5 miljoner trianglar, Tripos 4096-texturer, meshopt-komprimerad),
# bara med märken och sponsortexter övermålade i färgbilden och fyra små hjulnoder (wheel_fl …) som visar var hjulen sitter.
# Spelet använder den för spelarens egen bil (garaget och loppet); motståndarna får den lätta versionen ur tripo_bil.py,
# som görs ur den här filen (så att övermålningen följer med).
#   python3 -B tools/modeller/tripo_full.py <original.glb> <ut_full.glb> <längd i meter> <jobb.json>
# Lådorna i jobbfilen är i bilens koordinater (meter, +X fram, +Y upp, +Z höger, marken vid y = 0) – samma som tripo_bil.py.
import json, os, struct, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import meshopt as M
import tripo_bil as TB


def read_glb(path):
    b = open(path, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L])
    o = 20 + L; BL = struct.unpack('<I', b[o:o + 4])[0]; return j, bytearray(b[o + 8:o + 8 + BL])


def write_glb(path, j, bin_):
    while len(bin_) % 4: bin_.append(0)
    j['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)


def replace_view(j, bin_, vi, data):
    """Byter innehållet i en buffervy (i buffert 0) och flyttar allt som ligger efter den, även meshopt-data."""
    v = j['bufferViews'][vi]; o, n = v.get('byteOffset', 0), v['byteLength']; pad = lambda x: (x + 3) & ~3
    delta = pad(len(data)) - pad(n); new = bin_[:o] + data + bytes(pad(len(data)) - len(data)) + bin_[o + pad(n):]
    for w in j['bufferViews']:
        if w is not v and w.get('buffer', 0) == 0 and w.get('byteOffset', 0) > o: w['byteOffset'] += delta
        e = w.get('extensions', {}).get('EXT_meshopt_compression')
        if e and e.get('buffer', 0) == 0 and e.get('byteOffset', 0) > o: e['byteOffset'] += delta
    v['byteLength'] = len(data); return bytearray(new)


def texel_positions(Q, N, UV, I, size):
    """Läget (bilens koordinater) och normalen för varje bildpunkt i Tripos textur. Trianglarna rastreras i UV-rummet (texrast.c,
    interpolerat inne i varje triangel) och fogarna mellan UV-öarna fylls med närmaste täckta punkt (avståndstransform med
    etiketter). Bara hörnen stämplade räckte inte: stora trianglar (rutorna) fick då lägen från hörn långt bort."""
    import ctypes
    so = os.environ.get('TEXRAST', '/tmp/texrast.so')
    if not os.path.exists(so): os.system(f'gcc -O3 -shared -fPIC -o {so} {os.path.join(os.path.dirname(os.path.abspath(__file__)), "texrast.c")} -lm')
    L = ctypes.CDLL(so); f = ctypes.c_void_p
    uv = np.ascontiguousarray(UV % 1, np.float32); q = np.ascontiguousarray(Q, np.float32); nr = np.ascontiguousarray(N, np.float32); tri = np.ascontiguousarray(I.reshape(-1, 3), np.int32)
    pos = np.zeros((size * size, 3), np.float32); nrm = np.zeros((size * size, 3), np.float32); hit = np.zeros(size * size, np.uint8)
    L.rast.argtypes = [f, f, f, f, ctypes.c_int64, ctypes.c_int, f, f, f]
    L.rast(uv.ctypes.data, q.ctypes.data, nr.ctypes.data, tri.ctypes.data, len(tri), size, pos.ctypes.data, nrm.ctypes.data, hit.ctypes.data)
    src = np.where(hit.reshape(size, size) > 0, 0, 1).astype(np.uint8)
    _, lab = cv2.distanceTransformWithLabels(src, cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
    order = np.flatnonzero(hit)                              # etiketterna numreras i radordning bland nollpunkterna
    k = order[lab.ravel() - 1]; return pos[k].reshape(size, size, 3), nrm[k].reshape(size, size, 3)


def main(src, out, length, jobfile):
    job = json.load(open(jobfile))
    j, bin_ = read_glb(src)
    Q, UV, Nrm, I, tex = TB.load(src, length)               # bilens koordinater (samma normalisering som den lätta versionen)
    P, *_ = M.decode(src)
    s = length / (P[:, 0].max() - P[:, 0].min()); off = np.array([(P[:, 0].max() + P[:, 0].min()) / 2 * s, P[:, 1].min() * s, (P[:, 2].max() + P[:, 2].min()) / 2 * s])
    # 1. övermålning i Tripos färgbild
    mat = j['materials'][j['meshes'][0]['primitives'][0].get('material', 0)]; ti = mat['pbrMetallicRoughness']['baseColorTexture']['index']
    ii = j['textures'][ti]['source']; vi = j['images'][ii]['bufferView']; size = tex.shape[0]
    if job.get('scrub'):
        pos, nrm = texel_positions(Q, Nrm, UV, I, size); valid = np.ones((size, size), bool)
        img = cv2.cvtColor(tex, cv2.COLOR_RGB2BGR) if False else tex.copy()
        img = TB.scrub(img, pos.astype(np.float32), valid, nrm.astype(np.float32), job)
        ok, jpg = cv2.imencode('.jpg', cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 92])
        bin_ = replace_view(j, bin_, vi, bytes(jpg)); j['images'][ii]['mimeType'] = 'image/jpeg'
        cv2.imwrite(out + '.tex.jpg', cv2.resize(cv2.cvtColor(img, cv2.COLOR_RGB2BGR), (1024, 1024)), [cv2.IMWRITE_JPEG_QUALITY, 85])
    # 2. hjulnoder (lådor med hjulets storlek, i filens egna enheter) – spelet tar bort dem och sätter sina hjul där
    W = TB.find_wheels(Q, job.get('wheel_r')); base = len(j['bufferViews'])
    box = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], np.float32)
    tri = np.array([0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3], np.uint16)
    while len(bin_) % 4: bin_.append(0)
    io = len(bin_); bin_ += tri.tobytes(); j['bufferViews'].append({'buffer': 0, 'byteOffset': io, 'byteLength': tri.nbytes, 'target': 34963})
    j['accessors'].append({'bufferView': base, 'componentType': 5123, 'count': len(tri), 'type': 'SCALAR'}); ia = len(j['accessors']) - 1
    j.setdefault('materials', []).append({'name': 'tire', 'pbrMetallicRoughness': {'baseColorFactor': [0.05, 0.05, 0.05, 1], 'metallicFactor': 0, 'roughnessFactor': 0.9}}); mi = len(j['materials']) - 1
    for w in W:
        half = np.array([w['r'], w['r'], w['w'] / 2]) / s; c = (w['c'] + off) / s; pts = (box * half).astype(np.float32)
        while len(bin_) % 4: bin_.append(0)
        po = len(bin_); bin_ += pts.tobytes(); j['bufferViews'].append({'buffer': 0, 'byteOffset': po, 'byteLength': pts.nbytes, 'target': 34962})
        j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': 8, 'type': 'VEC3', 'min': pts.min(0).tolist(), 'max': pts.max(0).tolist()})
        j['meshes'].append({'name': w['name'], 'primitives': [{'attributes': {'POSITION': len(j['accessors']) - 1}, 'indices': ia, 'material': mi}]})
        j['nodes'].append({'name': w['name'], 'mesh': len(j['meshes']) - 1, 'translation': c.tolist()}); j['scenes'][j.get('scene', 0)]['nodes'].append(len(j['nodes']) - 1)
        print(f"  {w['name']}: mitt {w['c'].round(3)} m, radie {w['r']:.3f} m")
    j['asset']['extras'] = dict(job.get('extras', {})); j['asset']['generator'] = 'Rokkikraft tools/modeller/tripo_full.py (' + j['asset'].get('generator', '') + ')'
    write_glb(out, j, bin_); print(f'klart: {out} {os.path.getsize(out) / 1e6:.1f} MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], float(sys.argv[3]), sys.argv[4])
