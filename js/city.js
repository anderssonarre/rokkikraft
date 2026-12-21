// Stadskörning: fri körning i en låg-poly-stad (assets/city/city.glb) med utmaningar som ger pengar.
// Staden är 20 × 20 likadana stadsdelar i rutnät (samma modell upprepad). Genomfartsvägarna fortsätter in i grannstadsdelen,
// så man kan köra rakt eller snett genom hela stan. Kollisioner och höjder räknas för en stadsdel och upprepas (modulo).
// Samma bilfysik som på banorna (phys i race.js) och samma bilmodeller (View3.addCar + GLB-modeller).
import { makeCar, phys } from './race.js';
import { SURF } from './data.js';
import { fmt } from './engine.js';
import { View3 } from './view3.js';
import { Controls } from './input.js';
import { applyVehicleModel, applyLook, poseModelWheels } from '../graphics/assets/ModelLoader.js';
import { tr } from './i18n.js';
import { M4, cockpitMesh, steerWheelMesh, pendantMesh } from './gl.js';
import { showLoading } from './loading.js';
import { soundKey, soundProfile, engineWave, RallyAudioFX } from './enginesound.js';
import { protect } from '../graphics/assets/pack.js';

const T = () => window.THREE;
const BASE = new URL('../', import.meta.url).href;
const SC = 18, SY = 11;          // stadsmodellens enheter → meter (vågrätt / lodrätt; trottoarkanterna blir ca 0,5 m)
const CELL = 0.5;                // kollisionsrutnätets cellstorlek (m)
const DT = 1 / 240, BLOCK_H = 1.0; // fysiksteg, höjd (m) där något räknas som hinder
export const TILES = 20;         // stadsdelar i varje riktning (20 × 20)
const TI0 = -Math.floor(TILES / 2), TI1 = TI0 + TILES - 1; // stadsdelarnas index; spelaren börjar i stadsdel 0,0
const EDGE = 25;                 // körbar mark (m) utanför stadens kant innan det tar stopp
const VIS = 400;                 // stadsdelar vars närmaste kant är längre bort än så ritas inte (dimman döljer dem ändå)
const MAPW = 460;                // minikartans bredd i meter
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), mod = (a, n) => ((a % n) + n) % n;
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const trn = s => tr(s) ?? s; // texter som ritas i 3D-världen (skyltar) översätts här, resten sköts av sidans översättning
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Utmaningarnas typer: färg, ikon och namn
const KIND = {
  race: { col: 0xffd23f, ico: '🏁', name: 'Stadsrace' },
  speed: { col: 0xff5a5a, ico: '📸', name: 'Fartkamera' },
  drift: { col: 0x7cf0ff, ico: '🌀', name: 'Driftzon' },
  deliver: { col: 0x8cff7a, ico: '📦', name: 'Leverans' },
  diag: { col: 0xb48cff, ico: '🧭', name: 'Diagonalen' },
  grand: { col: 0xffffff, ico: '👑', name: 'Stora diagonalen' },
  collect: { col: 0x40ffc0, ico: '💎', name: 'Samlarjakt' },
  park: { col: 0x4da3ff, ico: '🅿️', name: 'Parkering' },
  avg: { col: 0xff3da6, ico: '⏱️', name: 'Medelfart' },
  taxi: { col: 0xff8c1a, ico: '🚕', name: 'Taxi' },
};
// pelarna som finns runt spelaren hela tiden (Stora diagonalen står i stadens fyra hörn)
const AROUND = ['race', 'speed', 'drift', 'deliver', 'diag', 'collect', 'park', 'avg', 'taxi', 'speed', 'race', 'diag', 'taxi'];

function loadGltf() { // staden läses ur de skyddade paketen (assets/pak, se graphics/assets/pack.js)
  return new Promise((res, rej) => { if (T().GLTFLoader) return res(protect(new (T().GLTFLoader)()));
    const s = document.createElement('script'); s.src = BASE + 'js/vendor/three-examples/GLTFLoader.js'; s.onload = () => res(protect(new (T().GLTFLoader)())); s.onerror = rej; document.head.appendChild(s); });
}

export class City {
  // cfg: { spec, name, paint, bw, num, model, body, aids, settings, traffic: [modellid…], onExit(sum), onEarn(€, text), onEvent(typ, uppgift) }
  constructor(host, cfg) {
    this.host = host; this.cfg = cfg; this.earned = 0; this.done = 0; this.t = 0; this.dead = false; this.paused = false; this.touch = {}; this.coolT = 0;
    { const st = cfg.settings || {}, k = st.cityCam ?? (st.camera === 4 || st.camera == null ? 3 : 0); this.cam = Number.isInteger(k) && k >= 0 && k < 4 ? k : 0; } // senaste kameran i stan; annars samma som på banorna (förarplatsen)
    host.innerHTML = `<div class="city">
      <canvas class="city-cv"></canvas>
      <div class="c-top"><div class="c-money"><span>I STAN I DAG</span><b id="cEarn">0 €</b><small id="cDone">0 utmaningar</small></div>
        <div class="c-task" id="cTask" hidden></div>
        <div class="c-btns"><button id="cCam">🎥 Kamera [C]</button><button id="cPause">☰ Paus [P]</button></div></div>
      <div class="c-msg" id="cMsg"></div><div class="c-arrow" id="cArrow" hidden>➤</div>
      <canvas class="c-map" id="cMap" width="180" height="180"></canvas>
      <div class="c-speed"><b id="cKmh">0</b><span>km/h</span><small id="cGear">1</small><i id="cDmg">Skador 0 %</i></div>
      <div class="c-load" id="cLoad" hidden></div>
      <div class="touch" id="cTouch"><div class="t-l"><button data-k="left">◀</button><button data-k="right">▶</button></div>
        <div class="t-r"><button data-k="hb" class="t-s">HAND</button><button data-k="brk" class="t-b">BROMS</button><button data-k="gas" class="t-g">GAS</button></div></div>
      <div class="pause" id="cPauseBox" hidden><div><h2>Stadskörning</h2><p id="cSum"></p><button class="btn" id="cResume">Fortsätt köra</button><button class="btn ghost" id="cReset">Ställ bilen på vägen (R)</button><button class="btn ghost danger" id="cQuit">Avsluta och åk hem</button></div></div>
    </div>`;
    this.$ = id => host.querySelector('#' + id);
    this.cv = host.querySelector('.city-cv');
    if (!matchMedia('(pointer: coarse)').matches && cfg.settings?.touch !== 'on') this.$('cTouch').style.display = 'none';
    this.bind();
    this.L = showLoading({ title: 'Stadskörning', state: 'Laddar staden och bilen…' }); this.hold = true; // affischen + tips medan staden byggs; stan står still bakom den
    this.L.onClose = () => { this.hold = false; this.last = performance.now(); if (!this.dead) this.msg(`Välkommen till stan! ${TILES} × ${TILES} stadsdelar – kör in i de färgade pelarna för att starta utmaningar 💰`, 4.5); };
    this.init().catch(e => { console.error(e); this.L?.close(); const el = this.$('cLoad'); if (el) { el.hidden = false; el.textContent = 'Staden kunde inte laddas: ' + e.message; } });
  }

