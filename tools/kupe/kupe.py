# Rokkikraftin oma kupé – Rokkikrafts egen kupé (assets/models/cabin.glb), byggd från grunden här i koden.
# Ingen annan modell används: alla delar (kaross inifrån, instrumentbräda, mätare, ratt, stol, bälten, bur, golv, pedaler,
# växelspak, handbroms, brandsläckare …) är enkla geometriska former (lådor, rör, skivor, en torus) som räknas fram nedan.
#   python3 -B tools/kupe/kupe.py /tmp/m/models/cabin.glb && node tools/pack/pak.mjs pack /tmp/m   (modellerna ligger krypterade i assets/pak)
# Spelets kupékoordinater: meter, x framåt, y uppåt, z åt höger. Föraren sitter till vänster (z ≈ −0,31) och rattens mitt
# ligger i (0,16; 0,78; −0,31). Noderna som spelet känner igen (js/view3.js loadCabin):
#   shell      – karossen inifrån, får bilens lackfärg
#   windshield – framrutans form (spelet lägger rutsmutsen på den)
#   wheel      – ratten i rattens eget system (mitten i origo, x = rattstången); vrids med rattutslaget
#   allt annat – inredning som står still
# Mätarnas visare ritas av spelet: hastighet (0,304; 0,769; −0,398), varv (0,31; 0,798; −0,215), temperatur
# (0,312; 0,806; −0,299) och oljetryck (0,312; 0,806; −0,133) – mätartavlorna läggs precis bakom dem.
# Handskarna sitter på rattkransen: mittradie 0,1495 m, rörradie 0,0155 m.
import json, math, struct, sys
import numpy as np

WHEEL_C = np.array([0.16, 0.78, -0.31]); TILT = -0.262; RIM_R = 0.1495; RIM_T = 0.0155

class Mesh:
    def __init__(s): s.P = []; s.N = []; s.I = []
    def tri(s, a, b, c, n=None):
        a, b, c = map(np.asarray, (a, b, c))
        if n is None:
            n = np.cross(b - a, c - a); l = np.linalg.norm(n); n = n / l if l > 1e-12 else np.array([0, 1, 0])
        k = len(s.P); s.P += [a, b, c]; s.N += [n, n, n]; s.I += [k, k + 1, k + 2]
    def quad(s, a, b, c, d): s.tri(a, b, c); s.tri(a, c, d)
    def smooth(s, P, N, I):  # färdiga hörn med egna normaler (rör, skivor, torus)
        k = len(s.P); s.P += list(P); s.N += list(N); s.I += [k + i for i in I]

def obox(m, c, ax, h):
    """Låda med mitt c, axlar ax = (u, v, w) (enhetsvektorer) och halva mått h = (hu, hv, hw)."""
    c = np.asarray(c, float); u, v, w = (np.asarray(a, float) for a in ax); hu, hv, hw = h
    p = lambda i, j, k: c + i * hu * u + j * hv * v + k * hw * w
    for (a, b, cc, d) in [((1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)), ((-1,-1,1),(-1,1,1),(-1,1,-1),(-1,-1,-1)),
                          ((-1,1,-1),(-1,1,1),(1,1,1),(1,1,-1)), ((-1,-1,1),(-1,-1,-1),(1,-1,-1),(1,-1,1)),
                          ((-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)), ((1,-1,-1),(-1,-1,-1),(-1,1,-1),(1,1,-1))]:
        m.quad(p(*a), p(*b), p(*cc), p(*d))

def box(m, x0, x1, y0, y1, z0, z1):
    obox(m, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), ((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2))

def frame(d):
    d = np.asarray(d, float); d = d / np.linalg.norm(d); t = np.array([0, 1, 0]) if abs(d[1]) < 0.9 else np.array([1, 0, 0])
    a = np.cross(d, t); a /= np.linalg.norm(a); return d, a, np.cross(d, a)

