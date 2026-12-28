// Ljus och skuggor: hjälpfunktioner för 3D-vyn (js/view3.js) och showroomet.
const T = () => window.THREE;
const num = v => { const s = (+v).toFixed(5); return s.includes('.') ? s : s + '.0'; };
const canvasTexture = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = f((x + 0.5) / w, (y + 0.5) / h); im.data[(y * w + x) * 4 + 3] = Math.max(0, Math.min(255, Math.round(a * 255))); }
  g.putImageData(im, 0, 0); return new (T().CanvasTexture)(c); };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- ändringar i three.js egna shaderdelar ----------
let _orig = null;
// Solens skuggkarta täcker bara området runt bilen: skuggorna tonas ut mot kanten i stället för att klippas av tvärt.
// Diset får solens färg i riktning mot solen (motljus). sun = null: vanligt dis. Anropas innan materialen kompileras.
export function patchShaders(sun = null) {
  const C = T().ShaderChunk; if (!C?.fog_fragment) return;
  _orig ||= { sh: C.shadowmap_pars_fragment, fv: C.fog_vertex, fpv: C.fog_pars_vertex, ff: C.fog_fragment, fpf: C.fog_pars_fragment };
  C.shadowmap_pars_fragment = fadeShadows(_orig.sh);
  if (!sun) { C.fog_vertex = _orig.fv; C.fog_pars_vertex = _orig.fpv; C.fog_fragment = _orig.ff; C.fog_pars_fragment = _orig.fpf; return; }
  const v3 = a => `vec3( ${a.map(num).join(', ')} )`;
  C.fog_pars_vertex = _orig.fpv.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogDir;');
  C.fog_pars_fragment = _orig.fpf.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogDir;');
  C.fog_vertex = _orig.fv.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvFogDir = mvPosition.xyz * mat3( viewMatrix );');
  C.fog_fragment = _orig.ff.replace('mix( gl_FragColor.rgb, fogColor, fogFactor )', `mix( gl_FragColor.rgb, mix( fogColor, ${v3(sun.col)}, ${num(sun.k)} * pow( max( dot( normalize( vFogDir ), ${v3(sun.dir)} ), 0.0 ), 6.0 ) ), fogFactor )`);
}
// getShadow finns i tre varianter (en per skuggtyp); alla får samma uttoning. Punktljusens skuggor lämnas.
function fadeShadows(src) {
  const end = 'return mix( 1.0, shadow, shadowIntensity );', i = src.indexOf('getPointShadow'), a = i < 0 ? src : src.slice(0, i), b = i < 0 ? '' : src.slice(i);
  return a.split(end).join('vec2 rkE = abs( shadowCoord.xy - 0.5 ) * 2.0; return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.82, 0.98, max( rkE.x, rkE.y ) ) ) );') + b;
}

