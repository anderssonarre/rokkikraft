// Mark- och vägmaterial: brus i världskoordinater ger fläckar, torra och mörka partier, slitna hjulspår och smutsig vägkant,
// och färgerna dras ner till naturlig mättnad. Allt räknas i materialens egna shaders – inga extra ritanrop.
const T = () => window.THREE;
const f1 = v => { const s = (+v).toFixed(4); return s.includes('.') ? s : s + '.0'; };

// ---------- brustextur (sömlös, 256 × 256): R = stora fläckar, G = mellanstora, B = små, A = korn ----------
let _nz = null;
export function noiseMap() {
  if (_nz) return _nz; const THREE = T(), N = 256, px = new Uint8Array(N * N * 4); let s = 90210; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const layer = (per, oct) => { const F = new Float32Array(N * N); let amp = 1, sum = 0;
    for (let o = 0; o < oct; o++, amp *= 0.55) { const p = per << o, g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = rnd(); sum += amp;
      for (let y = 0; y < N; y++) { const fy = y / N * p, y0 = fy | 0, y1 = (y0 + 1) % p; let v = fy - y0; v = v * v * (3 - 2 * v);
        for (let x = 0; x < N; x++) { const fx = x / N * p, x0 = fx | 0, x1 = (x0 + 1) % p; let u = fx - x0; u = u * u * (3 - 2 * u);
          F[y * N + x] += amp * ((g[y0 * p + x0] * (1 - u) + g[y0 * p + x1] * u) * (1 - v) + (g[y1 * p + x0] * (1 - u) + g[y1 * p + x1] * u) * v); } } }
    let a = 9, b = -9; for (const v of F) { a = Math.min(a, v); b = Math.max(b, v); } return F.map(v => (v - a) / (b - a)); };
  [[4, 4], [8, 4], [16, 3], [64, 2]].forEach(([p, o], c) => { const F = layer(p, o); for (let i = 0; i < F.length; i++) px[i * 4 + c] = Math.round(F[i] * 255); });
  const t = _nz = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.userData.keep = 1; t.needsUpdate = true; return t;
}

// lägger en ändring ovanpå materialets tidigare shaderändringar (vind, bladljus, markfoto)
const PREV = new WeakMap(); let prevN = 0;
export function chain(mat, key, fn) {
  const prev = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null, pk = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  if (prev && !PREV.has(prev)) PREV.set(prev, ++prevN); const pt = prev && !pk ? 'p' + PREV.get(prev) : '';
  mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r); fn(sh); }; mat.customProgramCacheKey = () => (pk ? pk.call(mat) : pt) + '|' + key; mat.needsUpdate = true; return mat;
}

