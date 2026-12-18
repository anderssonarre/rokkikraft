# Kupé med Arvids inredning ur racing_car_chassis_3d_model.glb (Tripo AI): bur, förarstol med bälten, fönsternät,
# instrumentbräda, dörrar och golv ur den filen; ruta, innertak, stolpar, motorhuv, ratt och mätare ur Rokkikraft-kupén.
#   gcc -O3 -o /tmp/meshopt_dec tools/modeller/meshopt_dec.c -lm
#   python3 -B tools/kupe/chassi.py <racing_car_chassis_3d_model.glb> /tmp/m/models/cabin.glb && node tools/pack/pak.mjs pack /tmp/m
# Filen: fram = −z, höger = +x, upp = +y. Den läggs in i kupén med ett mått per led: i sidled mellan kupéns väggar, på
# längden från instrumentbrädan (bakom ratten) till huvudbågen vid B-stolpen, och på höjden så att brädans överkant hamnar
# vid rutans fot och burens tak under innertaket (under brädan en lägre skala ned till golvet, så att stolen hamnar rätt
# under förarens ögon). Filens ratt och rattstång skärs bort (spelets ratt vrids och har handskarna), likaså den gråa
# framrutan (spelets ruta är genomskinlig) och burens tvärrör över rutans överkant (det skymde sikten). Nätet förenklas från 5 miljoner trianglar med vertexklustring och färgerna
# läggs i hörnen.
import math, os, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'modeller'))
import meshopt as M
CELL = float(os.environ.get('CELL', '0.0098'))          # klustringsruta i filens enheter (ca 2,3 cm i spelet)

# mått i filen (uppmätta) och var de hamnar i spelet
Y_DASH, Y_TOP, Y_FLOOR = 0.10, 0.24, -0.232             # brädans överkant, burens tak, golvet
Z_DASH, Z_HOOP = -0.25, 0.235                           # brädans baksida bakom ratten, huvudbågen
X_HALF = 0.298                                           # halva bredden (dörrarnas utsida)
WS = (0.3457, 0.7984, -0.2798, 0.2211, -0.0522)          # framrutan: y = a0 + a1·z + a2·x² + a3·z² + a4·x (anpassad i filen)
G_DASH, G_TOP, G_FLOOR, G_XDASH, G_XHOOP = 0.81, 1.255, 0.20, 0.335, -0.52
G_ZL, G_ZR = -0.80, 0.88
# stolen får egen skala: i filen är den 20 cm bred (x −0,24…−0,04) med ryggstödets baksida vid z = 0,22 och sitsens framkant
# vid z = −0,07. I spelet ska den stå mitt bakom ratten (z = −0,31), ca 52 cm bred, med ryggstödet vid x = −0,50
X_SEATC, Z_SEAT, K_SEAT = -0.14, -0.31, 2.6
Z_SEATBACK, X_SEATBACK, KX_SEAT = 0.22, -0.50, 1.85


