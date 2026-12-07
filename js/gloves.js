// Förarens racinghandskar och underarmar i förar- och i-bil-vyn (three.js, mjuka former i stället för lådor).
// Rattens koordinater (samma som steerWheelMesh): origo i rattens mitt, x = rattstången mot instrumentbrädan, y upp, z höger,
// kransen ligger i planet x = 0. Handskarna sitter på ratten och vrids med den; underarmarna går från handlederna till
// armbågarna, som står still i bilen, så armarna följer med när man styr i stället för att snurra runt rattstången.
const T = () => window.THREE;

// färger: svart mocka, mörkgrå vadderade knogskydd, röd handryggspanel med vit logga, röd/vit muddkant
const COL = { glove: 0x1f2125, pad: 0x43464e, panel: 0x30333a, accent: 0xc8222b, white: 0xe8ebee, suit: 0x1c2131 };
let MATS = null;
function mats() {
  if (MATS) return MATS; const THREE = T(), P = (c, sh, sp) => new THREE.MeshPhongMaterial({ color: c, shininess: sh, specular: sp });
  return MATS = { glove: P(COL.glove, 16, 0x1d1f23), pad: P(COL.pad, 34, 0x2e3034), panel: P(COL.panel, 24, 0x26282c), accent: P(COL.accent, 24, 0x2a2020), white: P(COL.white, 12, 0x161616),
    suit: new THREE.MeshLambertMaterial({ color: COL.suit, side: THREE.DoubleSide }) };
}

// Superellipsoid ("rundad låda"): halvaxlarna a (x), b (y), c (z); e < 1 ger plattare sidor. taper smalnar av y-bredden mot −x.
function blob(a, b, c, e = 0.55, taper = 0) {
  const THREE = T(), g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position, nr = g.attributes.normal;
  const sp = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - taper * (1 - x) * 0.5;
    p.setXYZ(i, sp(x, e) * a, sp(y, e) * b * k, sp(z, e) * c);
    const nx = sp(x, 2 - e) / a, ny = sp(y, 2 - e) / (b * k), nz = sp(z, 2 - e) / c, l = Math.hypot(nx, ny, nz) || 1; // ytans normal räknas exakt (ingen söm)
    nr.setXYZ(i, nx / l, ny / l, nz / l);
  }
  return g;
}