def tube(m, a, b, r, n=10, caps=True):
    a, b = np.asarray(a, float), np.asarray(b, float); d, u, v = frame(b - a); P, N, I = [], [], []
    for i in range(n + 1):
        t = 2 * math.pi * i / n; nn = math.cos(t) * u + math.sin(t) * v
        P += [a + r * nn, b + r * nn]; N += [nn, nn]
    for i in range(n): I += [2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3]
    m.smooth(P, N, I)
    if caps:
        for c, s in ((a, -1), (b, 1)): disc(m, c, d * s, r, n)

def disc(m, c, nrm, r, n=24):
    c = np.asarray(c, float); d, u, v = frame(nrm); P = [c]; N = [d]; I = []
    for i in range(n + 1): t = 2 * math.pi * i / n; P.append(c + r * (math.cos(t) * u + math.sin(t) * v)); N.append(d)
    for i in range(n): I += [0, i + 1, i + 2]
    m.smooth(P, N, I)

def ring(m, c, nrm, r0, r1, n=24):
    c = np.asarray(c, float); d, u, v = frame(nrm); P, N, I = [], [], []
    for i in range(n + 1):
        t = 2 * math.pi * i / n; e = math.cos(t) * u + math.sin(t) * v; P += [c + r0 * e, c + r1 * e]; N += [d, d]
    for i in range(n): I += [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]
    m.smooth(P, N, I)

def torus_x(m, R, r, x=0.0, n=40, k=10):
    """Rattkransen: torus runt x-axeln."""
    P, N, I = [], [], []
    for i in range(n + 1):
        a = 2 * math.pi * i / n; e = np.array([0, math.cos(a), math.sin(a)])
        for j in range(k + 1):
            b = 2 * math.pi * j / k; nn = math.cos(b) * e + math.sin(b) * np.array([1, 0, 0])
            P.append(np.array([x, 0, 0]) + R * e + r * nn); N.append(nn)
    for i in range(n):
        for j in range(k):
            p0 = i * (k + 1) + j; p1 = p0 + k + 1; I += [p0, p1, p0 + 1, p0 + 1, p1, p1 + 1]
    m.smooth(P, N, I)

def strap(m, a, b, w, side, t=0.004):
    """Bälte: tunt band från a till b, bredd w, med bredden längs side."""
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.linalg.norm(d); d /= L
    s = np.asarray(side, float); s = s - d * np.dot(s, d); s /= np.linalg.norm(s); obox(m, (a + b) / 2, (d, s, np.cross(d, s)), (L / 2, w / 2, t))

# ---------------------------------------------------------------- delarna
G = {}  # nod → material → Mesh
def M(node, mat): return G.setdefault(node, {}).setdefault(mat, Mesh())

# --- karossen inifrån (shell, lackfärg) ---
sh = M('shell', 'shell')
box(sh, -1.85, 0.02, 1.285, 1.305, -0.80, 0.88)                       # taket
for zs, zo in ((-0.83, -0.81), (0.89, 0.91)):                          # sidorna: dörrarna under bältlinjen, stolparna och takkanten
    box(sh, -1.95, 0.62, 0.22, 0.30, zs, zo)                           # tröskel
    box(sh, -1.95, -0.55, 0.30, 0.86, zs, zo)                          # bakre sidan
    box(sh, -0.55, -0.47, 0.86, 1.29, zs, zo)                          # B-stolpen
    box(sh, -1.95, -1.35, 0.86, 1.29, zs, zo)                          # C-stolpen
    box(sh, -1.35, -0.55, 1.20, 1.29, zs, zo)                          # takkant bak
    box(sh, -0.47, 0.02, 1.22, 1.29, zs, zo)                           # takkant fram
z0w, z1w = -0.68, 0.76
for zA, zB in ((-0.80, z0w), (z1w, 0.88)):                             # A-stolparna längs framrutan
    sh.quad((0.56, 0.86, zA), (0.56, 0.86, zB), (0.0, 1.29, zB), (0.0, 1.29, zA))
    sh.quad((0.56, 0.86, zA), (0.0, 1.29, zA), (0.0, 1.29, zB), (0.56, 0.86, zB))