def to_game(P, low=None):
    """low: stolens hörn – lägre höjdskala hela vägen upp (annars blir ryggstödet högre än förarens huvud) och egen plats i sidled."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    sx = (G_XDASH - G_XHOOP) / (Z_HOOP - Z_DASH); gx = G_XDASH - sx * (z - Z_DASH)
    gz = (G_ZL + G_ZR) / 2 + (G_ZR - G_ZL) / (2 * X_HALF) * x
    lo, hi = (G_DASH - G_FLOOR) / (Y_DASH - Y_FLOOR), (G_TOP - G_DASH) / (Y_TOP - Y_DASH)
    # höjden: lägre skala under brädan, högre över; mjuk övergång (±0,04 i filen) så att rören inte får en knäck
    t = np.clip((y - (Y_DASH - 0.04)) / 0.08, 0, 1); k = lo + (hi - lo) * t * t * (3 - 2 * t)
    ys = np.linspace(Y_FLOOR - 0.05, Y_TOP + 0.02, 2000); tt = np.clip((ys - (Y_DASH - 0.04)) / 0.08, 0, 1); kk = lo + (hi - lo) * tt * tt * (3 - 2 * tt)
    F = np.concatenate([[0], np.cumsum((kk[1:] + kk[:-1]) / 2 * np.diff(ys))]); F += G_DASH - np.interp(Y_DASH, ys, F)
    gy = np.interp(y, ys, F, left=None, right=None); gy = np.where(y < ys[0], F[0] + lo * (y - ys[0]), np.where(y > ys[-1], F[-1] + hi * (y - ys[-1]), gy))
    if low is not None:
        gy = np.where(low & (y > Y_DASH - 0.04), np.interp(Y_DASH - 0.04, ys, F) + lo * (y - (Y_DASH - 0.04)), gy)
        # i sidled hamnar filens stol annars 66 cm bred och 15 cm för långt in mot mitten (ryggstödet stod framför kupékameran)
        gz = np.where(low, Z_SEAT + K_SEAT * (x - X_SEATC), gz); gx = np.where(low, X_SEATBACK + KX_SEAT * (Z_SEATBACK - z), gx)
    return np.stack([gx, gy, gz], 1), np.array([sx, (lo + hi) / 2, (G_ZR - G_ZL) / (2 * X_HALF)])


def interior(path):
    P, UV, N, I, imgs = M.decode(path)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; T = I.astype(np.int64)
    cut = np.zeros(len(P), bool)
    # filens ratt och rattstång (förarsidan, mellan brädan och föraren)
    cut |= (z > -0.245) & (z < -0.06) & (x > -0.22) & (x < -0.02) & (y > -0.06) & (y < 0.135)
    # burens främre tvärrör över rutans överkant (det skymmer sikten; stolparna och taket blir kvar)
    cut |= (z > -0.24) & (z < -0.10) & (y > 0.17) & (x > -0.215) & (x < 0.165)
    # översta delen av fönsternätet och dörrens list under burens takrör: med kupéns höjdskala blir det en tät skiva i ögonhöjd
    # i vänstra kanten av sikten (själva rören är ljust grå och blir kvar, se 'tube' nedan)
    top_net = (x < -0.205) & (y > 0.19) & (y < 0.235) & (z > -0.15) & (z < 0.06)
    # den gråa framrutan: den välvda ytan y = f(z, x) (anpassad till rutans punkter); trianglar nära den som vetter som den,
    # mellan brädan och burens främre tvärrör
    cutT = cut[T].any(1)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]
    c = P[T].mean(1); a0, a1, a2, a3, a4 = WS
    r = c[:, 1] - (a0 + a1 * c[:, 2] + a2 * c[:, 0] ** 2 + a3 * c[:, 2] ** 2 + a4 * c[:, 0])
    sn = np.stack([-(2 * a2 * c[:, 0] + a4), np.ones(len(c)), -(a1 + 2 * a3 * c[:, 2])], 1); sn /= np.linalg.norm(sn, axis=1)[:, None]
    glass = (np.abs(r) < 0.018) & (np.abs((fn * sn).sum(1)) > 0.75) & (c[:, 2] > -0.42) & (c[:, 2] < -0.06) & (np.abs(c[:, 0]) < 0.262) & (c[:, 1] > 0.105) & (c[:, 1] < 0.205)
    tex = cv2.cvtColor(imgs[0], cv2.COLOR_BGR2RGB).astype(np.float32) / 255; h, w = tex.shape[:2]
    nn = len(UV); pad = (-nn) % 1024; mx = np.pad(UV[:, 0] * w - 0.5, (0, pad)).astype(np.float32).reshape(-1, 1024); my = np.pad(UV[:, 1] * h - 0.5, (0, pad)).astype(np.float32).reshape(-1, 1024)
    col = cv2.remap(tex, mx, my, cv2.INTER_LINEAR).reshape(-1, 3)[:nn]
    # märket på stolens ryggstöd: ljusa bokstäver får stolens blå färg
    seat = (z > 0.12) & (z < 0.30) & (y > 0.10) & (x > -0.24) & (x < 0.0)
    hsv = cv2.cvtColor((col[None] * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)[0]
    white = seat & (hsv[:, 2] > 150) & (hsv[:, 1] < 70); blue = seat & (hsv[:, 0] > 95) & (hsv[:, 0] < 130) & (hsv[:, 1] > 80)
    if white.any() and blue.any(): col[white] = np.median(col[blue], 0); print('stolens märke:', int(white.sum()), 'hörn')
    # stolen (blå klädsel, svart skal och röda bälten inom stolens låda; burens rör är ljust grå): lägre höjdskala
    box = (x > -0.245) & (x < -0.035) & (z > -0.10) & (z < 0.25) & (y > -0.20) & (y < 0.30)
    hsv8 = cv2.cvtColor((np.clip(col, 0, 1)[None] * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)[0]
    tube = (hsv8[:, 1] < 60) & (hsv8[:, 2] > 95)
    low = box & ~tube; print('stolens hörn:', int(low.sum()))
    cutT |= (top_net & ~tube)[T].any(1)
    G, S = to_game(P, low)
    gc = G[T].mean(1)
    hood = (gc[:, 0] > 0.66) & (gc[:, 1] > 0.70)                       # inget får sticka upp under motorhuven framför rutan
    roof = gc[:, 1] > 1.262
    hood |= (gc[:, 0] > 0.26) & (gc[:, 0] < 0.38) & (gc[:, 1] > 0.88) & (gc[:, 1] < 1.04) & (gc[:, 2] > -0.18) & (gc[:, 2] < 0.04)   # mörk rest av rutan mitt i sikten
    keep = ~(cutT | glass | hood | roof); T = T[keep]
    print(f'bortskuret: ratt {int(cutT.sum())}, framruta {int(glass.sum())}, under huven {int(hood.sum())}, i taket {int(roof.sum())} trianglar')
    col = np.clip(col ** 0.85 * 1.10, 0, 1) ** 2.2                    # lite ljusare (kupén lyses bara av himlen), linjärt
    Nm = N / np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]; Ng = np.stack([-Nm[:, 2] / S[0], Nm[:, 1] / S[1], Nm[:, 0] / S[2]], 1)
    Ng /= np.maximum(np.linalg.norm(Ng, axis=1), 1e-9)[:, None]
    cell = CELL * np.array([S[0], 1.0, S[2]]).mean()
    # fönsternätet i förardörren och röret ovanför det klustras finare: med den vanliga rutan växer nätets hål igen och
    # nätet blev en tät skiva i vänstra kanten av sikten
    cf = P[T].mean(1); net = (cf[:, 0] < -0.215) & (cf[:, 1] > -0.02) & (cf[:, 2] > -0.20) & (cf[:, 2] < 0.22)
    A = M.cluster(G, Ng, col, T[~net], cell); B = M.cluster(G, Ng, col, T[net], cell / 2)
    Pn, Nn, Cn = (np.concatenate([a, b]) for a, b in zip(A[:3], B[:3])); Tn = np.concatenate([A[3], B[3] + len(A[0])])
    print('nätet:', len(B[3]), 'trianglar')
    print('förenklad:', len(Pn), 'hörn,', len(Tn), 'trianglar; mått', Pn.min(0).round(3), Pn.max(0).round(3))
    return Pn, Nn, Cn, Tn


if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]
    Pn, Nn, Cn, Tn = interior(src)
    src_k = open(os.path.join(HERE, 'kupe.py')).read().replace("if __name__ == '__main__':", "if False:")
    K = {'__name__': 'kupe', '__file__': os.path.join(HERE, 'kupe.py')}; exec(compile(src_k, 'kupe.py', 'exec'), K)
    G = K['G']
    for node in ('dash', 'cage', 'misc', 'floor', 'seat', 'trim'): G.pop(node, None)   # allt detta finns i filen
    m = K['Mesh'](raw=True); m.add(Pn, Nn, np.zeros((len(Pn), 2)), Tn.ravel()); m.color = Cn; G['inredning'] = {'inredning': m}
    K['MAT']['inredning'] = ((1, 1, 1, 1), 0, 0.85, None, 1, 0)       # färgen sitter i hörnen
    K['EXTRAS'].update({'net': True, 'interior': 'racing_car_chassis_3d_model.glb (Arvid Andersson, Tripo AI)'})  # filen har ett eget fönsternät
    K['build'](out)
