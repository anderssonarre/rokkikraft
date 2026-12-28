// Riktiga 3D-bilar (GLB / glTF 2.0) i stället för de inbyggda formerna.
// Två källor, i den här ordningen:
//   1. Egen modell som spelaren har laddat upp i Garaget (sparas i webbläsarens IndexedDB, per bil-id).
//   2. assets/models/manifest.json – modeller som följer med spelet (se assets/MODELLSTANDARD.md).
// Modellen PASSAS IN AUTOMATISKT: längsta axeln läggs längs bilen, skalan sätts efter bilens riktiga längd (BP-måtten),
// den ställs på marken och centreras. Hjul hittas på namn (wheel/tire/tyre/rim/hjul/rad/reifen) eller som fyra runda
// delar i hörnen; då snurrar och styr spelet modellens egna hjul. Lackmaterial (paint/body/lack/carpaint eller det största
// färgade materialet) får bilens lackfärg. Fysiken påverkas inte – modellen är bara utseende.
import { protect } from './pack.js';
import { MeshoptDecoder } from './meshopt.js';
const T = () => window.THREE;
const BASE = new URL('../../', import.meta.url).href;
let manifestP = null, loaderP = null; const cache = new Map();

export function manifest() {
  return manifestP ??= fetch(BASE + 'assets/models/manifest.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : { cars: {} }).catch(() => ({ cars: {} }));
}
// antal 3D-filer som håller på att laddas (laddningsskärmen väntar tills alla är klara)
let loading = 0, started = 0, finished = 0; export const modelLoads = () => loading;
export const loadStats = () => ({ started, finished }); // för laddningsskärmens procent
// arbete som laddningsskärmen ska vänta på (t.ex. hela bytet till en bilmodell, inte bara själva filen)
export function trackLoad(p) { loading++; started++; let left = false; const out = () => { if (!left) { left = true; loading--; finished++; } }; Promise.resolve(p).then(out, out); return p; }
function counted(l) { const load = l.load.bind(l); l.load = (url, ok, prog, err) => { loading++; started++; let left = false; const out = () => { if (!left) { left = true; loading--; finished++; } };
  load(url, g => { out(); ok?.(g); }, prog, e => { out(); err?.(e); }); }; return l; }
// Bilderna i 3D-filerna laddas som vanliga <img>. three.js använder annars ImageBitmap i Safari 17+, och på iPhone kan de tappa sitt
// innehåll (minnesbrist, appbyte, nytt lopp): kupén, bussarna och bilarna blev då helt svarta. En <img> avkodas om vid behov.
function plainImages(parser) { const o = parser.options, l = new (T().TextureLoader)(o.manager), load = l.load.bind(l); l.setCrossOrigin(o.crossOrigin); l.setRequestHeader(o.requestHeader);
  l.load = (url, ok, prog, err) => load(url, t => { if (isPhone()) shrink(t, 2048); ok?.(t); }, prog, err); parser.textureLoader = l; return { name: 'RK_plain_images' }; }
// Telefoner och surfplattor: Safari stänger sidan (och laddar om den, så att man hamnar i menyn) när minnet tar slut. En bild på
// 4096 × 4096 px tar ca 90 MB grafikminne, 2048 × 2048 ca 22 MB – på en telefonskärm syns ingen skillnad.
let _phone = null;
export const isPhone = () => _phone ??= typeof navigator !== 'undefined' && (/Mobi|Android|iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
function shrink(t, max) { const im = t.image, k = max / Math.max(im?.width || 0, im?.height || 0); if (!(k < 1)) return;
  try { const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); if (!g) return; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; } catch (e) { } }
// Frigör texturernas grafikminne i en scen (de laddas upp igen om de behövs)
export function freeTextures(root) { root?.traverse(m => { for (const mt of [].concat(m.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'emissiveMap', 'bumpMap']) mt?.[k]?.dispose(); }); }
function gltfLoader() {
  // modellerna under assets/ läses ur de skyddade paketen (assets/pak, se pack.js); Tripo-modellerna är komprimerade med meshoptimizer
  const make = () => { const l = new (T().GLTFLoader)(); l.setMeshoptDecoder?.(MeshoptDecoder); l.register?.(plainImages); return counted(protect(l)); };
  return loaderP ??= Promise.resolve(make()); // GLTFLoader ligger i samma fil som three.js (tools/three)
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
// Trianglar vars lindning pekar åt motsatt håll mot hörnens normaler: med dubbelsidigt material vänder three.js normalen
// på baksidan, så de ytorna skuggas som om de pekade in i bilen och syns som svarta fläckar i lacken (t.ex. BMW 116).
// Lindningen vänds så att den stämmer med normalerna.
function fixWinding(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index; if (!P || !N || !I || geo.userData.wound) return 0; geo.userData.wound = 1;
  const a = I.array; let n = 0;
  for (let t = 0; t + 2 < a.length; t += 3) { const i0 = a[t], i1 = a[t + 1], i2 = a[t + 2];
    const ux = P.getX(i1) - P.getX(i0), uy = P.getY(i1) - P.getY(i0), uz = P.getZ(i1) - P.getZ(i0), vx = P.getX(i2) - P.getX(i0), vy = P.getY(i2) - P.getY(i0), vz = P.getZ(i2) - P.getZ(i0);
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, nx = N.getX(i0) + N.getX(i1) + N.getX(i2), ny = N.getY(i0) + N.getY(i1) + N.getY(i2), nz = N.getZ(i0) + N.getZ(i1) + N.getZ(i2);
    if (fx * nx + fy * ny + fz * nz < 0) { a[t + 1] = i2; a[t + 2] = i1; n++; } }
  if (n) I.needsUpdate = true; return n;
}
function prepModel(scene, o) {
  if (scene.userData.fit) return scene.userData.fit;
  const THREE = T(); scene.updateMatrixWorld(true);
  scene.traverse(m => { if (m.isMesh && m.geometry && [].concat(m.material).some(mt => mt?.side === THREE.DoubleSide)) fixWinding(m.geometry); });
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
    // spårvidd: ytterkanten nere vid hjulen (backspeglar och lister högre upp räknas inte), hjulets mitt ca 11 cm innanför
    const edge = (x0, sd) => { let e = 0; for (const a of Q.values()) for (let i = 0; i < a.length; i += 3) { const p = N(a[i], a[i + 1], a[i + 2]); if (Math.abs(p[0] - x0) < 0.06 && p[1] < 0.12 && p[2] * sd > e) e = p[2] * sd; } return e > 0.1 ? e : zw + 0.03; };
    wheels = [[xf, 1], [xr, 0]].flatMap(([x, f]) => [1, -1].map(sd => ({ x, y: r, z: sd * Math.min(zw, edge(x, sd) - 0.11 / 4.4), r, front: !!f })));
    fit.guess = true;
  }
  // c) ta bort trianglar som ligger helt inne i ett hjul (däck, fälg, bromsskiva) – stora karossytor som bara korsar kanten får vara kvar
  const zIn = Math.min(...wheels.map(w => Math.abs(w.z))) - 0.1; // ca 40 cm inåt från hjulets mitt: däck, fälg, bromsskiva och ok
  const shared = new Map(); for (const m of meshes) shared.set(m.geometry, (shared.get(m.geometry) || 0) + 1);
  for (const m of meshes) { if (!m.parent) continue; const a = Q.get(m); let g = m.geometry; const idx = g.index, n = idx ? idx.count : g.attributes.position.count, keep = new Uint32Array(n);
    let drop = 0, kn = 0; const inW = i => { const p = N(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); if (Math.abs(p[2]) < zIn) return false; for (const w of wheels) { const rc = w.r * 1.12; if (Math.sign(p[2]) === Math.sign(w.z) && (p[0] - w.x) ** 2 + (p[1] - w.y) ** 2 < rc * rc) return true; } return false; };
    for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2; if (inW(i0) && inW(i1) && inW(i2)) drop++; else { keep[kn++] = i0; keep[kn++] = i1; keep[kn++] = i2; } }
    if (!drop) continue; if (shared.get(g) > 1) { g = g.clone(); m.geometry = g; }
    if (!kn) { m.visible = false; continue; }
    const kp = g.attributes.position.count > 65535 ? keep.slice(0, kn) : Uint16Array.from(keep.subarray(0, kn)); g.setIndex(new THREE.BufferAttribute(kp, 1)); }
  fit.wheels = wheels.map(w => ({ ...w, x: w.x * len + cx, y: w.y * len + y0, z: w.z * len + cz, r: w.r * len })); // tillbaka till q-ramen
  // livery: bilen behåller sin egen dekor (lack, dekaler och rutor i texturen, inredningen i modellen), t.ex. lagets egna bilar
  if (!o.livery) try { splitGlass(scene, meshes, Q, N, fit, len, cx, cz, y0); } catch (e) { console.warn('Rutorna kunde inte delas upp:', e); }
  if (!o.paint && !o.livery) try { findBodyTint(meshes, Q, N, fit); } catch (e) { console.warn('Lackfärgen kunde inte hittas:', e); }
  return (scene.userData.fit = fit);
}

