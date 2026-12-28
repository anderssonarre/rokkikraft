// Närmiljön längs banan: buskar, högt gräs, ormbunkar, blommor, stenar, vägräcken och kurvskyltar. Allt upprepat ritas med instancing i
// rutor (bara de nära kameran ritas), och varje exemplar har egen storlek, vridning och färgton. Tätast i kurvor och skärningar;
// körbanan, vägrenen och säkerhetszonen närmast vägen hålls fria. Bara utseende – inget här går att krocka med.
import { mulberry } from './gl.js';
import { windify, WIND_U } from './weatherfx.js';
import { leafLight } from './ljus.js';
import { chain, noiseMap } from './miljo.js';
const T = () => window.THREE;
//            örter  buskar  stenar  räckvidd (m)
const COUNT = [[480, 110, 80, 70], [2200, 420, 260, 105], [4600, 900, 520, 130], [8200, 1600, 900, 165]];

// ---------- atlas med fyra växter (färg + alfa i var sin bild, så att kanterna aldrig blir svarta) ----------
const ATLAS = {};
function atlas(w) {
  if (ATLAS[w]) return ATLAS[w]; const THREE = T(), N = 256, r = mulberry(w ? 412 : 411), mk = () => Object.assign(document.createElement('canvas'), { width: N * 4, height: N }), c = mk(), a = mk(), g = c.getContext('2d'), h = a.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, N * 4, N); (w ? ['#8d8378', '#c3b48c', '#8a7f72', '#b9ab86'] : ['#54663a', '#8c8f52', '#4f6a38', '#66763f']).forEach((q, i) => { g.fillStyle = q; g.fillRect(i * N, 0, N, N); });
  const cell = (i, f) => { for (const q of [g, h]) { q.save(); q.beginPath(); q.rect(i * N + 2, 2, N - 4, N - 2); q.clip(); q.translate(i * N, 0); } f(); g.restore(); h.restore(); };
  const both = (col, f) => { g.fillStyle = g.strokeStyle = col; h.fillStyle = h.strokeStyle = '#fff'; f(g); f(h); };
  const line = (x0, y0, x1, y1, bx, lw, col) => both(col, q => { q.lineWidth = lw; q.lineCap = 'round'; q.beginPath(); q.moveTo(x0, y0); q.quadraticCurveTo(x0 + bx, (y0 + y1) / 2, x1, y1); q.stroke(); });
  const leaf = (x, y, l, b, an, col) => both(col, q => { q.beginPath(); q.ellipse(x, y, l, b, an, 0, 6.29); q.fill(); });
  const mix = (A, B, t) => 'rgb(' + A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(',') + ')';
  // 0: buske – kvistar och blad (vinter: kala, frostiga kvistar)
  cell(0, () => { for (let k = 0; k < (w ? 46 : 16); k++) { const an = -Math.PI / 2 + (r() - 0.5) * 2.5, L = 70 + r() * 110; line(128 + (r() - 0.5) * 34, 256, 128 + Math.cos(an) * L * 0.95, 246 + Math.sin(an) * L * 1.25, (r() - 0.5) * 30, 1.6 + r() * 2.2, w ? mix([104, 90, 78], [226, 231, 238], r() * 0.8) : mix([70, 58, 40], [104, 88, 62], r())); }
    if (!w) for (let k = 0; k < 430; k++) { const an = r() * 6.283, d = Math.sqrt(r()), x = 128 + Math.cos(an) * d * 108, y = 142 + Math.sin(an) * d * 100, lit = Math.max(0, Math.min(1, 1 - y / 235 + (r() - 0.5) * 0.4)); leaf(x, Math.min(250, y), 6 + r() * 6, 3.4 + r() * 2.6, r() * 3.14, mix([44, 58, 30], [142, 150, 84], lit)); } });
  // 1: högt gräs med torra strån och vippor
  cell(1, () => { for (let k = 0; k < 74; k++) { const x = 46 + r() * 164, H = 80 + r() * 160, bx = (r() - 0.5) * 70, dry = r(); line(x, 256, x + bx, 256 - H, bx * 0.12, 1.4 + r() * 2.4, w ? mix([176, 158, 118], [232, 230, 224], r() * 0.8) : mix([88, 106, 50], [188, 172, 112], dry)); if (dry > 0.72) for (let q = 0; q < 6; q++) leaf(x + bx + (r() - 0.5) * 7, 256 - H + q * 5, 2.2, 4, 0, w ? '#d8cba4' : '#b7a274'); } });
  // 2: ormbunke/tistel – breda blad i rosett (vinter: vissna stänglar)
  cell(2, () => { for (let k = 0; k < (w ? 16 : 15); k++) { const an = -Math.PI / 2 + (k / 14 - 0.5) * 2.5 + (r() - 0.5) * 0.2, L = 110 + r() * 90, ex = 128 + Math.cos(an) * L * 0.62, ey = 252 + Math.sin(an) * L; line(128, 256, ex, ey, (r() - 0.5) * 20, 2, w ? '#8c7c66' : '#5b6a35');
    if (!w) for (let q = 2; q < 15; q++) { const t = q / 15, x = 128 + (ex - 128) * t, y = 254 + (ey - 254) * t, l = 17 * (1 - t * 0.75); for (const s of [-1, 1]) leaf(x + Math.cos(an + s * 1.2) * l * 0.7, y + Math.sin(an + s * 1.2) * l * 0.7, l * 0.75, 2.9, an + s * 1.2, mix([58, 76, 36], [126, 142, 74], t * 0.8 + r() * 0.2)); } } });
  // 3: mjölkört och lupin i dämpad rosa/lila bland gräset (vinter: fröställningar)
  cell(3, () => { for (let k = 0; k < 26; k++) { const x = 60 + r() * 136, H = 60 + r() * 90, bx = (r() - 0.5) * 50; line(x, 256, x + bx, 256 - H, bx * 0.1, 2, w ? '#c6b68e' : mix([84, 102, 50], [138, 142, 82], r())); }
    for (let k = 0; k < 7; k++) { const x = 52 + k * 25 + (r() - 0.5) * 14, H = 170 + r() * 70, bx = (r() - 0.5) * 16; line(x, 256, x + bx, 256 - H, 0, 2.2, w ? '#97866a' : '#6c6a3c'); const A = r() < 0.6 ? [158, 78, 122] : [104, 88, 150];
      for (let q = 0; q < 26; q++) { const t = q / 26, wd = 9 * (1 - t) + 2; leaf(x + bx + (r() - 0.5) * wd * 1.6, 256 - H + (1 - t) * 78, 3.6, 3, r() * 3, w ? mix([150, 132, 104], [222, 220, 214], r()) : mix(A, [206, 160, 190], r() * 0.6)); } } });
  const tx = q => { const t = new THREE.CanvasTexture(q); t.anisotropy = 4; return t; }; return ATLAS[w] = { map: tx(c), alpha: tx(a) };
}
function plantMat(w) { const THREE = T(), A = atlas(+w), m = new THREE.MeshLambertMaterial({ map: A.map, alphaMap: A.alpha, alphaTest: 0.42, side: THREE.DoubleSide, color: w ? 0xf2f4f8 : 0xc9c7b4 });
  leafLight(windify(m, WIND_U, 1.1, 0.42)); const k0 = m.customProgramCacheKey; m.customProgramCacheKey = () => k0() + 'vaxt';
  return chain(m, 'atlas', sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVar;').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.x = ( vMapUv.x + aVar ) * 0.25; vAlphaMapUv.x = ( vAlphaMapUv.x + aVar ) * 0.25;'); }); }
