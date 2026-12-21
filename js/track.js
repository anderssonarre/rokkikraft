// Bangeometri: sluten mittlinje samplad var 2:a meter, variabel bredd, blandat underlag (grus/asfalt)
// samt autentisk Sakkolenkki / Lisälenkki för bl.a. Tammisaari (Grabbskogin Rata) och Rantasalmi (RUA).
import { TRACKS, SURF } from './data.js';

const DS = 2;
const cache = {};

export function getTrack(id) {
  if (cache[id]) return cache[id];
  const def = TRACKS.find(t => t.id === id) || TRACKS[0];
  return (cache[id] = build(def));
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function build(def) {
  const M = 1440, raw = [], rawW = [], rawS = [], bid = def.id.replace(/-is$/, ''); // isbanan har samma mått som sommarbanan
  if (def.waypoints) {
    const wp = def.waypoints, K = wp.length;
    for (let j = 0; j < M; j++) {
      const u = (j / M) * K, k = Math.floor(u), t = u - k;
      const p0 = wp[(k - 1 + K) % K], p1 = wp[k % K], p2 = wp[(k + 1) % K], p3 = wp[(k + 2) % K];
      const x = catmullRom(p0[0], p1[0], p2[0], p3[0], t);
      const z = catmullRom(p0[1], p1[1], p2[1], p3[1], t);
      let wMin = 10, wMax = 24;
      if (bid === 'rantasalmi') { wMin = 12; wMax = 22; }
      else if (bid === 'pieksamaki' || bid === 'kouvola') { wMin = 12; wMax = 18; }
      else if (bid === 'pihtipudas') { wMin = 12; wMax = 16; }
      else if (bid === 'akaa') { wMin = 8; wMax = 16; }
      const w = Math.max(wMin, Math.min(wMax, catmullRom(p0[2] || def.width, p1[2] || def.width, p2[2] || def.width, p3[2] || def.width, t)));
      const sType = (t < 0.5 ? p1[3] : p2[3]) || def.surface;
      raw.push([x, z]); rawW.push(w); rawS.push(sType);
    }
  } else {
    const sh = def.shape;
    for (let j = 0; j < M; j++) {
      const th = j / M * Math.PI * 2; let r = 1;
      for (const [k, a, p] of sh.h) r += a * Math.cos(k * th + p);
      raw.push([Math.cos(th) * r * sh.R * sh.sx, Math.sin(th) * r * sh.R * sh.sz]);
      rawW.push(def.width); rawS.push(def.surface);
    }
  }

  // Omsampla med jämnt avstånd DS = 2 m
  let total = 0; const acc = [0];
  for (let j = 0; j < M; j++) {
    const a = raw[j], b = raw[(j + 1) % M];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc.push(total);
  }
  const n = Math.round(total / DS), ds = total / n;
  let X = new Float32Array(n), Z = new Float32Array(n), HW = new Float32Array(n), SArr = new Array(n);
  let jj = 0;
  for (let i = 0; i < n; i++) {
    const d = i * ds; while (acc[jj + 1] < d && jj < M - 1) jj++;
    const seg = Math.max(1e-6, acc[jj + 1] - acc[jj]);
    const t = (d - acc[jj]) / seg, a = raw[jj], b = raw[(jj + 1) % M];
    X[i] = a[0] + (b[0] - a[0]) * t;
    Z[i] = a[1] + (b[1] - a[1]) * t;
    HW[i] = (rawW[jj] + (rawW[(jj + 1) % M] - rawW[jj]) * t) * 0.5;
    SArr[i] = t < 0.5 ? rawS[jj] : rawS[(jj + 1) % M];
  }

  const w = i => (((Math.round(i) | 0) % n) + n) % n;
  const curv = (X, Z) => {
    const K = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = w(i - 2), b = w(i + 2);
      const h1 = Math.atan2(Z[i] - Z[a], X[i] - X[a]), h2 = Math.atan2(Z[b] - Z[i], X[b] - X[i]);
      let dh = h2 - h1;
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      K[i] = dh / (2 * ds);
    }
    return K;
  };
  let K = curv(X, Z);

  // För harmoniska banor utan fasta waypoints roteras startlinjen till rakaste partiet
  if (!def.waypoints) {
    let best = 0, bestV = 1e9;
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let q = -20; q <= 45; q++) m = Math.max(m, Math.abs(K[w(i + q)]));
      if (m < bestV) { bestV = m; best = i; }
    }
    const rot = A => { const B = new Float32Array(n); for (let i = 0; i < n; i++) B[i] = A[w(i + best)]; return B; };
    const rotArr = A => { const B = new Array(n); for (let i = 0; i < n; i++) B[i] = A[w(i + best)]; return B; };
    X = rot(X); Z = rot(Z); K = rot(K); HW = rot(HW); SArr = rotArr(SArr);
  }

  const TX = new Float32Array(n), TZ = new Float32Array(n), NX = new Float32Array(n), NZ = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = w(i - 1), b = w(i + 1);
    const dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
    TX[i] = dx / l; TZ[i] = dz / l; NX[i] = -TZ[i]; NZ[i] = TX[i];
  }
  const outSign = (X[0] * NX[0] + Z[0] * NZ[0]) > 0 ? 1 : -1;
  const hw = def.width / 2;
  const hwAt = i => HW[w(Math.round(i))];
  const surfTypeAt = i => SArr[w(Math.round(i))] || def.surface;
  const surfAt = i => SURF[surfTypeAt(i)] || SURF[def.surface];
  // bilens underlag: på lisälenkkin (utanför huvudspåret) gäller lisälenkkins eget underlag om den har ett (t.ex. grus när banan intill är asfalt)
  const surfTypeOf = c => c.jSurf || surfTypeAt(c.i), surfOf = c => SURF[surfTypeOf(c)] || SURF[def.surface];

  // Sakkolenkki / Lisälenkki
  // Två sorter: (a) en utbuktning i sidled från huvudspåret (startFrac/endFrac/side/D) eller
  // (b) en egen väg (path: [[x, z], ...] i meter, i körriktningen) som är spårad ur flygbilden – den kan vara U-formad
  // och gå långt från huvudspåret. Båda får en egen mittlinje JX/JZ (samplad var 2:a meter) som allt annat använder.
  let joker;
  const nearestI = (x, z) => { let bi = 0, bd = 1e18; for (let i = 0; i < n; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
  if (def.customJoker && def.customJoker.path) {
    const cj = def.customJoker, P0 = cj.path.map(p => [p[0], p[1]]);
    let i1 = nearestI(P0[0][0], P0[0][1]), i2 = nearestI(P0[P0.length - 1][0], P0[P0.length - 1][1]);
    if (!(i2 > i1)) throw new Error(def.id + ': lisälenkkins ändar ligger i fel ordning längs banan');
    // mjuka avfarter: jokern lämnar huvudspåret i dess färdriktning (Hermite-kurva från en punkt några meter före
    // grenpunkten till jokervägen 14 m in) och ansluter på samma sätt i slutet – inga tvära knyckar vid grenarna
    const cum = [0]; for (let k = 1; k < P0.length; k++) cum.push(cum[k - 1] + Math.hypot(P0[k][0] - P0[k - 1][0], P0[k][1] - P0[k - 1][1]));
    const Lp = cum[cum.length - 1], Lb = Math.min(14, Lp / 3), back = Math.round(4 / ds);
    i1 = Math.max(1, i1 - back); i2 = Math.min(n - 2, i2 + back);
    const at = u => { let k = 1; while (k < cum.length - 1 && cum[k] < u) k++; const t = (u - cum[k - 1]) / Math.max(1e-6, cum[k] - cum[k - 1]);
      const x = P0[k - 1][0] + (P0[k][0] - P0[k - 1][0]) * t, z = P0[k - 1][1] + (P0[k][1] - P0[k - 1][1]) * t, dx = P0[k][0] - P0[k - 1][0], dz = P0[k][1] - P0[k - 1][1], l = Math.hypot(dx, dz) || 1; return [x, z, dx / l, dz / l]; };
    const herm = (A, TA, B, TB, out) => { const d = Math.hypot(B[0] - A[0], B[1] - A[1]), m = Math.max(4, Math.round(d)), s = d * 1.1;
      for (let q = 0; q <= m; q++) { const t = q / m, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        out.push([h00 * A[0] + h10 * s * TA[0] + h01 * B[0] + h11 * s * TB[0], h00 * A[1] + h10 * s * TA[1] + h01 * B[1] + h11 * s * TB[1]]); } };
    const P = [], b0 = at(Lb), b1 = at(Lp - Lb);
    herm([X[i1], Z[i1]], [TX[i1], TZ[i1]], [b0[0], b0[1]], [b0[2], b0[3]], P);
    for (let k = 0; k < P0.length; k++) if (cum[k] > Lb + 0.5 && cum[k] < Lp - Lb - 0.5) P.push(P0[k]);
    herm([b1[0], b1[1]], [b1[2], b1[3]], [X[i2], Z[i2]], [TX[i2], TZ[i2]], P);
    joker = { i1, i2, JL: i2 - i1, mid: i1 + ((i2 - i1) >> 1), side: 1, D: 0, w: cj.w || 9, uShape: false, skew: 0, path: P, surface: def.surface !== 'is' && cj.surface || null };
  } else if (def.customJoker) {
    const cj = def.customJoker;
    const i1 = Math.round(cj.startFrac * n), i2 = Math.round(cj.endFrac * n), JL = i2 - i1;
    joker = { i1, i2, JL, mid: i1 + (JL >> 1), side: cj.side, D: cj.D, w: cj.w, uShape: !!cj.uShape, skew: cj.skew || 0 };
  } else {
    const JL = 46, D = 17, jw = 7.5;
    let ji = -1, jv = 1e9;
    for (let i = 45; i < n - JL - 40; i++) {
      let m = 0;
      for (let q = -6; q <= JL + 6; q++) m = Math.max(m, Math.abs(K[i + q]));
      if (m < jv) { jv = m; ji = i; }
    }
    joker = { i1: ji, i2: ji + JL, JL, mid: ji + (JL >> 1), side: outSign, D, w: jw, uShape: false, skew: 0 };
  }

  const bulgeOld = i => {
    const ii = w(Math.round(i));
    if (ii <= joker.i1 || ii >= joker.i2) return 0;
    let t = (ii - joker.i1) / joker.JL;
    if (joker.skew) t = Math.pow(t, 1 + joker.skew);
    if (joker.uShape) {
      // Djup U-formad Sakkolenkki (Rantasalmi runt post 3)
      const s = Math.sin(Math.PI * t);
      return joker.side * joker.D * Math.pow(s, 1.35);
    }
    return joker.side * joker.D * 0.5 * (1 - Math.cos(2 * Math.PI * t));
  };
  // jokerns egen mittlinje: JX/JZ, tangent JTX/JTZ, normal JNX/JNZ (samma tecken som huvudspårets normal)
  {
    let P;
    if (joker.path) P = joker.path;
    else { P = []; for (let i = joker.i1; i <= joker.i2; i++) { const b = bulgeOld(i), ii = w(i); P.push([X[ii] + NX[ii] * b, Z[ii] + NZ[ii] * b]); } }
    const cum = [0]; for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    const L = cum[cum.length - 1], JM = Math.max(5, Math.round(L / DS) + 1), jds = L / (JM - 1);
    const JX = new Float32Array(JM), JZ = new Float32Array(JM);
    for (let k = 0, s = 0; k < JM; k++) { const d = k * jds; while (s < P.length - 2 && cum[s + 1] < d) s++; const t = Math.min(1, Math.max(0, (d - cum[s]) / Math.max(1e-6, cum[s + 1] - cum[s])));
      JX[k] = P[s][0] + (P[s + 1][0] - P[s][0]) * t; JZ[k] = P[s][1] + (P[s + 1][1] - P[s][1]) * t; }
    const JTX = new Float32Array(JM), JTZ = new Float32Array(JM), JNX = new Float32Array(JM), JNZ = new Float32Array(JM), JK = new Float32Array(JM);
    for (let k = 0; k < JM; k++) { const a = Math.max(0, k - 1), b = Math.min(JM - 1, k + 1), dx = JX[b] - JX[a], dz = JZ[b] - JZ[a], l = Math.hypot(dx, dz) || 1;
      JTX[k] = dx / l; JTZ[k] = dz / l; JNX[k] = -JTZ[k]; JNZ[k] = JTX[k]; }
    for (let k = 0; k < JM; k++) { const a = Math.max(0, k - 2), b = Math.min(JM - 1, k + 2); if (b - a < 2) continue; const m = k;
      const h1 = Math.atan2(JZ[m] - JZ[a], JX[m] - JX[a]), h2 = Math.atan2(JZ[b] - JZ[m], JX[b] - JX[m]); let dh = h2 - h1; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; JK[k] = dh / ((b - a) / 2 * jds); }
    Object.assign(joker, { JX, JZ, JTX, JTZ, JNX, JNZ, JK, JM, jds, jLen: L, Jmid: (JM - 1) / 2 });
    joker.iOf = k => joker.i1 + (k / (JM - 1)) * joker.JL; // jokerns punkt k ↔ huvudspårets index (för höjd, ordning m.m.)
    joker.kOf = i => (i - joker.i1) / joker.JL * (JM - 1);
    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (let k = 0; k < JM; k++) { bx0 = Math.min(bx0, JX[k]); bx1 = Math.max(bx1, JX[k]); bz0 = Math.min(bz0, JZ[k]); bz1 = Math.max(bz1, JZ[k]); }
    joker.bbox = [bx0, bx1, bz0, bz1];
  }
  // sidoläge för jokerns punkt vid huvudindex i (för den gamla sorten exakt utbuktningen; för en egen väg dess projektion – används bara som "här finns lisälenkkin")
  const bulge = joker.path ? (i => {
    const ii = w(Math.round(i)); if (ii <= joker.i1 || ii >= joker.i2) return 0;
    const kf = joker.kOf(ii), k = Math.min(joker.JM - 2, Math.floor(kf)), t = kf - k, jx = joker.JX[k] + (joker.JX[k + 1] - joker.JX[k]) * t, jz = joker.JZ[k] + (joker.JZ[k + 1] - joker.JZ[k]) * t;
    const b = (jx - X[ii]) * NX[ii] + (jz - Z[ii]) * NZ[ii]; return Math.abs(b) < 1e-3 ? (joker.side || 1) * 1e-3 : b;
  }) : bulgeOld;
  if (joker.path) { let sb = 0; for (let i = joker.i1 + 1; i < joker.i2; i++) sb += bulge(i); joker.side = sb >= 0 ? 1 : -1; }
  const bulgeF = f => { const i = Math.floor(f), t = f - i; return bulge(i) * (1 - t) + bulge(i + 1) * t; };

  // Beräkna sakkolenkkins verkliga längd samt asfaltlängd och breddintervall
  const jLen = joker.jLen, mainJLen = joker.JL * ds;
  let asphaltLoopM = 0, minW = 999, maxW = 0;
  for (let i = 0; i < n; i++) {
    if (SArr[i] === 'asfalt') asphaltLoopM += ds;
    const wi = HW[i] * 2;
    if (wi < minW) minW = wi;
    if (wi > maxW) maxW = wi;
  }
  const chuteAsphaltM = def.startChute && def.startChute.surface === 'asfalt'
    ? Math.hypot(def.startChute.x1 - def.startChute.x0, def.startChute.z1 - def.startChute.z0)
    : 0;
  // För Rantasalmi: 2-varvs heat innehåller exakt 235 m kestopäällyste (startområde + 2×S-kurva)
  const asphalt2Lap = def.id === 'rantasalmi' ? 235 : Math.round(chuteAsphaltM + asphaltLoopM * 2);

  const surf = SURF[def.surface];
  const trk = {
    id: def.id, name: def.name, addr: def.addr || '', info: def.info || [], elevDef: def.elev || null, wpts: def.waypoints || null, ground: def.ground || null,
    surface: def.surface, surf, surfAt, surfTypeAt, surfTypeOf, surfOf,
    winter: def.surface === 'is', n, ds, len: total, hw, hwAt, HW, SArr,
    minWidth: Math.round(minW * 10) / 10, maxWidth: Math.round(maxW * 10) / 10,
    asphaltLoopM: Math.round(asphaltLoopM), asphalt2Lap,
    verge: 4.5, X, Z, TX, TZ, NX, NZ, K, joker, bulge, bulgeF, outSign, w,
    lenJoker: Math.round(total - mainJLen + jLen),
    startChute: def.startChute || null,
    finishIdx: 0, // start och mål är samma linje: index 0, där startrutorna står och där varven räknas (målportalen och mållinjen ritas här)
    posts: def.posts || [],
    buildings: def.buildings || [],
    paddock: def.paddock || null, // depåplanen (exit.js): var den ligger i förhållande till mållinjen
  };

  // Närmaste punkt runt ett tips-index; ger index med bråkdel och signerat sidoavstånd
  trk.locate = (x, z, hint, span = 18) => {
    let bi = w(hint), bd = 1e12;
    for (let q = -span; q <= span; q++) {
      const i = w(hint + q);
      const dx = x - X[i], dz = z - Z[i], d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    const dx = x - X[bi], dz = z - Z[bi];
    return { i: bi, f: (dx * TX[bi] + dz * TZ[bi]) / ds, lat: dx * NX[bi] + dz * NZ[bi] };
  };
  trk.locateFull = (x, z) => {
    let bi = 0, bd = 1e12;
    for (let i = 0; i < n; i += 2) {
      const dx = x - X[i], dz = z - Z[i], d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    return trk.locate(x, z, bi, 8);
  };

  // Lisälenkkin som egen väg: närmaste punkt på jokerns mittlinje (k med bråkdel, signerat sidoavstånd d)
  const J = joker;
  trk.jokerLocate = (x, z, margin = 30) => {
    const bb = J.bbox; if (x < bb[0] - margin || x > bb[1] + margin || z < bb[2] - margin || z > bb[3] + margin) return null;
    let bk = 0, bd = 1e18; for (let k = 0; k < J.JM; k++) { const d = (x - J.JX[k]) ** 2 + (z - J.JZ[k]) ** 2; if (d < bd) { bd = d; bk = k; } }
    const dx = x - J.JX[bk], dz = z - J.JZ[bk], kf = Math.min(J.JM - 1, Math.max(0, bk + (dx * J.JTX[bk] + dz * J.JTZ[bk]) / J.jds));
    return { k: kf, ki: bk, d: dx * J.JNX[bk] + dz * J.JNZ[bk], dist: Math.sqrt(bd) };
  };
  trk.jokerPoint = (k, off = 0) => { const kk = Math.min(J.JM - 1, Math.max(0, k)), a = Math.min(J.JM - 2, Math.floor(kk)), t = kk - a, b = a + 1;
    const nx = J.JNX[a] + (J.JNX[b] - J.JNX[a]) * t, nz = J.JNZ[a] + (J.JNZ[b] - J.JNZ[a]) * t;
    return [J.JX[a] + (J.JX[b] - J.JX[a]) * t + nx * off, J.JZ[a] + (J.JZ[b] - J.JZ[a]) * t + nz * off, Math.atan2(J.JTZ[a], J.JTX[a])]; };
  // Gränser i sidled (höger +, vänster −): banbredden; för den gamla utbuktningen även lisälenkkin.
  // En lisälenkki som egen väg hanteras i stället geometriskt (jokerLocate) eftersom den kan gå långt från huvudspåret.
  trk.limits = i => {
    const hwi = hwAt(i);
    let r = hwi, l = -hwi;
    if (J.path) return [l, r];
    const b = bulge(i);
    if (b > 0) r = Math.max(r, b + joker.w / 2);
    else if (b < 0) l = Math.min(l, b - joker.w / 2);
    return [l, r];
  };

  // På körbar yta? (Eget huvudspår ELLER på lisälenkkin; ön emellan är gräs/grusvall!)
  trk.onSurface = (i, lat) => {
    const hwi = hwAt(i);
    if (Math.abs(lat) <= hwi) return true;
    const ii = w(i), x = X[ii] + NX[ii] * lat, z = Z[ii] + NZ[ii] * lat, jl = trk.jokerLocate(x, z, J.w);
    return !!jl && jl.k > 0 && jl.k < J.JM - 1 && Math.abs(jl.d) <= J.w / 2 + 0.35;
  };

  trk.point = (f, lat = 0) => {
    const i = w(Math.floor(f)), j = w(i + 1), t = f - Math.floor(f);
    const x = X[i] + (X[j] - X[i]) * t, z = Z[i] + (Z[j] - Z[i]) * t;
    const nx = NX[i] + (NX[j] - NX[i]) * t, nz = NZ[i] + (NZ[j] - NZ[i]) * t;
    return [x + nx * lat, z + nz * lat, Math.atan2(TZ[i], TX[i])];
  };

  // Fartprofil för AI: tar hänsyn till både kurvradie OCH lokalt underlag (asfalt vs grus!)
  trk.profile = (aLat, aBrake, vMax) => {
    const V = new Float32Array(n);
    const baseMu = surf.mu;
    for (let i = 0; i < n; i++) {
      let k = 0;
      for (let q = -3; q <= 3; q++) k += Math.abs(K[w(i + q)]);
      k /= 7;
      const localScale = surfAt(i).mu / baseMu;
      V[i] = Math.min(vMax, Math.sqrt((aLat * localScale) / Math.max(k * 0.74, 1e-4)));
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const nx = V[w(i + 1)];
        const localScale = surfAt(i).mu / baseMu;
        V[i] = Math.min(V[i], Math.sqrt(nx * nx + 2 * (aBrake * localScale) * ds));
      }
    }
    return V;
  };

  // Idealspår: dra in mot kurvans insida inom den lokala banbredden
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let k = 0;
    for (let q = -8; q <= 8; q++) k += K[w(i + q)];
    k /= 17;
    const maxLat = hwAt(i) - 2.4;
    L[i] = Math.max(-maxLat, Math.min(maxLat, k * 190));
  }
  trk.line = L;
  // Riktig racinglinje (ytter–inner–ytter) för toppnivå-AI: "gummiband" som sträcks till minsta krökning inom vägbredden
  const RL = {};
  trk.raceLine = (margin = 1.3) => {
    if (RL[margin]) return RL[margin];
    const l = Float32Array.from(L), px = new Float32Array(n), pz = new Float32Array(n), lo = new Float32Array(n), hi = new Float32Array(n);
    for (let i = 0; i < n; i++) { const h = Math.max(0, hwAt(i) - margin); lo[i] = -h; hi[i] = h; }
    for (const st of [8, 4, 2, 1]) for (let it = 0; it < 300; it++) {
      for (let i = 0; i < n; i++) { px[i] = X[i] + NX[i] * l[i]; pz[i] = Z[i] + NZ[i] * l[i]; }
      for (let i = 0; i < n; i++) { const a = w(i - st), b = w(i + st), a2 = w(i - 2 * st), b2 = w(i + 2 * st); // minsta krökning (biharmonisk utjämning)
        const mx = (4 * (px[a] + px[b]) - px[a2] - px[b2]) / 6 - X[i], mz = (4 * (pz[a] + pz[b]) - pz[a2] - pz[b2]) / 6 - Z[i];
        const t = mx * NX[i] + mz * NZ[i]; l[i] = Math.min(hi[i], Math.max(lo[i], l[i] + 0.4 * (t - l[i]))); }
    }
    for (let i = 0; i < n; i++) { px[i] = X[i] + NX[i] * l[i]; pz[i] = Z[i] + NZ[i] * l[i]; }
    return RL[margin] = { lat: l, K: curv(px, pz) };
  };
  // Fartprofil längs en given linje (krökningen på själva linjen, inte vägens mittlinje)
  trk.profileOn = (RLn, aLat, aBrake, vMax) => {
    const V = new Float32Array(n), baseMu = surf.mu, KL = RLn.K;
    for (let i = 0; i < n; i++) { let k = 0; for (let q = -2; q <= 2; q++) k += Math.abs(KL[w(i + q)]); k /= 5;
      V[i] = Math.min(vMax, Math.sqrt(aLat * (surfAt(i).mu / baseMu) / Math.max(k, 1e-4))); }
    for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) { const nx = V[w(i + 1)]; V[i] = Math.min(V[i], Math.sqrt(nx * nx + 2 * aBrake * (surfAt(i).mu / baseMu) * ds)); }
    return V;
  };
  // Portar med två koner i början och slutet av lisälenkkin (i hörnen där den skiljer sig från huvudvägen).
  // Bilen ska passera MELLAN konerna: kör man på en kon eller utanför den blir det Li.
  {
    const half = J.w / 2 - 0.25, sep = k => { const [x, z] = trk.jokerPoint(k), l = trk.locate(x, z, w(J.iOf(k)), 40); return Math.abs(l.lat) - J.w / 2 - hwAt(l.i); };
    let g1 = -1, g2 = -1;
    for (let k = 1; k < J.Jmid; k++) if (sep(k) > 0.9) { g1 = k; break; }
    for (let k = J.JM - 2; k > J.Jmid; k--) if (sep(k) > 0.9) { g2 = k; break; }
    if (g1 < 0) g1 = Math.round((J.JM - 1) * 0.3); if (g2 < 0) g2 = Math.round((J.JM - 1) * 0.7);
    J.half = half;
    J.gates = [g1, g2].map(k => { const ii = w(Math.round(J.iOf(k)));
      return { k, i: ii, b: bulge(ii), cones: [-half, half].map(o => { const p = trk.jokerPoint(k, o); return [p[0], p[1]]; }) }; });
  }
  // Fartprofil längs lisälenkkin (AI): krökningen på jokerns egen linje; slutfarten = huvudspårets fart där den ansluter
  trk.jokerProfile = (aLat, aBrake, vMax, vEnd = vMax) => {
    const V = new Float32Array(J.JM), baseMu = surf.mu;
    for (let k = 0; k < J.JM; k++) { let kk = 0, c = 0; for (let q = -2; q <= 2; q++) { const m = k + q; if (m < 0 || m >= J.JM) continue; kk += Math.abs(J.JK[m]); c++; } kk /= c;
      V[k] = Math.min(vMax, Math.sqrt(aLat * (surfAt(J.iOf(k)).mu / baseMu) / Math.max(kk * 0.8, 1e-4))); }
    V[J.JM - 1] = Math.min(V[J.JM - 1], vEnd);
    for (let k = J.JM - 2; k >= 0; k--) V[k] = Math.min(V[k], Math.sqrt(V[k + 1] ** 2 + 2 * aBrake * J.jds));
    return V;
  };
  return trk;
}