// naturligare färg: mättnad (1 = oförändrad), ljushet och en svag färgton. hue = variation per instans mellan torr och frisk
export function tone(mat, sat, mul = [1, 1, 1], hue = 0) {
  if (!mat || mat.userData.toned) return mat; mat.userData.toned = 1;
  return chain(mat, 'ton' + [sat, ...mul, hue].map(f1).join('_'), sh => {
    if (hue) { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHue;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  vHue = fract( sin( dot( instanceMatrix[3].xz, vec2( 12.9898, 78.233 ) ) ) * 4375.85 );\n#else\n  vHue = 0.5;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHue;'); }
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { float tL = dot( diffuseColor.rgb, vec3( 0.30, 0.59, 0.11 ) ); diffuseColor.rgb = mix( vec3( tL ), diffuseColor.rgb, ${f1(sat)} ) * vec3( ${mul.map(f1).join(', ')} );${hue ? `
    diffuseColor.rgb *= mix( vec3( 0.86, 0.95, 0.96 ), vec3( ${f1(1 + 0.22 * hue)}, 1.02, ${f1(1 - 0.2 * hue)} ), vHue ) * ( 0.88 + 0.24 * fract( vHue * 7.31 ) );` : ''} }`); });
}

const HEAD = '\nuniform sampler2D uNz;\nvarying vec2 vWP;\n';
const worldPos = sh => { sh.uniforms.uNz = { value: noiseMap() }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWP = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;'); };
const rough = (sh, code) => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  ' + code); };

// ---------- mark och vägbank ----------
// rd = avståndskartan till närmaste väg (View3.roadDist): jorden går över i gräs med en ojämn, bruten kant
export function groundLook(mat, { winter = false, wet = false, rd = null, bank = false } = {}) {
  const sat = winter ? 0.9 : 0.66;
  return chain(mat, 'mark' + [+winter, +wet, +!!rd, +bank].join(''), sh => { worldPos(sh); if (rd) { sh.uniforms.uRd = { value: rd.tex }; sh.uniforms.uRb = { value: rd.box }; }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + HEAD + 'float gDry = 0.0, gWet = 0.0;\n' + (rd ? 'uniform sampler2D uRd;\nuniform vec4 uRb;\n' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec4 nA = texture2D( uNz, vWP * 0.0043 ), nB = texture2D( uNz, vWP * 0.027 + 0.37 ), nC = texture2D( uNz, vWP * 0.19 );
    float gL = dot( diffuseColor.rgb, vec3( 0.30, 0.59, 0.11 ) ); vec3 c = mix( vec3( gL ), diffuseColor.rgb, ${f1(sat)} );
    gDry = smoothstep( 0.42, 0.74, nA.r * 0.6 + nB.r * 0.42 ); gWet = smoothstep( 0.50, 0.80, nA.g * 0.55 + nB.g * 0.45 );
    ${winter ? `c *= mix( vec3( 1.0 ), vec3( 0.90, 0.94, 1.0 ), gWet * 0.7 ) * ( 0.95 + 0.09 * nC.b );
    c = mix( c, vec3( 0.60, 0.62, 0.62 ) * ( 0.8 + 0.4 * nC.b ), smoothstep( 0.70, 0.86, nB.b * 0.6 + nC.g * 0.4 ) * 0.35 );`
        : `c = mix( c, vec3( gL ) * vec3( 1.42, 1.20, 0.74 ), gDry * 0.42 ); c *= mix( vec3( 1.0 ), vec3( 0.66, 0.74, 0.66 ), gWet * 0.62 ); c *= vec3( 1.10, 1.05, 0.98 ) * ( 0.80 + 0.42 * nC.b );
    c = mix( c, vec3( 0.40, 0.33, 0.24 ) * ( 0.7 + 0.6 * nC.g ), smoothstep( 0.66, 0.84, nB.b * 0.55 + nC.r * 0.45 ) * 0.55 );`}
    ${rd ? `vec2 rq = ( vWP - uRb.xy ) * uRb.zw; float rD = texture2D( uRd, rq ).r * 24.0 - 1.5; float eN = ( nB.g - 0.5 ) * 3.2 + ( nC.r - 0.5 ) * 1.9;
    float dirt = 1.0 - smoothstep( 0.4, ${bank ? '3.4' : '3.8'}, rD + eN );
    c = mix( c, ${winter ? 'vec3( 0.80, 0.82, 0.86 )' : wet ? 'vec3( 0.33, 0.26, 0.19 )' : 'vec3( 0.47, 0.39, 0.29 )'} * ( 0.74 + 0.5 * nC.g ), dirt * ${winter ? '0.5' : '0.82'} );` : ''}
    diffuseColor.rgb = c; }`);
    rough(sh, `roughnessFactor = clamp( roughnessFactor ${winter ? '' : '+ 0.06 * gDry'} - ${wet ? '0.22' : '0.05'} * gWet, 0.08, 1.0 );`); });
}