// ---------- rutor: framruta + främre sidorutor genomskinliga, övriga mörka ----------
// Kupéns glas hittas på materialnamn (glass/window …) eller genomskinliga material, annars – för modeller där rutorna är målade
// i texturen – på färgen (mörkt/grått, omättat) högt upp på karossen. Trianglarna delas i två nya nät: 'front' och 'rear'.
const LIGHT_RE = /light|lamp|lens|lyse|signal|brake|reverse|fog|head|tail|indicator|blink/i, CABIN_GLASS_RE = /glass|glas|window|windshield|windscreen|ruta|trans|scheibe|vidrio/i, INT_RE = /interior|seat|dash|salon|stol|inred/i;
function texSampler(tex) {
  const im = tex?.image; if (!im || !im.width) return null; const W = Math.min(256, im.width), H = Math.min(256, im.height);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  return (u, v) => { u -= Math.floor(u); v -= Math.floor(v); const i = (Math.min(H - 1, Math.floor(v * H)) * W + Math.min(W - 1, Math.floor(u * W))) * 4; return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; };
}
function splitGlass(scene, meshes, Q, N, fit, len) {
  const THREE = T(), mats = m => Array.isArray(m.material) ? m.material : [m.material];
  let Hn = 0; for (const a of Q.values()) for (let i = 1; i < a.length; i += 3) Hn = Math.max(Hn, (a[i] - fit.minY) / len);
  const named = mt => mt && CABIN_GLASS_RE.test(mt.name || '') && !LIGHT_RE.test(mt.name || ''), clear = mt => mt && (mt.transparent || (mt.opacity ?? 1) < 1 || mt.transmission > 0);
  const anyNamed = meshes.some(m => m.parent && mats(m).some(mt => named(mt)));
  fit.hasInterior = meshes.some(m => m.parent && m.visible && (INT_RE.test(m.name) || mats(m).some(mt => INT_RE.test(mt?.name || ''))));
  const tri = [], va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const m of meshes) {
    if (!m.parent || !m.visible) continue; const mt = mats(m)[0], g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count, a = Q.get(m);
    // namngivet glas räknas alltid; genomskinliga material och färgregeln kollar dessutom färgen (en vit kaross med alfakanal är inget glas)
    const isGlassMat = named(mt); let samp = null, col = null;
    if (!isGlassMat && anyNamed && !clear(mt)) continue;
    if (!isGlassMat) { if (mt?.map) samp = texSampler(mt.map); else if (mt?.color) col = [mt.color.r, mt.color.g, mt.color.b].map(c => Math.pow(c, 1 / 2.2)); }
    const uv = g.attributes.uv, glassCol = (c, tex) => { const mx = Math.max(...c), mn = Math.min(...c), sat = mx > 0.01 ? (mx - mn) / mx : 0, lum = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; return (lum < 0.33 && sat < 0.45) || (tex && lum < 0.62 && sat < 0.18) || (!tex && c[2] - c[0] > 0.05 && c[2] >= c[1] && lum < 0.66 && sat < 0.35); }; // grått bara i texturer (enfärgat grått är oftast lack); blågrått enfärgat = tonat glas
    if (!isGlassMat && col && !glassCol(col)) continue;
    for (let t = 0; t < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      const p0 = N(a[i0 * 3], a[i0 * 3 + 1], a[i0 * 3 + 2]), p1 = N(a[i1 * 3], a[i1 * 3 + 1], a[i1 * 3 + 2]), p2 = N(a[i2 * 3], a[i2 * 3 + 1], a[i2 * 3 + 2]);
      const cy = (p0[1] + p1[1] + p2[1]) / 3; if (cy < 0.6 * Hn || cy > 0.985 * Hn) continue; // kupéns höjd (ovanför motorhuven)
      va.set(...p0); vb.set(...p1); vc.set(...p2); nn.subVectors(vb, va).cross(vc.clone().sub(va)); const ar = nn.length(); if (ar < 1e-12) continue; nn.divideScalar(ar);
      if (Math.abs(nn.y) > 0.86) continue; // taket och motorhuven är inga rutor
      if (!isGlassMat && samp && cy > 0.9 * Hn && Math.abs(nn.y) > 0.45) continue; // texturregeln: inte taket (mörka tak finns)
      if (!isGlassMat && samp) { if (!uv) continue; const u = (uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3, v = (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3; if (!glassCol(samp(u, v), true)) continue; } else if (!isGlassMat && !col) continue;
      tri.push({ m, t, x: (p0[0] + p1[0] + p2[0]) / 3, y: cy, z: (p0[2] + p1[2] + p2[2]) / 3, ny: nn.y, ymax: Math.max(p0[1], p1[1], p2[1]) });
    }
  }
  if (tri.length < 8) return;
  let gx0 = 1e9, gx1 = -1e9; for (const q of tri) { if (q.x < gx0) gx0 = q.x; if (q.x > gx1) gx1 = q.x; }
  const xB = gx1 - 0.46 * (gx1 - gx0); // B-stolpen: framrutan + främre sidorutorna ligger framför
  const by = new Map(); for (const q of tri) { (by.get(q.m) || by.set(q.m, { f: new Set(), r: new Set() }).get(q.m))[q.x > xB ? 'f' : 'r'].add(q.t); }
  for (const [m, S] of by) {
    const g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count, keep = [], F = [], Rr = [];
    for (let t = 0; t < n; t += 3) { const tr = [idx ? idx.getX(t) : t, idx ? idx.getX(t + 1) : t + 1, idx ? idx.getX(t + 2) : t + 2]; (S.f.has(t) ? F : S.r.has(t) ? Rr : keep).push(...tr); }
    const mk = (list, kind) => { if (!list.length) return; const g2 = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) g2.setAttribute(k, at); g2.setIndex(list);
      const mm = new THREE.Mesh(g2, m.material); mm.name = m.name + '_glas_' + kind; mm.userData.glass = kind; mm.position.copy(m.position); mm.quaternion.copy(m.quaternion); mm.scale.copy(m.scale); m.parent.add(mm); };
    mk(F, 'front'); mk(Rr, 'rear');
    if (keep.length) g.setIndex(keep); else m.visible = false;
  }
  // kupéns mått (q-ramen, meter i modellens enheter) för inredningen: förare, ratt, bur …
  const fr = tri.filter(q => q.x > xB), zs = fr.map(q => Math.abs(q.z)), zmax = zs.length ? Math.max(...zs) : 0.2;
  // takhöjden mäts på de främre sidorutornas överkant (inte takräcken eller annat svart på taket)
  const side = fr.filter(q => Math.abs(q.ny) < 0.6 && Math.abs(q.z) > 0.6 * zmax), roofN = side.length ? Math.max(...side.map(q => q.ymax)) : Math.max(...tri.map(q => q.y)), topF = fr.filter(q => q.y > roofN - 0.05 && q.y <= roofN + 0.01);
  fit.cabin = { xA: gx1 * len + fit.cx, xB: xB * len + fit.cx, xC: gx0 * len + fit.cx, belt: Math.min(...fr.map(q => q.y)) * len + fit.minY, roof: roofN * len + fit.minY, zh: zmax * len,
    xr: (topF.length ? Math.max(...topF.map(q => q.x)) : xB + 0.5 * (gx1 - xB)) * len + fit.cx, zTop: (topF.length ? Math.max(...topF.map(q => Math.abs(q.z))) : 0.3) * len };
}

// ---------- omlackering av modeller med målad textur ----------
// Karossens färg hittas som den vanligaste färgen på bilens utsida (provad i texturen, viktad med ytans storlek).
// Vid omlackering byts just de pixlarna i texturen mot spelarens färg – skuggningen i texturen (ljust/mörkt) behålls,
// så dekaler, rutor, lampor och detaljer blir kvar.
const rgb2hsl = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
  if (d > 1e-6) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; };
function findBodyTint(meshes, Q, N, fit) {
  const THREE = T(), byMat = new Map(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  let Hn = 0, Zn = 0; for (const a of Q.values()) for (let i = 0; i < a.length; i += 3) { const p = N(a[i], a[i + 1], a[i + 2]); Hn = Math.max(Hn, p[1]); Zn = Math.max(Zn, Math.abs(p[2])); }
  for (const m of meshes) {
    if (!m.parent || !m.visible || m.userData.glass) continue; const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (!mt?.map) continue;
    const samp = texSampler(mt.map), uv = m.geometry.attributes.uv; if (!samp || !uv) continue; const a = Q.get(m), g = m.geometry, idx = g.index, n = idx ? idx.count : g.attributes.position.count;
    const E = byMat.get(mt.name) || byMat.set(mt.name, { area: 0, bins: new Map() }).get(mt.name);
    for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      const p0 = N(a[i0 * 3], a[i0 * 3 + 1], a[i0 * 3 + 2]), p1 = N(a[i1 * 3], a[i1 * 3 + 1], a[i1 * 3 + 2]), p2 = N(a[i2 * 3], a[i2 * 3 + 1], a[i2 * 3 + 2]);
      const cy = (p0[1] + p1[1] + p2[1]) / 3, cz = Math.abs((p0[2] + p1[2] + p2[2]) / 3); va.set(...p0); vb.set(...p1); vc.set(...p2); const nn = vb.sub(va).cross(vc.sub(va)), ar = nn.length() / 2; if (ar < 1e-9) continue;
      const ny = nn.y / (2 * ar); const outer = cz > 0.72 * Zn || (ny > 0.6 && cy > 0.45 * Hn); if (!outer || cy < 0.12 * Hn) continue; // karossens utsida: sidor, motorhuv, tak, baklucka
      const c = samp((uv.getX(i0) + uv.getX(i1) + uv.getX(i2)) / 3, (uv.getY(i0) + uv.getY(i1) + uv.getY(i2)) / 3), lum = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; if (lum < 0.1) continue; // svart = rutor, däck, lister
      const [hh, ss, ll] = rgb2hsl(...c), key = ss > 0.22 ? 'h' + Math.round(hh * 24) % 24 : 'g' + Math.round(ll * 6), b = E.bins.get(key) /* kulör (oberoende av skuggning), grått efter ljushet */ || E.bins.set(key, { w: 0, r: 0, g: 0, b: 0 }).get(key); b.w += ar; b.r += c[0] * ar; b.g += c[1] * ar; b.b += c[2] * ar; E.area += ar; }
  }
  let best = null; for (const [name, E] of byMat) if (!best || E.area > best.E.area) best = { name, E }; if (!best) return;
  let top = null; for (const b of best.E.bins.values()) if (!top || b.w > top.w) top = b; if (!top) return;
  fit.tint = { mat: best.name, dom: [top.r / top.w, top.g / top.w, top.b / top.w] };
}
const TINT = new Map();
function tintTexture(tex, dom, paint) {
  const THREE = T(), key = tex.uuid + '|' + paint.map(v => v.toFixed(3)).join(','); if (TINT.has(key)) return TINT.get(key);
  const im = tex.image; if (!im?.width) return tex; const W = Math.min(2048, im.width), H = Math.min(2048, im.height), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); x.drawImage(im, 0, 0, W, H); const D = x.getImageData(0, 0, W, H), d = D.data;
  const [dh, ds, dl] = rgb2hsl(...dom), grey = ds < 0.16, P = paint.map(v => Math.pow(v, 1 / 2.2)); // spelarens färg (linjär) → sRGB som texturen
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, [h, s2, l] = rgb2hsl(r, g, b);
    let m; if (grey) m = s2 < 0.25 && l > dl - 0.32 ? 1 - Math.max(0, (dl - 0.2 - l) / 0.12) : 0;
    else { let dh2 = Math.abs(h - dh); dh2 = Math.min(dh2, 1 - dh2); m = s2 > ds * 0.35 && l > 0.06 && l < 0.97 ? Math.max(0, 1 - Math.max(0, dh2 - 0.035) / 0.05) : 0; }
    if (m <= 0) continue; const k = Math.min(1.6, l / Math.max(0.05, dl)); // skuggning: ljusare/mörkare än grundfärgen
    d[i] = 255 * Math.min(1, r + (P[0] * k - r) * m); d[i + 1] = 255 * Math.min(1, g + (P[1] * k - g) * m); d[i + 2] = 255 * Math.min(1, b + (P[2] * k - b) * m);
  }
  x.putImageData(D, 0, 0); const t2 = new THREE.CanvasTexture(cv); t2.flipY = tex.flipY; t2.colorSpace = tex.colorSpace; t2.wrapS = tex.wrapS; t2.wrapT = tex.wrapT; t2.anisotropy = tex.anisotropy; t2.magFilter = tex.magFilter; t2.minFilter = tex.minFilter;
  if (TINT.size > 40) TINT.delete(TINT.keys().next().value); TINT.set(key, t2); return t2;
}

