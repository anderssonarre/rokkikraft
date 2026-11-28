// Riktiga 3D-bilar (GLB / glTF 2.0) i stället för de inbyggda formerna.
// Två källor, i den här ordningen:
//   1. Egen modell som spelaren har laddat upp i Garaget (sparas i webbläsarens IndexedDB, per bil-id).
//   2. assets/models/manifest.json – modeller som följer med spelet (se assets/MODELLSTANDARD.md).
// Modellen PASSAS IN AUTOMATISKT: längsta axeln läggs längs bilen, skalan sätts efter bilens riktiga längd (BP-måtten),
// den ställs på marken och centreras. Hjul hittas på namn (wheel/tire/tyre/rim/hjul/rad/reifen) eller som fyra runda
// delar i hörnen; då snurrar och styr spelet modellens egna hjul. Lackmaterial (paint/body/lack/carpaint eller det största
// färgade materialet) får bilens lackfärg. Fysiken påverkas inte – modellen är bara utseende.
const T = () => window.THREE;
const BASE = new URL('../../', import.meta.url).href;
let manifestP = null, loaderP = null; const cache = new Map();

export function manifest() {
  return manifestP ??= fetch(BASE + 'assets/models/manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { cars: {} }).catch(() => ({ cars: {} }));
}
function gltfLoader() {
  return loaderP ??= new Promise((res, rej) => { if (T().GLTFLoader) return res(new (T().GLTFLoader)());
    const s = document.createElement('script'); s.src = BASE + 'js/vendor/three-examples/GLTFLoader.js'; s.onload = () => res(new (T().GLTFLoader)()); s.onerror = rej; document.head.appendChild(s); });
}

// ---------- egna modeller i IndexedDB ----------
const DB = 'rokkikraft-modeller', ST = 'bilar';
function db() { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function tx(mode, fn) { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(ST, mode), s = t.objectStore(ST), r = fn(s); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }); }
export const customModel = id => tx('readonly', s => s.get(id)).catch(() => null);
export const saveCustomModel = (id, rec) => { cache.delete('custom:' + id); return tx('readwrite', s => s.put(rec, id)); };
export const deleteCustomModel = id => { cache.delete('custom:' + id); return tx('readwrite', s => s.delete(id)); };
export async function customModelInfo(id) { const r = await customModel(id); return r ? { name: r.name, size: r.buf.byteLength, rot: r.rot || 0, flip: !!r.flip, paint: r.paint !== false, paintMat: r.paintMat || '', mats: r.mats || [] } : null; }

// Läser en GLB (ArrayBuffer) – används också för att kontrollera en uppladdad fil innan den sparas
export async function parseGlb(buf) { const l = await gltfLoader(); return new Promise((res, rej) => l.parse(buf, '', g => res(g.scene), e => rej(e))); }

