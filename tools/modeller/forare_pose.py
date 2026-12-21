# Föraren (Arvids folkrace_chaufför_3d-modell.glb från Tripo) i sittande körställning.
# Tripo-figuren står upprätt med armarna längs sidorna och har inget skelett, så den böjs här med ett enkelt skelett
# (linjär skinning): bålen lutar bakåt i stolen, huvudet hålls rakt, låren fälls fram, underbenen ner mot pedalerna och
# armarna sträcks fram till ratten (två leder, enkel IK mot rattens 9- och 3-läge). Vikterna räknas ur läget i stående
# ställning: armarna är det som ligger utanför bålen i sidled (glipan mellan arm och kropp), benen det som ligger under höften.
#   python3 -B tools/modeller/forare_pose.py <förenklad.npz från tripo_prop.py> <ut driver.glb>
# Utfilen följer spelets förarformat (ModelLoader.driverScene): origo i höftleden, x fram, y upp, z höger, meter;
# två nät: 'body' och 'head' (hjälmen, döljs i förarvyn). Skriver ut hjälmens mitt (DRIVER_HEAD) och benens mått (LEG).
import os, sys, numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tripo_prop as TP

HIP = np.array([0.0, 0.80, 0.0])                     # höftledernas mitt i stående ställning (m, figuren 1,80 m hög)
KNEE_Y, ANKLE_Y, ANKLE_X = 0.46, 0.10, -0.035
NECK_Y = 1.48
SHOULDER = np.array([-0.065, 1.34, 0.245]); ELBOW = np.array([-0.06, 1.06, 0.30]); WRIST = np.array([0.02, 0.88, 0.315])
A_TORSO, A_THIGH, A_SHIN, A_FOOT = np.radians(10), np.radians(92), np.radians(38), np.radians(12)   # A_FOOT: fotens lutning mot marken
WHEEL_FROM_HELMET = np.array([0.556, -0.378]); GRIP_Z = 0.19; ARM_DOWN = 45   # rattens mitt från hjälmens mitt och greppen i sidled (förarfilens mått)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def rz(a, c):
    """4×4: vridning a runt z-axeln genom punkten c (x, y)."""
    M = np.eye(4); co, si = np.cos(a), np.sin(a); M[:2, :2] = [[co, -si], [si, co]]
    M[0, 3] = c[0] - co * c[0] + si * c[1]; M[1, 3] = c[1] - si * c[0] - co * c[1]; return M


def rot_between(u, v):
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v); w = np.cross(u, v); s = np.linalg.norm(w); c = np.dot(u, v)
    if s < 1e-9: return np.eye(3)
    K = np.array([[0, -w[2], w[1]], [w[2], 0, -w[0]], [-w[1], w[0], 0]]) / s
    return np.eye(3) + s * K + (1 - c) * K @ K


def tf(M, p): return (M[:3, :3] @ p) + M[:3, 3]


def bone(Mparent_pt_from, rest_a, rest_b, new_a, new_dir):
    """4×4 som för vilans led a→b till nya leden new_a med riktningen new_dir."""
    R = rot_between(rest_b - rest_a, new_dir); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = new_a - R @ rest_a; return M