// full = högdetaljversionen (manifestets "full": 200 000 trianglar och textur i 4096 px ur Tripo-filen) – bara spelarens egen bil. De stora filerna hålls inte kvar i minnet
// mer än två åt gången (garaget bläddrar igenom bilarna), den äldsta släpps och dess geometri och texturer frigörs.
// De lätta modellerna: de tolv senast använda sparas, resten släpps (annars växer minnet för varje lopp med nya motståndare).
const LIGHT = [];
function keepLight(file) { const i = LIGHT.indexOf(file); if (i >= 0) LIGHT.splice(i, 1); LIGHT.push(file); while (LIGHT.length > 12) cache.delete(LIGHT.shift()); }
const FULL = [];
function keepFull(file) { const i = FULL.indexOf(file); if (i >= 0) FULL.splice(i, 1); FULL.push(file);
  while (FULL.length > 2) { const f = FULL.shift(), p = cache.get(f); cache.delete(f);
    p?.then(sc => sc.traverse(m => { if (!m.isMesh) return; m.geometry?.dispose(); for (const mt of [].concat(m.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) mt?.[k]?.dispose(); })).catch(() => { }); } }
async function sourceFor(modelId, full = false) {
  const c = await customModel(modelId);
  if (c?.buf) { const key = 'custom:' + modelId; if (!cache.has(key)) cache.set(key, parseGlb(c.buf)); const opt = { rot: c.rot || 0, flip: !!c.flip, paint: c.paint !== false, paintMat: c.paintMat || '' }, sc = await cache.get(key); prepModel(sc, opt); return { scene: sc, opt }; }
  const man = await manifest(), def = man.cars?.[modelId]; if (!def) return null; const file = full ? def.full : def.file; if (!file) return null;
  if (!cache.has(file)) { const p = gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + file, g => res(g.scene), undefined, rej))); cache.set(file, p); p.catch(() => cache.delete(file)); }
  if (full) keepFull(file); else keepLight(file);
  const opt = { rot: def.rotY ? Math.round(def.rotY / (Math.PI / 2)) : 0, flip: !!def.flip, paint: def.paint !== false, paintMat: def.paintMat || '', scale: def.scale, offset: def.offset, wheels: def.wheels, keepWheels: !!def.keepWheels, lift: def.lift || 0, livery: !!def.livery };
  const sc = await cache.get(file); prepModel(sc, opt); return { scene: sc, opt };
}