sh.quad((0.56, 0.855, -0.80), (1.42, 0.79, -0.80), (1.42, 0.79, 0.88), (0.56, 0.855, 0.88))   # motorhuven (syns genom rutan)
sh.quad((1.42, 0.79, -0.80), (1.42, 0.70, -0.80), (1.42, 0.70, 0.88), (1.42, 0.79, 0.88))
box(sh, -2.05, -1.85, 0.75, 0.80, -0.80, 0.88)                         # hatthyllan
sh.quad((-1.85, 1.29, -0.70), (-2.08, 0.95, -0.70), (-2.08, 0.95, 0.78), (-1.85, 1.29, 0.78))  # bakluckans insida runt rutan
for zA, zB in ((-0.80, -0.66), (0.74, 0.88)): box(sh, -2.10, -1.85, 0.80, 1.29, zA, zB)

# --- framrutan (glas; spelet använder formen för rutsmutsen) ---
ws = M('windshield', 'glass')
for i in range(4):
    a0, a1 = i / 4, (i + 1) / 4
    p = lambda a, z: (0.55 - 0.54 * a, 0.872 + 0.40 * a - 0.03 * math.sin(math.pi * a), z)
    ws.quad(p(a0, z0w), p(a1, z0w), p(a1, z1w), p(a0, z1w))

# --- golvet, tunneln, torpedväggen ---
fl = M('floor', 'floor')
box(fl, -1.95, 0.55, 0.19, 0.21, -0.81, 0.89)
fl.quad((0.55, 0.21, -0.81), (0.55, 0.21, 0.89), (0.78, 0.46, 0.89), (0.78, 0.46, -0.81))      # fotutrymmets lutning
box(fl, 0.76, 0.80, 0.46, 0.66, -0.81, 0.89)                          # torpedväggen
box(fl, -1.30, 0.62, 0.21, 0.34, -0.06, 0.17)                         # kardantunneln
for x in (-0.80, 0.50):                                               # burens fästplattor
    for z in (-0.66, 0.74): box(fl, x - 0.07, x + 0.07, 0.21, 0.225, z - 0.07, z + 0.07)

# --- instrumentbrädan ---
dk = M('dash', 'dash')
box(dk, 0.335, 0.64, 0.60, 0.84, -0.78, 0.86)                         # själva brädan (bakom mätartavlorna)
dk.quad((0.30, 0.84, -0.78), (0.30, 0.84, 0.86), (0.56, 0.875, 0.86), (0.56, 0.875, -0.78))    # ovansidan upp mot rutan
dk.quad((0.30, 0.84, -0.78), (0.56, 0.875, -0.78), (0.56, 0.875, 0.86), (0.30, 0.84, 0.86))
box(dk, 0.245, 0.37, 0.845, 0.875, -0.47, -0.07)                       # mätarhuven
box(dk, 0.322, 0.34, 0.70, 0.845, -0.47, -0.07)                       # mätarpanelen bakom tavlorna
box(dk, 0.33, 0.58, 0.30, 0.60, -0.06, 0.18)                          # mittkonsolen
box(dk, 0.36, 0.64, 0.66, 0.78, 0.22, 0.78)                           # handskfacket
tube(dk, WHEEL_C + 0.07 * np.array([math.cos(TILT), math.sin(TILT), 0]), WHEEL_C + 0.33 * np.array([math.cos(TILT), math.sin(TILT), 0]), 0.034, 12)  # rattstången
box(dk, 0.06, 0.08, 1.165, 1.21, -0.10, 0.10)                         # backspegeln
box(M('dash', 'chrome'), 0.057, 0.06, 1.17, 1.205, -0.095, 0.095)    # spegelglaset
tube(dk, (0.075, 1.21, 0.0), (0.04, 1.285, 0.0), 0.007, 6)

