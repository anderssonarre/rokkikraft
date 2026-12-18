// Avkodare för EXT_meshopt_compression (meshoptimizer), så att Tripo-modellerna kan läsas som de är, i full detalj.
// Samma algoritm som tools/modeller/meshopt_dec.c: vertexkodek v0, indexkodek (TRIANGLES) och filtren EXPONENTIAL och
// OCTAHEDRAL. Används av GLTFLoader via setMeshoptDecoder (se ModelLoader.js).

const unzz = v => (-(v & 1) ^ (v >> 1)) & 255;

function group(src, d, buf, at, b) {
  if (b === 0) { buf.fill(0, at, at + 16); return d; }
  if (b === 3) { buf.set(src.subarray(d, d + 16), at); return d + 16; }
  const bits = b === 1 ? 2 : 4, nbytes = b === 1 ? 4 : 8, esc = (1 << bits) - 1, per = 8 / bits; let dv = d + nbytes, k = at;
  for (let i = 0; i < nbytes; i++) {
    let byte = src[d + i];
    for (let s = 0; s < per; s++) { const enc = byte >> (8 - bits); byte = (byte << bits) & 255; buf[k++] = enc === esc ? src[dv++] : enc; }
  }
  return dv;
}

function bytes(src, d, buf, n) {
  const h = d, hs = ((n >> 4) + 3) >> 2; d += hs;
  for (let i = 0; i < n; i += 16) { const ho = i >> 4, b = (src[h + (ho >> 2)] >> ((ho & 3) * 2)) & 3; d = group(src, d, buf, i, b); }
  return d;
}

function decodeVertices(target, count, size, src) {
  if ((src[0] & 0xf0) !== 0xa0 || (src[0] & 15) !== 0) throw new Error('meshopt: okänd vertexkodning');
  let d = 1; const last = src.slice(src.length - size); let bs = Math.floor(8192 / size) & ~15; if (bs > 256) bs = 256;
  const buf = new Uint8Array(256), tr = new Uint8Array(bs * size);
  for (let off = 0; off < count; off += bs) {
    const n = Math.min(bs, count - off), na = (n + 15) & ~15;
    for (let k = 0; k < size; k++) { d = bytes(src, d, buf, na); let p = last[k], vo = k; for (let i = 0; i < n; i++) { p = (unzz(buf[i]) + p) & 255; tr[vo] = p; vo += size; } }
    target.set(tr.subarray(0, n * size), off * size); last.set(tr.subarray(size * (n - 1), size * n));
  }
}

