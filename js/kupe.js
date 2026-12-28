// Karossen inifrån, till förarvyn och i-bil-vyn: golv, trösklar, dörrar med stomme och handtag, bakre sidor, fönsterramar, stolpar, tak med
// takbågar, hatthylla, bakvägg och bakruta. Kupen.glb innehåller bara instrumentbrädan, stolen, buren och golvet på förarens sida.
// Allt är en enda mesh med hörnfärger (ett ritanrop). Koordinater som kupén: x fram, y upp, z höger; föraren sitter vid z ≈ −0,31.
const T = () => window.THREE;
export function buildInterior(col, gh) {
  const THREE = T(), pos = [], clr = [], xA = gh?.wsBase?.[0] ?? 0.745, yA = gh?.wsBase?.[1] ?? 0.912, yw = yA + 0.015;
  const L = 0.30 * col.r + 0.59 * col.g + 0.11 * col.b, k0 = L < 0.16 ? 0.35 : 0.07, P = [col.r, col.g, col.b].map(v => Math.min(1, Math.max(0.07, v + (0.42 - v) * k0) * 1.2)); // lacken inifrån: aldrig kolsvart, lite ljusare (kupén ligger i skugga)
  const c = k => P.map(v => Math.min(1, v * k)), grey = k => [0.42 * k, 0.43 * k, 0.45 * k], black = [0.055, 0.057, 0.062], rubber = [0.03, 0.03, 0.033];
  const tri = (a, b, d, q) => { pos.push(...a, ...b, ...d); clr.push(...q, ...q, ...q); }, quad = (a, b, d, e, q) => { tri(a, b, d, q); tri(a, d, e, q); };
  const box = (x0, x1, y0, y1, z0, z1, q) => { const v = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0], s = q.map(u => u * 0.72), t = q.map(u => Math.min(1, u * 1.12));
    quad(v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0), q); quad(v(0, 0, 1), v(0, 1, 1), v(1, 1, 1), v(1, 0, 1), q); quad(v(0, 1, 0), v(1, 1, 0), v(1, 1, 1), v(0, 1, 1), t); quad(v(0, 0, 0), v(0, 0, 1), v(1, 0, 1), v(1, 0, 0), s); quad(v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1), s); quad(v(1, 0, 0), v(1, 0, 1), v(1, 1, 1), v(1, 1, 0), s); };
  // balk mellan två punkter (w = bredd längs bilen, d = tjocklek inåt)
  const beam = (a, b, w, d, q) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), n = D.clone().normalize(), z = new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize(), x = new THREE.Vector3().crossVectors(n, z).multiplyScalar(w / 2); z.multiplyScalar(d / 2);
    const v = (t, i, j) => A.clone().addScaledVector(D, t).addScaledVector(x, i).addScaledVector(z, j).toArray(), R = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const [i, j] = R[k], [m, o] = R[(k + 1) % 4]; quad(v(0, i, j), v(0, m, o), v(1, m, o), v(1, i, j), q.map(u => u * (k & 1 ? 0.8 : 1))); } };
  const zL = -0.80, zR = 0.745, yF = 0.105, yR = 1.285, xF = xA - 0.05, xT = 0.13, xB = -0.76, xC = -1.24, xE = -1.64, zc = (zL + zR) / 2;
  // ---------- golv: plåt med präglade spår från torpeden till bakvagnen, trösklar och tunnel ----------
  quad([1.02, yF, zL], [xE, yF, zL], [xE, yF, zR], [1.02, yF, zR], grey(0.8)); quad([1.02, yF, zL], [1.10, 0.62, zL], [1.10, 0.62, zR], [1.02, yF, zR], grey(0.5)); quad([1.10, 0.62, zL], [1.06, yA - 0.04, zL], [1.06, yA - 0.04, zR], [1.10, 0.62, zR], grey(0.38));
  for (let z = 0.50; z < zR - 0.04; z += 0.075) box(-0.75, 0.80, yF, yF + 0.012, z, z + 0.03, grey(1.0));
  for (const [s, z] of [[-1, zL], [1, zR]]) { box(xE, 1.0, yF, 0.235, Math.min(z, z - s * 0.075), Math.max(z, z - s * 0.075), c(0.7)); }
  box(xC - 0.01, xC + 0.03, yF, 0.36, zL, zR, grey(0.72)); // steget upp mot bakvagnen
  quad([xC, 0.36, zL], [xE, 0.40, zL], [xE, 0.40, zR], [xC, 0.36, zR], grey(0.7));
  for (const z of [-0.45, 0.35]) box(xE + 0.02, xC - 0.03, 0.37, 0.40, z, z + 0.05, grey(0.95));
  // ---------- dörrar och bakre sidor ----------
  for (const [s, zo] of [[-1, zL], [1, zR]]) { const Z = (a, b) => { const p = zo - s * a, q = zo - s * b; return [Math.min(p, q), Math.max(p, q)]; }, D = (x0, x1, y0, y1, a, b, q) => box(x0, x1, y0, y1, ...Z(a, b), q), F = (x0, x1, y0, y1, d, q) => { const z = zo - s * d; quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], q); };
    F(xF + 0.42, xE, yF, yw, 0, c(0.62));                                                         // ytterplåten
    // framdörren: ram, tvärbalk, fördjupningar, rundade hörnplåtar, handtag och dragsnöre
    F(xB + 0.10, xF - 0.07, 0.29, 0.83, 0.004, c(0.44));
    D(xB + 0.02, xF, 0.235, 0.30, 0, 0.045, c(0.92)); D(xB + 0.02, xF, 0.825, yw, 0, 0.05, c(1)); D(xF - 0.08, xF, 0.30, 0.825, 0, 0.045, c(0.86)); D(xB + 0.02, xB + 0.11, 0.30, 0.825, 0, 0.045, c(0.86));
    D(xB + 0.11, xF - 0.08, 0.525, 0.585, 0, 0.032, c(0.95)); D(-0.10, -0.045, 0.30, 0.525, 0, 0.028, c(0.88)); D(0.20, 0.255, 0.585, 0.825, 0, 0.028, c(0.88));
    for (const [x, y, a, b] of [[xB + 0.11, 0.30, 1, 1], [xF - 0.08, 0.30, -1, 1], [xB + 0.11, 0.825, 1, -1], [xF - 0.08, 0.825, -1, -1]]) { const z = zo - s * 0.03; tri([x, y, z], [x + a * 0.075, y, z], [x, y + b * 0.075, z], c(0.84)); }
    D(0.30, 0.44, 0.755, 0.785, 0.02, 0.062, black); D(0.31, 0.43, 0.735, 0.80, 0.0, 0.03, rubber); D(0.02, 0.05, 0.845, 0.865, 0.05, 0.075, [0.55, 0.05, 0.04]); D(-0.28, 0.03, 0.848, 0.860, 0.05, 0.062, [0.55, 0.05, 0.04]);
    D(xB + 0.02, xF, yw, yw + 0.012, -0.004, 0.022, rubber); D(xF - 0.012, xF + 0.012, 0.235, yw, 0, 0.03, rubber); D(xB, xB + 0.022, 0.235, yw, 0, 0.03, rubber); // tätningslister och springor
    // framför dörren (torpedsidan) och bakre sidan med stag och hjulhus
    F(xF + 0.42, xF, yF, yw, 0.012, c(0.55)); D(xF + 0.16, xF + 0.20, 0.235, yw - 0.05, 0.01, 0.045, c(0.7));
    F(xB - 0.03, xE, 0.235, yw, 0.006, c(0.55)); D(xB - 0.10, xB, 0.235, yw, 0, 0.06, c(0.9)); D(xE, xB, yw - 0.075, yw, 0, 0.05, c(0.95)); beam([xB - 0.08, 0.28, zo - s * 0.03], [xC - 0.06, 0.82, zo - s * 0.03], 0.06, 0.04, c(0.85));
    for (let k = 0; k < 7; k++) { const a0 = Math.PI * k / 7, a1 = Math.PI * (k + 1) / 7, r = 0.30, X = a => -1.40 + Math.cos(a) * r, Y = a => 0.34 + Math.sin(a) * r * 0.95, z0 = zo, z1 = zo - s * 0.17; quad([X(a0), Y(a0), z0], [X(a1), Y(a1), z0], [X(a1), Y(a1), z1], [X(a0), Y(a0), z1], c(0.62 + 0.2 * Math.sin((a0 + a1) / 2))); tri([-1.40, 0.34, z1], [X(a0), Y(a0), z1], [X(a1), Y(a1), z1], c(0.55)); }
    // ---------- stolpar, fönsterramar och takets sidobalk ----------
    const zt = zo - s * 0.085, t = c(0.98), zp = zo - s * 0.015;
    beam([xA + 0.03, yA - 0.03, zo - s * 0.02], [xT - 0.01, yR - 0.012, zt], 0.085, 0.055, t);     // A-stolpen
    tri([xA + 0.05, yA - 0.02, zo - s * 0.0], [xF - 0.12, yw, zo], [xF - 0.06, yw + 0.10, zo - s * 0.03], c(0.8));
    beam([xB - 0.02, yw - 0.02, zp], [xB - 0.02, yR - 0.01, zt], 0.095, 0.05, t); beam([xB + 0.045, yw - 0.02, zp], [xB + 0.045, yR - 0.02, zt], 0.022, 0.056, rubber); // B-stolpen
    beam([xE + 0.02, yw - 0.02, zp], [xC - 0.02, yR - 0.012, zt], 0.13, 0.06, t);                    // C-stolpen
    beam([xT + 0.03, yR - 0.022, zt], [xC - 0.06, yR - 0.022, zt], 0.055, 0.075, t); beam([xT - 0.02, yR - 0.055, zt - s * 0.012], [xB + 0.05, yR - 0.055, zt - s * 0.012], 0.016, 0.03, rubber); }
  // ---------- tak med bågar, takram och ventilationslucka ----------
  const zl = zL + 0.05, zr = zR - 0.05, N = 10, ry = z => yR + 0.028 * (1 - ((z - zc) / ((zr - zl) / 2)) ** 2);
  for (let k = 0; k < N; k++) { const a = zl + (zr - zl) * k / N, b = zl + (zr - zl) * (k + 1) / N, q = c(1.45 + 0.25 * Math.sin(Math.PI * (k + 0.5) / N)); quad([xT + 0.06, ry(a) - 0.006, a], [xC - 0.06, ry(a), a], [xC - 0.06, ry(b), b], [xT + 0.06, ry(b) - 0.006, b], q);
    for (const [x, w, d, m] of [[-0.18, 0.05, 0.016, 1.25], [-0.56, 0.05, 0.016, 1.25], [-0.94, 0.05, 0.016, 1.25]]) { quad([x, ry(a) - d, a], [x + w, ry(a) - d, a], [x + w, ry(b) - d, b], [x, ry(b) - d, b], c(m)); quad([x, ry(a), a], [x, ry(a) - d, a], [x, ry(b) - d, b], [x, ry(b), b], c(m * 0.7)); quad([x + w, ry(a), a], [x + w, ry(a) - d, a], [x + w, ry(b) - d, b], [x + w, ry(b), b], c(m * 0.7)); } }
  box(xT - 0.005, xT + 0.075, yR - 0.012, yR + 0.03, zl, zr, c(0.9)); box(xC - 0.10, xC - 0.02, yR - 0.03, yR + 0.03, zl, zr, c(0.9));
  box(-0.45, -0.23, yR + 0.012, yR + 0.03, zc - 0.13, zc + 0.13, c(1.0)); box(-0.36, -0.32, yR + 0.004, yR + 0.014, zc - 0.03, zc + 0.03, black); // ventilationslucka med vred
  for (const [a, b] of [[zL + 0.04, zL + 0.20], [zR - 0.22, zR - 0.05]]) box(xT - 0.04, xT + 0.12, yR - 0.062, yR + 0.02, a, b, c(1.0)); // hörnplåtarna mellan rutan, taket och A-stolpen
  // ---------- bakvägg, hatthylla och bakrutans ram ----------
  quad([xE, yF, zL], [xE, yF, zR], [xE, yw - 0.02, zR], [xE, yw - 0.02, zL], c(0.55)); quad([xC - 0.02, 0.86, zL], [xE, 0.88, zL], [xE, 0.88, zR], [xC - 0.02, 0.86, zR], c(0.75)); box(xC - 0.05, xC - 0.01, 0.80, 0.875, zL, zR, c(0.9));
  for (const z of [zL + 0.22, zc, zR - 0.22]) box(xC - 0.04, xC - 0.01, 0.36, 0.81, z - 0.025, z + 0.025, c(0.8));
  beam([xE + 0.01, yw - 0.02, zL + 0.05], [xE + 0.01, yw - 0.02, zR - 0.05], 0.05, 0.05, c(0.9));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(clr, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.12, side: THREE.DoubleSide })); m.frustumCulled = false; m.userData.node = 'carShell'; m.userData.ownMat = true; return m;
}