def main(src, out):
    d = np.load(src); P = d['VP'].astype(np.float64); N = d['VN'].astype(np.float64); UV = d['VUV']; I = d['idx']; img = d['img']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    # ---- leder i stående ställning, relativt höften
    H = HIP; T = np.eye(4); T[:3, 3] = -H
    M_torso = rz(A_TORSO, (0, 0)) @ T
    M_head = rz(A_TORSO, (0, 0)) @ rz(-A_TORSO, (0, NECK_Y - H[1])) @ T
    M_thigh = rz(A_THIGH, (0, 0)) @ T
    knee = (0, KNEE_Y - H[1]); ankle = (ANKLE_X, ANKLE_Y - H[1])
    M_shin = rz(A_THIGH, (0, 0)) @ rz(A_SHIN - A_THIGH, knee) @ T
    M_foot = M_shin @ np.linalg.inv(T) @ rz(A_FOOT - A_SHIN, ankle) @ T
    helm = tf(M_head, np.array([0.0, 1.64, 0.0]))
    # ---- armarna: IK mot rattens grepp
    arms, elbows = {}, {}
    for sd in (-1, 1):
        S, E, W = (np.array(v) * [1, 1, sd] for v in (SHOULDER, ELBOW, WRIST))
        S2 = tf(M_torso, S); l1 = np.linalg.norm(E - S); l2 = np.linalg.norm(W - E)
        grip = np.array([helm[0] + WHEEL_FROM_HELMET[0], helm[1] + WHEEL_FROM_HELMET[1], sd * GRIP_Z])
        # överarmen snett fram och ner (45°, lite utåt) som när man håller ratten; underarmen mot greppet
        d1 = np.array([np.cos(np.radians(ARM_DOWN)), -np.sin(np.radians(ARM_DOWN)), sd * 0.06]); d1 /= np.linalg.norm(d1); E2 = S2 + l1 * d1
        D = grip - E2; W2 = E2 + l2 * D / np.linalg.norm(D)
        reach = np.linalg.norm(grip - W2)
        Mu = bone(None, S - H, E - H, S2, E2 - S2) @ T; Mf = bone(None, E - H, W - H, E2, W2 - E2) @ T
        arms[sd] = (Mu, Mf); elbows[sd] = E2; print(f'arm {sd:+d}: armbåge {np.round(E2, 3)}, handled {np.round(W2, 3)}, handleden {reach:.3f} m från greppet')
    # ---- vikter
    zin = np.interp(y, [0.70, 0.74, 0.9, 1.05, 1.15, 1.25, 1.35, 1.45], [0.24, 0.235, 0.22, 0.20, 0.18, 0.20, 0.22, 0.30])
    w_arm = ss(zin - 0.015, zin + 0.015, np.abs(z)) * ss(1.52, 1.42, y) * ss(0.66, 0.72, y)
    w_fore = ss(1.10, 1.02, y)
    leg = ss(H[1] + 0.08, H[1] - 0.10, y); w_leg = leg * (1 - w_arm)
    w_shin = ss(KNEE_Y + 0.05, KNEE_Y - 0.05, y); w_foot = ss(ANKLE_Y + 0.04, ANKLE_Y - 0.03, y)
    w_head = ss(NECK_Y - 0.04, NECK_Y + 0.04, y) * (1 - w_arm)
    Ph = np.c_[P, np.ones(len(P))]
    out_p = np.zeros_like(P); Rsum = np.zeros((len(P), 3, 3))
    def add(M, w):
        nonlocal out_p, Rsum
        out_p += w[:, None] * (Ph @ M[:3].T); Rsum += w[:, None, None] * M[:3, :3][None]
    core = (1 - leg) * (1 - w_arm)
    add(M_torso, core * (1 - w_head)); add(M_head, core * w_head)
    add(M_thigh, w_leg * (1 - w_shin)); add(M_shin, w_leg * w_shin * (1 - w_foot)); add(M_foot, w_leg * w_shin * w_foot)
    for sd in (-1, 1):
        side = (np.sign(z) == sd).astype(float); Mu, Mf = arms[sd]
        add(Mu, w_arm * side * (1 - w_fore)); add(Mf, w_arm * side * w_fore)
    Nn = np.einsum('nij,nj->ni', Rsum, N); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-12
    Q = out_p
    # ---- benens mått för spelet (bentLegs): knä, fot och underbenets längd i den nya ställningen
    kp = tf(M_thigh, np.array([0, KNEE_Y, -0.11])); fp = Q[:, 1].min()
    print(f'DRIVER_HEAD = {{ x: {helm[0]:.3f}, y: {helm[1]:.3f} }}  LEG = {{ foot: {fp:.3f}, kx: {kp[0]:.3f}, ky: {kp[1]:.3f}, shin: {kp[1] - fp:.3f} }}')
    # förarvyn (View3, k = 0,75): armbågarna i bilens koordinater, där handskarnas underarmar börjar (gloves.js ELBOW_GLB)
    base = np.array([-0.30 - helm[0] * 0.75, 1.04 - helm[1] * 0.75, -0.33])
    print('ELBOW_GLB =', [np.round(base + 0.75 * elbows[sd], 3).tolist() for sd in (-1, 1)])
    # ---- hjälmen som eget nät (allt över halsen i stående ställning)
    head_t = (y[I] > NECK_Y + 0.02).all(1)
    img = cv2.resize(img, (1024, 1024), interpolation=cv2.INTER_AREA)   # föraren syns liten: 1024 px räcker (filen under 2 MB)
    ok, jpg = cv2.imencode(".jpg", cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 80])
    meshes = []
    for name, sel in (('body', ~head_t), ('head', head_t)):
        tri = I[sel]; used, inv = np.unique(tri, return_inverse=True)
        meshes.append({'name': name, 'P': Q[used], 'N': Nn[used], 'UV': UV[used], 'idx': inv.reshape(-1, 3), 'mat': 0})
    TP.write_glb(out, meshes, [bytes(jpg)], [{'name': 'forare', 'image': 0, 'rough': 0.75, 'double': True}],
                 {'title': 'Föraren (folkrace_chaufför_3d-modell.glb)', 'author': 'Arvid Andersson', 'license': 'Tripo AI (https://www.tripo3d.ai)', 'source': '', 'changes': 'Förenklad från 5 miljoner till 40 000 trianglar med ny texturbild och böjd till sittande körställning (armarna mot ratten).'})
    np.save(out + '.posed.npy', Q)
    print('klart:', out, f'{os.path.getsize(out) / 1e6:.2f} MB', len(I), 'trianglar')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