// kort som geometri: list = [x, y, z, bredd, höjd, vridning, lutning]; normalerna pekar ut från mitten så att busken blir rund i ljuset
function cards(list, round) { const THREE = T(), pos = [], nor = [], uv = [], idx = [], v = new THREE.Vector3(), e = new THREE.Euler();
  for (const [x, y, z, b, h, ry, rx] of list) { const o = pos.length / 3; e.set(rx, ry, 0, 'YXZ'); for (const [px, py] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { v.set(px * b, py * h, 0).applyEuler(e); v.x += x; v.y += y; v.z += z; pos.push(v.x, v.y, v.z); uv.push(px + 0.5, py); if (round) { v.y = v.y * 1.1 + 0.35; v.normalize(); nor.push(v.x, v.y, v.z); } else nor.push(0, 1, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }
function rockGeo() { const THREE = T(), g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 0.80 + 0.17 * Math.sin(v.x * 5.1 + v.y * 2.3) + 0.13 * Math.sin(v.z * 4.3 - v.x * 3.1 + 1.7) + 0.10 * Math.sin(v.y * 7.7 + v.z * 5.9); v.multiplyScalar(k); P.setXYZ(i, v.x, v.y * 0.78, v.z); } g.computeVertexNormals(); return g; }
function rockMat(w, std) { const THREE = T(), m = std ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0, envMapIntensity: 0.3 }) : new THREE.MeshLambertMaterial({ color: 0xffffff });
  return chain(m, 'sten' + +w, sh => { sh.uniforms.uNz = { value: noiseMap() }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  vRW = ( instanceMatrix * vec4( transformed, 1.0 ) ).xyz; vUp = normalize( mat3( instanceMatrix ) * objectNormal ).y;\n#else\n  vRW = transformed; vUp = 0.0;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNz;\nvarying vec3 vRW;\nvarying float vUp;').replace('#include <color_fragment>', `#include <color_fragment>
  { vec4 n1 = texture2D( uNz, vRW.xz * 0.22 + vRW.y * 0.17 ), n2 = texture2D( uNz, vRW.xy * 0.9 + vRW.z * 0.4 ); diffuseColor.rgb *= 0.62 + 0.5 * n1.b + 0.28 * n2.a;
    diffuseColor.rgb = mix( diffuseColor.rgb, ${w ? 'vec3( 0.92, 0.94, 0.98 )' : 'vec3( 0.29, 0.33, 0.18 ) * ( 0.7 + 0.6 * n2.b )'}, smoothstep( ${w ? '0.25, 0.65' : '0.55, 0.95'}, vUp + ( n1.g - 0.5 ) * 0.9 ) * ${w ? '0.95' : '0.8'} ); }`); }); }
// vägräcke: W-balk i förzinkad plåt, längd 1 längs x
function beamGeo() { const THREE = T(), P = [[0.035, 0.155], [0.035, 0.115], [-0.03, 0.085], [-0.03, 0.05], [0.03, 0.015], [0.03, -0.015], [-0.03, -0.05], [-0.03, -0.085], [0.035, -0.115], [0.035, -0.155]], pos = [], idx = []; for (const x of [-0.5, 0.5]) for (const [z, y] of P) pos.push(x, y, z);
  for (let k = 0; k < P.length - 1; k++) { const a = k, b = k + P.length; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const h = g.toNonIndexed(); h.computeVertexNormals(); return h; }

// V = View3 (banan, marknätet, vädret). Lägger allt i scenen och i V.grass (som visas och döljs efter avståndet).
export function buildVerge(V) {
  const THREE = T(), trk = V.trk, n = trk.n, S = V.scene, w = V.winter, std = !!V.P.std, rnd = mulberry([...(trk.id + 'kant')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)), o = {}, [nW, nB, nR, far] = COUNT[V.level], vg = trk.verge, CH = 80, d = new THREE.Object3D(), col = new THREE.Color();
  // var ska det vara tätt? kurvor, och skärningar där marken bredvid ligger högre än vägen
  const at = (i, sd, extra) => { i = trk.w(i); const l = trk.limits(i), lat = (sd > 0 ? l[1] : l[0]) + sd * extra; return [trk.X[i] + trk.NX[i] * lat, trk.Z[i] + trk.NZ[i] * lat]; };
  const W = [], cum = []; let sum = 0; for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const [x, z] = at(i, sd, vg + 5), up = Math.max(0, trk.heightAt(x, z) - trk.Y[i]); sum += 1 + Math.min(2.4, Math.abs(trk.K[i]) * 80) + Math.min(1.8, up * 0.9); W.push([i, sd]); cum.push(sum); }
  const pick = () => { const q = rnd() * sum; let a = 0, b = cum.length - 1; while (a < b) { const m = (a + b) >> 1; if (cum[m] < q) a = m + 1; else b = m; } return W[a]; };
  const crowd = V.crowdSpots || [], inCrowd = (i, sd, ex) => ex > vg + 3.2 && ex < vg + 13 && crowd.some(([k, s]) => s === sd && Math.abs(((i - k + n * 1.5) % n) - n / 2) < 24);
  const scatter = (N, m0, spread, pw, make) => { const C = new Map(); for (let k = 0, t = 0; k < N && t < N * 5; t++) { const [i, sd] = pick(), ex = vg + m0 + Math.pow(rnd(), pw) * spread; if (inCrowd(i, sd, ex)) continue; const [x0, z0] = at(i, sd, ex), x = x0 + (rnd() - 0.5) * 1.6, z = z0 + (rnd() - 0.5) * 1.6; trk.heightAt(x, z, o); if (o.d < vg + m0 * 0.7 || V.nearExit(x, z, 1.4)) continue;
      const e = make(x, V.meshH(x, z), z, ex - vg); if (!e) continue; const q = Math.floor(x / CH) + ',' + Math.floor(z / CH); if (!C.has(q)) C.set(q, []); C.get(q).push(e); k++; } return C; };
  const place = (C, geo, mat, r, opt = {}) => { for (const [q, L] of C) { const [a, b] = q.split(',').map(Number), cx = (a + 0.5) * CH, cz = (b + 0.5) * CH, g = geo.clone(), m = new THREE.InstancedMesh(g, mat, L.length); if (opt.atlas) g.setAttribute('aVar', new THREE.InstancedBufferAttribute(new Float32Array(L.map(e => e.v)), 1));
      L.forEach((e, i) => { d.position.set(e.x, e.y, e.z); d.rotation.set(e.rx || 0, e.ry, e.rz || 0); d.scale.set(e.s, e.sy, e.sz ?? e.s); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col.setRGB(...e.c)); });
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, L[0].y, cz), CH * 0.75 + 12); m.receiveShadow = true; m.castShadow = !!opt.shadow && V.P.smap > 0; m.userData.chunk = 1; S.add(m); (V.grass ||= []).push({ m, cx, cz, r: r + CH * 0.6 }); } };
  // färgton per exemplar: från frisk och mörk till torr och ljus
  const tint = (dry, l) => w ? [l, l * 1.01, l * 1.03] : [l * (0.90 + 0.26 * dry), l * (0.98 + 0.04 * dry), l * (0.90 - 0.18 * dry)], mat = plantMat(w);
  const cross = cards([0, 1, 2].map(k => [0, 0, 0, 1, 1, k * Math.PI / 3 + 0.2, 0]), false), R0 = mulberry(5), bush = cards([...Array(7)].map((_, k) => { const a = k * 2.4; return [Math.cos(a) * 0.17, -0.02, Math.sin(a) * 0.17, 0.85 + R0() * 0.3, 0.75 + R0() * 0.3, a + 1.2, (R0() - 0.5) * 0.7]; }), true);
  place(scatter(nW, 0.5, 24, 2.3, (x, y, z, ex) => { const s = 0.45 + rnd() * 0.75, v = rnd() < 0.62 ? 1 : rnd() < 0.62 ? 2 : 3; return { x, y: y - 0.05, z, ry: rnd() * 6.28, s: s * (0.8 + rnd() * 0.4), sy: s * (ex < 2 ? 0.55 : 0.8) * (0.75 + rnd() * 0.5), v, c: tint(rnd(), 0.82 + rnd() * 0.3) }; }), cross, mat, far, { atlas: 1 });
  place(scatter(nB, 2.6, 24, 1.5, (x, y, z) => { const s = 0.8 + rnd() * rnd() * 1.7; return { x, y: y - 0.08, z, ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.2, s: s * (0.85 + rnd() * 0.4), sy: s * (0.6 + rnd() * 0.45), v: 0, c: tint(rnd() * 0.8, 0.74 + rnd() * 0.34) }; }), bush, mat, far + 30, { atlas: 1, shadow: V.level >= 2 });
  place(scatter(nR, 0.9, 18, 1.7, (x, y, z, ex) => { const s = 0.10 + Math.pow(rnd(), 3) * (ex < 2.5 ? 0.35 : 0.95), g = 0.44 + rnd() * 0.2, h = rnd() * 0.05; return { x, y: y - s * 0.22, z, ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.9, rz: (rnd() - 0.5) * 0.9, s: s * (0.8 + rnd() * 0.6), sy: s * (0.6 + rnd() * 0.5), sz: s * (0.7 + rnd() * 0.6), c: [g + h, g, g - h * 0.8] }; }), rockGeo(), rockMat(w, std), far, { shadow: V.level >= 1 });
  // vägräcken och kurvskyltar i ytterkurvorna, bakom däckstaplarna
  const beams = [], posts = [], signs = [], X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), M = new THREE.Matrix4(); let runLen = 0;
  for (const sd of [-1, 1]) { let prev = null, cd = 0; for (let i = 0; i <= n; i += 2) { const k = trk.K[trk.w(i)] * -sd, near = [-8, -4, 0, 4, 8].some(q => trk.K[trk.w(i + q)] * -sd > 0.02), [x, z] = at(i, sd, vg + 0.95); trk.heightAt(x, z, o); if (!near || trk.bulge(trk.w(i)) || o.d < vg + 0.35 || V.nearExit(x, z, 1.5)) { prev = null; continue; }
      const p = [x, V.meshH(x, z), z]; if (prev && Math.hypot(x - prev[0], z - prev[2]) < 5) { beams.push([prev, p]); runLen++; } posts.push(p); prev = p;
      if (k > 0.026 && --cd <= 0) { cd = 5; const j = trk.w(i), [sx, sz] = at(i, sd, vg + 1.5); signs.push({ x: sx, y: V.meshH(sx, sz), z: sz, ry: Math.atan2(-sd * trk.NX[j], -sd * trk.NZ[j]), f: sd }); } } }
  const inst = (geo, m, N, f, sh) => { if (!N) return; const q = new THREE.InstancedMesh(geo, m, N); for (let i = 0; i < N; i++) q.setMatrixAt(i, f(i)); q.castShadow = !!sh && V.P.smap > 0; q.receiveShadow = true; q.computeBoundingSphere(); q.userData.chunk = 1; S.add(q); };
  const steel = std ? new THREE.MeshStandardMaterial({ color: 0xa39f97, roughness: 0.6, metalness: 0.3, envMapIntensity: 0.45, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ color: 0x99958d, side: THREE.DoubleSide }), wood = new THREE.MeshLambertMaterial({ color: 0x5d4c39 });
  inst(beamGeo(), steel, beams.length, i => { const [a, b] = beams[i]; X.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = X.length(); X.divideScalar(L); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); Y.crossVectors(Z, X); M.makeBasis(X.multiplyScalar(L + 0.04), Y, Z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.58, (a[2] + b[2]) / 2); return M; }, true);
  inst(new THREE.BoxGeometry(0.11, 1.1, 0.11).translate(0, 0.22, 0), wood, posts.length, i => M.makeTranslation(...posts[i]), true);
  if (signs.length) { const cv = Object.assign(document.createElement('canvas'), { width: 256, height: 96 }), g = cv.getContext('2d'); g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#a8261f'; for (let k = -1; k < 4; k++) { const x = k * 84 + 8; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 0); g.lineTo(x + 78, 48); g.lineTo(x + 40, 96); g.lineTo(x, 96); g.lineTo(x + 38, 48); g.fill(); }
    const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 4; const f = i => { const e = signs[i]; d.position.set(e.x, e.y, e.z); d.rotation.set(0, e.ry, 0); d.scale.set(e.f, 1, 1); d.updateMatrix(); return d.matrix; };
    inst(new THREE.PlaneGeometry(1.7, 0.62).translate(0, 1.12, 0.05), new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }), signs.length, f, true); inst(new THREE.BoxGeometry(0.07, 1.5, 0.07).translate(0, 0.68, 0), wood, signs.length, f); }
  return { beams: beams.length, signs: signs.length };
}