// ---------- föraren: en riktig 3D-figur (assets/models/driver.glb) som sitter i alla bilar ----------
// Filen är förberedd i sittande körställning: origo i höftleden, x fram, y upp, z höger, meter. Två nät: kropp och hjälm
// (hjälmen döljs i förarvyn). Läses in en gång; varje bil får en klon som delar geometri och material.
let driverP = null;
export function driverScene() {
  return driverP ??= manifest().then(man => { const f = man.driver?.file; if (!f) return null;
    return gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + f, g => res(g.scene), undefined, rej))); })
    .then(sc => { if (!sc) return null; sc.traverse(m => { if (!m.isMesh) return; const mt = m.material; if (mt) { mt.side = T().DoubleSide; if (mt.map) mt.map.anisotropy = 4; } m.userData.driverPart = /head/i.test(m.name) ? 'head' : 'body'; }); return sc; })
    .catch(e => { console.warn('Föraren kunde inte laddas:', e); return null; });
}
// Fälgen (Fifteen52 Tarmac EVO, förenklad) som sitter på alla bilars hjul: noderna spoke0/badge0 (nära) och spoke1/badge1 (avstånd)
let rimP = null;
export function rimScene() {
  return rimP ??= manifest().then(man => { const f = man.rim?.file; if (!f) return null;
    return gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + f, g => res(g.scene), undefined, rej))); }).catch(e => { console.warn('Fälgen kunde inte laddas:', e); return null; });
}
// Kupén (Arvids kupen.glb från Tripo, i full detalj) som används i förarvyn och i-bil-vyn i alla bilar; fit = hur den passas in
let cabinP = null;
export function cabinScene() {
  return cabinP ??= manifest().then(man => { const f = man.cabin?.file; if (!f) return null;
    return gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + f, g => { g.fit = man.cabin.fit || null; res(g); }, undefined, rej))); }).catch(e => { console.warn('Kupén kunde inte laddas:', e); return null; });
}
// Publiken runt banorna: 16 personer (noder p0–p15), fötterna i origo, ansiktet mot +x, meter, en gemensam texturatlas
let crowdP = null;
export function crowdScene() {
  return crowdP ??= manifest().then(man => { const f = man.crowd?.file; if (!f) return null;
    return gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + f, g => res(g.scene), undefined, rej))); }).catch(e => { console.warn('Publiken kunde inte laddas:', e); return null; });
}
// Träden (6 st: bark0–5, leaf0–5; kinds: 's' gran, 'b' lövträd) + förrenderade bilder till skogen långt bort (sommar/vinter, 6 rutor à 256×512 i en atlas)
let treesP = null;
export function treesScene() {
  return treesP ??= manifest().then(man => { const d = man.trees; if (!d?.file) return null; const THREE = T();
    const tex = f => new Promise((res, rej) => new THREE.TextureLoader().load(BASE + 'assets/models/' + f, res, undefined, rej));
    return Promise.all([gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + d.file, g => res(g.scene), undefined, rej))), tex(d.far), tex(d.farWinter)])
      .then(([sc, f, fw]) => ({ sc, kinds: d.kinds || null, hMul: d.hMul || null, far: { tex: f, size: d.farSize }, farW: { tex: fw, size: d.farWinterSize } })); }).catch(e => { console.warn('Träden kunde inte laddas:', e); return null; });
}
// Chauffören på huvudmenyn (stående, hjälmen under armen): fötterna på y=0, x fram. Läses in först när den behövs.
// Depåplanens rekvisita (tält, bussar, husbilar): manifest.pitProps → { key: { def, scene } } för de som gick att ladda
let pitP = null;
export function pitPropScenes() {
  return pitP ??= manifest().then(man => { const P = man.pitProps || {}, keys = Object.keys(P).filter(k => P[k]?.file);
    return gltfLoader().then(l => Promise.all(keys.map(k => new Promise(res => l.load(BASE + 'assets/models/' + P[k].file, g => res([k, { def: P[k], scene: g.scene }]), undefined, e => { console.warn('Depåmodell', k, 'kunde inte laddas:', e); res(null); })))))
      .then(L => Object.fromEntries(L.filter(Boolean))); }).catch(e => { console.warn('Depåmodellerna kunde inte laddas:', e); return {}; });
}
let standP = null;
export function driverStandScene() {
  return standP ??= manifest().then(man => { const f = man.driverStand?.file; if (!f) return null;
    return gltfLoader().then(l => new Promise((res, rej) => l.load(BASE + 'assets/models/' + f, g => res(g.scene), undefined, rej))); })
    .then(sc => { if (!sc) return null; sc.traverse(m => { if (!m.isMesh) return; const mt = m.material;
      // visningsscenen ritar linjärt utan gammakorrigering: texturen läses rakt av så att dräkten och ansiktet inte blir för mörka
      if (mt) { mt.side = T().DoubleSide; if (mt.map) { mt.map.colorSpace = T().NoColorSpace; mt.map.anisotropy = 4; mt.map.needsUpdate = true; } mt.needsUpdate = true; } m.castShadow = true; }); return sc; })
    .catch(e => { console.warn('Chauffören kunde inte laddas:', e); return null; });
}
// Klon av föraren: { g, body, head } – body/head är grupper så att hjälmen kan döljas separat
export function makeDriver(sc) {
  const THREE = T(), g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); g.add(body); g.add(head);
  sc.traverse(m => { if (!m.isMesh) return; const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = false; c.receiveShadow = true; (m.userData.driverPart === 'head' ? head : body).add(c); });
  return { g, body, head };
}
// Höftledens läge i förhållande till hjälmens mitt (i förarfilens mått)
export const DRIVER_HEAD = { x: -0.118, y: 0.830 }; // tools/modeller/forare_pose.py skriver ut måtten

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
// opt.full: spelarens egen bil – först den lätta modellen (syns direkt), sedan högdetaljversionen när den har laddats.
// opt.shadowProxy: den lätta modellen blir kvar som skugga (lager 1, som bara solens skuggkamera ritar) i stället för att
// den fulla modellens miljontals trianglar ritas en gång till i skuggkartan varje bild.
export function applyVehicleModel(G, modelId, paint, opt = {}) { return trackLoad(applyVehicleModelNow(G, modelId, paint, opt)); }
async function applyVehicleModelNow(G, modelId, paint, opt) {
  const ok = await applyOne(G, modelId, paint, false);
  if (ok && opt.num != null && opt.num !== '') await numberPlates(G, modelId, String(opt.num), opt.bw).catch(e => console.warn('Tävlingsnummer:', e));
  if (!opt.full || G?.userData?.disposed) return ok;
  const man = await manifest().catch(() => null); if (!man?.cars?.[modelId]?.full) return ok;
  const light = G.userData.glb; if (!(await applyOne(G, modelId, paint, true)) || G.userData.glb === light) return ok;
  const U = G.userData; U.full = true; if (U.numG) U.numG.visible = true; // applyOne döljer allt annat i karossgruppen
  if (light) { if (opt.shadowProxy) { light.visible = true; light.traverse(m => { m.layers.set(1); if (m.isMesh) { m.castShadow = true; m.receiveShadow = false; } }); U.glb.traverse(m => { if (m.isMesh) m.castShadow = false; }); U.shadowProxy = light; }
    else { light.parent?.remove(light); freeTextures(light); } }
  return true;
}
async function applyOne(G, modelId, paint, full) {
  if (!G?.userData?.bodyG) return false; let src;
  try { src = await sourceFor(modelId, full); } catch (e) { console.warn('Bilmodell kunde inte laddas:', modelId, full ? '(hög detalj)' : '', e); return false; }
  if (!src || G.userData.disposed) return false;
  const THREE = T(), U = G.userData, o = src.opt, root = src.scene.clone(true), holder = new THREE.Group();
  holder.add(root);
  // riktning, skala och placering ur prepModel (räknat innan hjulen togs bort, så att bilen står på marken)
  const F = root.userData.fit || prepModel(src.scene, o), L = (U.halfL || 2.2) * 2, s = o.scale || L / Math.max(0.1, F.len);
  const ground = 0; // bodyG sänks 0,28 m men rollP höjs lika mycket (poseCar) – nettot är 0, så modellens underkant ska ligga vid 0 både i loppet och i garaget
  root.rotation.set(0, F.rot, 0); root.scale.setScalar(s);
  root.position.set(-F.cx * s, ground - F.minY * s + (o.lift || 0), -F.cz * s); if (o.offset) { root.position.x += o.offset[0]; root.position.y += o.offset[1]; root.position.z += o.offset[2]; }
  root.updateMatrixWorld(true);
  // material: lack + skuggor. Allt som inte är glas/lampor görs ogenomskinligt (många nedladdade modeller har
  // karossen felaktigt markerad som genomskinlig, då syns interiören rakt igenom).
  const paintM = new THREE.MeshStandardMaterial({ color: new THREE.Color(...paint), metalness: 0.25, roughness: 0.5 }); paintM.userData.paint = 1;
  root.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true; if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); // vissa exporter saknar normaler
    for (const mt of (Array.isArray(m.material) ? m.material : [m.material])) if (mt && !GLASS_RE.test(mt.name)) fixOpaque(mt); });
  const stats = materialStats(root), pick = o.paintMat ? stats.find(x => x.name === o.paintMat)?.mat : autoPaint(stats);
  if (!o.paint && F.tint) root.traverse(m => { if (!m.isMesh || m.userData.glass) return; const sw = mt => { if (!mt || mt.name !== F.tint.mat || !mt.map) return mt; const c = mt.clone(); c.map = tintTexture(mt.map, F.tint.dom, paint); c.userData.paint = 1; return c; };
    m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material); });
  if (o.paint && pick) root.traverse(m => { if (!m.isMesh) return; const sw = mt => mt === pick || (mt && pick.name && mt.name === pick.name) ? paintM : mt; /* laddaren kan klona samma material */ m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material); });
  // material som ligger i samma plan som lacken (t.ex. BMW 116:s svarta lister under plåten) skjuts lite bakåt i djupbufferten,
  // annars blinkar de igenom lacken som svarta prickar (manifestets zBack: materialnamn)
  if (o.zBack?.length) root.traverse(m => { if (!m.isMesh) return; const sw = mt => { if (!mt || !o.zBack.includes(mt.name)) return mt; const c = mt.clone(); c.polygonOffset = true; c.polygonOffsetFactor = 2; c.polygonOffsetUnits = 6; return c; };
    m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material); });
  // rutor: framruta och främre sidorutor genomskinliga, bakre rutor mörktonade (prepModel har delat upp dem)
  const gm = glassMats();
  root.traverse(m => { if (!m.isMesh || !m.userData.glass) return; const f = m.userData.glass === 'front'; m.material = f ? gm.front : gm.rear; m.castShadow = !f; m.renderOrder = f ? 2 : 0; });
  if (F.cabin) { // innertakets höjd hittas med en stråle uppåt genom modellen, så att buren aldrig sticker ut genom taket
    holder.updateMatrixWorld(true); const rc = new THREE.Raycaster(), up = new THREE.Vector3(0, 1, 0), hits = []; root.traverse(m => { if (m.isMesh && m.visible) hits.push(m); });
    const ray = (x, y, z, d, far) => { rc.set(new THREE.Vector3(x, y, z), d); rc.far = far; return rc.intersectObjects(hits, false)[0] || null; };
    const ceil = (x, y, z) => { const h = ray(x, y, z, up, 2); return h ? h.point.y : null; };
    // golvet under förarens fötter: tröskelns underkant (lägsta höjd där karossens sida skymmer kupén) och golvplåten om modellen har en
    const fw = F.wheels?.filter(w => w.front), xArch = fw?.length ? Math.min(...fw.map(w => (w.x - F.cx - w.r * 1.2) * s)) : 9, side = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0);
    const floor = (xf, zf, yTop) => { const y0 = ground + (o.lift || 0), xs = [Math.min(xf + 0.15, xArch - 0.06), Math.min(xf, xArch - 0.06) - 0.12]; let sill = y0;
      for (const sd of [-1, 1]) for (const x of xs) { side.set(0, 0, -sd); let y = y0 + 0.02; for (; y < yTop; y += 0.025) if (ray(x, y, sd * 2.5, side, 2.25 - sd * zf)) break; sill = Math.max(sill, Math.min(y, yTop)); }
      let flo = sill; for (const dz of [-0.1, 0.1]) { const h = ray(xs[0], yTop, zf + dz, dn, yTop - y0 + 0.1); if (h && h.point.y < yTop - 0.12) flo = Math.max(flo, h.point.y); }
      return { y: Math.max(sill + 0.03, flo + 0.01), xArch }; };
    const drv = await driverScene(); if (G.userData.disposed) return false;
    const inw = new THREE.Vector3(), wall = (x, y, sd) => { inw.set(0, 0, -sd); const h = ray(x, y, sd * 2.5, inw, 2.5); return h ? Math.abs(h.point.z) : null; }; // karossens yttersida på höjden y
    const kit = interiorKit(F, s, ground + (o.lift || 0), ceil, drv, floor, wall); if (kit) { holder.add(kit); U.kit = kit; }
    // förarvyns mått räknas först när någon kör bilen i förarvyn (strålarna tar tid i stora modeller)
    let cf; Object.defineProperty(U, 'cockFit', { configurable: true, enumerable: false, get: () => cf === undefined ? (cf = cockFit(holder, U.kit)) : cf });
  }
  // hjul: modellens egna hjul är borttagna (prepModel) – spelets hjul flyttas till där modellens hjul satt och får deras storlek
  for (const c of [...U.bodyG.children]) c.visible = false; U.bodyG.add(holder); U.glb = holder; U.modelId = modelId; U.livery = !!o.livery; U.paintMat = o.paint && pick ? paintM : null; // förarvyns motorhuv (View3.cockpitFront)
  if (F.wheels && U.liftG) {
    G.updateMatrixWorld(true); const v = new THREE.Vector3();
    for (const w of U.wheels) {
      const m = F.wheels.find(q => q.front === w.front && Math.sign(q.z - F.cz) === Math.sign(w.piv.position.z)); if (!m) continue;
      w.orig ||= [w.piv.position.x, w.piv.position.z, w.baseY ?? 0.31];
      v.set(m.x - F.cx, 0, m.z - F.cz).multiplyScalar(s); w.piv.position.x = v.x; w.piv.position.z = v.z;
      const r = clampR(m.r * s, L); w.baseY = r; w.piv.position.y = r; w.wh.scale.setScalar(r / 0.31);
    }
  }
  return true;
}
// ---------- tävlingsnummer på bilmodellen ----------
// Manifestets rutor (cars[id].nums) visar var bilens egna nummer sitter i texturen: [vy, a0, a1, y0, y1] i modellens mått (m).
// Vy L/R = vänster/höger sida (a = x), F/B = fram/bak (a = z), Lc/Rc = rund dörrskylt. Över varje ruta läggs en skylt med numret
// ur menyn (svart på vit eller vit på svart botten): strålar från vyns håll hittar ytan i mitten och vid kanterna, skylten lutar
// som ytan och ligger 8 mm utanför den.
const NUM_VIEW = { L: { d: [0, 0, 1], r: [-1, 0, 0] }, R: { d: [0, 0, -1], r: [1, 0, 0] }, F: { d: [-1, 0, 0], r: [0, 0, -1] }, B: { d: [1, 0, 0], r: [0, 0, 1] } };
const NUM_MAT = new Map();
function numMaterial(txt, bw, asp, round) {
  const key = txt + '|' + bw + '|' + (round ? 'o' : Math.round(asp * 4) / 4); if (NUM_MAT.has(key)) return NUM_MAT.get(key);
  const THREE = T(), W = 512, H = round ? 512 : Math.max(96, Math.min(512, Math.round(W / Math.max(1, asp)))), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), dark = bw === 'bw';
  g.fillStyle = dark ? '#0d0d0f' : '#f4f3ee'; if (round) { g.beginPath(); g.arc(W / 2, H / 2, W / 2, 0, Math.PI * 2); g.fill(); } else g.fillRect(0, 0, W, H);
  let fs = Math.round(H * (round ? 0.5 : 0.8)); const face = n => `900 ${n}px "Arial Black", Impact, Arial`; g.font = face(fs);
  const mw = W * (round ? 0.72 : 0.88), tw = g.measureText(txt).width; if (tw > mw) { fs = Math.floor(fs * mw / tw); g.font = face(fs); }
  g.fillStyle = dark ? '#f7f6f0' : '#0b0b0d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2 + fs * 0.05);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  if (NUM_MAT.size > 120) NUM_MAT.delete(NUM_MAT.keys().next().value);
  NUM_MAT.set(key, mat); return mat;
}
async function numberPlates(G, modelId, txt, bw) {
  const U = G?.userData; if (!U?.glb || U.disposed) return;
  const man = await manifest().catch(() => null), boxes = man?.cars?.[modelId]?.nums; if (!boxes?.length || U.disposed || !U.glb) return;
  const THREE = T(), holder = U.glb; holder.updateMatrixWorld(true); const list = []; holder.traverse(m => { if (m.isMesh && m.visible) list.push(m); });
  const W = holder.matrixWorld, rc = new THREE.Raycaster(), O = new THREE.Vector3(), D = new THREE.Vector3();
  const cast = (v, a, y) => { if (v.d[2]) O.set(a, y, -v.d[2] * 9); else O.set(-v.d[0] * 9, y, a);
    O.applyMatrix4(W); D.set(...v.d).transformDirection(W); rc.set(O, D); rc.far = 30; const h = rc.intersectObjects(list, false)[0]; return h ? holder.worldToLocal(h.point.clone()) : null; };
  const grp = new THREE.Group(); grp.name = 'tavlingsnummer';
  for (const [vw, a0, a1, y0, y1, cover, lack] of boxes) { // cover: slät platta i den färgen (döljer ett nummer som sitter i texturen, t.ex. på en dörr); lack = följer bilens lackfärg
    const v = NUM_VIEW[vw?.[0]], round = vw.length > 1; if (!v) continue;
    const ac = (a0 + a1) / 2, yc = (y0 + y1) / 2, C = cast(v, ac, yc); if (!C) continue;
    const lim = Math.max(a1 - a0, y1 - y0) * 1.6, near = p => p && p.distanceTo(C) < lim ? p : null;
    const L = near(cast(v, a0, yc)), R = near(cast(v, a1, yc)), Tp = near(cast(v, ac, y1)), Bt = near(cast(v, ac, y0));
    const rv = new THREE.Vector3(...v.r), up = new THREE.Vector3(0, 1, 0); let w = a1 - a0, h = y1 - y0;
    if (L && R) { const d = R.clone().sub(L); w = d.length(); if (d.dot(rv) < 0) d.negate(); rv.copy(d.normalize()); }
    if (Tp && Bt) { const d = Tp.clone().sub(Bt); h = d.length(); up.copy(d.normalize()); }
    up.addScaledVector(rv, -up.dot(rv)).normalize(); const n = new THREE.Vector3().crossVectors(rv, up);
    let off = 0; for (const p of [L, R, Tp, Bt]) if (p) off = Math.max(off, p.clone().sub(C).dot(n));
    const m = new THREE.Mesh(round ? new THREE.CircleGeometry(Math.min(w, h) / 2, 40) : new THREE.PlaneGeometry(w, h), cover ? new THREE.MeshStandardMaterial({ color: new THREE.Color().setStyle(cover, THREE.LinearSRGBColorSpace), roughness: 0.6, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }) : numMaterial(txt, bw, w / h, round)); if (cover && lack) m.userData.lack = m.material.color.clone();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rv, up, n)); m.position.copy(C).addScaledVector(n, Math.min(0.06, off) + 0.008);
    m.castShadow = false; m.receiveShadow = true; m.userData.noShadow = true; grp.add(m);
  }
  if (U.disposed) return; if (U.numG) U.numG.parent?.remove(U.numG); U.numG = grp; U.bodyG.add(grp);
}
const clampR = (r, L = 4.4) => Math.max(0.24, Math.min(0.42 * Math.max(1, L / 4.8), r)); // rimliga hjulradier (m); bussens hjul får vara större
let GM = null, KM = null;
function glassMats() { const THREE = T(); return GM ||= {
  front: new THREE.MeshStandardMaterial({ color: 0xa9c2cf, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }),
  rear: new THREE.MeshStandardMaterial({ color: 0x10171c, roughness: 0.12, metalness: 0.35 }) }; }