# mätartavlorna (svarta med vit ring) precis bakom spelets visare
gz = M('dash', 'gauge'); gr = M('dash', 'chrome')
for (x, y, z, r) in ((0.304, 0.769, -0.398, 0.050), (0.31, 0.798, -0.215, 0.060), (0.312, 0.806, -0.299, 0.034), (0.312, 0.806, -0.133, 0.034)):
    disc(gz, (x + 0.006, y, z), (-1, 0, 0), r)
    ring(gr, (x + 0.005, y, z), (-1, 0, 0), r, r + 0.006)

# brytarpanelen och huvudströmbrytaren på mittkonsolen
sw = M('dash', 'switch')
for i in range(5): box(sw, 0.318, 0.332, 0.54, 0.565, -0.03 + i * 0.04, -0.005 + i * 0.04)
red = M('misc', 'red')
disc(red, (0.326, 0.47, 0.06), (-1, 0, 0), 0.028)                      # huvudströmbrytaren
ring(M('misc', 'yellow'), (0.327, 0.47, 0.06), (-1, 0, 0), 0.028, 0.040)

# --- stolen (skålstol) och bältena ---
st = M('seat', 'seat'); sf = M('seat', 'fabric')
zc = -0.31
box(st, -0.62, -0.08, 0.24, 0.34, zc - 0.26, zc + 0.26)               # sitsens skal
box(sf, -0.58, -0.10, 0.34, 0.37, zc - 0.19, zc + 0.19)               # dynan
for s in (-1, 1): box(st, -0.62, -0.08, 0.34, 0.45, zc + s * 0.255 - 0.03, zc + s * 0.255 + 0.03)  # sidostöd sits
bk = math.radians(14); up = np.array([-math.sin(bk), math.cos(bk), 0]); fw = np.array([math.cos(bk), math.sin(bk), 0]); zz = np.array([0, 0, 1])
c0 = np.array([-0.66, 0.36, zc]) + up * 0.36
obox(st, c0, (fw, up, zz), (0.045, 0.37, 0.26))                       # ryggens skal
obox(sf, c0 + fw * 0.05, (fw, up, zz), (0.012, 0.30, 0.18))           # ryggens dyna
for s in (-1, 1):
    obox(st, c0 + fw * 0.08 + zz * s * 0.235, (fw, up, zz), (0.07, 0.33, 0.025))         # sidostöd rygg
    obox(st, c0 + up * 0.30 + fw * 0.09 + zz * s * 0.13, (fw, up, zz), (0.07, 0.07, 0.02))  # huvudstödets vingar
belt = M('seat', 'belt')
top = c0 + up * 0.30 + fw * 0.06; buckle = np.array([-0.30, 0.40, zc])
for s in (-1, 1):
    strap(belt, (-0.80, 0.95, zc + s * 0.11), top + zz * s * 0.11, 0.05, zz)              # axelbälten över ryggen
    strap(belt, top + zz * s * 0.11, buckle + np.array([0.02, 0.06, s * 0.06]), 0.05, zz)
    strap(belt, (-0.45, 0.36, zc + s * 0.24), buckle + np.array([0, 0, s * 0.04]), 0.05, (0, 1, 0))  # höftbälten
strap(belt, (-0.25, 0.36, zc), buckle, 0.05, zz)                       # grenbältet
box(M('seat', 'chrome'), buckle[0] - 0.03, buckle[0] + 0.03, buckle[1] - 0.01, buckle[1] + 0.03, zc - 0.045, zc + 0.045)

# --- dörrarnas insida ---
tr = M('trim', 'trim')
for zA, zB in ((-0.81, -0.785), (0.865, 0.89)):
    box(tr, -0.50, 0.55, 0.24, 0.84, zA, zB)
    box(tr, -0.20, 0.30, 0.56, 0.60, zA - 0.03 if zA < 0 else zA, zB if zA < 0 else zB + 0.03)  # armstöd / handtag

