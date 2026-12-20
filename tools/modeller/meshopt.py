# Läser Tripo AI-modeller (gltfpack med EXT_meshopt_compression) och förenklar nät med vertexklustring.
#   gcc -O3 -o /tmp/meshopt_dec tools/modeller/meshopt_dec.c -lm
# decode(fil) → lägen, UV, normaler, trianglar och bilderna (färg, normalkarta); cluster(...) slår ihop hörn i samma ruta.
import json, os, struct, subprocess
import numpy as np, cv2
DEC = os.environ.get('MESHOPT_DEC', '/tmp/meshopt_dec')


def decode(path):
    b = open(path, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L]); bo = 20 + L + 8
    prim = j['meshes'][0]['primitives'][0]; out = {}
    for name, ai in [('pos', prim['attributes']['POSITION']), ('nrm', prim['attributes']['NORMAL']), ('uv', prim['attributes']['TEXCOORD_0']), ('idx', prim['indices'])]:
        a = j['accessors'][ai]; e = j['bufferViews'][a['bufferView']]['extensions']['EXT_meshopt_compression']
        filt = {'EXPONENTIAL': 'E', 'OCTAHEDRAL': 'O'}.get(e.get('filter', 'NONE'), 'N'); tmp = f'/tmp/_inr_{os.getpid()}_{name}.bin'
        subprocess.run([DEC, path, str(bo + e['byteOffset']), str(e['byteLength']), str(e['count']), str(e['byteStride']), e['mode'][0], filt, tmp], check=True)
        out[name] = (np.fromfile(tmp, np.uint8), e['byteStride'])
    P = out['pos'][0].view(np.float32).reshape(-1, 3).astype(np.float64); UV = out['uv'][0].view(np.float32).reshape(-1, 2)
    N = out['nrm'][0].view(np.int8).reshape(-1, out['nrm'][1])[:, :3].astype(np.float32) / 127; I = out['idx'][0].view(np.uint32).reshape(-1, 3)
    imgs = []
    for k in ('baseColorTexture',):
        t = j['materials'][0]['pbrMetallicRoughness'][k]['index']; v = j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]
        imgs.append(cv2.imdecode(np.frombuffer(b[bo + v['byteOffset']: bo + v['byteOffset'] + v['byteLength']], np.uint8), 1))
    t = j['materials'][0]['normalTexture']['index']; v = j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]
    imgs.append(cv2.imdecode(np.frombuffer(b[bo + v['byteOffset']: bo + v['byteOffset'] + v['byteLength']], np.uint8), 1))
    return P, UV, N, I, imgs


def cluster(P, N, C, T, cell):
    """Vertexklustring: hörn i samma ruta slås ihop (läge, normal och färg blir medelvärden); trianglar som kollapsar tas bort.
    Färgen kommer ur filens textur (avläst i varje ursprungligt hörn) och läggs som hörnfärg, så att inget blir blockigt
    när trianglarna blir större."""
    key = np.floor((P - P.min(0)) / cell).astype(np.int64)
    k = (key[:, 0] * 73856093) ^ (key[:, 1] * 19349663) ^ (key[:, 2] * 83492791)
    _, inv, cnt = np.unique(k, return_inverse=True, return_counts=True); M = len(cnt)
    Pc = np.zeros((M, 3)); np.add.at(Pc, inv, P); Pc /= cnt[:, None]
    Nc = np.zeros((M, 3)); np.add.at(Nc, inv, N); Nc /= np.maximum(1e-9, np.linalg.norm(Nc, axis=1))[:, None]
    Cc = np.zeros((M, 3)); np.add.at(Cc, inv, C); Cc /= cnt[:, None]
    Tc = inv[T]; ok = (Tc[:, 0] != Tc[:, 1]) & (Tc[:, 1] != Tc[:, 2]) & (Tc[:, 0] != Tc[:, 2]); Tc = Tc[ok]
    Ts = np.sort(Tc, 1); _, first = np.unique(Ts[:, 0] * M * M + Ts[:, 1] * M + Ts[:, 2], return_index=True); Tc = Tc[np.sort(first)]
    used = np.unique(Tc); re = -np.ones(M, np.int64); re[used] = np.arange(len(used))
    return Pc[used], Nc[used], Cc[used], re[Tc]