function decodeTriangles(out, ic, buf) {
  if ((buf[0] & 0xf0) !== 0xe0) throw new Error('meshopt: okänd indexkodning');
  const ver = buf[0] & 15, aux = buf.length - 16, fecmax = ver >= 1 ? 13 : 15;
  let code = 1, data = 1 + ic / 3; const ef = new Uint32Array(32).fill(0xffffffff), vf = new Uint32Array(16).fill(0xffffffff);
  let eo = 0, vo = 0, next = 0, last = 0;
  const vbyte = () => { const lead = buf[data++]; if (lead < 128) return lead; let r = lead & 127, sh = 7;
    for (let i = 0; i < 4; i++) { const g = buf[data++]; r |= (g & 127) << sh; sh += 7; if (g < 128) break; } return r >>> 0; };
  const didx = l => { const v = vbyte(); return (l + ((v >>> 1) ^ -(v & 1))) >>> 0; };
  const PV = (v, c) => { vf[vo] = v; vo = (vo + c) & 15; }, PE = (a, b) => { ef[eo * 2] = a; ef[eo * 2 + 1] = b; eo = (eo + 1) & 15; };
  for (let i = 0; i < ic; i += 3) {
    const ct = buf[code++]; let a, b, c;
    if (ct < 0xf0) {
      const fe = ct >> 4, e = (eo - 1 - fe) & 15; a = ef[e * 2]; b = ef[e * 2 + 1]; const fec = ct & 15;
      if (fec < fecmax) { const f0 = fec === 0 ? 1 : 0; c = f0 ? next : vf[(vo - 1 - fec) & 15]; next += f0; PV(c, f0); }
      else { c = fec !== 15 ? (last + (fec - (fec ^ 3))) >>> 0 : didx(last); last = c; PV(c, 1); }
      out[i] = a; out[i + 1] = b; out[i + 2] = c; PE(c, b); PE(a, c);
    } else if (ct < 0xfe) {
      const ca = buf[aux + (ct & 15)], feb = ca >> 4, fec = ca & 15; a = next++;
      const b0 = feb === 0 ? 1 : 0; b = b0 ? next : vf[(vo - feb) & 15]; next += b0;
      const c0 = fec === 0 ? 1 : 0; c = c0 ? next : vf[(vo - fec) & 15]; next += c0;
      out[i] = a; out[i + 1] = b; out[i + 2] = c; PV(a, 1); PV(b, b0); PV(c, c0); PE(b, a); PE(c, b); PE(a, c);
    } else {
      const ca = buf[data++], fea = ct === 0xfe ? 0 : 15, feb = ca >> 4, fec = ca & 15; if (ca === 0) next = 0;
      a = fea === 0 ? next++ : 0; b = feb === 0 ? next++ : vf[(vo - feb) & 15]; c = fec === 0 ? next++ : vf[(vo - fec) & 15];
      if (fea === 15) { last = a = didx(last); } if (feb === 15) { last = b = didx(last); } if (fec === 15) { last = c = didx(last); }
      out[i] = a; out[i + 1] = b; out[i + 2] = c; PV(a, 1); PV(b, (feb === 0 || feb === 15) ? 1 : 0); PV(c, (fec === 0 || fec === 15) ? 1 : 0); PE(b, a); PE(c, b); PE(a, c);
    }
  }
}

function filterExp(target, count, stride) {
  const n = count * stride / 4, i32 = new Int32Array(target.buffer, target.byteOffset, n), f32 = new Float32Array(target.buffer, target.byteOffset, n);
  for (let i = 0; i < n; i++) { const v = i32[i], m = (v << 8) >> 8, e = v >> 24; f32[i] = m * Math.pow(2, e); }
}

function filterOct(target, count, stride) {
  if (stride === 4) { const d = new Int8Array(target.buffer, target.byteOffset, count * 4);
    for (let i = 0; i < count * 4; i += 4) { let x = d[i], y = d[i + 1]; const z = d[i + 2] - Math.abs(x) - Math.abs(y), t = Math.min(z, 0); x += x >= 0 ? t : -t; y += y >= 0 ? t : -t;
      const s = 127 / Math.hypot(x, y, z); d[i] = Math.round(x * s); d[i + 1] = Math.round(y * s); d[i + 2] = Math.round(z * s); }
  } else { const d = new Int16Array(target.buffer, target.byteOffset, count * 4);
    for (let i = 0; i < count * 4; i += 4) { let x = d[i], y = d[i + 1]; const z = d[i + 2] - Math.abs(x) - Math.abs(y), t = Math.min(z, 0); x += x >= 0 ? t : -t; y += y >= 0 ? t : -t;
      const s = 32767 / Math.hypot(x, y, z); d[i] = Math.round(x * s); d[i + 1] = Math.round(y * s); d[i + 2] = Math.round(z * s); }
  }
}

export const MeshoptDecoder = {
  supported: true,
  ready: Promise.resolve(),
  decodeGltfBuffer(target, count, stride, source, mode, filter) {
    if (mode === 'ATTRIBUTES') {
      decodeVertices(target, count, stride, source);
      if (filter === 'EXPONENTIAL') filterExp(target, count, stride);
      else if (filter === 'OCTAHEDRAL') filterOct(target, count, stride);
      else if (filter && filter !== 'NONE') throw new Error('meshopt: filtret ' + filter + ' stöds inte');
    } else if (mode === 'TRIANGLES') {
      const out = stride === 4 ? new Uint32Array(target.buffer, target.byteOffset, count) : new Uint16Array(target.buffer, target.byteOffset, count);
      decodeTriangles(out, count, source);
    } else throw new Error('meshopt: läget ' + mode + ' stöds inte');
  },
};
