// Väderrealism: låg finsk sol som bländar (med skymning bakom skogen), vind i byar som får träden att svaja,
// och en vindruta som blir smutsig och regnig och som torkarna torkar av.
const T = () => window.THREE;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Solens höjd över horisonten (sinus): Finland ligger på 60–65° N – sommarsolen når ~50° mitt på dagen, men i
// spelet är en solig dag sen eftermiddag med solen ca 16° upp (golden hour); vintern (isbanor) har solen bara 5–15° upp.
export const SUN_Y = { sommar: 0.27, vinter: 0.19, morgon: 0.14, kvall: 0.15, skymning: 0.03, natt: 0.42 };

// Vindens uniformer delas av alla material (gräset och träden återanvänds mellan loppen); vyn som kör uppdaterar dem
export const WIND_U = { uWT: { value: 0 }, uWind: { value: null } };

// Vind i byar: grundvinden gånger en långsam och en snabb variation (0,4…1,7)
export function gust(t) { return clamp(1 + 0.42 * Math.sin(t * 0.29) * Math.sin(t * 0.71 + 1.3) + 0.22 * Math.sin(t * 1.9 + Math.sin(t * 0.5) * 2), 0.4, 1.7); }

// Träd och gräs svajar i vinden: förskjutning i vertexshadern, mer högre upp i trädet, varje instans i egen fas
export function windify(mat, U, height = 9, k = 1) {
  if (!mat || mat.userData.windy) return mat; mat.userData.windy = true; const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.uWT = U.uWT; sh.uniforms.uWind = U.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWT;uniform vec3 uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float hh = clamp(position.y / ${height.toFixed(1)}, 0.0, 1.4); hh *= hh; vec3 wv = vec3(uWind.x, 0.0, uWind.y);
        float ph = 0.0; vec3 wl = wv;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.07; float s2 = max(1e-4, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz));
          wl = vec3(dot(instanceMatrix[0].xyz, wv), dot(instanceMatrix[1].xyz, wv), dot(instanceMatrix[2].xyz, wv)) / s2;
        #endif
        float sw = sin(uWT * 1.7 + ph) * 0.6 + sin(uWT * 3.1 + ph * 1.7) * 0.25 + 0.55;
        transformed += wl * (uWind.z * ${k.toFixed(2)} * hh * sw); }`); };
  const wk = 'vind' + height + '_' + k; mat.customProgramCacheKey = () => wk; mat.needsUpdate = true; return mat; // egen nyckel: annars delar material med olika höjd samma shader
}

// ---------- bländning: solskiva, gloria, slöja över hela bilden och linsreflexer ----------
export class Glare {
  constructor(view, col) {
    const THREE = T(); this.v = view; this.S = new THREE.Scene(); this.C = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.vis = 0; this.k = 0; this.n = 0;
    const tex = (f, n = 128) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); f(g, n); const t = new THREE.CanvasTexture(c); return t; };
    const radial = stops => tex((g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
    const mat = (map, c, o = 0) => new THREE.MeshBasicMaterial({ map, color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
    const sun = new THREE.Color(col), warm = sun.clone().lerp(new THREE.Color(0xffffff), 0.35);
    const q = (m, w = 1, h = 1) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.frustumCulled = false; this.S.add(o); return o; };
    this.veil = q(mat(null, warm), 2, 2);
    this.halo = q(mat(radial([[0, 1], [0.08, 0.85], [0.25, 0.32], [0.6, 0.06], [1, 0]]), warm));
    this.core = q(mat(radial([[0, 1], [0.35, 0.95], [0.55, 0.4], [1, 0]]), new THREE.Color(1, 0.98, 0.94)));
    // strålar (stjärnformade) – syns starkast genom en smutsig ruta
    this.rays = q(mat(tex((g, n) => { g.translate(n / 2, n / 2); for (let k = 0; k < 12; k++) { g.rotate(Math.PI / 6); const gr = g.createLinearGradient(0, 0, n / 2, 0); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -1.4); g.lineTo(n / 2, 0); g.lineTo(0, 1.4); g.fill(); } }, 256), warm));
    const ring = radial([[0, 0], [0.55, 0.0], [0.78, 0.35], [0.9, 0.12], [1, 0]]), dot = radial([[0, 0.6], [0.7, 0.25], [1, 0]]);
    const gc = [0xff9a5a, 0x7ad0ff, 0xb6ff8a, 0xffd36a, 0x9a8cff];
    this.ghosts = [[-0.35, 0.10, dot], [0.25, 0.06, ring], [0.55, 0.16, dot], [0.85, 0.22, ring], [1.25, 0.09, dot]].map(([t, s, m], k) => ({ t, s, o: q(mat(m, new THREE.Color(gc[k]))) }));
  }
  // dirt: hur smutsig vindrutan är (0–1) och om man sitter bakom den (cockpit)
  update(cam, sunDir, dt, dirt = 0, cockpit = false) {
    const THREE = T(), V = this.v, p = cam.position;
    // skymd av skog eller terräng? strålen mot solen stegas fram över trädgridden (räknas om var tredje bild, mjukas ut)
    if (this.n++ % 3 === 0) { const g = V.treeGrid, hx = sunDir.x, hz = sunDir.z, hl = Math.hypot(hx, hz) || 1, tanE = sunDir.y / hl; let tau = 0;
      for (let d = 4; d < 220 && tau < 4; d += 3) { const x = p.x + hx / hl * d, z = p.z + hz / hl * d, ry = p.y + d * tanE;
        if (V.meshH && V.meshH(x, z) > ry) { tau = 9; break; }
        if (g) { const k = Math.floor((x - g.x0) / g.c) + Math.floor((z - g.z0) / g.c) * g.nx, h = k >= 0 && k < g.top.length ? g.top[k] : 0; if (h > ry) tau += 0.55 + 0.35 * (g.den[k] || 0); } }
      this.target = Math.exp(-tau); }
    this.vis += ((this.target ?? 1) - this.vis) * Math.min(1, dt * 7);
    const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd); const cosA = fwd.dot(sunDir);
    const sp = new THREE.Vector3().copy(p).addScaledVector(sunDir, 900).project(cam), on = sp.z < 1 && cosA > 0;
    const face = ss(0.62, 0.995, cosA), k = this.k = this.vis * face, asp = (V.pxW || 1) / (V.pxH || 1);
    const scatter = 1 + (cockpit ? dirt * 2.2 : 0);
    this.veil.material.opacity = clamp(0.2 * k * k * scatter, 0, 0.5);
    const vis = on ? this.vis : 0;
    for (const [o, s, a] of [[this.halo, 1.1, 0.55], [this.core, 0.09, 1.0], [this.rays, 0.9 * (cockpit ? 1 + dirt : 0.6), 0.32 * scatter]]) {
      o.position.set(sp.x, sp.y, 0); o.scale.set(s / asp, s, 1); o.material.opacity = clamp(a * vis * face, 0, 1); }
    this.rays.rotation.z = cosA * 2.0;
    for (const G of this.ghosts) { G.o.position.set(sp.x * (1 - 2 * G.t), sp.y * (1 - 2 * G.t), 0); // längs linjen sol → bildens mitt → spegelpunkten
      G.o.scale.set(G.s / asp, G.s, 1); G.o.material.opacity = cockpit ? 0 : clamp(0.22 * vis * face * face, 0, 0.3); }
    return k;
  }
  render(R) { if (this.k < 0.002 && this.vis * 1 < 0.002) return; R.clearDepth(); R.render(this.S, this.C); }
}

// ---------- vindrutan: regndroppar, vattenhinna, lera och damm som torkarna tar bort ----------
// Kanvasen är vindrutans textur (512×256, nederkanten = rutans fot). Två torkare med axlar nertill som sveper uppåt.
export const WIPER_NAMES = ['AV', 'INTERVALL', 'NORMAL', 'SNABB'];
export class Windshield {
  constructor(base) {
    const mk = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; return c; };
    this.cv = mk(); this.g = this.cv.getContext('2d'); this.base = base; // statisk tunn smuts/stenskott (ritad i view3)
    this.mud = mk(); this.mg = this.mud.getContext('2d'); this.film = mk(); this.fg = this.film.getContext('2d'); this.dustC = mk(); this.dg = this.dustC.getContext('2d');
    this.dustAmt = 0; this.filmAmt = 0; this.dustPend = 0; this.washT = 0;
    // dammönster: fläckigt (tätare nertill och i kanterna), aldrig en jämn slöja
    { const c = this.pat = mk(), g = c.getContext('2d'), r = Math.random;
      for (let k = 0; k < 2600; k++) { const x = r() * 512, y = r() * 256, ed = 0.35 + 0.65 * Math.min(1, Math.abs(x - 256) / 256 + (y / 256) * 0.5);
        g.fillStyle = `rgba(${120 + r() * 30 | 0},${104 + r() * 24 | 0},${78 + r() * 18 | 0},${(0.15 + 0.5 * r()) * ed})`; g.beginPath(); g.arc(x, y, 0.6 + r() * 2.6, 0, 6.3); g.fill(); } }
    this.drops = []; this.mode = 0; this.ang = 0; this.dir = 0; this.pause = 0; this.dirt = 0; this.wet = 0; this.t = 0; this.dirty = true; this.rnd = Math.random;
    this.piv = [[150, 262], [360, 262]]; this.a0 = Math.PI * 1.03; this.a1 = Math.PI * 1.87; this.r0 = 34; this.r1 = 214;
  }
  // slås torkarna på med smutsig ruta sprutas spolarvätska först (lera och damm går då bort i stället för att smetas ut)
  setMode(m) { const was = this.mode; this.mode = ((m % 4) + 4) % 4; if (this.mode && !this.dir) this.dir = 1; if (!was && this.mode && this.dirt > 0.04) { this.washT = 1.8; this.spray(); } }
  spray() { const r = this.rnd; for (let i = 0; i < 70; i++) this.drops.push({ x: 120 + r() * 280, y: 120 + r() * 130, s: 2 + r() * 3.5, sn: false }); this.dirty = true; }
  splat(n, k, col) { const g = this.mg, r = this.rnd;
    for (let i = 0; i < n; i++) { const x = r() * 512, y = 30 + r() * 226, s = (1.2 + r() * 4.5) * k, a = 0.18 + r() * 0.4;
      g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${a})`; g.beginPath(); g.ellipse(x, y, s * (1 + r()), s, r() * 3, 0, 6.3); g.fill();
      for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(x + (r() - 0.5) * s * 5, y + (r() - 0.5) * s * 4, s * 0.3 * r(), 0, 6.3); g.fill(); } } this.dirty = true; }
  // ett torkarsvep från vinkel a till b: drops och hinna bort, leran smetas och tunnas ut (mer med vatten på rutan)
  sweep(a, b) { if (Math.abs(b - a) < 1e-4) return; const lo = Math.min(a, b) - 0.02, hi = Math.max(a, b) + 0.02, r0 = this.r0, r1 = this.r1;
    const wet = Math.max(this.wet, this.washT > 0 ? 1 : 0), f = (hi - lo) / (this.a1 - this.a0) * 0.6;
    this.dustAmt *= 1 - 0.85 * f; this.filmAmt *= 1 - f;
    for (const [px, py] of this.piv) for (const [g, al] of [[this.fg, 1], [this.dg, 0.85], [this.mg, 0.12 + 0.75 * wet]]) { g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${al})`;
      g.beginPath(); g.arc(px, py, r1, lo, hi); g.arc(px, py, r0, hi, lo, true); g.closePath(); g.fill(); g.restore(); }
    this.drops = this.drops.filter(d => !this.piv.some(([px, py]) => { const dx = d.x - px, dy = d.y - py, r = Math.hypot(dx, dy); let an = Math.atan2(dy, dx); if (an < 0) an += Math.PI * 2; return r > r0 && r < r1 && an >= lo && an <= hi; }));
    this.dirty = true; }
  // e: { dt, v (m/s), wet (0–1 nederbörd/fukt på vägen), rain (0–1 regn som faller), ahead (0–1 bil tätt framför), dust (0–1 torrt grus), snow }
  update(e) { const dt = Math.min(0.05, e.dt || 0); this.t += dt; this.wet = Math.max(e.rain, this.wet * Math.exp(-dt / 25)); const kmh = e.v * 3.6, r = this.rnd;
    // regn på rutan: fler droppar i fart, i hög fart pressar fartvinden dropparna uppåt
    if (e.rain > 0) { const rate = e.rain * (18 + kmh * 0.5); let n = rate * dt; while (n > 0) { if (n >= 1 || r() < n) { this.drops.push({ x: r() * 512, y: r() * 256, s: 1.8 + r() * 3.6 * (e.snow ? 1.4 : 1), sn: !!e.snow }); if (this.drops.length > 420) this.drops.shift(); } n -= 1; }
      if (this.filmAmt < 0.16) { const a = Math.min(0.03, e.rain * dt * 0.05); this.fg.fillStyle = `rgba(150,165,180,${a})`; this.fg.fillRect(0, 0, 512, 256); this.filmAmt += a * (1 - this.filmAmt); this.dirty = true; } }
    if (kmh > 35 && this.drops.length) { const vy = (kmh - 35) * 1.6 * dt; for (const d of this.drops) { d.y -= vy * (0.4 + d.s * 0.25); d.x += (d.x - 256) * 0.002 * vy; } this.drops = this.drops.filter(d => d.y > -4); this.dirty = true; }
    // lera från vägen (vått) och damm (torrt): mest när man ligger tätt bakom någon
    if (kmh > 15) { const mud = e.wet * (0.3 + kmh / 60) * (0.25 + 2.6 * e.ahead) * dt, dust = e.dust * (0.15 + 2.2 * e.ahead) * (kmh / 80) * dt;
      if (r() < mud * 3) this.splat(1 + (r() * 3 | 0), 0.9 + e.ahead, e.snow ? [215, 222, 230] : [92, 70, 44]);
      // damm: fastnar sakta och bara upp till en gräns (mer bakom en annan bil); läggs på i små portioner
      if (this.dustAmt < 0.12 + 0.12 * e.ahead) { this.dustPend += e.dust * (0.03 + 0.5 * e.ahead) * (kmh / 80) * dt;
        if (this.dustPend > 0.006) { const a = Math.min(0.03, this.dustPend); this.dustPend = 0; this.dg.globalAlpha = a * 2; this.dg.drawImage(this.pat, 0, 0); this.dg.globalAlpha = 1; this.dustAmt += a * (1 - this.dustAmt); this.dirty = true; } } }
    if (this.washT > 0) this.washT -= dt;
    // torkarna: fram och tillbaka mellan viloläget och toppen; intervall väntar mellan svepen
    const per = [0, 1.3, 1.25, 0.8][this.mode], sp = (this.a1 - this.a0) / (per * 0.5 || 1);
    if (this.dir) { if (this.pause > 0) this.pause -= dt; else { const a = this.ang, nb = clamp(a + this.dir * sp * dt / (this.a1 - this.a0), 0, 1);
        this.sweep(this.a0 + a * (this.a1 - this.a0), this.a0 + nb * (this.a1 - this.a0)); this.ang = nb;
        if (nb >= 1) this.dir = -1; else if (nb <= 0) { if (!this.mode) this.dir = 0; else { this.dir = 1; if (this.mode === 1) this.pause = 3.5; } } } }
    // smutsmått (för bländningen): uppskattas glest
    if ((this.n = (this.n || 0) + 1) % 20 === 0) { const s = this._s || (this._s = Object.assign(document.createElement('canvas'), { width: 32, height: 16 })), sg = s.getContext('2d'); sg.clearRect(0, 0, 32, 16); sg.drawImage(this.mud, 0, 0, 32, 16); sg.drawImage(this.dustC, 0, 0, 32, 16); sg.drawImage(this.film, 0, 0, 32, 16);
      const D = sg.getImageData(0, 0, 32, 16).data; let a = 0; for (let i = 3; i < D.length; i += 4) a += D[i]; this.dirt = clamp(a / (512 * 255) * 2.2 + this.drops.length / 900, 0, 1); }
    if (this.dirty && (this.n % 2 === 0)) this.draw();
  }
  draw() { const g = this.g; g.clearRect(0, 0, 512, 256); if (this.base) g.drawImage(this.base, 0, 0); g.drawImage(this.dustC, 0, 0); g.drawImage(this.mud, 0, 0); g.drawImage(this.film, 0, 0);
    for (const d of this.drops) { const s = d.s; if (d.sn) { g.fillStyle = 'rgba(240,246,252,0.75)'; g.beginPath(); g.arc(d.x, d.y, s * 0.8, 0, 6.3); g.fill(); continue; }
      g.fillStyle = 'rgba(40,52,64,0.36)'; g.beginPath(); g.ellipse(d.x, d.y + s * 0.15, s, s * 1.15, 0, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(232,240,248,0.55)'; g.beginPath(); g.arc(d.x - s * 0.3, d.y - s * 0.35, s * 0.38, 0, 6.3); g.fill(); }
    // torkarbladen (svarta, med armen); parkerade torkare ritas inte (de ligger under huvens kant)
    const an = this.a0 + this.ang * (this.a1 - this.a0); g.strokeStyle = 'rgba(14,14,16,0.95)'; g.lineCap = 'round';
    if (this.mode || this.dir || this.ang > 0) for (const [px, py] of this.piv) { const cx = Math.cos(an), cy = Math.sin(an); g.lineWidth = 4.5; g.beginPath(); g.moveTo(px + cx * this.r0, py + cy * this.r0); g.lineTo(px + cx * this.r1, py + cy * this.r1); g.stroke();
      g.lineWidth = 2.5; g.beginPath(); g.moveTo(px, py); g.lineTo(px + cx * (this.r0 + 60), py + cy * (this.r0 + 60)); g.stroke(); }
    this.dirty = false; if (this.tex) this.tex.needsUpdate = true; }
}