// ---------- vägbanan ----------
// Geometrin har attributet vag = (avstånd från vägens mitt, halva bredden) i meter
export function roadLook(mat, { kind = 'grus', wet = false } = {}) {
  const is = kind === 'is', asf = kind === 'asfalt';
  return chain(mat, 'vag' + kind + +wet, sh => { worldPos(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 vag;\nvarying vec2 vRo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRo = vag;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + HEAD + 'varying vec2 vRo;\nfloat rGroove = 0.0, rLoose = 0.0, rDamp = 0.0;\n')
      // texturen läses i två skalor som blandas fläckvis: lagningar, sprickor och stenar upprepas inte längre i ett rutnät
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  float rMx = smoothstep( 0.38, 0.62, texture2D( uNz, vWP * 0.043 + 0.21 ).g );
  vec4 sampledDiffuseColor = mix( texture2D( map, vMapUv ), texture2D( map, vMapUv * vec2( 0.47, 0.41 ) + vec2( 0.31, 0.77 ) ), rMx );
  diffuseColor *= sampledDiffuseColor;
#endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec4 nA = texture2D( uNz, vWP * 0.0061 ), nB = texture2D( uNz, vWP * 0.036 + 0.13 ), nC = texture2D( uNz, vWP * 0.23 );
    float x = vRo.x, hw = max( vRo.y, 1.0 ), q = abs( x ) / hw, sw = ( nA.r - 0.5 ) * 2.4;
    float g1 = exp( - pow( ( abs( x + sw ) - 0.76 ) / 0.27, 2.0 ) ), g2 = exp( - pow( ( abs( x + sw * 0.6 - hw * 0.40 ) - 0.76 ) / 0.30, 2.0 ) ), g3 = exp( - pow( ( abs( x + sw * 0.8 + hw * 0.38 ) - 0.76 ) / 0.30, 2.0 ) );
    rGroove = clamp( g1 + 0.65 * g2 + 0.55 * g3, 0.0, 1.0 ) * ( 0.55 + 0.45 * nB.r ) * ( 1.0 - smoothstep( 0.80, 0.98, q ) );
    rLoose = smoothstep( 0.60, 0.98, q + ( nB.g - 0.5 ) * 0.42 ) ; rDamp = smoothstep( 0.52, 0.78, nA.g * 0.6 + nB.b * 0.4 );
    vec3 c = diffuseColor.rgb; float gL = dot( c, vec3( 0.30, 0.59, 0.11 ) );
    ${is ? `c = mix( vec3( gL ), c, 0.85 ); c *= mix( vec3( 1.0 ), vec3( 0.80, 0.87, 0.94 ), rGroove * 0.75 ); c = mix( c, vec3( 0.93, 0.95, 0.98 ), rLoose * 0.7 ); c *= 0.94 + 0.10 * nC.b;
    c = mix( c, vec3( 0.62, 0.58, 0.52 ), smoothstep( 0.72, 0.9, nB.r * 0.6 + nC.g * 0.4 ) * 0.22 );`
        : asf ? `c = mix( vec3( gL ), c, 0.6 ) * vec3( 1.06, 1.0, 0.92 ); c *= 1.0 - 0.24 * rGroove; c *= mix( 1.0, 0.82, rDamp * 0.7 ); c *= 0.88 + 0.24 * nC.b;
    c = mix( c, vec3( 0.46, 0.39, 0.30 ) * ( 0.75 + 0.5 * nC.g ), clamp( rLoose * 0.72 + smoothstep( 0.62, 0.86, nB.r ) * 0.22, 0.0, 1.0 ) );`
          : `c = mix( vec3( gL ), c, 0.72 ); c *= mix( vec3( 1.0 ), vec3( 0.70, 0.66, 0.63 ), rGroove * 0.78 ); c *= mix( vec3( 1.0 ), vec3( 0.74, 0.72, 0.71 ), rDamp * 0.62 );
    c = mix( c, vec3( gL ) * vec3( 1.22, 1.13, 0.98 ), rLoose * 0.55 ); c *= 0.84 + 0.34 * nC.b; c = mix( c, vec3( 0.36, 0.30, 0.23 ) * ( 0.7 + 0.6 * nC.g ), smoothstep( 0.90, 1.03, q + ( nC.r - 0.5 ) * 0.20 ) * 0.55 );`}
    diffuseColor.rgb = c; }`);
    rough(sh, is ? 'roughnessFactor = clamp( roughnessFactor - 0.12 * rGroove + 0.34 * rLoose, 0.06, 1.0 );'
      : asf ? `roughnessFactor = clamp( roughnessFactor - 0.13 * rGroove + 0.22 * rLoose - ${wet ? '0.20' : '0.08'} * rDamp, 0.12, 1.0 );`
        : `roughnessFactor = clamp( roughnessFactor + ${wet ? '0.0' : '0.05'} - 0.08 * rGroove - ${wet ? '0.24' : '0.16'} * rDamp + 0.1 * rLoose, 0.14, 1.0 );`); });
}

// ---------- vägkant, linjer och kerbs: smutsiga och slitna ----------
export function edgeLook(mat, winter) {
  return chain(mat, 'kant' + +winter, sh => { worldPos(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <color_fragment>', `#include <color_fragment>
  { vec4 nB = texture2D( uNz, vWP * 0.05 ), nC = texture2D( uNz, vWP * 0.31 ); float eL = dot( diffuseColor.rgb, vec3( 0.30, 0.59, 0.11 ) ); vec3 c = mix( vec3( eL ), diffuseColor.rgb, 0.80 );
    float sm = smoothstep( 0.40, 0.72, nB.g * 0.55 + nC.g * 0.45 ); c = mix( c, ${winter ? 'vec3( 0.86, 0.89, 0.93 )' : 'vec3( 0.43, 0.36, 0.27 )'} * ( 0.7 + 0.6 * nC.b ), sm * 0.8 ); diffuseColor.rgb = c * ( 0.74 + 0.5 * nC.r ); }`); });
}