// Blad och gräs är dubbelsidiga skivor: three.js vänder normalen på baksidan, så att hälften av stråna lyses underifrån och
// blir svarta. Här behålls normalen, och trädkronor kan få mörkare insida och undersida (kostar inget extra per bildpunkt).
export function leafLight(mat, crown = null) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    if (crown) { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCrown;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n  vCrown = mix( ${num(crown.dark)}, 1.08, smoothstep( 0.0, 1.0, 0.62 * clamp( length( position.xz ) / ${num(crown.r)}, 0.0, 1.0 ) + 0.5 * clamp( position.y / ${num(crown.h)}, 0.0, 1.0 ) ) );`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCrown;').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vCrown;'); } };
  const wk = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : ''; mat.customProgramCacheKey = () => wk + 'rk-leaf' + (crown ? [crown.dark, crown.r, crown.h].map(num).join('_') : ''); mat.needsUpdate = true; return mat;
}

// ---------- bilens markskugga ----------
let _carTex = null, _spotTex = null;
// mjuk rundad rektangel med mörkare fläckar vid hjulen (x = längs bilen)
export function carContactTexture() {
  return _carTex ||= canvasTexture(128, 64, (u, v) => { const x = Math.abs(u - 0.5) * 2, y = Math.abs(v - 0.5) * 2;
    const dx = Math.max(0, x - 0.56), dy = Math.max(0, y - 0.42), d = Math.hypot(dx / 0.42, dy / 0.56), body = 0.74 * (1 - ss(0, 1, d));
    const w = 0.3 * (1 - ss(0, 1, Math.hypot((x - 0.55) / 0.2, (y - 0.6) / 0.3))); return Math.min(0.9, body + w) * (1 - ss(0.9, 1, Math.max(x, y))); });
}
export function spotTexture() { return _spotTex ||= canvasTexture(64, 64, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return (1 - ss(0.1, 1, d)) * 0.9; }); }

// Låg grafik har ingen skuggkarta: solskuggan på marken blir tre mjuka skivor som skjuts bort från solen.
export class SunBlob {
  constructor(L, W) { const THREE = T(), g = new THREE.BufferGeometry(), uv = [], idx = [];
    this.L = L; this.W = W; this.K = [0.3, 0.62, 0.95]; for (let i = 0; i < 3; i++) { uv.push(0, 0, 1, 0, 1, 1, 0, 1); const o = i * 4; idx.push(o, o + 2, o + 1, o, o + 3, o + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(36), 3); g.setAttribute('position', this.pos); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: carContactTexture(), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -24 }));
    this.mesh.position.y = 0.03; this.mesh.renderOrder = 2; this.mesh.frustumCulled = false; this.mesh.userData.keep = 1; this.mesh.userData.noShadow = 1; }
  // sx, sz = skuggans riktning och längd (m) på marken; hdg = bilens kurs
  update(sx, sz, hdg) { const c = Math.cos(hdg), s = Math.sin(hdg), lx = sx * c + sz * s, lz = -sx * s + sz * c, a = this.pos.array; let k = 0;
    for (const t of this.K) { const hx = this.L / 2 * (1.08 - t * 0.22), hz = this.W / 2 * (1.08 - t * 0.1);
      for (const [px, pz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { a[k++] = px * hx + lx * t; a[k++] = 0; a[k++] = pz * hz + lz * t; } }
    this.pos.needsUpdate = true; }
}

// Mjuk mörk fläck under varje träd (ett enda ritanrop), så att även träden utanför skuggkartan står på marken.
export function treeSpots(list, heightAt, sunDir, opacity) {
  const THREE = T(); if (!list.length) return null; const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: spotTexture(), transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -24 }), list.length);
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), hl = sunDir ? Math.hypot(sunDir.x, sunDir.z) || 1 : 1, ax = sunDir ? -sunDir.x / hl : 1, az = sunDir ? -sunDir.z / hl : 0;
  list.forEach((t, i) => { const r = 2.1 + t[3] * 1.9, len = sunDir ? 1.55 : 1, x = t[0] + (sunDir ? ax * r * 0.45 : 0), z = t[2] + (sunDir ? az * r * 0.45 : 0), e = 1.5;
    X.set(ax * e * 2, heightAt(x + ax * e, z + az * e) - heightAt(x - ax * e, z - az * e), az * e * 2).normalize(); Z.set(-az * e * 2, heightAt(x - az * e, z + ax * e) - heightAt(x + az * e, z - ax * e), ax * e * 2).normalize();
    Y.crossVectors(Z, X).normalize(); X.multiplyScalar(r * 2 * len); Z.multiplyScalar(r * 2); M.makeBasis(X, Y, Z).setPosition(x, heightAt(x, z) + 0.06, z); m.setMatrixAt(i, M); });
  m.renderOrder = 1; m.frustumCulled = false; return m;
}

// ---------- showroomet: studio med ljusramper som speglas i lacken ----------
export function studioEnvironment(R) {
  const THREE = T();
  try {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 128); bg.addColorStop(0, '#39424d'); bg.addColorStop(0.5, '#1b2128'); bg.addColorStop(0.56, '#14171b'); bg.addColorStop(1, '#0c0d0f'); g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
    const lamp = (x, y, w, h, col) => { for (let k = 5; k >= 0; k--) { g.globalAlpha = k ? 0.12 : 1; g.fillStyle = col; g.fillRect(x - k * 1.6, y - k * 1.6, w + k * 3.2, h + k * 3.2); } g.globalAlpha = 1; };
    lamp(16, 18, 60, 9, '#ffffff'); lamp(100, 14, 56, 8, '#f3f8ff'); lamp(184, 18, 52, 9, '#ffffff'); // takramper
    lamp(40, 44, 10, 20, '#fff0d8'); lamp(168, 46, 9, 18, '#bfe2ff'); // sidolampor
    const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(R), rt = pm.fromEquirectangular(t); pm.dispose(); t.dispose(); return rt.texture;
  } catch (e) { return null; }
}