// Förarens ben i låga bilar: underbenen fälls framåt runt knät (som en rallyförare som sitter lågt med raka ben) så att fötterna
// hamnar på golvet i stället för att sticka ut under bilen. Räcker inte det trycks det som fortfarande är under golvet upp till golvet.
const LEG = { foot: -0.401, kx: 0.340, ky: 0.012, shin: 0.413 }, BENT = new Map();
function bentLegs(geo, lift, floorY, fwd = 9) { // fwd: hur långt fram fötterna får flytta innan de når framhjulshuset
  const th = Math.min(Math.acos(Math.max(Math.cos(1.35), 1 - lift / LEG.shin)), Math.asin(Math.min(1, fwd / LEG.shin))), key = geo.uuid + '|' + th.toFixed(2) + '|' + floorY.toFixed(2); if (BENT.has(key)) return BENT.get(key);
  const g = geo.clone(), P = g.attributes.position, Nn = g.attributes.normal, ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i); const w = ss(LEG.ky, LEG.ky - 0.10, y) * ss(LEG.kx - 0.18, LEG.kx - 0.10, x); if (w <= 0) continue;
    const a = th * w, c = Math.cos(a), sn = Math.sin(a), dx = x - LEG.kx, dy = y - LEG.ky; x = LEG.kx + dx * c - dy * sn; y = LEG.ky + dx * sn + dy * c; P.setXY(i, x, Math.max(y, floorY));
    if (Nn) { const nx = Nn.getX(i), ny = Nn.getY(i); Nn.setXY(i, nx * c - ny * sn, nx * sn + ny * c); } }
  P.needsUpdate = true; if (Nn) Nn.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); if (BENT.size > 60) BENT.delete(BENT.keys().next().value); BENT.set(key, g); return g;
}
// Inredning som syns genom de genomskinliga rutorna: förare med hjälm, ratt, skyddsbur – och instrumentbräda, stolar och golv
// om modellen saknar egen inredning. Allt placeras efter kupéns mått som prepModel mätte upp ur rutorna.
function interiorKit(F, s, ground, ceil = () => null, drv = null, floor = null, wall = null) {
  const THREE = T(), C = F.cabin, xA = s * (C.xA - F.cx), xB = s * (C.xB - F.cx), belt = ground + s * (C.belt - F.minY), roof = ground + s * (C.roof - F.minY), zh = s * C.zh;
  if (!(roof - belt > 0.25 && roof - belt < 0.85 && xA - xB > 0.5 && zh > 0.45 && zh < 1.0)) return null;
  KM ||= { suit: new THREE.MeshStandardMaterial({ color: 0x1d3f8f, roughness: 0.8 }), helm: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.35, metalness: 0.1 }),
    visor: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.6 }), dark: new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.9 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.85 }), cage: new THREE.MeshStandardMaterial({ color: 0xc9cdd3, roughness: 0.35, metalness: 0.75 }), glove: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 }) };
  const g = new THREE.Group(), add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // burens rör hålls innanför karossen: dörrens yttersida minus plåt och klädsel (11 cm); träffar strålen något långt inne (öppen ruta) gäller det vanliga måttet
  const inside = p => { if (!wall || Math.abs(p[2]) < 0.2) return p; const sd = Math.sign(p[2]), w = wall(p[0], p[1], sd); return w != null && w > zh * 0.6 && Math.abs(p[2]) > w - 0.11 ? [p[0], p[1], sd * (w - 0.11)] : p; };
  const tube = (a0, b0, r = 0.022) => { const a = inside(a0), b = inside(b0), A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); if (L < 0.01) return;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), KM.cage); m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); };
  const zd = -Math.min(0.42, zh * 0.48), xs = xB + 0.18, hy = Math.min(belt + 0.36, roof - 0.16);
  // föraren: 3D-figuren (driver.glb) med hjälmen där den enkla föraren hade den – annars den enkla föraren
  const xw = xB + 0.66, yw = belt + 0.02;
  if (drv) {
    const k = 0.9, d = makeDriver(drv); // 0,9 × filens 1,8 m ≈ en förare på 1,65 m i sittande ställning
    d.g.scale.setScalar(k); d.g.position.set(xs - 0.02 - DRIVER_HEAD.x * k, Math.min(hy, roof - 0.21 * k) - DRIVER_HEAD.y * k, zd); g.add(d.g); // hjälmen strax under innertaket
    if (floor) { const P = d.g.position, xf = P.x + 0.4 * k, fl = floor(xf, zd, P.y - 0.1 * k), lift = (fl.y - (P.y + LEG.foot * k)) / k; // hur mycket fötterna måste upp (i förarfilens mått)
      if (lift > 0.005) for (const m of d.body.children) m.geometry = bentLegs(m.geometry, lift, (fl.y - P.y) / k, Math.max(0, (fl.xArch - 0.1 - xf) / k)); }
  } else {
    add(new THREE.CylinderGeometry(0.16, 0.19, 0.55, 10), KM.suit, xs + 0.04, belt + 0.02, zd, 0, 0, 0.22);
    add(new THREE.SphereGeometry(0.135, 14, 10), KM.helm, xs - 0.02, hy, zd);
    add(new THREE.BoxGeometry(0.06, 0.09, 0.2), KM.visor, xs + 0.1, hy + 0.01, zd);
    for (const sd of [-1, 1]) { const sh = [xs + 0.06, belt + 0.2, zd + sd * 0.17], hand = [xw - 0.06, yw + 0.04, zd + sd * 0.15]; tube(sh, hand, 0.045); g.children[g.children.length - 1].material = KM.suit; add(new THREE.SphereGeometry(0.045, 8, 6), KM.glove, ...hand); }
  }
  // ratt
  add(new THREE.TorusGeometry(0.17, 0.022, 8, 24), KM.dark, xw, yw, zd, 0, Math.PI / 2, 0).rotation.set(0, Math.PI / 2, -0.5, 'ZYX');
  // skyddsbur (rokkiralli-bilar har alltid bur)
  const xh = xB - 0.06, zt = zh - 0.1, ztt = Math.min(zt - 0.06, s * C.zTop - 0.1), xr = Math.min(s * (C.xr - F.cx) - 0.12, xA - 0.3), xa = xA - 0.3;
  const under = (x, z) => { const c = ceil(x, belt + 0.05, z); return c == null ? roof - 0.12 : Math.min(roof - 0.05, c - 0.05); }; // strax under innertaket
  const top = Math.min(under(xh, ztt), under(xh, -ztt), under(xh, 0)), topA = Math.min(under(xr, ztt), under(xr, -ztt), under(xr, 0), top + 0.05), xs2 = xh - 0.5, yStay = Math.min(belt - 0.3, under(xs2, zt - 0.1) - 0.05);
  for (const sd of [-1, 1]) {
    tube([xh, belt - 0.42, sd * zt], [xh, belt, sd * zt]); tube([xh, belt, sd * zt], [xh, top, sd * ztt]); // bågen följer sidorutans lutning inåt
    tube([xa, belt - 0.12, sd * (zt - 0.05)], [xr, topA, sd * ztt]); tube([xh, top, sd * ztt], [xr, topA, sd * ztt]);
    tube([xh, belt - 0.36, sd * zt], [xa, belt - 0.06, sd * zt]); tube([xh, belt - 0.06, sd * zt], [xa, belt - 0.36, sd * zt]); // dörrbågar (X)
    tube([xh, top, sd * ztt], [xs2, yStay, sd * (zt - 0.08)]); // bakstag
  }
  tube([xh, top, -ztt], [xh, top, ztt]); tube([xh, belt - 0.42, zt], [xh, top, -ztt]); tube([xr, topA, -ztt], [xr, topA, ztt]);
  // instrumentbräda, stolar och golv om modellen inte har egen inredning
  if (!F.hasInterior) {
    const dx0 = Math.max(xw + 0.1, xA - 0.65), dx1 = xA - 0.04;
    if (dx1 > dx0) add(new THREE.BoxGeometry(dx1 - dx0, 0.28, zh * 1.85), KM.dark, (dx0 + dx1) / 2, belt - 0.1, 0);
    for (const z of [zd, -zd]) { add(new THREE.BoxGeometry(0.1, 0.62, 0.48), KM.seat, xB - 0.02, belt + 0.03, z, 0, 0, 0.18); add(new THREE.BoxGeometry(0.46, 0.1, 0.48), KM.seat, xB + 0.22, belt - 0.27, z); }
    add(new THREE.BoxGeometry(xA - (xB - 1.2), 0.03, zh * 1.9), KM.dark, (xA + xB - 1.2) / 2, belt - 0.44, 0);
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  return g;
}
// Förarvyn i den här bilmodellen: strålar mot modellen hittar framrutan (en rät linje genom flest träffar framåt) och mäter
// motorhuvens form framför den. null om rutan eller huven inte hittas – då används kupéns egen huv.
function cockFit(holder, kit) {
  const THREE = T(); holder.updateMatrixWorld(true); const W = holder.matrixWorld, rc = new THREE.Raycaster(), glass = [], body = [];
  holder.traverse(m => { if (!m.isMesh || !m.visible) return; let k = m; while (k && k !== holder) { if (k === kit) return; k = k.parent; } (m.userData.glass ? glass : body).push(m); });
  const cast = (o, d, list, far) => { const O = new THREE.Vector3(...o).applyMatrix4(W), D = new THREE.Vector3(...d).transformDirection(W);
    rc.set(O, D); rc.far = far; const h = rc.intersectObjects(list, false)[0]; return h ? holder.worldToLocal(h.point.clone()) : null; };
  // rutan: modellens framruta om den är urskild, annars det första som strålarna träffar (rutan är då en del av karossen).
  // Många strålar framåt på olika höjder; en rät linje x = a + b·y genom flest träffar (rutan lutar bakåt uppåt) är rutan.
  const front = glass.filter(m => m.userData.glass === 'front'), zE = -0.31;
  const ceil0 = cast([-0.30, 0.95, zE], [0, 1, 0], body, 1.2)?.y ?? 1.40, pts = [];
  for (const list of front.length ? [front, [...front, ...body]] : [[...body]]) {
    for (let y = 0.96; y < Math.min(1.32, ceil0 - 0.03); y += 0.02) for (const z of [zE, zE + 0.12, zE - 0.12]) { const h = cast([-0.25, y, z], [1, 0, 0], list, 2.0); if (h && h.x > 0.08 && h.x < 1.5) pts.push([y, h.x]); }
    if (pts.length >= 8) break; }
  let best = null;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const [ya, xa] = pts[i], [yb, xb] = pts[j]; if (Math.abs(yb - ya) < 0.06) continue;
    const b = (xb - xa) / (yb - ya); if (b > -0.3 || b < -3.2) continue; const a = xa - b * ya; let n = 0, ylo = 9, yhi = -9;
    for (const [y, x] of pts) if (Math.abs(a + b * y - x) < 0.02) { n++; ylo = Math.min(ylo, y); yhi = Math.max(yhi, y); }
    if (yhi - ylo > 0.10 && (!best || n > best.n)) best = { a, b, n, ylo, yhi }; }
  if (!best || best.n < 6) return null;
  // motorhuvens form ur modellen: strålar uppifrån längs mittlinjen och två sidolinjer, från rutans fot och framåt.
  // Ger längd, hur mycket huven sluttar, välvningen och bredden – förarvyn bygger en slät huv med de måtten (View3.buildHood).
  const hood0 = cast([best.a + best.b * 0.95 + 0.25, 2.5, 0], [0, -1, 0], body, 2.4)?.y ?? 0.9, xb = best.a + best.b * hood0;
  const down = (x, z) => { const h = cast([x, 2.5, z], [0, -1, 0], body, 2.4); return h && h.y < hood0 + 0.12 && h.y > 0.35 ? h.y : null; };
  const C = [], S = []; let last = null;
  for (let x = xb + 0.06; x < xb + 2.0; x += 0.1) { const h = down(x, 0); if (h == null || (last != null && Math.abs(h - last) > 0.09)) break; C.push([x, h]); last = h;
    S.push((down(x, 0.45) ?? h) + (down(x, -0.45) ?? h)); }
  if (C.length < 5) return null;
  const len = Math.max(0.55, Math.min(1.7, C.at(-1)[0] - xb)), drop = Math.max(0.02, Math.min(0.30, C[0][1] - C.at(-1)[1]));
  const mid = C.map((c, i) => c[1] - S[i] / 2).slice(1, -1).sort((a, b) => a - b), crown = Math.max(0, Math.min(0.06, mid[mid.length >> 1] ?? 0.02));
  const xm = xb + len * 0.5; let width = 0.62; for (const z of [0.66, 0.72, 0.78, 0.84, 0.9]) if (down(xm, z) != null && down(xm, -z) != null) width = z;
  return { hood: { len, drop, crown, width } };
}
// Anropas från poseCar: snurra/styr modellens egna hjul
export function poseModelWheels(U, steer, spin) { if (!U.glbWheels) return; for (const w of U.glbWheels) w.o.rotation.set(0, w.front ? -steer * 0.45 : 0, -spin, 'YXZ'); }
// Tar bort en inläst modell och visar de inbyggda delarna igen
export function removeVehicleModel(G) { const U = G?.userData; if (!U?.glb) return; for (const w of U.wheels || []) if (w.orig) { w.piv.position.x = w.orig[0]; w.piv.position.z = w.orig[1]; w.baseY = w.orig[2]; w.piv.position.y = w.orig[2]; w.wh.scale.setScalar(1); w.orig = null; } U.bodyG.remove(U.glb); U.glb = null; U.glbWheels = null; for (const c of U.bodyG.children) c.visible = true; for (const w of U.wheels) w.piv.visible = true; }