// ---------- modellens egna hjul bort, spelets hjul på deras plats ----------
// Körs en gång per inläst modell (källscenen delas av alla bilar med samma fil): hittar hjulen (på nodnamn, annars
// där karossen når marken fram och bak), tar bort hjulens trianglar och sparar var hjulen satt. applyVehicleModel
// flyttar sedan spelets egna hjul dit, så att det aldrig blir två hjul på varandra.
function prepModel(scene, o) {
  if (scene.userData.fit) return scene.userData.fit;
  const THREE = T(); scene.updateMatrixWorld(true);
  let b0 = new THREE.Box3().setFromObject(scene), s0 = b0.getSize(new THREE.Vector3());
  const rot = (s0.z > s0.x ? Math.PI / 2 : 0) + (o.rot || 0) * Math.PI / 2 + (o.flip ? Math.PI : 0), RM = new THREE.Matrix4().makeRotationY(rot);
  const meshes = []; scene.traverse(m => { if (m.isMesh && m.geometry?.attributes?.position) meshes.push(m); });
  // alla hörn i "q-ramen" (modellen vriden så att +X är framåt)
  const Q = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4(); let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const m of meshes) { M.multiplyMatrices(RM, m.matrixWorld); const pa = m.geometry.attributes.position, a = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(M); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; for (let k = 0; k < 3; k++) { const c = a[i * 3 + k]; if (c < mn[k]) mn[k] = c; if (c > mx[k]) mx[k] = c; } }
    Q.set(m, a); }
  const len = Math.max(1e-6, mx[0] - mn[0]), W = mx[2] - mn[2], cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2, y0 = mn[1];
  const fit = { rot, len, cx, cz, minY: y0, wheels: null };
  if (o.keepWheels) return (scene.userData.fit = fit);
  const N = (x, y, z) => [(x - cx) / len, (y - y0) / len, (z - cz) / len]; // normerat: längd 1, marken vid 0
  // a) hjulnoder på namn (bara sådana som är hjulstora och sitter nere vid marken)
  const WR = o.wheels === false ? null : o.wheels ? new RegExp(o.wheels, 'i') : WHEEL_RE, named = [];
  if (WR) scene.traverse(n => { if (n === scene || !WR.test(n.name) || (n.parent && WR.test(n.parent.name))) return; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], any = false;
    n.traverse(m => { const a = Q.get(m); if (!a) return; any = true; for (let i = 0; i < a.length; i += 3) { const p = N(a[i], a[i + 1], a[i + 2]); for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } } });
    if (any && hi[1] - lo[1] < 0.2 && (lo[1] + hi[1]) / 2 < 0.13 && hi[0] - lo[0] < 0.22) named.push({ n, lo, hi }); });
  const corners = {}; for (const w of named) { const x = (w.lo[0] + w.hi[0]) / 2, z = (w.lo[2] + w.hi[2]) / 2; const k = (x > 0 ? 'f' : 'r') + (z > 0 ? 'R' : 'L'); const c = corners[k] ||= { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], nodes: [] }; for (let i = 0; i < 3; i++) { c.lo[i] = Math.min(c.lo[i], w.lo[i]); c.hi[i] = Math.max(c.hi[i], w.hi[i]); } c.nodes.push(w.n); }
  let wheels = null;
  if (Object.keys(corners).length === 4) {
    wheels = Object.entries(corners).map(([k, c]) => ({ x: (c.lo[0] + c.hi[0]) / 2, y: (c.lo[1] + c.hi[1]) / 2, z: (c.lo[2] + c.hi[2]) / 2, r: Math.max(0.04, (c.hi[1] - c.lo[1]) / 2), front: k[0] === 'f' }));
    for (const c of Object.values(corners)) for (const n of c.nodes) n.parent?.remove(n);
  }
  // b) annars: där karossens underkant når marken fram och bak (däcken)
  if (!wheels) {
    const B = 100, minY = new Float32Array(B).fill(1e9);
    for (const a of Q.values()) for (let i = 0; i < a.length; i += 3) { const p = N(a[i], a[i + 1], a[i + 2]), bi = Math.min(B - 1, Math.max(0, Math.floor((p[0] + 0.5) * B))); if (p[1] < minY[bi]) minY[bi] = p[1]; }
    const run = (from, to) => { let best = null, cur = null; for (let i = from; i !== to; i += Math.sign(to - from)) { if (minY[i] < 0.012) { cur ? cur.n++ : (cur = { s: i, n: 1 }); if (!best || cur.n > best.n) best = { ...cur }; } else cur = null; } return best ? (best.s + Math.sign(to - from) * (best.n - 1) / 2 + 0.5) / B - 0.5 : null; };
    const xf = run(Math.round(B * 0.55), B - 1) ?? 0.31, xr = run(Math.round(B * 0.45), 0) ?? -0.31, r = 0.07, zw = W / len / 2 - 0.03;
    wheels = [[xf, 1], [xr, 0]].flatMap(([x, f]) => [1, -1].map(sd => ({ x, y: r, z: sd * zw, r, front: !!f })));
    fit.guess = true;
  }
  // c) ta bort trianglar som ligger helt inne i ett hjul (däck, fälg, bromsskiva) – stora karossytor som bara korsar kanten får vara kvar
  const zIn = Math.min(...wheels.map(w => Math.abs(w.z))) - 0.1; // ca 40 cm inåt från hjulets mitt: däck, fälg, bromsskiva och ok
  const shared = new Map(); for (const m of meshes) shared.set(m.geometry, (shared.get(m.geometry) || 0) + 1);
  for (const m of meshes) { if (!m.parent) continue; const a = Q.get(m); let g = m.geometry; const idx = g.index, n = idx ? idx.count : g.attributes.position.count, keep = [];
    let drop = 0; const inW = i => { const p = N(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); if (Math.abs(p[2]) < zIn) return false; for (const w of wheels) { const rc = w.r * 1.12; if (Math.sign(p[2]) === Math.sign(w.z) && (p[0] - w.x) ** 2 + (p[1] - w.y) ** 2 < rc * rc) return true; } return false; };
    for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2; if (inW(i0) && inW(i1) && inW(i2)) drop++; else keep.push(i0, i1, i2); }
    if (!drop) continue; if (shared.get(g) > 1) { g = g.clone(); m.geometry = g; }
    if (!keep.length) { m.visible = false; continue; }
    g.setIndex(keep); }
  fit.wheels = wheels.map(w => ({ ...w, x: w.x * len + cx, y: w.y * len + y0, z: w.z * len + cz, r: w.r * len })); // tillbaka till q-ramen
  return (scene.userData.fit = fit);
}

