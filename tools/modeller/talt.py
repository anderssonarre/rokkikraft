# Depåtältet (Arvids rally_depåtält_3d_modell.glb från Tripo): tre sammanbyggda 3 × 3,5 m-tält med väggar, golv och logotyper.
# Här tas golvet och väggarna bort (sidorna öppna, bara stolparna kvar under taket) och tyget får ingen textur alls,
# så att logotyperna försvinner och spelet kan ge varje tält en egen färg (instansfärg på nätet 'fabric').
#   python3 -B tools/modeller/talt.py <förenklad.npz från tripo_prop.py> <ut tent.glb>
# Utfilen: meter, y upp, fötterna på y = 0, tältets längd längs x. Nät: 'fabric' (tak + kappa) och 'frame' (stolparna).
import os, sys, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_prop as TP, tripo_bil as TB

SCALE = 9.18                   # filen är normaliserad till 0,98 enheter → tre tält à ca 3 m
WALL_TOP = 0.183               # väggarnas överkant (kappan börjar ovanför), i filens enheter
POLES_X = [-0.47, -0.135, 0.21, 0.47]; POLES_Z = [-0.172, 0.172]; POLE_R = 0.016
# stolparna i Tripo-filen är delvis dolda bakom väggduken (hål när väggarna tas bort), så de byggs om som raka fyrkantsrör:
# i hörnen och mellan tälten (där taken möts, mätt ur takets lägsta punkter), upp till kappan
FRAME_X = [-4.36, -1.30, 1.65, 4.37]; FRAME_Z = [-1.62, 1.62]; FRAME_W = 0.05; FRAME_TOP = 1.95


def main(src, out):
    d = np.load(src); P = d['VP'].astype(np.float64); I = d['idx']
    c = P[I].mean(1); ymax = P[I][:, :, 1].max(1)
    pole = np.full(len(I), 9.0)
    for px in POLES_X:
        for pz in POLES_Z: pole = np.minimum(pole, np.hypot(c[:, 0] - px, c[:, 2] - pz))
    floor = ymax < 0.012
    low = c[:, 1] < WALL_TOP
    # stolparna är grå metall: färgen mitt i triangeln (texturen) skiljer dem från den blå väggduken som hänger intill
    UV = d['VUV']; img = d['img']; h, w = img.shape[:2]; uv = UV[I].mean(1)
    col = img[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
    sat = cv2.cvtColor(col[None].astype(np.uint8), cv2.COLOR_RGB2HSV)[0][:, 1]
    frame = low & (pole < POLE_R) & ~floor & (sat < 80)
    fabric = ~low & ~floor
    print('golv', floor.sum(), 'väggar', (low & ~frame & ~floor).sum(), 'stolpar', frame.sum(), 'tak och kappa', fabric.sum())
    Q = P * SCALE; Q[:, 1] -= Q[:, 1].min()
    meshes = []
    for name, sel, mat in (('fabric', fabric, 0),):
        T = I[sel]; used, inv = np.unique(T, return_inverse=True); T2 = inv.reshape(-1, 3); Pp = Q[used]
        Fn, Fa = TB.face_normals(Pp, T2); nc = TB.smooth_normals(Pp, T2, Fn, Fa, 50)
        # hörn per (hörn, normal) så att skarpa kanter (takets åsar) behåller sina normaler
        key = np.concatenate([T2.reshape(-1, 1), np.round(nc.reshape(-1, 3) * 64).astype(np.int64)], 1)
        _, first, inv2 = np.unique(key, axis=0, return_index=True, return_inverse=True)
        meshes.append({'name': name, 'P': Pp[T2.reshape(-1)][first], 'N': nc.reshape(-1, 3)[first], 'UV': None, 'idx': inv2.ravel().reshape(-1, 3), 'mat': mat})
    # ramen: fyrkantsrör + fotplatta per stolpe (lådor med egna normaler per sida)
    FP, FN, FI = [], [], []
    def box(cx, cz, y0, y1, hw):
        for ax, sg in ((0, 1), (0, -1), (2, 1), (2, -1), (1, 1), (1, -1)):
            n = np.zeros(3); n[ax] = sg; o = len(FP)
            if ax == 1: q = [(cx - hw, cz - hw), (cx + hw, cz - hw), (cx + hw, cz + hw), (cx - hw, cz + hw)]; yy = y1 if sg > 0 else y0; pts = [(a, yy, b) for a, b in q]
            elif ax == 0: xx = cx + sg * hw; pts = [(xx, y0, cz - hw), (xx, y0, cz + hw), (xx, y1, cz + hw), (xx, y1, cz - hw)]
            else: zz = cz + sg * hw; pts = [(cx - hw, y0, zz), (cx + hw, y0, zz), (cx + hw, y1, zz), (cx - hw, y1, zz)]
            FP.extend(pts); FN.extend([n] * 4)
            a = np.array(pts[1]) - np.array(pts[0]); b = np.array(pts[2]) - np.array(pts[0])
            FI.extend([[o, o + 1, o + 2], [o, o + 2, o + 3]] if np.dot(np.cross(a, b), n) > 0 else [[o, o + 2, o + 1], [o, o + 3, o + 2]])
    for fx in FRAME_X:
        for fz in FRAME_Z: box(fx, fz, 0.0, FRAME_TOP, FRAME_W / 2); box(fx, fz, 0.0, 0.012, 0.09)
    meshes.append({'name': 'frame', 'P': np.array(FP), 'N': np.array(FN), 'UV': None, 'idx': np.array(FI), 'mat': 1})
    TP.write_glb(out, meshes, [], [{'name': 'fabric', 'color': [1, 1, 1, 1], 'rough': 0.85, 'double': True},
                                   {'name': 'frame', 'color': [0.62, 0.64, 0.67, 1], 'rough': 0.4, 'metal': 0.6}],
                 {'title': 'Depåtältet (rally_depåtält_3d_modell.glb)', 'author': 'Arvid Andersson', 'license': 'Tripo AI (https://www.tripo3d.ai)', 'source': '', 'changes': 'Förenklad från 5 miljoner till 11 000 trianglar; golvet, väggarna och logotyperna borttagna (öppna sidor) och stolparna ombyggda; varje tält får en egen färg i spelet.'})
    print('klart:', out, f'{os.path.getsize(out) / 1e6:.2f} MB', 'mått', np.round(Q.max(0) - Q.min(0), 2))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