// Kontroll som kan köras i Node: längd, bredd, asfalt, minsta radie och separation
export function checkTrack(id) {
  const t = getTrack(id);
  let minR = 1e9, minSep = 1e9;
  for (let i = 0; i < t.n; i++) {
    const k = Math.abs(t.K[i]);
    if (k > 0) minR = Math.min(minR, 1 / k);
    for (let j = i + 25; j < t.n; j += 2) {
      if (Math.min(j - i, t.n - (j - i)) <= 25) continue;
      const d = Math.hypot(t.X[i] - t.X[j], t.Z[i] - t.Z[j]);
      if (d < minSep) minSep = d;
    }
  }
  let jSep = 1e9; const j = t.joker;
  for (let k = 0; k < j.JM; k++) {
    const x = j.JX[k], z = j.JZ[k];
    for (let q = 0; q < t.n; q++) {
      if (q > j.i1 - 22 && q < j.i2 + 22) continue;
      jSep = Math.min(jSep, Math.hypot(x - t.X[q], z - t.Z[q]));
    }
  }
  return {
    id, name: t.name, len: Math.round(t.len), lenJoker: t.lenJoker,
    minW: t.minWidth, maxW: t.maxWidth, asphaltLoopM: t.asphaltLoopM, asphalt2Lap: t.asphalt2Lap,
    minR: +minR.toFixed(1), minSep: +minSep.toFixed(1), jSep: +jSep.toFixed(1), joker: [j.i1, j.i2], n: t.n,
  };
}