async function sourceFor(modelId) {
  const c = await customModel(modelId);
  if (c?.buf) { const key = 'custom:' + modelId; if (!cache.has(key)) cache.set(key, parseGlb(c.buf)); const opt = { rot: c.rot || 0, flip: !!c.flip, paint: c.paint !== false, paintMat: c.paintMat || '' }, sc = await cache.get(key); prepModel(sc, opt); return { scene: sc, opt }; }
  const man = await manifest(), def = man.cars?.[modelId]; if (!def) return null;
  if (!cache.has(def.file)) cache.set(def.file, gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + def.file, g => res(g.scene), undefined, rej))));
  const opt = { rot: def.rotY ? Math.round(def.rotY / (Math.PI / 2)) : 0, flip: !!def.flip, paint: def.paint !== false, paintMat: def.paintMat || '', scale: def.scale, offset: def.offset, wheels: def.wheels, keepWheels: !!def.keepWheels, lift: def.lift || 0 };
  const sc = await cache.get(def.file); prepModel(sc, opt); return { scene: sc, opt };
}

const WHEEL_RE = /wheel|tire|tyre|rim|hjul|rad\b|reifen|rueda|roue/i;
const GLASS_RE = /glass|glas|window|windshield|lens|lamp|light|lyse|ruta|transparent/i, PAINT_RE = /paint|lack|body|carpaint|car_?colou?r|exterior|kaross|shell|coat/i;
function fixOpaque(mt) { if (mt.transparent || (mt.opacity ?? 1) < 1 || mt.transmission) { mt.transparent = false; mt.opacity = 1; mt.depthWrite = true; if (mt.transmission) mt.transmission = 0; if (mt.alphaMap || mt.map) mt.alphaTest = Math.max(mt.alphaTest || 0, 0.5); mt.needsUpdate = true; } }
// Ytarea per material (riktiga trianglar i världsskala) – största färgade ytan är nästan alltid karossen
export function materialStats(root) {
  const THREE = T(), M = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); root.updateMatrixWorld(true);
  root.traverse(m => { if (!m.isMesh) return; const g = m.geometry, P = g.attributes.position; if (!P) return; const I = g.index, mats = Array.isArray(m.material) ? m.material : [m.material];
    const groups = g.groups?.length ? g.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }];
    for (const gr of groups) { const mt = mats[gr.materialIndex] || mats[0]; if (!mt) continue; let area = 0; const step = Math.max(1, Math.floor(gr.count / 3 / 4000)) * 3; // gles provtagning på stora modeller
      for (let k = gr.start; k + 2 < gr.start + gr.count; k += step) { const i0 = I ? I.getX(k) : k, i1 = I ? I.getX(k + 1) : k + 1, i2 = I ? I.getX(k + 2) : k + 2;
        a.fromBufferAttribute(P, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, i2).applyMatrix4(m.matrixWorld);
        area += b.sub(a).cross(c.sub(a)).length() / 2 * (step / 3); }
      const e = M.get(mt) || { mat: mt, name: mt.name || '(namnlöst)', area: 0 }; e.area += area; M.set(mt, e); } });
  return [...M.values()].sort((x, y) => y.area - x.area);
}
function autoPaint(stats) {
  const named = stats.find(x => PAINT_RE.test(x.name) && !GLASS_RE.test(x.name)); if (named) return named.mat;
  const lum = m => m.color ? m.color.r + m.color.g + m.color.b : 1;
  return stats.find(x => !GLASS_RE.test(x.name) && !WHEEL_RE.test(x.name) && !/interior|seat|dash|chrome|krom|black|svart|rubber|gummi|plastic/i.test(x.name) && lum(x.mat) > 0.25 && (x.mat.metalness ?? 0) < 0.95)?.mat || null;
}
// Byter karossen i en bil från View3.addCar mot en GLB-modell. Returnerar true om en modell användes.
export async function applyVehicleModel(G, modelId, paint) {
  if (!G?.userData?.bodyG) return false; let src;
  try { src = await sourceFor(modelId); } catch (e) { console.warn('Bilmodell kunde inte laddas:', modelId, e); return false; }
  if (!src || G.userData.disposed) return false;
  const THREE = T(), U = G.userData, o = src.opt, root = src.scene.clone(true), holder = new THREE.Group();
  holder.add(root);
  // riktning, skala och placering ur prepModel (räknat innan hjulen togs bort, så att bilen står på marken)
  const F = root.userData.fit || prepModel(src.scene, o), L = (U.halfL || 2.2) * 2, s = o.scale || L / Math.max(0.1, F.len);
  const ground = -(U.bodyBase ?? -0.28); // bodyG ligger 0,28 m lägre i loppet (fjädringens nolläge), i garaget 0
  root.rotation.set(0, F.rot, 0); root.scale.setScalar(s);
  root.position.set(-F.cx * s, ground - F.minY * s + (o.lift || 0), -F.cz * s); if (o.offset) { root.position.x += o.offset[0]; root.position.y += o.offset[1]; root.position.z += o.offset[2]; }
  root.updateMatrixWorld(true);
  // material: lack + skuggor. Allt som inte är glas/lampor görs ogenomskinligt (många nedladdade modeller har
  // karossen felaktigt markerad som genomskinlig, då syns interiören rakt igenom).
  const paintM = new THREE.MeshStandardMaterial({ color: new THREE.Color(...paint), metalness: 0.25, roughness: 0.5 }); paintM.userData.paint = 1;
  root.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true; if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); // vissa exporter saknar normaler
    for (const mt of (Array.isArray(m.material) ? m.material : [m.material])) if (mt && !GLASS_RE.test(mt.name)) fixOpaque(mt); });
  const stats = materialStats(root), pick = o.paintMat ? stats.find(x => x.name === o.paintMat)?.mat : autoPaint(stats);
  if (o.paint && pick) root.traverse(m => { if (!m.isMesh) return; const sw = mt => mt === pick || (mt && pick.name && mt.name === pick.name) ? paintM : mt; /* laddaren kan klona samma material */ m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material); });
  // hjul: modellens egna hjul är borttagna (prepModel) – spelets hjul flyttas till där modellens hjul satt och får deras storlek
  for (const c of [...U.bodyG.children]) c.visible = false; U.bodyG.add(holder); U.glb = holder;
  if (F.wheels && U.liftG) {
    G.updateMatrixWorld(true); const v = new THREE.Vector3();
    for (const w of U.wheels) {
      const m = F.wheels.find(q => q.front === w.front && Math.sign(q.z - F.cz) === Math.sign(w.piv.position.z)); if (!m) continue;
      w.orig ||= [w.piv.position.x, w.piv.position.z, w.baseY ?? 0.31];
      v.set(m.x - F.cx, 0, m.z - F.cz).multiplyScalar(s); w.piv.position.x = v.x; w.piv.position.z = v.z;
      const r = clampR(m.r * s); w.baseY = r; w.piv.position.y = r; w.wh.scale.setScalar(r / 0.31);
    }
  }
  return true;
}
const clampR = r => Math.max(0.24, Math.min(0.42, r)); // rimliga hjulradier (m)
// Anropas från poseCar: snurra/styr modellens egna hjul
export function poseModelWheels(U, steer, spin) { if (!U.glbWheels) return; for (const w of U.glbWheels) w.o.rotation.set(0, w.front ? -steer * 0.45 : 0, -spin, 'YXZ'); }
// Tar bort en inläst modell och visar de inbyggda delarna igen
export function removeVehicleModel(G) { const U = G?.userData; if (!U?.glb) return; for (const w of U.wheels || []) if (w.orig) { w.piv.position.x = w.orig[0]; w.piv.position.z = w.orig[1]; w.baseY = w.orig[2]; w.piv.position.y = w.orig[2]; w.wh.scale.setScalar(1); w.orig = null; } U.bodyG.remove(U.glb); U.glb = null; U.glbWheels = null; for (const c of U.bodyG.children) c.visible = true; for (const w of U.wheels) w.piv.visible = true; }