// ---------- dekor (livery) från vilken bil som helst på vilken bil som helst ----------
// En bils dekor ritas av ovanifrån, från sidorna, framifrån och bakifrån (ortografiskt, utan ljus) till en bild per
// renderare (liveryAtlas). En annan bil får sedan dekoren projicerad på sin kaross efter läge i bilens ram (0–1 i
// längd, höjd och bredd) och ytans riktning. Bara den egna lacken byts: punkter vars egen färg liknar bilens lackfärg
// (medianen på sidan) – rutor, lampor, däck, gummilister och nummer behåller sin egen färg. look.liv = 'paint' lägger
// i stället en vanlig lackfärg (look.paint) på bilar som har egen dekor.
const LIV = new WeakMap();
async function carFrame(modelId) {
  const src = await sourceFor(modelId); if (!src) return null;
  const THREE = T(), F = src.scene.userData.fit || prepModel(src.scene, src.opt), root = src.scene.clone(true), s = 1 / Math.max(0.1, F.len), g = new THREE.Group();
  root.rotation.set(0, F.rot, 0); root.scale.setScalar(s); root.position.set(-F.cx * s, -F.minY * s, -F.cz * s); g.add(root); g.updateMatrixWorld(true); return g;
}
export function liveryAtlas(renderer, modelId) {
  let m = LIV.get(renderer); if (!m) LIV.set(renderer, m = new Map());
  if (!m.has(modelId)) { const p = trackLoad(renderAtlas(renderer, modelId)); m.set(modelId, p); p.catch(() => m.delete(modelId)); }
  return m.get(modelId);
}
// Fönsterlinjen (andel av bilens höjd): karossen är som bredast nedanför den, kupén ovanför är smalare (sluttande rutor).
// Räknas ur bredden (95:e percentilen av |z|) i 40 höjdskikt: första skiktet ovanför 35 % av höjden som är smalare än 88 % av
// karossens typiska bredd (medianen mellan 15 och 50 % av höjden; hjulhusens utbuktningar och backspeglar påverkar inte).
function beltLine(g, box) {
  const THREE = T(), v = new THREE.Vector3(), H = box.max.y - box.min.y, zc = (box.max.z + box.min.z) / 2, nb = 40, bins = Array.from({ length: nb }, () => []);
  g.traverse(o => { if (!o.isMesh || !o.visible) return; const P = o.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 20000));
    for (let i = 0; i < P.count; i += st) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const b = Math.min(nb - 1, Math.floor((v.y - box.min.y) / H * nb)); if (b >= 0) bins[b].push(Math.abs(v.z - zc)); } });
  const w = bins.map(a => { if (a.length < 20) return 0; a.sort((x, y) => x - y); return a[Math.floor(a.length * 0.95)]; });
  const low = w.slice(Math.round(nb * 0.15), Math.round(nb * 0.5)).filter(x => x > 0).sort((x, y) => x - y), ref = low[low.length >> 1] || 0;
  let k = Math.round(nb * 0.35); while (k < nb * 0.85 && !(w[k] > 0 && w[k] < 0.88 * ref)) k++;
  return Math.min(0.85, Math.max(0.35, k / nb));
}
async function renderAtlas(renderer, modelId) {
  const THREE = T(), g = await carFrame(modelId); if (!g) return null; const own = [];
  g.traverse(o => { if (!o.isMesh) return; if (o.userData.glass) { o.visible = false; return; }
    const sw = mt => { const b = new THREE.MeshBasicMaterial({ map: mt?.map || null, color: mt?.color ? mt.color.clone() : new THREE.Color(1, 1, 1), side: THREE.DoubleSide, vertexColors: !!mt?.vertexColors }); b.toneMapped = false; own.push(b); return b; };
    o.material = Array.isArray(o.material) ? o.material.map(sw) : sw(o.material); });
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const rt = new THREE.WebGLRenderTarget(1024, 1024); rt.scissorTest = true; rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const sc = new THREE.Scene(); sc.add(g); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  const prev = { rt: renderer.getRenderTarget(), cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), sci: renderer.getScissorTest(), vp: renderer.getViewport(new THREE.Vector4()), s4: renderer.getScissor(new THREE.Vector4()), auto: renderer.autoClear };
  try {
    renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const view = (x, y, w, h, dir, up, hw, hh) => { Object.assign(cam, { left: -hw, right: hw, top: hh, bottom: -hh }); cam.position.copy(c).addScaledVector(dir, -5); cam.up.copy(up); cam.lookAt(c); cam.updateProjectionMatrix();
      rt.viewport.set(x, y, w, h); rt.scissor.set(x, y, w, h); renderer.setRenderTarget(rt); renderer.clear(true, true, true); renderer.render(sc, cam); };
    view(0, 0, 1024, 320, V(0, 0, 1), V(0, 1, 0), sz.x / 2, sz.y / 2);        // vänster sida (kameran till vänster, tittar mot +z)
    view(0, 320, 1024, 320, V(0, 0, -1), V(0, 1, 0), sz.x / 2, sz.y / 2);     // höger sida
    view(0, 640, 1024, 192, V(0, -1, 0), V(0, 0, -1), sz.x / 2, sz.z / 2);     // uppifrån
    view(0, 832, 512, 192, V(-1, 0, 0), V(0, 1, 0), sz.z / 2, sz.y / 2);       // framifrån
    view(512, 832, 512, 192, V(1, 0, 0), V(0, 1, 0), sz.z / 2, sz.y / 2);      // bakifrån
    // bilens lackfärg: medianen av sidans mitt (mellan hjulhusen, under rutorna)
    const px = new Uint8Array(512 * 80 * 4); renderer.readRenderTargetPixels(rt, 256, 320 + 100, 512, 80, px); const ch = [[], [], []];
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) for (let k = 0; k < 3; k++) ch[k].push(px[i + k]);
    const med = a => { if (!a.length) return 128; a.sort((x, y) => x - y); return a[a.length >> 1]; };
    const body = new THREE.Color(med(ch[0]) / 255, med(ch[1]) / 255, med(ch[2]) / 255);
    // takets och huvens egen färg (medianen av de yttre delarna, bredvid eventuella ränder): himlens ljus är inbakat i texturen, så samma
    // lack är mycket ljusare där. En panel i avvikande färg (svart huv, orange tak) hör till dekoren och målas inte om.
    const top = (u0, u1) => { const c = [[], [], []], W = Math.round((u1 - u0) * 1024); for (const v of [0.10, 0.76]) { const q = new Uint8Array(W * 26 * 4); renderer.readRenderTargetPixels(rt, Math.round(u0 * 1024), 640 + Math.round(v * 192), W, 26, q); for (let i = 0; i < q.length; i += 4) if (q[i + 3] > 200) for (let k = 0; k < 3; k++) c[k].push(q[i + k]); } return new THREE.Color(med(c[0]) / 255, med(c[1]) / 255, med(c[2]) / 255); };
    const HS = c => { const a = [c.r, c.g, c.b].map(v => Math.sqrt(Math.max(0, v))), mx = Math.max(...a), mn = Math.min(...a), l = Math.hypot(...a) || 1; return { s: (mx - mn) / Math.max(1e-3, mx), L: a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11, d: a.map(v => v / l), v: a.map(v => v - mn) }; }, B = HS(body);
    const same = c => { const q = HS(c), n = Math.hypot(...q.v) * Math.hypot(...B.v), hue = n > 1e-5 ? (q.v[0] * B.v[0] + q.v[1] * B.v[1] + q.v[2] * B.v[2]) / n : 0; // kulören: samma ton trots himmelsljuset?
      return B.s > 0.22 ? (q.s > 0.07 && hue > 0.86 && q.L > B.L * 0.6 ? 1 : B.L < 0.38 && q.s < 0.24 && q.L > B.L ? 1 : 0) : q.s < 0.22 && q.L > B.L * 0.6 ? 1 : 0; };
    const roof = top(0.40, 0.55), hood = top(0.74, 0.87);
    return { tex: rt.texture, rt, body, belt: beltLine(g, box), roof, hood, pan: [same(roof), same(hood)] };
  } finally {
    rt.viewport.set(0, 0, 1024, 1024); rt.scissor.set(0, 0, 1024, 1024); rt.scissorTest = false;
    renderer.setRenderTarget(prev.rt); renderer.setClearColor(prev.cc, prev.ca); renderer.setScissorTest(prev.sci); renderer.setViewport(prev.vp); renderer.setScissor(prev.s4); renderer.autoClear = prev.auto;
    for (const b of own) b.dispose();
  }
}
const LIV_VS = ['#include <begin_vertex>', `#include <begin_vertex>
  vLivP = (uToCar * vec4(transformed, 1.0)).xyz; vLivN = normalize(mat3(uToCar) * normal);`];
