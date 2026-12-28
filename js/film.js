// Filmisk bild: färggradering i tonmappningen (varmare högdagrar, svalare skuggor – kostar inget extra ritpass), och ett lätt
// efterpass med svag glöd från det allra ljusaste (solglans, lampor, bromsljus), mjuk omgivning och kantutjämning. Vinjetten läggs sist.
const T = () => window.THREE;

// ---------- gradering: ACES Filmic + färgton (byts in i three.js shaderdel innan materialen kompileras) ----------
let _tm = null;
export function gradeTonemap(on = true) {
  const C = T().ShaderChunk, k = 'tonemapping_pars_fragment'; if (!C?.[k]) return; _tm ||= C[k]; C[k] = _tm; if (!on) return;
  const i = _tm.indexOf('vec3 ACESFilmicToneMapping'), j = _tm.indexOf('return saturate( color );', i); if (i < 0 || j < 0) return;
  C[k] = _tm.slice(0, j) + `color = saturate( color ); float gL = dot( color, vec3( 0.30, 0.59, 0.11 ) ), gH = smoothstep( 0.12, 0.82, gL );
	color *= mix( vec3( 0.965, 0.990, 1.045 ), vec3( 1.035, 1.0, 0.945 ), gH ); color = mix( vec3( gL ), color, 0.96 );
	return saturate( color );` + _tm.slice(j + 'return saturate( color );'.length);
}

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
export class Film {
  // o: { blur: 0–2 (suddig omgivning), bloom: 0/1, samples: MSAA i bildmålet, road: () => { tex, box } }
  constructor(o) {
    const THREE = T(); this.o = o; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.S = new THREE.Scene(); this.S.add(this.quad); this.sz = new THREE.Vector2();
    // vinjett: mörkar hörnen några procent, över hela bilden (även kupén)
    this.vig = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, vertexShader: VS,
      fragmentShader: 'varying vec2 vUv; void main(){ vec2 p = ( vUv - 0.5 ) * vec2( 1.72, 1.55 ); float v = smoothstep( 0.52, 1.28, length( p ) ); gl_FragColor = vec4( 0.015, 0.02, 0.035, v * 0.34 ); }' })); this.vig.frustumCulled = false; this.vS = new THREE.Scene(); this.vS.add(this.vig);
  }
  get on() { return !this.off && (this.o.blur > 0 || this.o.bloom > 0); }
  target(w, h, depth, samples = 0) { const THREE = T(), rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: !!depth, samples }); if (depth) { rt.depthTexture = new THREE.DepthTexture(w, h); rt.depthTexture.type = THREE.UnsignedIntType; } return rt; }
  mat(uniforms, fragmentShader) { return new (T().ShaderMaterial)({ depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv;' + fragmentShader }); }
  init(R, w, h) {
    const THREE = T(), V2 = THREE.Vector2, O = this.o, rt = this.rt = this.target(w, h, true, O.samples || 0);
    rt.texture.colorSpace = R.outputColorSpace; rt.isXRRenderTarget = true; // three.js tonmappar annars bara det som ritas direkt till skärmen; bilden här ska vara färdig
    if (O.bloom) { const q = k => [Math.max(2, w / k | 0), Math.max(2, h / k | 0)]; this.b = [4, 4, 14, 14].map(k => this.target(...q(k)));
      // bara högdagrar över gränsen, och starkt rött (bromsljus); solig lack och himmel ligger under
      this.mB = this.mat({ tC: { value: null }, px: { value: new V2() } }, `uniform sampler2D tC; uniform vec2 px; vec3 hi( vec2 u ){ vec3 c = texture2D( tC, u ).rgb; float L = dot( c, vec3( 0.30, 0.59, 0.11 ) ); float k = smoothstep( 0.86, 1.0, L ) + 0.9 * smoothstep( 0.55, 0.80, c.r - max( c.g, c.b ) ) * smoothstep( 0.80, 1.0, c.r ); return c * min( k, 1.0 ); }
        void main(){ gl_FragColor = vec4( ( hi( vUv + px * vec2( 1.0, 1.0 ) ) + hi( vUv + px * vec2( -1.0, 1.0 ) ) + hi( vUv + px * vec2( 1.0, -1.0 ) ) + hi( vUv - px ) ) * 0.25, 1.0 ); }`);
      this.mG = this.mat({ tC: { value: null }, d: { value: new V2() } }, `uniform sampler2D tC; uniform vec2 d; void main(){ vec3 c = texture2D( tC, vUv ).rgb * 0.227; c += ( texture2D( tC, vUv + d * 1.385 ).rgb + texture2D( tC, vUv - d * 1.385 ).rgb ) * 0.316; c += ( texture2D( tC, vUv + d * 3.231 ).rgb + texture2D( tC, vUv - d * 3.231 ).rgb ) * 0.0703; gl_FragColor = vec4( c, 1.0 ); }`); }
    const rd = O.blur ? O.road() : null, U = { tC: { value: rt.texture }, px: { value: new V2(1 / w, 1 / h) } };
    if (O.bloom) Object.assign(U, { tB: { value: this.b[0].texture }, tW: { value: this.b[2].texture }, bk: { value: 0.3 } });
    if (O.blur) Object.assign(U, { tD: { value: rt.depthTexture }, tR: { value: rd.tex }, box: { value: rd.box }, pInv: { value: new THREE.Matrix4() }, vInv: { value: new THREE.Matrix4() }, maxR: { value: 3.5 }, near: { value: 16 }, far: { value: 70 } });
    this.mF = this.mat(U, `uniform sampler2D tC; uniform vec2 px;${O.bloom ? 'uniform sampler2D tB, tW; uniform float bk;' : ''}
      ${O.samples ? 'vec3 sharp( vec2 uv ){ return texture2D( tC, uv ).rgb; }' : `vec3 sharp( vec2 uv ){ vec3 c = texture2D( tC, uv ).rgb; vec3 L = vec3( 0.299, 0.587, 0.114 );
        float lM = dot( c, L ), lN = dot( texture2D( tC, uv + vec2( 0.0, px.y ) ).rgb, L ), lS = dot( texture2D( tC, uv - vec2( 0.0, px.y ) ).rgb, L ), lE = dot( texture2D( tC, uv + vec2( px.x, 0.0 ) ).rgb, L ), lW = dot( texture2D( tC, uv - vec2( px.x, 0.0 ) ).rgb, L );
        float mn = min( lM, min( min( lN, lS ), min( lE, lW ) ) ), mx = max( lM, max( max( lN, lS ), max( lE, lW ) ) ); if ( mx - mn < max( 0.06, mx * 0.12 ) ) return c;
        vec2 dir = normalize( vec2( lS - lN, lE - lW ) + 1e-6 ) * px * 0.9; return 0.5 * c + 0.25 * texture2D( tC, uv + dir ).rgb + 0.25 * texture2D( tC, uv - dir ).rgb; }`}
      ${O.blur ? `uniform sampler2D tD, tR; uniform vec4 box; uniform mat4 pInv, vInv; uniform float maxR, near, far;
      float amt( vec2 uv ){ float d = texture2D( tD, uv ).x; if ( d >= 0.99999 ) return 1.0; vec4 v = pInv * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); v.xyz /= v.w; vec3 wp = ( vInv * vec4( v.xyz, 1.0 ) ).xyz;
        vec2 q = ( wp.xz - box.xy ) * box.zw; float road = ( q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ) ? 1.0 : smoothstep( 0.08, 0.75, texture2D( tR, q ).r ); return road * smoothstep( near, far, length( v.xyz ) ); }` : ''}
      void main(){ vec3 c; ${O.blur ? `float b = amt( vUv ) * maxR; if ( b < 0.6 ) c = sharp( vUv ); else { vec3 acc = texture2D( tC, vUv ).rgb; float ws = 1.0, dC = texture2D( tD, vUv ).x;
          for ( int i = 1; i < 16; i ++ ) { float fi = float( i ), r = sqrt( fi / 15.0 ) * b, a = fi * 2.39996; vec2 u2 = vUv + vec2( cos( a ), sin( a ) ) * r * px; float wq = texture2D( tD, u2 ).x < dC - 0.0005 ? 0.25 : 1.0; acc += texture2D( tC, u2 ).rgb * wq; ws += wq; } c = acc / ws; }` : 'c = sharp( vUv );'}
        ${O.bloom ? 'vec3 g = ( texture2D( tB, vUv ).rgb * 0.6 + texture2D( tW, vUv ).rgb * 0.9 ) * bk; c = 1.0 - ( 1.0 - c ) * ( 1.0 - min( g, vec3( 0.6 ) ) );' : ''}
        gl_FragColor = vec4( c, 1.0 ); }`);
  }
  pass(R, mat, to) { this.quad.material = mat; R.setRenderTarget(to); R.render(this.S, this.cam); }
  render(R, scene, cam) {
    R.getDrawingBufferSize(this.sz); const w = Math.max(1, this.sz.x | 0), h = Math.max(1, this.sz.y | 0);
    if (!this.rt) this.init(R, w, h); else if (this.rt.width !== w || this.rt.height !== h) { this.rt.setSize(w, h); this.mF.uniforms.px.value.set(1 / w, 1 / h); this.b?.forEach((t, i) => t.setSize(Math.max(2, w / (i < 2 ? 4 : 14) | 0), Math.max(2, h / (i < 2 ? 4 : 14) | 0))); }
    const U = this.mF.uniforms; if (this.o.blur) { U.maxR.value = (this.o.blur >= 2 ? 6.5 : 3.0) * Math.max(0.6, h / 900); U.pInv.value.copy(cam.projectionMatrixInverse); U.vInv.value.copy(cam.matrixWorld); }
    R.setRenderTarget(this.rt); R.clear(); R.render(scene, cam);
    if (this.b) { const [a, a2, c, c2] = this.b, G = this.mG.uniforms, blur = (src, tmp, dst, k) => { G.tC.value = src.texture; G.d.value.set(k / tmp.width, 0); this.pass(R, this.mG, tmp); G.tC.value = tmp.texture; G.d.value.set(0, k / dst.height); this.pass(R, this.mG, dst); };
      this.mB.uniforms.tC.value = this.rt.texture; this.mB.uniforms.px.value.set(1 / w, 1 / h); this.pass(R, this.mB, a); blur(a, a2, a, 1); blur(a, c2, c, 1.6); }
    this.pass(R, this.mF, null);
  }
  vignette(R) { R.render(this.vS, this.cam); }
  dispose() { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.b?.forEach(t => t.dispose()); for (const m of [this.mB, this.mG, this.mF, this.vig.material]) m?.dispose(); }
}