# --- buren (störtbur): huvudbåge, främre bågar längs A-stolparna, takkryss, dörrbågar, bakre stag ---
cg = M('cage', 'cage'); R = 0.021
LB, LT, RT, RB = (-0.80, 0.215, -0.66), (-0.80, 1.22, -0.62), (-0.80, 1.22, 0.70), (-0.80, 0.215, 0.74)
FL0, FL1, FL2 = (0.50, 0.215, -0.66), (0.46, 0.86, -0.66), (0.04, 1.245, -0.62)
FR0, FR1, FR2 = (0.50, 0.215, 0.74), (0.46, 0.86, 0.74), (0.04, 1.245, 0.70)
for a, b in ((LB, LT), (LT, RT), (RT, RB), (LB, RT),                   # huvudbågen med diagonal
             (FL0, FL1), (FL1, FL2), (FR0, FR1), (FR1, FR2), (FL2, FR2),   # främre bågen
             (FL2, LT), (FR2, RT), (FL2, RT), (FR2, LT),                # takbalkar och takkryss
             ((-0.80, 0.30, -0.70), (0.48, 0.62, -0.70)), ((-0.80, 0.62, -0.70), (0.48, 0.30, -0.70)),  # dörrbågar förarsidan (X)
             ((-0.80, 0.45, 0.76), (0.48, 0.45, 0.76)),                # dörrbåge passagerarsidan
             ((-0.80, 0.95, -0.64), (-0.80, 0.95, 0.72)),              # bältesstaget
             (LT, (-1.60, 0.40, -0.62)), (RT, (-1.60, 0.40, 0.70))):    # bakre stag
    tube(cg, a, b, R, 10)

# --- pedaler, växelspak, handbroms, brandsläckare ---
pd = M('misc', 'chrome')
for z in (-0.44, -0.33, -0.22):
    box(pd, 0.60, 0.62, 0.27, 0.36, z - 0.035, z + 0.035)
    tube(pd, (0.61, 0.36, z), (0.66, 0.58, z), 0.008, 6)
blk = M('misc', 'black')
tube(blk, (0.06, 0.34, 0.05), (0.0, 0.60, 0.05), 0.010, 8)            # växelspaken
box(blk, -0.03, 0.03, 0.59, 0.65, 0.02, 0.08)                         # spakens knopp
box(blk, -0.02, 0.10, 0.34, 0.40, 0.00, 0.10)                         # damask
tube(blk, (-0.14, 0.34, 0.03), (-0.04, 0.74, 0.03), 0.012, 8)         # hydraulisk handbroms
box(M('misc', 'red'), -0.065, -0.015, 0.70, 0.78, 0.01, 0.05)         # handbromshandtaget
tube(M('misc', 'red'), (-0.20, 0.30, 0.40), (0.15, 0.30, 0.40), 0.055, 14)   # brandsläckaren på golvet
box(M('misc', 'chrome'), -0.25, 0.25, 0.24, 0.26, 0.33, 0.47)          # släckarens fäste

# ---------------------------------------------------------------- ratten (egen nod, i rattens system)
wm = M('wheel', 'rim'); wsp = M('wheel', 'spoke'); whb = M('wheel', 'hub')
torus_x(wm, RIM_R, RIM_T, 0.0, 48, 12)
for ang in (math.radians(90 + 25), math.radians(90 - 25), math.radians(270)):   # tre ekrar (rallyratt med djup skål)
    e = np.array([0, math.cos(ang), math.sin(ang)])
    a = np.array([0.045, 0, 0]) + e * 0.035; b = e * (RIM_R - 0.006)
    d = b - a; L = np.linalg.norm(d); d /= L; s = np.cross(d, (1, 0, 0)); s /= np.linalg.norm(s)
    obox(wsp, (a + b) / 2, (d, s, np.cross(d, s)), (L / 2, 0.016, 0.003))
tube(whb, (0.035, 0, 0), (0.075, 0, 0), 0.038, 16)                  # navet
disc(M('wheel', 'red'), (0.034, 0, 0), (-1, 0, 0), 0.026, 16)         # signalknappen