  // ---------- uppstart ----------
  async init() {
    const THREE = T(); this.ok = true;
    const R = this.R = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); R.outputEncoding = THREE.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    const S = this.scene = new THREE.Scene(); S.background = new THREE.Color(0x9cc9ee); S.fog = new THREE.Fog(0x9cc9ee, 110, 390);
    S.add(new THREE.HemisphereLight(0xdfefff, 0x4a5a3a, 0.85));
    const sun = this.sun = new THREE.DirectionalLight(0xfff2dd, 1.0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.bias = -0.0006; S.add(sun, sun.target);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
    this.resize();
    // staden: en stadsdel ur modellen, upprepad 20 × 20
    const g = await (await loadGltf()).loadAsync(BASE + 'assets/city/city.glb');
    const root = g.scene; root.scale.set(SC, SY, SC); root.updateMatrixWorld(true);
    const tile = this.prepTile(root);
    this.buildGrid(tile);
    this.buildTiles(tile);
    // spelarens bil
    const trk = this.trk = { surf: SURF.asfalt, surface: 'asfalt', n: 1, hw: 6, w: () => 0, point: () => [0, 0, 0] };
    const c = this.player = makeCar({ name: this.cfg.name, paint: this.cfg.paint, spec: this.cfg.spec, aids: this.cfg.aids || { abs: 1, tc: 1, auto: 1 } }, trk, 0, true, 1, 1);
    const sp = this.spawnPoint(); Object.assign(c, { x: sp[0], z: sp[1], h: sp[2], vx: 0, vy: 0, r: 0, onSurf: true }); c.y = this.heightAt(c.x, c.z);
    const holder = { scene: S, cars: [] }; this.holder = holder;
    c.obj = View3.prototype.addCar.call(holder, this.cfg.body || 'sedan', this.cfg.paint, { model: this.cfg.model, num: this.cfg.num, bw: this.cfg.bw, bars: true, mirrors: false });
    c.obj.traverse(m => { if (m.isMesh) m.castShadow = true; });
    applyVehicleModel(c.obj, this.cfg.model, this.cfg.paint, { full: true, num: this.cfg.num, bw: this.cfg.bw }).then(ok => { if (!ok) return; c.obj.traverse(m => { if (m.isMesh && !m.userData.noShadow) m.castShadow = true; });
      if (this.cfg.liv) return applyLook(c.obj, this.cfg.model, { renderer: this.R, liv: this.cfg.liv, paint: this.cfg.paint }); }).catch(() => { });
    this.camH = c.h; this.camPos = null;
    // trafik och utmaningar
    this.initTraffic(holder);
    this.tasks = []; for (const k of AROUND) this.addTask(k);
    for (const [ti, tj] of [[TI0, TI0], [TI1, TI0], [TI0, TI1], [TI1, TI1]]) this.addGrand(ti, tj);
    this.drawMapBase();
    this.$('cLoad').remove();
    this.audioInit(); this.cockInit();
    this.last = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t)); requestAnimationFrame(() => requestAnimationFrame(() => this.L?.done()));
  }

  // Gör en stadsdel av modellen: hittar kanten (där vägarna slutar), tar bort modellens stora markplatta och de hus
  // som sticker ut över kanten (annars skulle de gå in i grannstadsdelens hus).
  prepTile(root) {
    const THREE = T(), v = new THREE.Vector3(), parts = [];
    root.traverse(m => { if (m.isMesh) parts.push({ m, M: m.matrixWorld.clone() }); });
    let gy0 = Infinity;
    for (const p of parts) {
      const pos = p.m.geometry.attributes.position, W = p.W = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(p.M); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z; if (v.y < gy0) gy0 = v.y; }
      const idx = p.m.geometry.index; p.tri = idx ? idx.array : Uint32Array.from({ length: pos.count }, (_, i) => i);
    }
    // stadsdelens kant = vägbanornas utsträckning (vågräta ytor strax ovanför marken)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
    for (const p of parts) { const W = p.W, t = p.tri;
      for (let i = 0; i < t.length; i += 3) { let lo = Infinity, hi = -Infinity; for (let k = 0; k < 3; k++) { const j = t[i + k] * 3, y = W[j + 1]; lo = Math.min(lo, y); hi = Math.max(hi, y); X0 = Math.min(X0, W[j]); X1 = Math.max(X1, W[j]); Z0 = Math.min(Z0, W[j + 2]); Z1 = Math.max(Z1, W[j + 2]); }
        if (lo > gy0 + 0.12 && hi < gy0 + 0.32) for (let k = 0; k < 3; k++) { const j = t[i + k] * 3; x0 = Math.min(x0, W[j]); x1 = Math.max(x1, W[j]); z0 = Math.min(z0, W[j + 2]); z1 = Math.max(z1, W[j + 2]); } } }
    if (!(x1 - x0 > 20 && z1 - z0 > 20)) { x0 = X0; x1 = X1; z0 = Z0; z1 = Z1; } // reservplan: hela modellen
    const out = (W, j) => W[j] < x0 - 0.05 || W[j] > x1 + 0.05 || W[j + 2] < z0 - 0.05 || W[j + 2] > z1 + 0.05;
    for (const p of parts) {
      const W = p.W, t = p.tri, n = W.length / 3;
      // hörn på samma ställe = samma punkt (modellen har dubblerade hörn för olika texturkoordinater)
      const id = new Int32Array(n), seen = new Map(); for (let i = 0; i < n; i++) { const key = Math.round(W[i * 3] * 50) + ',' + Math.round(W[i * 3 + 1] * 50) + ',' + Math.round(W[i * 3 + 2] * 50); let q = seen.get(key); if (q === undefined) { q = seen.size; seen.set(key, q); } id[i] = q; }
      const par = Int32Array.from({ length: seen.size }, (_, i) => i), find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      const kind = new Uint8Array(t.length / 3); // 0 = mark, 1 = låg (väg/trottoar), 2 = hög (hus m.m.)
      for (let i = 0, f = 0; i < t.length; i += 3, f++) { let hi = -Infinity, lo = Infinity; for (let k = 0; k < 3; k++) { const y = W[t[i + k] * 3 + 1]; hi = Math.max(hi, y); lo = Math.min(lo, y); }
        kind[f] = hi < gy0 + 0.01 ? 0 : hi <= gy0 + 0.82 ? 1 : 2;
        if (kind[f] === 2) { const a = find(id[t[i]]); par[find(id[t[i + 1]])] = a; par[find(id[t[i + 2]])] = a; } }
      const bad = new Set(); for (let i = 0, f = 0; i < t.length; i += 3, f++) if (kind[f] === 2 && (out(W, t[i] * 3) || out(W, t[i + 1] * 3) || out(W, t[i + 2] * 3))) bad.add(find(id[t[i]]));
      const keep = [];
      for (let i = 0, f = 0; i < t.length; i += 3, f++) {
        if (kind[f] === 0) continue; // markplattan ersätts av en gemensam mark under hela stan
        const o = out(W, t[i] * 3) || out(W, t[i + 1] * 3) || out(W, t[i + 2] * 3);
        if (kind[f] === 1 && o) continue;
        if (kind[f] === 2 && bad.has(find(id[t[i]]))) continue;
        keep.push(t[i], t[i + 1], t[i + 2]);
      }
      p.keep = n < 65536 ? Uint16Array.from(keep) : Uint32Array.from(keep);
      // markens färg: samma ställe i texturen som modellens markplatta
      if (!this.groundUV) for (let i = 0, f = 0; i < t.length; i += 3, f++) if (kind[f] === 0 && p.m.geometry.attributes.uv) { const uv = p.m.geometry.attributes.uv; this.groundUV = [uv.getX(t[i]), uv.getY(t[i])]; this.groundMat = p.m.material; break; }
    }
    return { parts, gy0, x0, x1, z0, z1 };
  }

  // 20 × 20 kopior av stadsdelen (delad geometri). Varje stadsdel delas i 3 × 3 bitar med egna gränser, så att bara bitarna
  // som syns (och de som kastar skugga nära bilen) ritas.
  buildTiles(tile) {
    const THREE = T(), S = this.scene, CH = 3, cw = this.PX / CH, cd = this.PZ / CH; this.tileMeshes = [];
    const chunks = []; // { geo, mat, M, cx, cz } – en per bit och modelldel
    for (const p of tile.parts) {
      const W = p.W, t = p.keep, src = p.m.geometry, pos = src.attributes.position, lists = Array.from({ length: CH * CH }, () => []);
      for (let i = 0; i < t.length; i += 3) { const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
        const gx = clamp(Math.floor(((W[a] + W[b] + W[c]) / 3 - this.x0) / cw), 0, CH - 1), gz = clamp(Math.floor(((W[a + 2] + W[b + 2] + W[c + 2]) / 3 - this.z0) / cd), 0, CH - 1);
        lists[gz * CH + gx].push(t[i], t[i + 1], t[i + 2]); }
      const mt = p.m.material; if (mt) { mt.side = THREE.FrontSide; if (mt.map) mt.map.anisotropy = 4; }
      lists.forEach((l, q) => { if (!l.length) return;
        const ng = new THREE.BufferGeometry(); for (const k in src.attributes) ng.setAttribute(k, src.attributes[k]); ng.setIndex(new THREE.BufferAttribute(pos.count < 65536 ? Uint16Array.from(l) : Uint32Array.from(l), 1));
        // gränsklot bara runt bitens egna hörn (computeBoundingSphere skulle ta med hela modellen)
        const box = new THREE.Box3(), v = new THREE.Vector3(); for (const i of l) box.expandByPoint(v.fromBufferAttribute(pos, i)); const sph = new THREE.Sphere(); box.getBoundingSphere(sph); ng.boundingSphere = sph; ng.boundingBox = box;
        chunks.push({ geo: ng, mat: mt, M: p.M, cx: this.x0 + ((q % CH) + 0.5) * cw, cz: this.z0 + (Math.floor(q / CH) + 0.5) * cd }); });
    }
    this.chunkHalf = [cw / 2, cd / 2];
    const off = new THREE.Matrix4();
    for (let ti = TI0; ti <= TI1; ti++) for (let tj = TI0; tj <= TI1; tj++) for (const ch of chunks) {
      const m = new THREE.Mesh(ch.geo, ch.mat); m.matrixAutoUpdate = false; off.makeTranslation(ti * this.PX, 0, tj * this.PZ); m.matrix.multiplyMatrices(off, ch.M);
      m.castShadow = true; m.receiveShadow = true; m.userData.cx = ch.cx + ti * this.PX; m.userData.cz = ch.cz + tj * this.PZ; S.add(m); this.tileMeshes.push(m);
    }
    this.seamPatches();
    // mark under hela stan (och lite utanför) i samma färg som modellens mark
    const span = Math.max(this.wx1 - this.wx0, this.wz1 - this.wz0) + 900, pg = new THREE.PlaneGeometry(span, span);
    let mat;
    if (this.groundUV && this.groundMat) { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, this.groundUV[0], this.groundUV[1]); mat = this.groundMat; }
    else mat = new THREE.MeshLambertMaterial({ color: 0xdfeed7 });
    const ground = new THREE.Mesh(pg, mat); ground.rotation.x = -Math.PI / 2; ground.position.set((this.wx0 + this.wx1) / 2, this.gy0, (this.wz0 + this.wz1) / 2); ground.receiveShadow = true; S.add(ground);
    // stadens yttersta kant: låga betongblock så att man ser var det tar slut
    const bm = new THREE.MeshLambertMaterial({ color: 0x8a8f96 }), bx = this.bounds;
    for (const [x, z, w, d] of [[(bx[0] + bx[1]) / 2, bx[2], bx[1] - bx[0], 1], [(bx[0] + bx[1]) / 2, bx[3], bx[1] - bx[0], 1], [bx[0], (bx[2] + bx[3]) / 2, 1, bx[3] - bx[2]], [bx[1], (bx[2] + bx[3]) / 2, 1, bx[3] - bx[2]]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), bm); b.position.set(x, this.gy0 + 0.6, z); S.add(b);
    }
  }

  // Modellens vägar slutar med en rundad asfaltkant och en ljus betongplatta vid stadens kant. Där två stadsdelar möts
  // läggs en asfaltlapp över skarven så att genomfartsvägarna ser hela ut.
  seamPatches() {
    const THREE = T(), gy = this.gy0, asph = (x, z) => { const k = this.cellAt(x, z); if (k < 0) return false; const h = this.hgt[k] - gy; return !this.block[k] && h > 0.06 && h < 0.16; };
    const P = [], UV = [], N = [], I = [], U0 = 0.76, U1 = 0.835, V0 = -0.12, V1 = -0.03, y = gy + 0.24, HALF = 9.5;
    const quad = (xa, za, xb, zb) => { const b = P.length / 3; P.push(xa, y, za, xb, y, za, xb, y, zb, xa, y, zb); UV.push(U0, V0, U1, V0, U1, V1, U0, V1); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); I.push(b, b + 2, b + 1, b, b + 3, b + 2); };
    for (const L of this.lines) {
      if (!(L.contLo && L.contHi) || L.w < 8 || !this.groundMat) continue;
      const ax = L.axis === 'x', at = (s, q) => ax ? asph(s, q) : asph(q, s);
      let lo = Infinity, hi = -Infinity;
      for (const s of [L.base + 14, L.base + L.P - 14]) { if (!at(s, L.c)) continue; let a = L.c, b = L.c; while (at(s, a - 0.5) && a > L.c - 15) a -= 0.5; while (at(s, b + 0.5) && b < L.c + 15) b += 0.5; lo = Math.min(lo, a - 0.6); hi = Math.max(hi, b + 0.6); }
      if (!(hi > lo)) continue;
      const P2 = ax ? this.PZ : this.PX;
      for (let k = TI0 + 1; k <= TI1; k++) for (let r = TI0; r <= TI1; r++) { const e = L.base + k * L.P, a = lo + r * P2, b = hi + r * P2; if (ax) quad(e - HALF, a, e + HALF, b); else quad(a, e - HALF, b, e + HALF); }
    }
    if (!I.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    const mt = this.groundMat.clone(); mt.polygonOffset = true; mt.polygonOffsetFactor = -2; mt.polygonOffsetUnits = -2;
    const m = new THREE.Mesh(g, mt); m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
  }

  // Kollisions- och höjdrutnät för en stadsdel (i meter); hela stan använder samma rutnät modulo stadsdelens storlek
  buildGrid(tile) {
    const { x0, x1, z0, z1, gy0, parts } = tile;
    this.x0 = x0; this.z0 = z0; this.PX = x1 - x0; this.PZ = z1 - z0;
    this.nx = Math.max(1, Math.round(this.PX / CELL)); this.nz = Math.max(1, Math.round(this.PZ / CELL));
    this.wx0 = x0 + TI0 * this.PX; this.wx1 = x0 + (TI1 + 1) * this.PX; this.wz0 = z0 + TI0 * this.PZ; this.wz1 = z0 + (TI1 + 1) * this.PZ;
    this.bounds = [this.wx0 - EDGE, this.wx1 + EDGE, this.wz0 - EDGE, this.wz1 + EDGE];
    const nx = this.nx, nz = this.nz, N = nx * nz; this.block = new Uint8Array(N); this.hgt = new Float32Array(N).fill(-1e9);
    const cx = x => mod(Math.floor((x - x0) / CELL), nx), cz = z => mod(Math.floor((z - z0) / CELL), nz);
    for (const p of parts) { const W = p.W, t = p.keep;
      for (let i = 0; i < t.length; i += 3) {
        const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
        const ymax = Math.max(W[a + 1], W[b + 1], W[c + 1]);
        const gx0 = Math.floor((Math.min(W[a], W[b], W[c]) - x0) / CELL), gx1 = Math.floor((Math.max(W[a], W[b], W[c]) - x0) / CELL);
        const gz0 = Math.floor((Math.min(W[a + 2], W[b + 2], W[c + 2]) - z0) / CELL), gz1 = Math.floor((Math.max(W[a + 2], W[b + 2], W[c + 2]) - z0) / CELL);
        if (ymax > gy0 + BLOCK_H + 0.22) { // väggar och tak: markera fotavtrycket (stora snedställda trianglar rastreras grovt via sina hörn och mitt)
          if ((gx1 - gx0) * (gz1 - gz0) > 400) { for (const [px, pz] of [[W[a], W[a + 2]], [W[b], W[b + 2]], [W[c], W[c + 2]], [(W[a] + W[b] + W[c]) / 3, (W[a + 2] + W[b + 2] + W[c + 2]) / 3]]) this.block[cz(pz) * nx + cx(px)] = 1; continue; }
          for (let x = gx0; x <= gx1; x++) for (let z = gz0; z <= gz1; z++) this.block[mod(z, nz) * nx + mod(x, nx)] = 1;
          continue;
        }
        // bara (nästan) vågräta ytor är mark
        const e1x = W[b] - W[a], e1y = W[b + 1] - W[a + 1], e1z = W[b + 2] - W[a + 2], e2x = W[c] - W[a], e2y = W[c + 1] - W[a + 1], e2z = W[c + 2] - W[a + 2];
        const nX = e1y * e2z - e1z * e2y, nY = e1z * e2x - e1x * e2z, nZ = e1x * e2y - e1y * e2x; if (Math.abs(nY) < 0.7 * Math.hypot(nX, nY, nZ)) continue;
        for (let x = gx0; x <= gx1; x++) for (let z = gz0; z <= gz1; z++) { const k = mod(z, nz) * nx + mod(x, nx); if (ymax > this.hgt[k]) this.hgt[k] = ymax; }
      } }
    this.gy0 = gy0;
    for (let k = 0; k < N; k++) if (this.hgt[k] < -1e8) this.hgt[k] = gy0;
    // vägar = celler på vägbanans höjd (lägre än trottoaren, högre än gräsmattan runt kvarteren)
    this.road = new Uint8Array(N); this.roadCells = [];
    for (let k = 0; k < N; k++) if (!this.block[k] && this.hgt[k] > gy0 + 0.06 && this.hgt[k] < gy0 + 0.4) this.road[k] = 1;
    // tunna bort enstaka celler: en vägcell ska ha väg runt sig (minst 2 m åt alla håll) för att räknas som körbana
    const R2 = 4, okRoad = k => { const x = k % nx, z = (k - x) / nx; for (let dx = -R2; dx <= R2; dx += 2) for (let dz = -R2; dz <= R2; dz += 2) if (!this.road[mod(z + dz, nz) * nx + mod(x + dx, nx)]) return false; return true; };
    for (let k = 0; k < N; k++) if (this.road[k] && okRoad(k)) this.roadCells.push(k);
    // vägarnas mittlinjer (för trafiken och några utmaningar): rader/kolumner med långa sammanhängande vägsträckor
    this.lines = this.findLines();
    this.tlines = this.lines.filter(l => l.w >= 8); // tillräckligt breda för två körfält (trafik, parkeringsrutor)
  }
  // cell i rutnätet för en punkt i stan (−1 utanför stadsdelarna)
  cellAt(x, z) { if (x < this.wx0 || x >= this.wx1 || z < this.wz0 || z >= this.wz1) return -1; return mod(Math.floor((z - this.z0) / CELL), this.nz) * this.nx + mod(Math.floor((x - this.x0) / CELL), this.nx); }
  blocked(x, z) { if (x < this.bounds[0] || x > this.bounds[1] || z < this.bounds[2] || z > this.bounds[3]) return true; const k = this.cellAt(x, z); return k >= 0 && this.block[k] === 1; }
  heightAt(x, z) { const k = this.cellAt(x, z); return k < 0 ? this.gy0 : this.hgt[k]; }
  inCity(x, z, m = 0) { return x >= this.wx0 + m && x < this.wx1 - m && z >= this.wz0 + m && z < this.wz1 - m; }
  cellXZ(k) { const x = k % this.nx, z = (k - x) / this.nx; return [this.x0 + (x + 0.5) * CELL, this.z0 + (z + 0.5) * CELL]; } // i stadsdel 0,0
  tileOf(x, z) { return [Math.floor((x - this.x0) / this.PX), Math.floor((z - this.z0) / this.PZ)]; }
  isRoad(x, z) { const k = this.cellAt(x, z); return k >= 0 && this.road[k] === 1; }
  findLines() {
    const L = [], nx = this.nx, nz = this.nz; const runs = (axis) => { // axis 'x': linjer längs x (konstant z)
      const A = axis === 'x' ? nz : nx, B = axis === 'x' ? nx : nz, score = new Float32Array(A);
      for (let a = 0; a < A; a++) { let cnt = 0; for (let b = 0; b < B; b++) { const k = axis === 'x' ? a * nx + b : b * nx + a; if (this.road[k]) cnt++; } score[a] = cnt; }
      const thr = B * 0.59; // minst ca 140 m väg i raden
      for (let a = 1; a < A - 1; a++) if (score[a] > thr) { const s = a; while (a < A - 1 && score[a + 1] > thr) a++; const mid = Math.round((s + a) / 2), w = (a - s + 1) * CELL; if (w < 5) continue;
        let b0 = -1, b1 = -1; for (let b = 0; b < B; b++) { const k = axis === 'x' ? mid * nx + b : b * nx + mid; if (this.road[k]) { if (b0 < 0) b0 = b; b1 = b; } }
        const c = (axis === 'x' ? this.z0 : this.x0) + (mid + 0.5) * CELL, base = axis === 'x' ? this.x0 : this.z0, lo = base + (b0 + 0.5) * CELL, hi = base + (b1 + 0.5) * CELL;
        // fortsätter vägen in i grannstadsdelen? (vägen går ända ut till kanten på båda sidor)
        L.push({ axis, c, lo: lo + 3, hi: hi - 3, w, contLo: b0 <= 1, contHi: b1 >= B - 2, base, P: axis === 'x' ? this.PX : this.PZ }); }
    };
    runs('x'); runs('z'); return L;
  }
  spawnPoint() {
    const cx = this.x0 + this.PX / 2, cz = this.z0 + this.PZ / 2;
    let best = null, bd = 1e18; for (const k of this.roadCells) { const [x, z] = this.cellXZ(k), d = (x - cx) ** 2 + (z - cz) ** 2; if (d < bd) { bd = d; best = [x, z]; } }
    const line = this.lines.find(l => l.axis === 'x') || this.lines[0];
    if (!best) return [cx, cz, 0];
    return [best[0], best[1], line?.axis === 'z' ? Math.PI / 2 : 0];
  }
  // samma vägcell, men i den kopia (stadsdel) som ligger närmast punkten (x, z)
  near(lx, lz, x, z) { return [lx + Math.round((x - lx) / this.PX) * this.PX, lz + Math.round((z - lz) / this.PZ) * this.PZ]; }
  // närmaste vägpunkt (för "ställ bilen på vägen" och mål som ska ligga på en väg)
  nearestRoad(x, z) {
    const tx = clamp(x, this.wx0 + 3, this.wx1 - 3), tz = clamp(z, this.wz0 + 3, this.wz1 - 3);
    let best = null, bd = 1e18; for (const k of this.roadCells) { const [lx, lz] = this.cellXZ(k), [px, pz] = this.near(lx, lz, tx, tz); if (!this.inCity(px, pz, 1)) continue; const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = [px, pz]; } }
    return best || [x, z];
  }
  // slumpad vägpunkt dMin–dMax m från (fromX, fromZ), inne i stan och inte för nära andra pelare
  randomRoad(fromX, fromZ, dMin = 0, dMax = 400) {
    const fx = fromX ?? this.player?.x ?? 0, fz = fromZ ?? this.player?.z ?? 0;
    for (let tries = 0; tries < 800; tries++) {
      const a = Math.random() * Math.PI * 2, r = dMin + Math.random() * (dMax - dMin), [lx, lz] = this.cellXZ(pick(this.roadCells));
      const [x, z] = this.near(lx, lz, fx + Math.cos(a) * r, fz + Math.sin(a) * r);
      if (!this.inCity(x, z, 6)) continue;
      const d = Math.hypot(x - fx, z - fz); if (d < dMin || d > dMax) continue;
      if (this.tasks?.some(t => t.at && Math.hypot(t.at[0] - x, t.at[1] - z) < 25)) continue;
      return [x, z];
    }
    return this.nearestRoad(fx + rnd(-dMax, dMax) * 0.5, fz + rnd(-dMax, dMax) * 0.5);
  }
  // en punkt i ett körfält på en av vägarnas mittlinjer (för parkeringsrutor och medelfartskameror)
  laneSpot(fromX, fromZ, dMin, dMax, filter = () => true) {
    const fx = fromX ?? this.player.x, fz = fromZ ?? this.player.z, [pi, pj] = this.tileOf(fx, fz), ls = this.tlines.filter(filter); if (!ls.length) return null;
    for (let tries = 0; tries < 300; tries++) {
      const L = pick(ls), ti = clamp(pi + Math.floor(rnd(-2, 3)), TI0, TI1), tj = clamp(pj + Math.floor(rnd(-2, 3)), TI0, TI1), s = rnd(L.lo + 4, L.hi - 4), side = pick([1, -1]);
      const x = (L.axis === 'x' ? s : L.c + side * 2.6) + ti * this.PX, z = (L.axis === 'z' ? s : L.c + side * 2.6) + tj * this.PZ;
      if (!this.inCity(x, z, 8) || !this.isRoad(x, z)) continue;
      const d = Math.hypot(x - fx, z - fz); if (d < dMin || d > dMax) continue;
      if (this.tasks?.some(t => t.at && Math.hypot(t.at[0] - x, t.at[1] - z) < 25)) continue;
      return { x, z, L, ti, tj, s, side };
    }
    return null;
  }

  // ---------- trafik: bilar som kör längs vägarnas mittlinjer på höger sida, alltid i närheten av spelaren ----------
  initTraffic(holder) {
    this.traffic = []; const models = this.cfg.traffic || [];
    const n = this.tlines.length ? 14 : 0;
    for (let i = 0; i < n; i++) {
      const paint = [rnd(0.1, 0.95), rnd(0.1, 0.95), rnd(0.1, 0.95)], model = models.length ? models[i % models.length] : 'mazda626_gd';
      const G = View3.prototype.addCar.call(holder, 'sedan', paint, { model, num: String(100 + i), bw: 'wb', bars: false, mirrors: false });
      G.traverse(m => { if (m.isMesh) m.castShadow = true; }); applyVehicleModel(G, model, paint, { num: String(100 + i), bw: 'wb' }).catch(() => { });
      const c = { G, v: rnd(8, 12.5), vt: 0, wait: 0, spin: 0 }; this.placeTraffic(c, 40, 230, true); this.traffic.push(c);
    }
  }
  // ställ en trafikbil på en slumpad väg dMin–dMax m från spelaren
  placeTraffic(c, dMin, dMax, snap) {
    const p = this.player, [pi, pj] = this.tileOf(p.x, p.z);
    for (let k = 0; k < 40; k++) {
      const L = pick(this.tlines), ti = clamp(pi + Math.floor(rnd(-1, 2)), TI0, TI1), tj = clamp(pj + Math.floor(rnd(-1, 2)), TI0, TI1), s = rnd(L.lo, L.hi), dir = Math.random() < 0.5 ? 1 : -1;
      Object.assign(c, { L, ti, tj, s, dir }); const [x, z] = this.trafficXZ(c), d = Math.hypot(x - p.x, z - p.z);
      if (d >= dMin && d <= dMax || k === 39) { c.x = x; c.z = z; c.h = this.trafficH(c); c.vt = c.v * 0.5; return; }
    }
  }
  trafficXZ(c) { const L = c.L, ox = c.ti * this.PX, oz = c.tj * this.PZ; return L.axis === 'x' ? [c.s + ox, L.c + 2.6 * c.dir + oz] : [L.c - 2.6 * c.dir + ox, c.s + oz]; }
  trafficH(c) { return c.L.axis === 'x' ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2); }
  stepTraffic(dt) {
    const p = this.player;
    for (const c of this.traffic) {
      // för långt bort från spelaren: dyk upp igen på en väg i närheten (bortom dimman)
      if (Math.hypot(c.x - p.x, c.z - p.z) > 320) { this.placeTraffic(c, 160, 280); continue; }
      const L = c.L;
      // stanna för spelaren om den står framför
      const fx = L.axis === 'x' ? c.dir : 0, fz = L.axis === 'z' ? c.dir : 0, dx = p.x - c.x, dz = p.z - c.z, ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
      const want = c.wait > 0 ? 0 : ahead > 0 && ahead < 14 && side < 3 ? 0 : c.v; c.wait = Math.max(0, c.wait - dt);
      c.vt += clamp(want - c.vt, -9 * dt, 3 * dt); c.s += c.vt * c.dir * dt;
      const top = L.contHi ? L.base + L.P : L.hi, bot = L.contLo ? L.base : L.lo;
      if (c.s > top || c.s < bot) {
        const up = c.s > top, next = L.axis === 'x' ? c.ti + (up ? 1 : -1) : c.tj + (up ? 1 : -1);
        if ((up ? L.contHi : L.contLo) && next >= TI0 && next <= TI1) { // vägen fortsätter in i nästa stadsdel
          c.s += up ? -L.P : L.P; if (L.axis === 'x') c.ti = next; else c.tj = next;
        } else { // vägens slut: sväng in på en korsande väg eller vänd
          const end = clamp(c.s, L.lo, L.hi), cross = this.tlines.filter(o => o.axis !== L.axis && Math.abs(o.c - end) < 8);
          if (cross.length && Math.random() < 0.85) { const o = pick(cross), at = L.c; c.L = o; c.dir = (at - o.lo) > (o.hi - at) ? -1 : 1; c.s = clamp(at, o.lo, o.hi); }
          else { c.dir *= -1; c.s = clamp(c.s, L.lo, L.hi); }
        }
      } else if (Math.random() < dt * 0.25) { // ibland: sväng i en korsning
        const cross = this.tlines.filter(o => o.axis !== L.axis && Math.abs(o.c - c.s) < 1.5 && o.c > L.lo && o.c < L.hi);
        if (cross.length) { const o = pick(cross), at = L.c; if (at > o.lo + 10 && at < o.hi - 10) { c.L = o; c.dir = Math.random() < 0.5 ? 1 : -1; c.s = at; } }
      }
      const [tx, tz] = this.trafficXZ(c), nh = this.trafficH(c);
      c.x += (tx - c.x) * Math.min(1, dt * 4); c.z += (tz - c.z) * Math.min(1, dt * 4); c.h += wrapA(nh - c.h) * Math.min(1, dt * 3);
      c.spin += c.vt * dt / 0.31;
      View3.prototype.poseCar.call(this.vctx ||= { _t: 0 }, c.G, c.x, this.heightAt(c.x, c.z), c.z, c.h, 0, 0, 0, c.spin, c.vt < 1 && want === 0, true);
      if (c.G.userData.glbWheels) poseModelWheels(c.G.userData, 0, c.spin);
    }
  }

  // ---------- utmaningar ----------
  pillar(t, at) {
    const THREE = T(), K = KIND[t.kind], g = new THREE.Group(), col = new THREE.Color(K.col), big = t.kind === 'grand';
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, big ? 60 : 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: big ? 0.35 : 0.28, depthWrite: false, side: THREE.DoubleSide, fog: !big }));
    pillar.position.y = big ? 30 : 7; g.add(pillar);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 8, 40), new THREE.MeshBasicMaterial({ color: col })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.15; g.add(ring);
    g.add(this.label(`${K.ico} ${trn(K.name)}${t.target ? ` · ${t.target} km/h` : ''}`, K.col, 8.5));
    g.position.set(at[0], this.heightAt(at[0], at[1]), at[1]); this.scene.add(g); t.g = g; t.ring = ring;
  }
  addTask(kind) {
    if (this.dead) return null;
    const t = { kind, state: 'idle' };
    if (kind === 'avg') { const q = this.laneSpot(null, null, 60, 380, l => l.contLo && l.contHi); if (!q) { setTimeout(() => this.addTask(kind), 5000); return null; } t.at = [q.x, q.z]; t.spot = q; t.target = pick([60, 70, 80, 90, 100]); }
    else t.at = this.randomRoad(this.player?.x, this.player?.z, 40, 380);
    if (kind === 'speed') t.target = pick([70, 80, 90, 100, 110, 120]);
    this.pillar(t, t.at); this.tasks.push(t); return t;
  }
  // Stora diagonalen: pelare i ett av stadens hörn, målet i motsatta hörnet
  addGrand(ti, tj) {
    const c = [this.x0 + (ti + 0.5) * this.PX, this.z0 + (tj + 0.5) * this.PZ], at = this.nearestRoad(c[0], c[1]);
    const t = { kind: 'grand', state: 'idle', at, corner: [ti, tj] }; this.pillar(t, at); this.tasks.push(t); return t;
  }
  label(text, col, y) {
    const THREE = T(), cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const x = cv.getContext('2d');
    x.fillStyle = 'rgba(10,14,20,0.82)'; x.beginPath(); x.roundRect ? x.roundRect(4, 14, 504, 100, 40) : x.rect(4, 14, 504, 100); x.fill();
    x.strokeStyle = '#' + new THREE.Color(col).getHexString(); x.lineWidth = 6; x.stroke(); x.fillStyle = '#fff'; x.font = 'bold 50px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 66, 480);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true })); sp.scale.set(10, 2.5, 1); sp.position.y = y; sp.renderOrder = 10; return sp;
  }
  removeTask(t) { this.scene.remove(t.g); this.tasks = this.tasks.filter(x => x !== t); for (const o of [...(t.cps || []), ...(t.orbs || []), t.dest, t.box]) if (o?.g) this.scene.remove(o.g); }
  gate(x, z, col, big = 1) { // en stor port/ring som kontrollpunkt
    const THREE = T(), g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2 * big, 0.25, 10, 48), new THREE.MeshBasicMaterial({ color: col })); ring.position.y = 4.2 * big; g.add(ring);
    const col2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2 * big, 4.2 * big, 0.2, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false })); col2.position.y = 0.1; g.add(col2);
    g.position.set(x, this.heightAt(x, z), z); this.scene.add(g); return { g, ring, x, z };
  }
  orb(x, z, col) { // en ädelsten att samla (syns på långt håll tack vare en ljuspelare)
    const THREE = T(), g = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.1), new THREE.MeshBasicMaterial({ color: col })); gem.position.y = 1.8; g.add(gem);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 40, 10, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, fog: false })); beam.position.y = 20; g.add(beam);
    g.position.set(x, this.heightAt(x, z), z); this.scene.add(g); return { g, ring: gem, x, z };
  }
  parkBox(x, z, axis) { // en parkeringsruta (6 × 3 m) i körfältet
    const THREE = T(), g = new THREE.Group(), w = axis === 'x' ? 6 : 3, d = axis === 'x' ? 3 : 6, white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: KIND.park.col, transparent: true, opacity: 0.3, depthWrite: false })); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.04; g.add(fill);
    for (const [px, pz, lw, ld] of [[0, -d / 2, w, 0.18], [0, d / 2, w, 0.18], [-w / 2, 0, 0.18, d], [w / 2, 0, 0.18, d]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(lw, ld), white); m.rotation.x = -Math.PI / 2; m.position.set(px, 0.05, pz); g.add(m); }
    g.add(this.label('🅿️ ' + trn('Parkera här'), KIND.park.col, 4));
    g.position.set(x, this.heightAt(x, z), z); this.scene.add(g); return { g, ring: fill, x, z, axis };
  }
  active() { return this.tasks.find(t => t.state === 'run'); }
  // var pilen och kartan ska peka för den pågående utmaningen
  target(A) {
    if (!A) return null;
    if (A.kind === 'race') return A.cps[A.i]; if (A.kind === 'drift') return A.zone; if (A.kind === 'park') return A.box;
    if (A.kind === 'collect') { const p = this.player; let best = null, bd = 1e18; for (const o of A.orbs) if (!o.got) { const d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (d < bd) { bd = d; best = o; } } return best; }
    return A.dest;
  }
  startTask(t) {
    const p = this.player; t.state = 'run'; t.t0 = this.t; t.dmg0 = p.dmg; this.scene.remove(t.g);
    if (t.kind === 'race') {
      t.cps = []; let [x, z] = t.at, dist = 0; const n = 5 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { const q = this.randomRoad(x, z, 55, 140); dist += Math.hypot(q[0] - x, q[1] - z) * 1.35; [x, z] = q; t.cps.push(this.gate(x, z, KIND.race.col)); }
      t.limit = Math.round(dist / 12 + 8); t.i = 0; t.reward = 120 + n * 30; this.msg(`🏁 STADSRACE – ${n} kontrollpunkter på ${t.limit} s. Följ pilen!`, 3);
    } else if (t.kind === 'drift') {
      t.limit = 30; t.pts = 0; t.goal = 2500; t.zone = this.gate(t.at[0], t.at[1], KIND.drift.col, 4.5); t.cps = [t.zone]; t.zone.ring.visible = false;
      this.msg('🌀 DRIFTZON – sladda så mycket du kan inom ringen i 30 s!', 3);
    } else if (t.kind === 'deliver') {
      const q = this.randomRoad(t.at[0], t.at[1], 140, 300), d = Math.hypot(q[0] - t.at[0], q[1] - t.at[1]) * 1.4;
      t.dest = this.gate(q[0], q[1], KIND.deliver.col); t.limit = Math.round(d / 10 + 12); t.reward = Math.round(140 + d * 0.5);
      this.msg(`📦 LEVERANS – kör paketet till den gröna porten på ${t.limit} s. Krocka inte – skador drar av på betalningen!`, 3.5);
    } else if (t.kind === 'diag') { // snett genom 2–4 stadsdelar
      const k = 2 + Math.floor(Math.random() * 3), [ti, tj] = this.tileOf(t.at[0], t.at[1]);
      const sx = ti + k <= TI1 && (ti - k < TI0 || Math.random() < 0.5) ? 1 : -1, sz = tj + k <= TI1 && (tj - k < TI0 || Math.random() < 0.5) ? 1 : -1;
      const q = this.nearestRoad(t.at[0] + sx * k * this.PX, t.at[1] + sz * k * this.PZ), man = Math.abs(q[0] - t.at[0]) + Math.abs(q[1] - t.at[1]);
      t.dest = this.gate(q[0], q[1], KIND.diag.col, 1.3); t.limit = Math.round(man / 14 + 15); t.reward = Math.round(150 + man * 0.4); t.k = k;
      this.msg(`🧭 DIAGONALEN – snett genom ${k} stadsdelar till den lila porten på ${t.limit} s. Välj själv vilken väg du tar!`, 3.5);
    } else if (t.kind === 'grand') { // från ett hörn av stan till det motsatta
      const [ci, cj] = t.corner, oi = ci === TI0 ? TI1 : TI0, oj = cj === TI0 ? TI1 : TI0, q = this.nearestRoad(this.x0 + (oi + 0.5) * this.PX, this.z0 + (oj + 0.5) * this.PZ);
      const man = Math.abs(q[0] - t.at[0]) + Math.abs(q[1] - t.at[1]); t.dest = this.gate(q[0], q[1], KIND.grand.col, 1.6); t.limit = Math.round(man / 22 + 30); t.reward = 2000;
      this.msg(`👑 STORA DIAGONALEN – kör till motsatta hörnet av stan (${(Math.hypot(q[0] - t.at[0], q[1] - t.at[1]) / 1000).toFixed(1)} km fågelvägen) på ${mmss(t.limit)}!`, 4.5);
    } else if (t.kind === 'collect') { // samla ädelstenar i valfri ordning
      t.orbs = []; const n = 8; for (let i = 0; i < n; i++) { const q = this.randomRoad(t.at[0], t.at[1], 35, 210); t.orbs.push(this.orb(q[0], q[1], KIND.collect.col)); }
      t.got = 0; t.limit = 75; this.msg(`💎 SAMLARJAKT – samla ${n} ädelstenar i valfri ordning på ${t.limit} s!`, 3);
    } else if (t.kind === 'park') { // kör till rutan och stå still rakt i den
      const q = this.laneSpot(t.at[0], t.at[1], 90, 240) || { x: t.at[0], z: t.at[1], L: { axis: 'x' } };
      t.box = this.parkBox(q.x, q.z, q.L.axis); const d = Math.hypot(q.x - t.at[0], q.z - t.at[1]) * 1.4; t.limit = Math.round(d / 11 + 18); t.hold = 0;
      this.msg(`🅿️ PARKERING – stanna rakt i den blå rutan på ${t.limit} s. Hela bilen ska vara i rutan!`, 3.5);
    } else if (t.kind === 'avg') { // medelfartskamera längs en genomfartsväg
      const q = t.spot, L = q.L, ax = L.axis, ch = Math.cos(p.h), sh = Math.sin(p.h), vw = ax === 'x' ? ch * p.vx - sh * p.vy : sh * p.vx + ch * p.vy;
      const at0 = ax === 'x' ? t.at[0] : t.at[1], lo = ax === 'x' ? this.wx0 : this.wz0, hi = ax === 'x' ? this.wx1 : this.wz1;
      let D = pick([400, 500, 600, 700, 800]), dir = Math.abs(vw) > 3 ? Math.sign(vw) : (at0 < (lo + hi) / 2 ? 1 : -1);
      if (at0 + dir * D > hi - 20 || at0 + dir * D < lo + 20) dir = -dir; if (at0 + dir * D > hi - 20 || at0 + dir * D < lo + 20) D = 300;
      const e = at0 + dir * D, c = ax === 'x' ? L.c + q.tj * this.PZ : L.c + q.ti * this.PX;
      t.dest = ax === 'x' ? this.gate(e, c, KIND.avg.col, 1.8) : this.gate(c, e, KIND.avg.col, 1.8); t.ax = ax; t.dir = dir; t.e = e; t.c = c; t.D = D; t.limit = Math.round(D / (t.target / 3.6) * 10) / 10;
      this.msg(`⏱️ MEDELFART – håll minst ${t.target} km/h i snitt de närmaste ${D} m (rakt fram till porten)!`, 3.5);
    } else if (t.kind === 'taxi') { // tre körningar i rad
      t.leg = 0; t.legs = 3; t.paid = 0; this.taxiLeg(t);
    }
  }
  taxiLeg(t) {
    const p = this.player, from = t.dest ? [t.dest.x, t.dest.z] : t.at; if (t.dest) this.scene.remove(t.dest.g);
    const q = this.randomRoad(from[0], from[1], 120, 320), d = Math.hypot(q[0] - p.x, q[1] - p.z) * 1.4;
    t.dest = this.gate(q[0], q[1], KIND.taxi.col); t.leg++; t.t0 = this.t; t.limit = Math.round(d / 11 + 10); t.dmg0 = p.dmg; t.legD = d;
    this.msg(`🚕 TAXI – kör passageraren till den orange porten (${t.leg}/${t.legs}) på ${t.limit} s!`, 3);
  }
  endTask(t, ok, pay, text) {
    if (ok && pay > 0) { this.earned += pay; this.done++; t.took = this.t - (t.tStart ?? t.t0); this.cfg.onEarn?.(pay, text); this.msg(`✅ ${text}<br><b>+${fmt(pay)} €</b>`, 3, 'go'); this.cfg.onEvent?.(t.kind, t); this.sfx(880, 0.25); }
    else { this.msg(`❌ ${text}`, 2.6, 'warn'); this.sfx(180, 0.3); }
    this.removeTask(t); this.coolT = 3;
    setTimeout(() => { if (!this.dead) { if (t.kind === 'grand') this.addGrand(...t.corner); else this.addTask(t.kind); } }, 4000);
  }
  stepTasks(dt) {
    const p = this.player, v = Math.hypot(p.vx, p.vy), kmh = v * 3.6, A = this.active();
    this.coolT = Math.max(0, this.coolT - dt);
    for (const t of this.tasks) {
      if (t.g) { t.ring.rotation.z += dt; }
      if (t.state !== 'idle') continue;
      const d = Math.hypot(p.x - t.at[0], p.z - t.at[1]);
      if (t.kind === 'speed') { // fartkamera: passera inom 6 m – farten mäts
        if (d < 6 && !t.flash) { t.flash = 1; if (kmh >= t.target) { this.endTask(t, true, Math.round(40 + t.target * 0.9 + (kmh - t.target)), `📸 Blixt! ${Math.round(kmh)} km/h (krav ${t.target})`); if (kmh >= 120) this.cfg.onEvent?.('speed120'); }
          else { this.msg(`📸 ${Math.round(kmh)} km/h – kameran vill se minst ${t.target} km/h. Ta sats och försök igen!`, 2.4, 'warn'); } }
        if (d > 12) t.flash = 0; continue;
      }
      if (!A && !this.coolT && d < 3.5) { t.tStart = this.t; this.startTask(t); }
    }
    // pelare som hamnat långt bort flyttas närmare (stan är stor); Stora diagonalen står kvar i hörnen
    if ((this.moveT = (this.moveT || 0) + dt) > 2) { this.moveT = 0; for (const t of [...this.tasks]) if (t.state === 'idle' && t.kind !== 'grand' && Math.hypot(p.x - t.at[0], p.z - t.at[1]) > 650) { this.removeTask(t); this.addTask(t.kind); } }
    if (!A) return;
    const left = A.limit - (this.t - A.t0);
    if (A.kind === 'race') {
      const cp = A.cps[A.i]; if (cp && Math.hypot(p.x - cp.x, p.z - cp.z) < 4.6) { this.scene.remove(cp.g); A.i++; this.sfx(660, 0.12); if (A.i >= A.cps.length) return this.endTask(A, true, A.reward + Math.max(0, Math.round(left * 4)), `Stadsrace klart med ${left.toFixed(1)} s kvar`); }
      for (const [i, c] of A.cps.entries()) c.ring.material.color.set(i === A.i ? 0xffd23f : 0x8a7a40), c.g.visible = i >= A.i && i <= A.i + 1;
    } else if (A.kind === 'drift') {
      const inZone = Math.hypot(p.x - A.zone.x, p.z - A.zone.z) < 4.2 * 4.5, slip = Math.abs(Math.atan2(p.vy, Math.max(1, Math.abs(p.vx))));
      if (inZone && v > 6 && slip > 0.25) A.pts += v * slip * dt * 40;
      if (left <= 0) return this.endTask(A, A.pts >= A.goal * 0.4, Math.round(Math.min(450, A.pts / 8)), `Driftzon: ${Math.round(A.pts)} poäng`);
    } else if (A.kind === 'deliver') {
      if (Math.hypot(p.x - A.dest.x, p.z - A.dest.z) < 4.6) { const dd = p.dmg - A.dmg0, pay = Math.max(20, Math.round(A.reward - dd * 6)); return this.endTask(A, true, pay, `Paketet levererat${dd > 1 ? ` (skador −${Math.round(dd * 6)} €)` : ' utan en skråma'}`); }
    } else if (A.kind === 'diag') {
      A.dest.ring.rotation.y += dt;
      if (Math.hypot(p.x - A.dest.x, p.z - A.dest.z) < 5.5) return this.endTask(A, true, A.reward + Math.max(0, Math.round(left * 3)), `Diagonalen klar – ${A.k} stadsdelar med ${left.toFixed(1)} s kvar`);
    } else if (A.kind === 'grand') {
      A.dest.ring.rotation.y += dt;
      if (Math.hypot(p.x - A.dest.x, p.z - A.dest.z) < 6.7) { const took = this.t - A.t0; return this.endTask(A, true, A.reward + Math.max(0, Math.round(left * 5)), `Stora diagonalen på ${mmss(took)}!`); }
    } else if (A.kind === 'collect') {
      for (const o of A.orbs) { if (o.got) continue; o.ring.rotation.y += dt * 2; if (Math.hypot(p.x - o.x, p.z - o.z) < 4) { o.got = 1; A.got++; this.scene.remove(o.g); this.sfx(990, 0.1); } }
      if (A.got >= A.orbs.length) return this.endTask(A, true, A.got * 30 + 150 + Math.max(0, Math.round(left * 3)), `Alla ${A.got} ädelstenar med ${left.toFixed(1)} s kvar`);
      if (left <= 0) return this.endTask(A, A.got >= 4, A.got * 30, `Samlarjakt: ${A.got} av ${A.orbs.length} ädelstenar`);
    } else if (A.kind === 'park') {
      const b = A.box, ax = b.axis === 'x', along = ax ? p.x - b.x : p.z - b.z, across = ax ? p.z - b.z : p.x - b.x;
      const ang = Math.abs(wrapA(2 * (p.h - (ax ? 0 : Math.PI / 2)))) / 2; // vinkel mot rutan (åt vilket håll som helst)
      const inBox = Math.abs(along) < 1.3 && Math.abs(across) < 0.9 && ang < 0.22, still = v < 0.6;
      A.hold = inBox && still ? A.hold + dt : 0; b.ring.material.opacity = inBox ? 0.55 : 0.3;
      if (A.hold > 0.8) { const dd = p.dmg - A.dmg0, pay = Math.max(30, Math.round(160 + left * 4 - dd * 5)); return this.endTask(A, true, pay, `Snyggt parkerat med ${left.toFixed(1)} s kvar`); }
    } else if (A.kind === 'avg') {
      const al = A.ax === 'x' ? p.x : p.z, ac = A.ax === 'x' ? p.z : p.x, run = (this.t - A.t0), done = (al - A.e) * A.dir;
      A.avg = run > 0.5 ? Math.max(0, (A.D - Math.max(0, -done)) / run * 3.6) : 0;
      if (done >= 0 && Math.abs(ac - A.c) < 14) { const avg = A.D / run * 3.6; return this.endTask(A, avg >= A.target, Math.round(120 + A.D * 0.2 + clamp(avg - A.target, 0, 40) * 4), `Medelfart ${Math.round(avg)} km/h (krav ${A.target})`); }
      if (left <= 0) return this.endTask(A, false, 0, `För låg medelfart – kravet var ${A.target} km/h`);
    } else if (A.kind === 'taxi') {
      if (Math.hypot(p.x - A.dest.x, p.z - A.dest.z) < 4.6) {
        const dd = p.dmg - A.dmg0, pay = Math.max(20, Math.round(60 + A.legD * 0.25 + left * 3 - dd * 4)); A.paid += pay; this.sfx(740, 0.15);
        if (A.leg >= A.legs) return this.endTask(A, true, A.paid, `Taxipasset klart – ${A.legs} nöjda passagerare`);
        this.msg(`🚕 +${fmt(pay)} € – nästa passagerare!`, 2, 'go'); return this.taxiLeg(A);
      }
      if (left <= 0) return A.paid > 0 ? this.endTask(A, true, A.paid, `Passageraren tröttnade – taxipasset slut efter ${A.leg - 1} körning${A.leg - 1 === 1 ? '' : 'ar'}`) : this.endTask(A, false, 0, 'Passageraren tröttnade och gick');
    }
    if (left <= 0 && ['race', 'deliver', 'diag', 'grand', 'park'].includes(A.kind)) this.endTask(A, false, 0, 'Tiden tog slut');
  }

  // ---------- fysik ----------
  step(dt) {
    const c = this.player, I = this.ctl.state;
    c.thr += clamp(I.gas - c.thr, -8 * dt, (I.analogPedals ? 12 : 5) * dt); c.brk += clamp(I.brk - c.brk, -10 * dt, (I.analogPedals ? 14 : 6) * dt); c.hb = I.hb; c.clutch = I.clutch;
    if (I.brk && !I.gas && c.vx < 0.4) c.rev = true; else if (I.gas || !I.brk) c.rev = false;
    const k = this.cellAt(c.x, c.z); c.onSurf = k >= 0 && this.hgt[k] > this.gy0 + 0.06; // gräsmattan har sämre grepp
    const px = c.x, pz = c.z, ph = c.h;
    phys(c, dt, this.trk);
    // krock mot hus: prova karossens hörn och sidor
    const ch = Math.cos(c.h), sh = Math.sin(c.h), L = (c.obj?.userData.halfL || 2.2) * 0.95, W = (c.obj?.userData.halfW || 0.86) * 0.95;
    let hit = null;
    for (const [lx, lz] of [[L, W], [L, -W], [-L, W], [-L, -W], [L, 0], [0, W], [0, -W], [-L, 0]]) { const x = c.x + ch * lx - sh * lz, z = c.z + sh * lx + ch * lz; if (this.blocked(x, z)) { hit = [lx, lz]; break; } }
    if (hit) {
      const v = Math.hypot(c.vx, c.vy); c.x = px; c.z = pz; c.h = ph;
      // studsa: hastigheten längs träffriktningen vänds och dämpas, resten bromsas
      const hx = hit[0] / L, hz = hit[1] / W, n = Math.hypot(hx, hz) || 1, nx = hx / n, nz = hz / n, vn = c.vx * nx + c.vy * nz;
      if (vn > 0) { c.vx -= 1.35 * vn * nx; c.vy -= 1.35 * vn * nz; } c.vx *= 0.7; c.vy *= 0.7; c.r *= 0.4;
      if (vn > 3) { c.dmg = Math.min(100, (c.dmg || 0) + (vn - 3) * 1.6); this.shake = Math.min(1, vn / 14); if (!this.thudT || this.t - this.thudT > 0.25) { this.thudT = this.t; this.sfx(70 + Math.random() * 30, 0.18, 'square', Math.min(0.5, vn / 25)); } }
    }
    // trafiken: enkel cirkelkrock
    for (const o of this.traffic) { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz); if (d < 3.6 && d > 0.01) { const nx = dx / d, nz = dz / d, push = 3.6 - d; c.x += nx * push; c.z += nz * push;
      const wv = (c.vx * Math.cos(c.h) - c.vy * Math.sin(c.h)) * -nx + (c.vx * Math.sin(c.h) + c.vy * Math.cos(c.h)) * -nz; if (wv > 2) { c.vx *= 0.55; c.vy *= 0.55; c.dmg = Math.min(100, (c.dmg || 0) + wv * 0.8); o.wait = 3; this.shake = Math.min(1, wv / 12); if (!this.thudT || this.t - this.thudT > 0.25) { this.thudT = this.t; this.sfx(90, 0.2, 'square', 0.4); } } } }
    // höjd: följer trottoarkanter och marken mjukt
    const gy = this.heightAt(c.x, c.z); c.y = c.y == null ? gy : c.y + (gy - c.y) * Math.min(1, dt * 14);
    this.t += dt;
  }
  reset() { const c = this.player, [x, z] = this.nearestRoad(c.x, c.z), [lx, lz] = [mod(x - this.x0, this.PX) + this.x0, mod(z - this.z0, this.PZ) + this.z0];
    const L = this.lines.reduce((b, l) => { const d = Math.abs((l.axis === 'x' ? lz : lx) - l.c); return d < b.d ? { d, l } : b; }, { d: 1e9, l: null }).l;
    Object.assign(c, { x, z, vx: 0, vy: 0, r: 0, h: L ? (L.axis === 'x' ? (Math.cos(c.h) >= 0 ? 0 : Math.PI) : (Math.sin(c.h) >= 0 ? Math.PI / 2 : -Math.PI / 2)) : c.h }); c.y = this.heightAt(x, z); this.camH = c.h; }

  // ---------- slingan ----------
  frame(now) {
    if (this.dead) return; this.raf = requestAnimationFrame(t => this.frame(t));
    const realDt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now; const dt = Math.min(0.05, realDt);
    for (const a of this.ctl.poll(this.touch)) { if (a === 'cam') this.cycleCam(); else if (a === 'pause') this.togglePause(); else if (a === 'reset') this.reset(); else if (a === 'up' || a === 'down') this.shiftGear(a === 'up' ? 1 : -1); }
    // ratten följer verklig tid (samma takt som på banorna)
    { const c = this.player, I = this.ctl.state; if (I.wheel) c.steer = clamp(I.steer, -1, 1); else { const st = clamp(I.steer, -1, 1), rate = st === 0 ? 5.5 : (Math.sign(st) !== Math.sign(c.steer) && c.steer !== 0 ? 7 : 3.2); c.steer += clamp(st - c.steer, -rate * realDt, rate * realDt); } }
    try { this.tick(dt, realDt); } catch (e) { if (!this.errShown) { this.errShown = 1; console.error(e); } }
  }
  tick(dt, realDt) {
    if (!this.paused && !this.hold) {
      this.acc = (this.acc || 0) + dt; let k = 0; while (this.acc >= DT && k++ < 30) { this.step(DT); this.acc -= DT; } if (this.acc > DT * 4) this.acc = 0;
      this.stepTraffic(dt); this.stepTasks(dt);
    }
    this.render(dt); this.audio(dt); if ((this.hudT = (this.hudT || 0) + dt) > 0.08) { this.hudT = 0; this.hud(); }
  }
  shiftGear(d) { const c = this.player, s = c.spec; if (c.aids?.auto) return; c.gear = clamp(c.gear + d, 1, s.gears.length); c.shiftT = s.shift; }
  cycleCam() { this.cam = (this.cam + 1) % 4; if (this.cfg.settings) this.cfg.settings.cityCam = this.cam; this.msg(['🎥 Jaktkamera', '🎥 Långt bakom', '🎥 Huven', '🎥 Förarplats'][this.cam], 1); }
  // Förarplatsen: samma kupé som på banorna (instrumentbräda, ratt, bur och ruta från View3), ritad ovanpå staden
  cockInit() { try { const THREE = T(), ck = this.ck = Object.create(View3.prototype); ck.cock = new THREE.Scene(); ck.cock.add(new THREE.HemisphereLight(0xffffff, 0x555555, 0.72)); const cl = new THREE.DirectionalLight(0xffffff, 0.45); cl.position.set(0.5, 1, 0.3); ck.cock.add(cl);
    View3.prototype.setCockpit.call(ck, [cockpitMesh(), steerWheelMesh(), pendantMesh(), cockpitMesh({ driverView: true })], this.cfg.paint || [0.8, 0.1, 0.1]); } catch (e) { console.warn('Kupén kunde inte byggas', e); this.ck = null; } }
  render(dt) {
    const c = this.player, R = this.R; if (!R || !c) return; (this.vctx ||= { _t: 0 })._t = this.t;
    const v = Math.hypot(c.vx, c.vy); let tgt = c.h; if (v > 3 && c.vx > 0) tgt = c.h + 0.5 * wrapA(Math.atan2(c.vx * Math.sin(c.h) + c.vy * Math.cos(c.h), c.vx * Math.cos(c.h) - c.vy * Math.sin(c.h)) - c.h);
    this.camH += wrapA(tgt - this.camH) * Math.min(1, 4 * dt);
    const ch = Math.cos(this.camH), sh = Math.sin(this.camH), y = c.y || 0;
    View3.prototype.poseCar.call(this.vctx ||= { _t: 0 }, c.obj, c.x, y, c.z, c.h, 0, 0, c.steer, c.wspin ?? c.wheelSpin, c.brk > 0.1, this.cam < 2, -(c.bodyRoll || 0) * 0.5, (c.bodyPitch || 0) * 0.5, 0, c);
    if (c.obj.userData.glbWheels) poseModelWheels(c.obj.userData, c.steer, c.wspin ?? c.wheelSpin ?? 0);
    let eye, at, up = [0, 1, 0], cock = null;
    if (this.cam === 3) { // förarens ögon bakom ratten (som rallyts standardkamera), lite G-kraftsrörelse
      const m = M4.car(c.x, y + (c.suspY || 0) * 0.45, c.z, c.h, -(c.bodyRoll || 0) * 0.28, (c.bodyPitch || 0) * 0.22), pt = (px, py, pz) => [m[0] * px + m[4] * py + m[8] * pz + m[12], m[1] * px + m[5] * py + m[9] * pz + m[13], m[2] * px + m[6] * py + m[10] * pz + m[14]];
      const hs = clamp((c.ay || 0) * 0.0044, -0.042, 0.042); eye = pt(-0.30, 1.08, -0.31 + hs); at = pt(25, 0.95, -0.31 + hs); up = [m[4], m[5], m[6]];
      cock = [null, M4.mul(m, M4.localRotX(0.16, 0.78, -0.31, this.ck?.wheelTilt ?? 0.22, c.steer * 0.85)), null, m]; }
    else if (this.cam === 2) { eye = [c.x + Math.cos(c.h) * 0.4, y + 1.35, c.z + Math.sin(c.h) * 0.4]; at = [c.x + Math.cos(c.h) * 20, y + 1.0, c.z + Math.sin(c.h) * 20]; }
    else { const D = this.cam === 0 ? 7.5 : 13, H = this.cam === 0 ? 2.9 : 5.5; eye = [c.x - ch * D, y + H, c.z - sh * D]; at = [c.x + ch * 3, y + 1.0, c.z + sh * 3];
      // kameran får inte hamna inne i ett hus: dra in den mot bilen
      for (let f = 1; f > 0.2; f -= 0.1) { const ex = c.x - ch * D * f, ez = c.z - sh * D * f; if (!this.blocked(ex, ez)) { eye[0] = ex; eye[2] = ez; break; } } }
    this.shake = Math.max(0, (this.shake || 0) - dt * 3); const s = (this.shake || 0) ** 2 * 0.25;
    this.camera.position.set(eye[0] + Math.sin(this.t * 61) * s, eye[1] + Math.cos(this.t * 53) * s, eye[2]); this.camera.up.set(up[0], up[1], up[2]); this.camera.lookAt(at[0], at[1], at[2]);
    this.camera.fov = this.cam === 3 ? 66 : 60 + Math.min(14, v * 0.25); this.camera.updateProjectionMatrix();
    this.sun.position.set(c.x + 40, y + 70, c.z + 25); this.sun.target.position.set(c.x, y, c.z);
    // bara stadsdelarna nära kameran ritas: inte de som ligger helt i dimman eller helt bakom kameran (de närmaste behövs för skuggorna)
    { const ex = this.camera.position.x, ez = this.camera.position.z, fx = at[0] - eye[0], fz = at[2] - eye[2], fl = Math.hypot(fx, fz) || 1, [hx, hz] = this.chunkHalf;
      for (const m of this.tileMeshes) { const dx = Math.max(0, Math.abs(m.userData.cx - ex) - hx), dz = Math.max(0, Math.abs(m.userData.cz - ez) - hz), d = Math.hypot(dx, dz);
        let vis = d < VIS; if (vis && d > 45) { vis = false; for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (((m.userData.cx + sx * hx - ex) * fx + (m.userData.cz + sz * hz - ez) * fz) / fl > -5) { vis = true; break; } }
        m.visible = vis; } }
    this.resize(); R.render(this.scene, this.camera);
    const K = this.ck; if (cock && K?.cockParts) { // kupén ovanpå: samma delar, handskar och underarmar som i View3.render
      K.poseCockpit(cock, { kmh: v * 3.6, rpm: c.rpm || 800, max: c.spec?.redline || 6500, temp: 85 });
      const ac = R.autoClear; R.autoClear = false; R.clearDepth(); R.render(K.cock, this.camera); R.autoClear = ac; }
  }
  resize() { const w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.R.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); } }

  // ---------- HUD ----------
  hud() {
    const c = this.player, $ = this.$, v = Math.hypot(c.vx, c.vy) * 3.6, A = this.active();
    $('cKmh').textContent = Math.round(v); $('cGear').textContent = c.rev ? 'R' : c.gear; $('cDmg').textContent = `Skador ${Math.round(c.dmg || 0)} %`;
    $('cEarn').textContent = fmt(this.earned) + ' €'; $('cDone').textContent = `${this.done} utmaning${this.done === 1 ? '' : 'ar'}`;
    const tk = $('cTask'), target = this.target(A);
    if (A) { const left = Math.max(0, A.limit - (this.t - A.t0)), K = KIND[A.kind], dist = target ? Math.round(Math.hypot(target.x - c.x, target.z - c.z)) : 0;
      const sub = { race: () => `Kontrollpunkt ${Math.min(A.i + 1, A.cps.length)}/${A.cps.length}`, drift: () => `${Math.round(A.pts)} poäng (mål ${A.goal})`, deliver: () => 'Kör till den gröna porten',
        diag: () => `Mål om ${fmt(dist)} m`, grand: () => `Mål om ${fmt(dist)} m`, collect: () => `Samlat ${A.got}/${A.orbs.length}`,
        park: () => dist > 25 ? `Mål om ${fmt(dist)} m` : 'Stanna rakt i rutan', avg: () => `Snitt ${Math.round(A.avg || 0)} km/h (krav ${A.target})`,
        taxi: () => `Passagerare ${A.leg}/${A.legs} · Mål om ${fmt(dist)} m` }[A.kind]?.() || '';
      tk.hidden = false; tk.innerHTML = `<span>${K.ico} ${K.name.toUpperCase()}</span><b>${left >= 100 ? mmss(left) : left.toFixed(1) + ' s'}</b><small>${sub}</small>`; }
    else tk.hidden = true;
    // pil mot målet (i förhållande till kamerans riktning)
    const ar = $('cArrow'); if (target) { const a = Math.atan2(target.z - c.z, target.x - c.x) - this.camH; ar.hidden = false; ar.style.transform = `translateX(-50%) rotate(${(a * 180 / Math.PI - 90).toFixed(1)}deg)`; /* ➤ pekar åt höger, rakt fram = uppåt */ } else ar.hidden = true;
    this.drawMap();
    if (this.msgT > 0) { this.msgT -= 0.08; if (this.msgT <= 0) $('cMsg').className = 'c-msg'; }
  }
  msg(html, dur = 2.4, cls = '') { const e = this.$('cMsg'); if (!e) return; e.innerHTML = html; e.className = 'c-msg show ' + cls; this.msgT = dur; }
  // kartbild av en stadsdel (1 pixel per meter); minikartan lägger ut den som rutor runt spelaren
  drawMapBase() {
    const W = Math.round(this.PX), H = Math.round(this.PZ), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), img = x.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = this.cellAt(this.x0 + (i + 0.5) * this.PX / W, this.z0 + (j + 0.5) * this.PZ / H), o = (j * W + i) * 4;
      const col = k < 0 ? [20, 30, 20] : this.block[k] ? [52, 48, 60] : this.road[k] ? [120, 124, 132] : this.hgt[k] > this.gy0 + 0.4 ? [170, 150, 130] : [70, 110, 60];
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255; }
    x.putImageData(img, 0, 0); this.mapBase = cv;
  }
  drawMap() {
    const cv = this.$('cMap'); if (!cv || !this.mapBase) return; const x = cv.getContext('2d'), W = cv.width, c = this.player, s = W / MAPW;
    const toM = (px, pz) => [(px - c.x) * s + W / 2, (pz - c.z) * s + W / 2];
    x.fillStyle = '#1c2418'; x.fillRect(0, 0, W, W);
    const [a0, b0] = this.tileOf(c.x - MAPW / 2, c.z - MAPW / 2), [a1, b1] = this.tileOf(c.x + MAPW / 2, c.z + MAPW / 2);
    for (let ti = Math.max(a0, TI0); ti <= Math.min(a1, TI1); ti++) for (let tj = Math.max(b0, TI0); tj <= Math.min(b1, TI1); tj++) { const [mx, mz] = toM(this.x0 + ti * this.PX, this.z0 + tj * this.PZ); x.drawImage(this.mapBase, mx, mz, this.PX * s + 0.5, this.PZ * s + 0.5); }
    // punkter; utmaningar utanför kartan visas vid kanten
    const dot = (px, pz, col, r = 4, edge = false) => { let [a, b] = toM(px, pz); const out = a < 4 || b < 4 || a > W - 4 || b > W - 4; if (out && !edge) return;
      if (out) { const dx = a - W / 2, dy = b - W / 2, k = (W / 2 - 5) / Math.max(Math.abs(dx), Math.abs(dy)); a = W / 2 + dx * k; b = W / 2 + dy * k; r *= 0.75; }
      x.fillStyle = col; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 1; x.stroke(); };
    for (const o of this.traffic) dot(o.x, o.z, '#ddd', 2);
    const A = this.active();
    for (const t of this.tasks) if (t.state === 'idle') dot(t.at[0], t.at[1], '#' + new (T().Color)(KIND[t.kind].col).getHexString(), t.kind === 'grand' ? 5.5 : 4.5, !A && t.kind === 'grand');
    if (A) {
      if (A.cps) A.cps.forEach((q, i) => { if (A.kind !== 'race' || i >= A.i) dot(q.x, q.z, i === A.i || A.kind !== 'race' ? '#ffd23f' : '#8a7a40', i === A.i ? 5 : 3, i === A.i); });
      if (A.orbs) for (const o of A.orbs) if (!o.got) dot(o.x, o.z, '#40ffc0', 3.5, true);
      if (A.dest) dot(A.dest.x, A.dest.z, '#' + new (T().Color)(KIND[A.kind].col).getHexString(), 5.5, true);
      if (A.box) dot(A.box.x, A.box.z, '#4da3ff', 5.5, true);
    }
    x.save(); x.translate(W / 2, W / 2); x.rotate(c.h); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(7, 0); x.lineTo(-5, 4.5); x.lineTo(-5, -4.5); x.closePath(); x.fill(); x.strokeStyle = '#000'; x.stroke(); x.restore();
  }

  // ---------- ljud: samma motorljud som på banorna (motortypens egen vågform, se enginesound.js) + däck, växellåda och avgassmällar ----------
  audioInit() {
    try { const AC = window.AudioContext || window.webkitAudioContext; const ac = this.ac = new AC(), vol = this.vol = (this.cfg.settings?.vol ?? 50) / 100;
      const sk = soundKey(this.player.spec), SP = this.snd = soundProfile(sk), wave = engineWave(ac, sk), o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.setPeriodicWave(wave); o2.setPeriodicWave(wave); o2.detune.value = SP.det;
      const sh = ac.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * SP.drive); } sh.curve = cv;
      const g1 = ac.createGain(), g2 = ac.createGain(), lp = this.lp = ac.createBiquadFilter(), lo = ac.createBiquadFilter(), g = this.og = ac.createGain(); g1.gain.value = 0.6; g2.gain.value = 0.45; o1.connect(g1); o2.connect(g2); g1.connect(sh); g2.connect(sh); sh.connect(lp);
      lo.type = 'peaking'; lo.frequency.value = SP.bassF; lo.gain.value = SP.bassG; lo.Q.value = 0.8; lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 1.4; g.gain.value = 0; lp.connect(lo); lo.connect(g); g.connect(ac.destination); o1.start(); o2.start(); this.o1 = o1; this.o2 = o2;
      const fxG = ac.createGain(); fxG.gain.value = vol; fxG.connect(ac.destination); this.fx = new RallyAudioFX(ac, fxG, { gain: 1, profileKey: sk });
      const resume = () => this.ac?.resume?.(); window.addEventListener('pointerdown', resume, { once: true }); window.addEventListener('keydown', resume, { once: true });
    } catch (e) { this.ac = null; }
  }
  audio(dt = 1 / 60) { if (!this.ac || !this.o1) return; const c = this.player, SP = this.snd, rpm = Math.max(700, c.rpm || 800), tt = this.ac.currentTime, v = Math.hypot(c.vx, c.vy);
    this.o1.frequency.setTargetAtTime(rpm / 120, tt, 0.025); this.o2.frequency.setTargetAtTime(rpm / 120, tt, 0.025); this.lp.frequency.setTargetAtTime(SP.lp + rpm * SP.lpRpm + (c.thr || 0) * SP.lpThr, tt, 0.05);
    this.og.gain.setTargetAtTime(this.paused ? 0 : this.vol * SP.gain * (0.05 + 0.11 * (c.thr || 0)), tt, 0.05);
    if (this.fx?.ok) { const slide = Math.min(1.5, Math.abs(c.vy) * 0.16 + (c.slip || 0) * 0.75 + (c.lock ? 0.55 : 0)), slipAngle = v > 1.5 ? Math.abs(Math.atan2(c.vy, Math.max(1.5, Math.abs(c.vx)))) : 0;
      this.fx.update({ speed: v, vx: c.vx, vy: c.vy, rpm, redline: c.spec.redline, throttle: c.thr || 0, gear: c.rev ? 0 : c.gear, surface: 'asfalt', onSurf: true, slide, slipAngle, wheelSpin: c.slip || 0, lock: !!c.lock,
        airY: c.airY || 0, exhaustLoose: false, backfire: c.backfire || 0, autoBackfire: true, paused: this.paused }, dt);
      if ((c.landAudio || 0) > 0.15) this.fx.landing(c.landAudio, false); }
    c.landAudio = 0; c.shiftEv = 0; c.backfireEv = 0; }
  sfx(freq, dur, type = 'sine', vol = 0.3) { if (!this.ac) return; try { const o = this.ac.createOscillator(), g = this.ac.createGain(), t = this.ac.currentTime; o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol * this.vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(this.ac.destination); o.start(t); o.stop(t + dur + 0.02); } catch (e) { } }

  // ---------- kontroller, paus och avslut ----------
  bind() {
    this.ctl = new Controls(this.cfg.settings || {});
    this.kd = e => { if (e.repeat && this.ctl.keyAction(e.code)) { e.preventDefault(); return; } if (this.ctl.keydown(e.code)) e.preventDefault(); };
    this.ku = e => this.ctl.keyup(e.code); window.addEventListener('keydown', this.kd); window.addEventListener('keyup', this.ku);
    for (const b of this.host.querySelectorAll('.touch button')) { const k = b.dataset.k, on = e => { e.preventDefault(); this.touch[k] = 1; b.classList.add('on'); }, off = e => { e.preventDefault(); this.touch[k] = 0; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off); }
    this.$('cCam').onclick = () => this.cycleCam(); this.$('cPause').onclick = () => this.togglePause(); this.$('cResume').onclick = () => this.togglePause();
    this.$('cReset').onclick = () => { this.reset(); this.togglePause(); }; this.$('cQuit').onclick = () => this.exit();
  }
  togglePause() { this.paused = !this.paused; this.$('cPauseBox').hidden = !this.paused; this.$('cSum').innerHTML = `Du har tjänat <b>${fmt(this.earned)} €</b> på ${this.done} utmaning${this.done === 1 ? '' : 'ar'} den här turen.`; this.last = performance.now(); }
  exit() { if (this.dead) return; const sum = { earned: this.earned, done: this.done, dmg: this.player?.dmg || 0, sec: this.t }; this.destroy(); this.cfg.onExit?.(sum); }
  destroy() {
    this.dead = true; this.L?.close(); cancelAnimationFrame(this.raf); window.removeEventListener('keydown', this.kd); window.removeEventListener('keyup', this.ku);
    try { this.ac?.close(); } catch (e) { } try { this.ctl?.stopRumble?.(); } catch (e) { }
    try { const seen = new Set(); this.scene?.traverse(m => { if (m.geometry && !seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose?.(); } }); this.R?.dispose(); this.R?.forceContextLoss?.(); } catch (e) { }
  }
}