// Rör längs en mjuk kurva genom punkterna, med egen radie i varje punkt och rundade ändar (fingrar, tumme, mudd, ärm)
function sweep(pts, rad, { seg = 36, rs = 16, cap0 = true, cap1 = true, m = 6 } = {}) {
  const THREE = T(), V = THREE.Vector3, curve = new THREE.CatmullRomCurve3(pts.map(p => new V(p[0], p[1], p[2])), false, 'centripetal');
  const rAt = t => { const f = t * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(f)); return rad[i] + (rad[i + 1] - rad[i]) * (f - i); };
  const C = [], Tn = [], R = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg; C.push(curve.getPoint(t)); Tn.push(curve.getTangent(t).normalize()); R.push(rAt(t)); }
  // ramar som följer kurvan utan att vridas (parallell förflyttning)
  const N = new V(0, 1, 0); if (Math.abs(N.dot(Tn[0])) > 0.9) N.set(1, 0, 0); N.addScaledVector(Tn[0], -N.dot(Tn[0])).normalize();
  const F = []; for (let i = 0; i <= seg; i++) { const t = Tn[i]; N.addScaledVector(t, -N.dot(t)).normalize(); F.push([N.clone(), t.clone().cross(N).normalize()]); }
  const rings = []; // [mitt, N, B, radie, cos, sin, axel]
  if (cap0) for (let j = m; j >= 1; j--) { const a = j / m * Math.PI / 2; rings.push([C[0].clone().addScaledVector(Tn[0], -R[0] * Math.sin(a)), F[0][0], F[0][1], R[0] * Math.cos(a), Math.cos(a), -Math.sin(a), Tn[0]]); }
  for (let i = 0; i <= seg; i++) rings.push([C[i], F[i][0], F[i][1], R[i], 1, 0, Tn[i]]);
  if (cap1) for (let j = 1; j <= m; j++) { const a = j / m * Math.PI / 2, s = seg; rings.push([C[s].clone().addScaledVector(Tn[s], R[s] * Math.sin(a)), F[s][0], F[s][1], R[s] * Math.cos(a), Math.cos(a), Math.sin(a), Tn[s]]); }
  const pos = [], nor = [], idx = [], d = new V();
  for (const [c, n, b, r, ca, sa, t] of rings) for (let j = 0; j <= rs; j++) {
    const f = j / rs * Math.PI * 2; d.copy(n).multiplyScalar(Math.cos(f)).addScaledVector(b, Math.sin(f));
    pos.push(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); d.multiplyScalar(ca).addScaledVector(t, sa).normalize(); nor.push(d.x, d.y, d.z);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < rs; j++) { const a = k * (rs + 1) + j, b = a + rs + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// Mesh med egna axlar: X, Y (vinkelräta enhetsvektorer) och Z = X × Y, placerad i p
function placed(geo, mat, p, X, Y) {
  const THREE = T(), Z = X.clone().cross(Y).normalize(), Yo = Z.clone().cross(X).normalize(), m = new THREE.Mesh(geo, mat);
  m.matrix.makeBasis(X, Yo, Z).setPosition(p); m.matrixAutoUpdate = false; m.frustumCulled = false; return m;
}

// Två handskar som greppar kransen kl. 9 och kl. 3 med tummarna över ekrarna.
// R = kransens mittradie, rr = kransrörets radie, x0 = kransens mitt längs rattstången. Returnerar { group, wrists }.
export function buildGloves({ R = 0.16, rr = 0.019, x0 = 0 } = {}) {
  const THREE = T(), V = THREE.Vector3, M = mats(), g = new THREE.Group(), wrists = [], fw = new V(1, 0, 0);
  g.name = 'handskar';
  for (const side of [-1, 1]) { // −1 = vänster hand (kl. 9), +1 = höger hand (kl. 3)
    const sg = side, th0 = (side < 0 ? Math.PI : 0) + sg * 0.012 / R; // greppets mitt 12 mm ovanför ekern
    // lokal ram i kransen: c = kransrörets mitt, n = utåt från rattens mitt, tu = uppåt längs kransen
    const frame = th => ({ c: new V(x0, Math.sin(th) * R, Math.cos(th) * R), n: new V(0, Math.sin(th), Math.cos(th)), tu: new V(0, Math.cos(th), -Math.sin(th)).multiplyScalar(sg) });
    const F0 = frame(th0), P = (F, u, w, s = 0) => F.c.clone().addScaledVector(fw, u).addScaledVector(F.n, w).addScaledVector(F.tu, s);
    // handryggen: från handleden bakom kransen fram till knogarna på kransens utsida (handflatan vilar mot kransen)
    const Wp = P(F0, -0.074, rr + 0.012), Kp = P(F0, -0.004, rr + 0.019), d = Kp.clone().sub(Wp), len = d.length(); d.normalize();
    const dors = F0.n.clone().addScaledVector(d, -F0.n.dot(d)).normalize(); // handryggens normal (utåt)
    const a = len / 2 + 0.011, cT = 0.0165, mid = Wp.clone().add(Kp).multiplyScalar(0.5).addScaledVector(d, 0.005);
    g.add(placed(blob(a, 0.044, cT, 0.5, 0.3), M.glove, mid, d, F0.tu));
    // handflatans kant som täcker kransens baksida (det man ser av greppet bakifrån)
    g.add(placed(blob(0.024, 0.036, 0.0115, 0.6), M.glove, P(F0, -(rr + 0.0075), 0.003, -0.008), F0.n, F0.tu));
    // röd handryggspanel med vit logga, vadderad knogrygg tvärs över knogarna
    const top = mid.clone().addScaledVector(dors, cT * 0.8);
    g.add(placed(blob(0.026, 0.029, 0.0048, 0.42, 0.18), M.accent, top.clone().addScaledVector(d, -0.006), d, F0.tu));
    const lx = d.clone().multiplyScalar(Math.cos(0.42)).addScaledVector(F0.tu, Math.sin(0.42)), ly = F0.tu.clone().multiplyScalar(Math.cos(0.42)).addScaledVector(d, -Math.sin(0.42));
    g.add(placed(blob(0.017, 0.0042, 0.0016, 0.35), M.white, top.clone().addScaledVector(d, -0.006).addScaledVector(dors, 0.0042), lx, ly));
    g.add(placed(blob(0.0095, 0.037, 0.0056, 0.5), M.pad, mid.clone().addScaledVector(d, a * 0.56).addScaledVector(dors, cT * 0.74), d, F0.tu));
    // röd kantlist längs handens ovansida (pekfingersidan), syns bra från förarplatsen
    g.add(placed(sweep([0, 0.35, 0.7, 1].map(k => Wp.clone().lerp(Kp, k).addScaledVector(F0.tu, 0.031 + 0.011 * k).addScaledVector(dors, 0.0045).addScaledVector(d, 0.004).toArray()), [0.0028, 0.0028, 0.0028, 0.0026], { seg: 16, rs: 8, m: 3 }), M.accent, new V(), new V(1, 0, 0), new V(0, 1, 0)));
    // fyra fingrar som följer kransens krökning och sluter sig runt den framifrån (pekfingret överst, lillfingret nederst)
    for (const [s, rf, end] of [[0.031, 0.0102, 160], [0.0105, 0.0106, 170], [-0.0105, 0.0101, 160], [-0.0300, 0.0089, 143]]) {
      const F = frame(th0 + sg * s / R), ring = (psi, rho) => [rho * Math.sin(psi * Math.PI / 180), rho * Math.cos(psi * Math.PI / 180)];
      const ro = rr + rf, uv = [[-0.022, rr + 0.014], [-0.006, ro + 0.0075], ring(22, ro + 0.0025), ring(58, ro + 0.0009), ring(94, ro + 0.0006), ring(128, ro + 0.0004), ring(end, ro + 0.0002)];
      g.add(placed(sweep(uv.map(([u, w]) => P(F, u, w).toArray()), [1.15, 1.12, 1.0, 1.06, 0.98, 1.02, 0.9].map(k => k * rf), { seg: 40, cap0: false }), M.glove, new V(), new V(1, 0, 0), new V(0, 1, 0)));
      // vadderat skydd på varje fingers första led och ett litet vid mellanleden
      for (const [psi, aa, bb, cc, mt] of [[24, 0.0105, 0.0078, 0.0042, M.pad], [76, 0.0062, 0.0064, 0.0030, M.panel]]) {
        const ps = psi * Math.PI / 180, rad = fw.clone().multiplyScalar(Math.sin(ps)).addScaledVector(F.n, Math.cos(ps)), tan = fw.clone().multiplyScalar(Math.cos(ps)).addScaledVector(F.n, -Math.sin(ps));
        g.add(placed(blob(aa, bb, cc, 0.5), mt, F.c.clone().addScaledVector(rad, ro + rf * 0.78), tan, F.tu));
      }
    }
    // tummen: från handens insida över kransens baksida och in längs ekern
    const th = [[-0.058, rr + 0.002, 0.026], [-0.040, rr - 0.003, 0.033], [-rr - 0.013, -0.004, 0.032], [-rr - 0.008, -rr - 0.014, 0.026], [-0.009, -rr - 0.036, 0.020]];
    const thR = [0.0135, 0.0130, 0.0122, 0.0114, 0.0106], up = F0.tu.clone().multiplyScalar(0.72).addScaledVector(fw, -0.69).normalize();
    g.add(placed(sweep(th.map(([u, w, s]) => P(F0, u, w, s).toArray()), thR, { seg: 36, cap0: false }), M.glove, new V(), new V(1, 0, 0), new V(0, 1, 0)));
    // röd söm längs tummens ovansida (den sida föraren ser)
    g.add(placed(sweep(th.slice(1).map(([u, w, s], i) => P(F0, u, w, s).addScaledVector(up, thR[i + 1] * 0.93).toArray()), [0.0026, 0.0026, 0.0026, 0.0024], { seg: 24, rs: 8, m: 3 }), M.accent, new V(), new V(1, 0, 0), new V(0, 1, 0)));
    wrists.push(P(F0, -0.080, rr + 0.010, -0.002));
  }
  g.traverse(o => { o.frustumCulled = false; });
  return { group: g, wrists };
}

// Underarmen: ärm (enhetslängd längs +y, sträcks till rätt längd varje bild) + handskens krage (fast längd, slutar i handleden)
export const CUFF_L = 0.068;
export function buildForearm() {
  const THREE = T(), M = mats(), cuff = new THREE.Group();
  const sleeve = new THREE.Mesh(sweep([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], [0.043, 0.040, 0.042, 0.039, 0.040, 0.037, 0.036], { seg: 30, cap0: false, cap1: false }), M.suit);
  // kragen vidgar sig mot ärmen (krage över overallen), röd rand och vit kant
  const rC = y => 0.0335 + (0.0425 - 0.0335) * Math.pow(Math.max(0, 1 - y / CUFF_L), 1.6);
  const ys = [-0.003, 0, 0.004, 0.012, 0.024, 0.040, 0.056, CUFF_L];
  cuff.add(new THREE.Mesh(sweep(ys.map(y => [0, y, 0]), ys.map((y, i) => i ? rC(y) : 0.035), { seg: 28, cap0: false, cap1: true }), M.glove));
  const band = (y0, y1, add, mt) => cuff.add(new THREE.Mesh(sweep([[0, y0, 0], [0, (y0 + y1) / 2, 0], [0, y1, 0]], [rC(y0) + add, rC((y0 + y1) / 2) + add, rC(y1) + add], { seg: 4, cap0: false, cap1: false, rs: 20 }), mt));
  band(0.010, 0.021, 0.0013, M.accent); band(0.0, 0.0032, 0.0016, M.white);
  for (const o of [sleeve, cuff]) { o.matrixAutoUpdate = false; o.frustumCulled = false; o.traverse(c => { c.frustumCulled = false; }); }
  return { sleeve, cuff };
}

// Armbågarna i bilens koordinater (x fram, y upp, z höger): där 3D-förarens ärmar slutar (förarfilen) resp. den enkla förarens överarmar
export const ELBOW_GLB = [[-0.165, 0.660, -0.520], [-0.165, 0.650, -0.150]];
export const ELBOW_SIMPLE = [[0.0, 0.775, -0.44], [0.0, 0.765, -0.19]];

// Ställer underarmarna mellan handlederna (rattens matris wm, kolumnvis array) och armbågarna (bilens matris bm)
const _t = {};
export function poseArms(arms, wm, bm, wrists, elbows) {
  const THREE = T(), on = !!(arms && wm && bm && wrists); if (arms) for (const a of arms) { a.sleeve.visible = on; a.cuff.visible = on; } if (!on) return;
  const W = _t.W ||= new THREE.Matrix4(), B = _t.B ||= new THREE.Matrix4(), w = _t.w ||= new THREE.Vector3(), e = _t.e ||= new THREE.Vector3(), d = _t.d ||= new THREE.Vector3(),
    q = _t.q ||= new THREE.Quaternion(), Y = _t.Y ||= new THREE.Vector3(0, 1, 0), s = _t.s ||= new THREE.Vector3(), cs = _t.cs ||= new THREE.Vector3();
  W.fromArray(wm); B.fromArray(bm);
  arms.forEach((a, i) => {
    w.copy(wrists[i]).applyMatrix4(W); e.fromArray(elbows[i]).applyMatrix4(B); d.subVectors(w, e); const L = d.length(); if (L < 1e-4) return; d.multiplyScalar(1 / L);
    q.setFromUnitVectors(Y, d); cs.copy(w).addScaledVector(d, -CUFF_L);
    a.cuff.matrix.compose(cs, q, s.set(1, 1, 1));
    a.sleeve.matrix.compose(e, q, s.set(1, Math.max(0.02, L - CUFF_L + 0.012), 1));
  });
}

// Tar bort 3D-förarens egna underarmar och händer (de sitter inte på ratten); body = förarens kropp, redan placerad i bilen
export function trimDriverArms(body, xMin = -0.135, yMin = 0.56) {
  const THREE = T(), v = new THREE.Vector3(); body.updateMatrix();
  body.traverse(m => {
    if (!m.isMesh || !m.geometry?.attributes?.position) return; const g = m.geometry.clone(), p = g.attributes.position, Mx = new THREE.Matrix4().multiplyMatrices(body.matrix, m.matrix);
    const arm = new Uint8Array(p.count); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(Mx); arm[i] = v.x > xMin && v.y > yMin ? 1 : 0; }
    const src = g.index ? g.index.array : null, n = src ? src.length : p.count, keep = [];
    for (let t = 0; t < n; t += 3) { const i0 = src ? src[t] : t, i1 = src ? src[t + 1] : t + 1, i2 = src ? src[t + 2] : t + 2; if (!(arm[i0] && arm[i1] && arm[i2])) keep.push(i0, i1, i2); }
    g.setIndex(keep); m.geometry = g;
  });
}