# ---------------------------------------------------------------- material och GLB
MAT = {  # namn: (färg RGBA, metallic, roughness)
    'shell': ((1, 1, 1, 1), 0, 0.6), 'glass': ((1, 1, 1, 0.08), 0, 0.05), 'floor': ((0.22, 0.22, 0.23, 1), 0, 0.9),
    'dash': ((0.11, 0.11, 0.12, 1), 0, 0.8), 'gauge': ((0.04, 0.04, 0.05, 1), 0, 0.5), 'chrome': ((0.70, 0.71, 0.73, 1), 0.8, 0.3),
    'switch': ((0.85, 0.85, 0.85, 1), 0, 0.5), 'red': ((0.78, 0.08, 0.06, 1), 0, 0.5), 'yellow': ((0.95, 0.78, 0.1, 1), 0, 0.5),
    'seat': ((0.07, 0.07, 0.08, 1), 0, 0.7), 'fabric': ((0.10, 0.16, 0.30, 1), 0, 0.95), 'belt': ((0.08, 0.28, 0.72, 1), 0, 0.9),
    'trim': ((0.20, 0.20, 0.21, 1), 0, 0.85), 'cage': ((0.80, 0.81, 0.82, 1), 0.6, 0.4), 'black': ((0.05, 0.05, 0.05, 1), 0, 0.6),
    'rim': ((0.05, 0.05, 0.06, 1), 0, 0.9), 'spoke': ((0.55, 0.56, 0.58, 1), 0.7, 0.35), 'hub': ((0.06, 0.06, 0.07, 1), 0, 0.6),
}

def build(out):
    mats = list(MAT); bin_ = bytearray(); views, accs, meshes, nodes = [], [], [], []
    def add_view(data, target):
        while len(bin_) % 4: bin_.append(0)
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data), 'target': target}); bin_.extend(data); return len(views) - 1
    tris = 0
    for node, parts in G.items():
        prims = []
        for mat, m in parts.items():
            if not m.I: continue
            P = np.array(m.P, np.float32); N = np.array(m.N, np.float32); N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]
            I = np.array(m.I, np.uint32); tris += len(I) // 3
            vp = add_view(P.tobytes(), 34962); accs.append({'bufferView': vp, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()}); ap = len(accs) - 1
            vn = add_view(N.astype(np.float32).tobytes(), 34962); accs.append({'bufferView': vn, 'componentType': 5126, 'count': len(N), 'type': 'VEC3'}); an = len(accs) - 1
            vi = add_view(I.tobytes(), 34963); accs.append({'bufferView': vi, 'componentType': 5125, 'count': len(I), 'type': 'SCALAR'}); ai = len(accs) - 1
            prims.append({'attributes': {'POSITION': ap, 'NORMAL': an}, 'indices': ai, 'material': mats.index(mat)})
        meshes.append({'name': node, 'primitives': prims}); nodes.append({'name': node, 'mesh': len(meshes) - 1})
    materials = []
    for k in mats:
        c, met, rough = MAT[k]; mt = {'name': k, 'pbrMetallicRoughness': {'baseColorFactor': list(c), 'metallicFactor': met, 'roughnessFactor': rough}, 'doubleSided': True}
        if c[3] < 1: mt['alphaMode'] = 'BLEND'
        materials.append(mt)
    gl = {'asset': {'version': '2.0', 'generator': 'rokkikraft tools/kupe/kupe.py',
                    'extras': {'title': 'Rokkikraft-kupé', 'author': 'Rokkikraft (egen modell, byggd från grunden i tools/kupe/kupe.py)', 'license': 'Rokkikraft – egen', 'wheelTilt': TILT}},
          'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': materials,
          'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    js = json.dumps(gl, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    while len(bin_) % 4: bin_.append(0)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total)); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bytes(bin_))
    print(out, f'{total // 1024} KB', tris, 'trianglar', {n: sum(len(m.I) // 3 for m in p.values()) for n, p in G.items()})

if __name__ == '__main__': build(sys.argv[1] if len(sys.argv) > 1 else '/tmp/m/models/cabin.glb')