const LIV_FS = `
#ifdef USE_MAP
  vec4 texelColor = texture2D( map, vMapUv ); vec3 livBase = diffuseColor.rgb * texelColor.rgb; diffuseColor.a *= texelColor.a;
#else
  vec3 livBase = diffuseColor.rgb;
#endif
  // vilka punkter som är bilens lack: nära lackfärgen, eller (på färgade bilar) samma kulör i ljusare/mörkare ton – reflexer,
  // skuggor och smuts i texturen gör att samma lack har många nyanser. Rutor, däck och lister (grå/svarta) och dekorer i andra
  // kulörer räknas inte.
  vec3 livSb = sqrt(max(uLivBody, 0.0)), livSc = sqrt(max(livBase, 0.0));
  float livBx = max(livSb.r, max(livSb.g, livSb.b)), livCx = max(livSc.r, max(livSc.g, livSc.b));
  float livBs = (livBx - min(livSb.r, min(livSb.g, livSb.b))) / max(livBx, 1e-3), livCs = (livCx - min(livSc.r, min(livSc.g, livSc.b))) / max(livCx, 1e-3);
  float livDist = length(livSc - livSb), livNear = 1.0 - smoothstep(uLivTol, uLivTol * 1.9, livDist);
  float livLb = dot(livSb, vec3(0.3, 0.59, 0.11)), livLc = dot(livSc, vec3(0.3, 0.59, 0.11)), livLr = livLc / max(livLb, 1e-3);
  float livDot = dot(normalize(livSc + 1e-4), normalize(livSb + 1e-4)), livSr = livCs / max(livBs, 1e-3);
  float livHue = smoothstep(0.95, 0.982, livDot) * smoothstep(0.35, 0.55, livLr) * (1.0 - smoothstep(2.6, 4.2, livLr)) * smoothstep(0.26, 0.5, livSr);
  vec3 livP = clamp((vLivP - uLivMin) / uLivSize, 0.0, 1.0), livN = normalize(vLivN), livCol = uLivPaint; float livCov = 1.0;
  // rutorna: ovanför vindrutans, bakrutans och sidorutornas underkant (uLivGlas, mätt på varje modell) på ytor som inte är taket.
  // Där målas bara stolpar som tydligt har lackens kulör, aldrig glas.
  float livFx = smoothstep(0.20, 0.34, livN.x), livRx = smoothstep(0.20, 0.34, -livN.x), livSx = smoothstep(0.42, 0.62, abs(livN.z)) * (1.0 - max(livFx, livRx));
  float livG = max(max(livFx * step(uLivGlas.x, vLivP.y), livRx * step(uLivGlas.y, vLivP.y)), livSx * step(uLivGlas.z, vLivP.y));
  vec3 livVc = livSc - min(livSc.r, min(livSc.g, livSc.b)), livVb = livSb - min(livSb.r, min(livSb.g, livSb.b)); float livHv = dot(livVc, livVb) / max(length(livVc) * length(livVb), 1e-4);
  float livStrict = livBs > 0.22 ? smoothstep(0.80, 0.92, livHv) * smoothstep(0.17, 0.28, livCs) : step(0.6, livLb) * smoothstep(0.82, 0.88, livLc) * (1.0 - smoothstep(0.08, 0.16, livCs));
  // grå/svarta/vita bilar: kulören säger inget, så lacken är det gråa i ungefär samma ljushet
  float livAch = 1.0 - smoothstep(0.16, 0.3, livCs), livBand = smoothstep(0.25, 0.45, livLr) * (1.0 - smoothstep(2.8, 3.8, livLr));
  float livM = livBs > 0.22 ? max(livNear, livHue) : max(livNear, livAch * livBand);
  // tak och huv jämförs med sin egen färg (himlens ljus ligger inbakat i texturen där)
  float livHd = smoothstep(0.60, 0.66, livP.x), livPan = mix(uLivPan.x, uLivPan.y, livHd), livT = smoothstep(0.45, 0.70, livN.y) * min(livPan, 1.0); vec3 livRef = mix(uLivRoof, uLivHood, livHd), livRs = sqrt(max(livRef, 0.0));
  float livLt = dot(livRs, vec3(0.3, 0.59, 0.11)), livTr = livLc / max(livLt, 1e-3);
  float livOdd = smoothstep(0.24, 0.36, livCs) * (livBs > 0.22 ? 1.0 - smoothstep(0.55, 0.8, livHv) : 1.0); // rand eller dekal i annan kulör
  float livMt = smoothstep(0.30, 0.48, livTr) * (livPan > 1.5 ? 1.0 : 1.0 - livOdd) * (livBs > 0.22 && livLb > 0.38 && livPan < 1.5 ? max(smoothstep(0.02, 0.06, livCs) * smoothstep(0.5, 0.8, livHv), livNear) : 1.0);
  livM = mix(livM, max(livM, livMt), livT); livM = mix(livM, livBs > 0.22 || livLb < 0.6 ? livM * livStrict : livStrict, livG); if (uLivAll > 0.5) livM = 1.0;
  vec3 livRb = mix(uLivBody, livRef, livT * (1.0 - livG) * step(0.5, livPan));
  if (uLivMode > 1.5) {
    float wl = pow(max(-livN.z, 0.0), 3.0), wr = pow(max(livN.z, 0.0), 3.0), wt = pow(max(livN.y, 0.0), 3.0), wf = pow(max(livN.x, 0.0), 3.0), wb = pow(max(-livN.x, 0.0), 3.0);
    vec4 sL = texture2D(uLiv, vec2(1.0 - livP.x, livP.y * 0.3125)), sR = texture2D(uLiv, vec2(livP.x, 0.3125 + livP.y * 0.3125)), sT = texture2D(uLiv, vec2(livP.x, 0.625 + (1.0 - livP.z) * 0.1875));
    vec4 sF = texture2D(uLiv, vec2((1.0 - livP.z) * 0.5, 0.8125 + livP.y * 0.1875)), sB = texture2D(uLiv, vec2(0.5 + livP.z * 0.5, 0.8125 + livP.y * 0.1875));
    float a = sL.a * wl + sR.a * wr + sT.a * wt + sF.a * wf + sB.a * wb, wsum = wl + wr + wt + wf + wb + 1e-4;
    livCol = a > 1e-3 ? (sL.rgb * sL.a * wl + sR.rgb * sR.a * wr + sT.rgb * sT.a * wt + sF.rgb * sF.a * wf + sB.rgb * sB.a * wb) / a : livBase; livCov = clamp(a / wsum * 1.5, 0.0, 1.0);
  }
  float livSh = clamp(dot(livBase, vec3(0.3, 0.59, 0.11)) / max(0.02, dot(livRb, vec3(0.3, 0.59, 0.11))), 0.45, 1.5);
  diffuseColor.rgb = mix(livBase, livCol * (uLivMode > 1.5 ? clamp(livSh, 0.75, 1.25) : livSh), livM * livCov);
`;
// en kopia av materialet mt med dekoren/lacken U.look; toHolder = ytans koordinater → bilmodellens (holder) koordinater.
// all = hela ytan byts (spelets lack, kodbyggd huv), annars bara de punkter som har bilens egen lackfärg.
export function lookMaterial(U, mt, toHolder, all = !U?.livery, L = U?.look) { if (!L || !mt) return mt; const THREE = T(), c = mt.clone(), body = all ? (mt.color || new THREE.Color(1, 1, 1)) : L.body;
  const un = { uToCar: { value: toHolder.clone() }, uLiv: { value: L.src ? L.src.tex : null }, uLivMin: { value: L.min }, uLivSize: { value: L.size }, uLivBody: { value: new THREE.Vector3(body.r, body.g, body.b) },
    uLivPaint: { value: L.paint }, uLivMode: { value: L.src ? 2 : 1 }, uLivTol: { value: 0.15 }, uLivAll: { value: all ? 1 : 0 }, uLivGlas: { value: new THREE.Vector3(...(L.glas || [9, 9, 9])) },
    uLivRoof: { value: new THREE.Vector3(...(L.roof || body).toArray()) }, uLivHood: { value: new THREE.Vector3(...(L.hood || body).toArray()) }, uLivPan: { value: new THREE.Vector2(...(L.pan || [0, 0])) } };
  c.onBeforeCompile = sh => { Object.assign(sh.uniforms, un);
    sh.vertexShader = 'uniform mat4 uToCar; varying vec3 vLivP; varying vec3 vLivN;\n' + sh.vertexShader.replace(LIV_VS[0], LIV_VS[1]);
    sh.fragmentShader = 'uniform sampler2D uLiv; uniform vec3 uLivMin, uLivSize, uLivBody, uLivPaint; uniform vec3 uLivGlas, uLivRoof, uLivHood; uniform vec2 uLivPan; uniform float uLivMode, uLivTol, uLivAll; varying vec3 vLivP; varying vec3 vLivN;\n'
      + sh.fragmentShader.replace('#include <map_fragment>', LIV_FS); };
  c.customProgramCacheKey = () => 'livery' + (L.src ? 2 : 1); c.userData.look = true; return c;
}
// bilmodellens låda i modellens (holder) koordinater, utan rutor och inredning
function holderBox(U) {
  const THREE = T(), holder = U.glb; holder.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert(), box = new THREE.Box3(), bb = new THREE.Box3();
  const inKit = m => { for (let k = m.parent; k && k !== holder; k = k.parent) if (k === U.kit) return true; return false; };
  holder.traverse(m => { if (!m.isMesh || !m.visible || m.userData.glass || inKit(m)) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.union(bb.copy(m.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); });
  return box;
}
// bilens egen dekor som projektion (för förarvyns kodbyggda motorhuv på bilar med egen dekor): samma form som U.look
export async function ownLook(G, renderer) {
  const U = G?.userData; if (!U?.livery || !U.glb || !U.modelId || !renderer) return null; const holder = U.glb, a = await liveryAtlas(renderer, U.modelId);
  if (!a || U.glb !== holder) return null; const THREE = T(), box = holderBox(U); if (box.isEmpty()) return null;
  return { src: a, body: a.body, belt: a.belt, roof: a.roof, hood: a.hood, pan: a.pan, min: box.min.clone(), size: box.getSize(new THREE.Vector3()), paint: new THREE.Vector3(0.5, 0.5, 0.5) };
}
// look = { renderer, liv: null | 'paint' | modelId, paint: [r, g, b] } – null/'' = bilens egen dekor
export async function applyLook(G, modelId, look) {
  const U = G?.userData, holder = U?.glb; if (!holder || !look?.renderer) return;
  const THREE = T(), liv = look.liv || null, wantPaint = liv === 'paint' && U.livery, wantLiv = !!liv && liv !== 'paint' && liv !== modelId;
  const restore = () => holder.traverse(m => { if (m.isMesh && m.userData.livOrig) { const cur = m.material; m.material = m.userData.livOrig; delete m.userData.livOrig;
    for (const x of [].concat(cur)) if (x?.userData?.look) x.dispose(); } });
  if (U.numG) for (const m of U.numG.children) if (m.userData.lack) wantPaint && look.paint ? m.material.color.setRGB(...look.paint) : m.material.color.copy(m.userData.lack);
  if (!wantPaint && !wantLiv) { if (U.lookKey) { restore(); U.lookKey = null; U.look = null; } return; }
  const key = JSON.stringify([liv, look.paint]); if (U.lookKey === key) return;
  const mine = U.livery ? await liveryAtlas(look.renderer, modelId) : { body: null }, src = wantLiv ? await liveryAtlas(look.renderer, liv) : null;
  if (U.glb !== holder || !mine || (wantLiv && !src)) return;
  restore(); const box = holderBox(U), inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
  const inKit = m => { for (let k = m.parent; k && k !== holder; k = k.parent) if (k === U.kit) return true; return false; };
  if (box.isEmpty()) return;
  const pc = look.paint || [0.5, 0.5, 0.5];
  const man = await manifest().catch(() => null); if (U.glb !== holder) return;
  U.look = { src, body: mine.body, belt: mine.belt, roof: mine.roof, hood: mine.hood, pan: man?.cars?.[modelId]?.lackTak || mine.pan, /* [tak, huv]: 0 = egen färg (dekor), 1 = lack, 2 = alltid lack */ glas: man?.cars?.[modelId]?.glas, min: box.min.clone(), size: box.getSize(new THREE.Vector3()), paint: new THREE.Vector3(pc[0], pc[1], pc[2]) }; U.lookKey = key;
  holder.traverse(m => {
    if (!m.isMesh || m.userData.glass || inKit(m)) return;
    const mats = [].concat(m.material); if (!U.livery && !mats.some(mt => mt?.userData?.paint)) return; // spelets lack: bara lacken får den andra bilens dekor
    const toCar = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), sw = mt => !mt || (!U.livery && !mt.userData?.paint) ? mt : lookMaterial(U, mt, toCar);
    m.userData.livOrig = m.material; m.material = Array.isArray(m.material) ? m.material.map(sw) : sw(m.material);
  });
}
