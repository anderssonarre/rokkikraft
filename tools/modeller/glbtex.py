# Byter ut en bild (textur) i en GLB-fil och skriver om filen, med uppgifter om bearbetningen i asset.extras.
# Används för att ta bort märkeslogotyper ur förardräkten (driver.glb): dräkten färgas om till en enfärgad overall där bara
# veck och skuggor finns kvar (ljusheten suddas ut så att text och logotyper inte går att läsa).
#   node tools/pack/pak.mjs unpack /tmp/m && python3 -B tools/modeller/glbtex.py /tmp/m/models/driver.glb && node tools/pack/pak.mjs pack /tmp/m
import io, json, struct, sys
import numpy as np, cv2
from PIL import Image

def read_glb(path):
    b = open(path, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + L])
    o = 20 + L; BL = struct.unpack('<I', b[o:o + 4])[0]; return j, bytearray(b[o + 8:o + 8 + BL])

def write_glb(path, j, views):  # views: lista med bytes per bufferView (i samma ordning)
    bin_ = bytearray()
    for i, d in enumerate(views):
        while len(bin_) % 4: bin_.append(0)
        j['bufferViews'][i]['byteOffset'] = len(bin_); j['bufferViews'][i]['byteLength'] = len(d); bin_.extend(d)
    while len(bin_) % 4: bin_.append(0)
    j['buffers'] = [{'byteLength': len(bin_)}]
    js = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
    while len(js) % 4: js += b' '
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bytes(bin_))

def neutral_suit(img, color=(0.13, 0.17, 0.27)):
    a = np.asarray(img.convert('RGB')).astype(np.float32) / 255
    lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
    s = max(4, img.size[0] // 160)
    blur = cv2.GaussianBlur(lum, (0, 0), s)                              # text och logotyper försvinner, veck och skuggor blir kvar
    shade = np.clip(0.55 + 0.9 * (blur - blur.mean()) / max(1e-3, blur.std() * 3) + 0.25, 0.35, 1.25)
    out = np.clip(shade[..., None] * np.array(color, np.float32)[None, None, :] * 1.25, 0, 1)
    return Image.fromarray((out * 255).astype(np.uint8))

if __name__ == '__main__':
    path = sys.argv[1]; j, bin_ = read_glb(path)
    views = [bytes(bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in j['bufferViews']]
    for im in j.get('images', []):
        bv = im['bufferView']; src = Image.open(io.BytesIO(views[bv])); out = io.BytesIO()
        neutral_suit(src).save(out, 'JPEG', quality=88); views[bv] = out.getvalue(); im['mimeType'] = 'image/jpeg'
    ex = j.setdefault('asset', {}).setdefault('extras', {})
    ex.update({'title': 'Rally driver character', 'author': '3dUVpro (Sketchfab)', 'license': 'CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)',
               'changes': 'Förenklad och omställd i sittande körställning; dräkten omfärgad till enfärgad overall (märkeslogotyper borttagna).'})
    write_glb(path, j, views); print(path, 'klar')
