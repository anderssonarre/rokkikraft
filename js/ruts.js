// Bestående däckspår (hjulspår) på banan.
// Ett rutnät som följer banan: rader längs banan (s, meter från mållinjen) och kolumner i sidled (lat, meter från mittlinjen).
// Varje hjul på varje bil fördjupar spåret lite för varje passage – mest på grus och i regn, lite på is, inte alls på asfalt.
// Djupet sparas per bana mellan loppen (localStorage) och slätas ut långsamt med tiden (halveras på 3 dygn).
// Djupa spår: bilen sjunker ner i dem, får lite bättre grepp och dras in mot spårets botten (styrs av spåret).
const KEY = 'rk_ruts1', HALF_H = 72;
export const RUT_MAX = 0.07;           // m – djupast möjliga spår
export const RUT_PASS = 2.6 / 255;     // fördjupning per hjulpassage på torrt grus (av maxdjupet)
const MEM = new Map();                 // bana → spår (lever kvar mellan loppen i samma session)

export function rutsFor(trk) {
  let r = MEM.get(trk.id); if (r && r.len === trk.len) return r;
  r = new Ruts(trk); r.load(); MEM.set(trk.id, r); return r;
}
// "Hyvla banorna": alla spår bort (inställningarna)
export function clearRuts() { MEM.clear(); try { localStorage.removeItem(KEY); } catch (e) { } }

export class Ruts {
  constructor(trk) {
    this.id = trk.id; this.len = trk.len; this.AL = Math.max(0.75, trk.len / 2000); this.nA = Math.ceil(trk.len / this.AL);
    let hm = 0; for (let i = 0; i < trk.n; i++) hm = Math.max(hm, trk.HW[i]);
    this.LAT = hm + 1.2; this.nL = Math.ceil(2 * this.LAT / 0.125 / 4) * 4; this.LC = 2 * this.LAT / this.nL;
    this.D = new Float32Array(this.nA * this.nL); this.r0 = 1e9; this.r1 = -1; this.ver = 0;
  }
  // spårdjup 0..1 i (s, lat) – bilinjärt mellan cellerna
  sample(s, lat) {
    const nA = this.nA, nL = this.nL, fr = s / this.AL - 0.5, fc = (lat + this.LAT) / this.LC - 0.5;
    if (fc < -0.5 || fc > nL - 0.5) return 0;
    const r0 = Math.floor(fr), c0 = Math.floor(fc), tr = fr - r0, tc = fc - c0, ra = ((r0 % nA) + nA) % nA, rb = (ra + 1) % nA;
    const ca = Math.max(0, Math.min(nL - 1, c0)), cb = Math.max(0, Math.min(nL - 1, c0 + 1)), D = this.D;
    return (D[ra * nL + ca] * (1 - tc) + D[ra * nL + cb] * tc) * (1 - tr) + (D[rb * nL + ca] * (1 - tc) + D[rb * nL + cb] * tc) * tr;
  }
  // ett hjul (ca 22 cm brett) trycker ner gruset: mitten mest, kanterna mindre
  stamp(s, lat, amt) {
    const nA = this.nA, nL = this.nL, r = ((Math.floor(s / this.AL) % nA) + nA) % nA, fc = (lat + this.LAT) / this.LC, D = this.D;
    for (let c = Math.floor(fc - 1.3); c <= Math.ceil(fc + 1.3); c++) { if (c < 0 || c >= nL) continue;
      const w = 1 - Math.abs(c + 0.5 - fc) / 1.3; if (w <= 0) continue; const k = r * nL + c; D[k] = Math.min(1, D[k] + amt * w * (1.06 - D[k] * 0.5)); }
    if (r < this.r0) this.r0 = r; if (r > this.r1) this.r1 = r; this.ver++;
  }
  clearDirty() { this.r0 = 1e9; this.r1 = -1; }
  // sparas som körlängdskodade bytes (de flesta celler är 0)
  save() {
    try {
      const all = JSON.parse(localStorage.getItem(KEY) || '{}'), D = this.D, out = [];
      for (let i = 0; i < D.length;) { const v = Math.round(D[i] * 255); let k = 1; while (k < 255 && i + k < D.length && Math.round(D[i + k] * 255) === v) k++; out.push(k, v); i += k; }
      let bin = ''; for (let i = 0; i < out.length; i += 8192) bin += String.fromCharCode.apply(null, out.slice(i, i + 8192));
      all[this.id] = { t: Date.now(), a: this.nA, l: this.nL, d: btoa(bin) };
      const ids = Object.keys(all).sort((x, y) => all[y].t - all[x].t); for (const k of ids.slice(8)) delete all[k]; // högst 8 banor sparas
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (e) { }
  }
  load() {
    try {
      const e = JSON.parse(localStorage.getItem(KEY) || '{}')[this.id]; if (!e || e.a !== this.nA || e.l !== this.nL) return;
      const bin = atob(e.d), f = Math.pow(0.5, Math.max(0, Date.now() - e.t) / 3.6e6 / HALF_H), D = this.D; let i = 0;
      for (let q = 0; q + 1 < bin.length && i < D.length; q += 2) { const k = bin.charCodeAt(q), v = bin.charCodeAt(q + 1) / 255 * f; D.fill(v < 0.004 ? 0 : v, i, Math.min(D.length, i + k)); i += k; }
      this.r0 = 0; this.r1 = this.nA - 1;
    } catch (e) { }
  }
}
