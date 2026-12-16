// Bankarta som "verklig bild": banans flygfoto (samma bild som ligger som mark i spelet, track.ground) beskuret runt banan,
// med körlinjen, lisälenkkin, start och mål ritade ovanpå. Används i Snabbstart och i Online-rummet.
// Canvasen ritas om av after() i ui.js: <canvas data-trkmap="banans id">. Flygfotot laddas en gång och ritas sedan direkt.
import { getTrack } from '../track.js';

const IMG = new Map();
function photo(url, onload) {
  let im = IMG.get(url);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = url; IMG.set(url, im); }
  if (!(im.complete && im.naturalWidth)) im.addEventListener('load', onload, { once: true });
  return im.complete && im.naturalWidth ? im : null;
}

export const trackMapLegend = () => `<div class="legend trkmap-lg"><span><i style="background:#fff"></i>Banan</span><span><i style="background:#ff3b2f"></i>Lisälenkki</span><span><i style="background:#ffd400"></i>Körriktning</span><span>L = start</span><span>M = mål</span></div>`;
export const trackMapCanvas = (trackId, cls = '') => `<canvas class="trkmap ${cls}" data-trkmap="${trackId}" role="img" aria-label="Karta"></canvas>`;

export function drawTrackMap(cv, trackId) {
  const t = getTrack(trackId); if (!t) return;
  // skarp på mobil: bakgrundsbufferten följer canvasens storlek på skärmen
  const dpr = Math.min(2.5, window.devicePixelRatio || 1), cw = Math.round(cv.clientWidth || cv.width), ch = Math.round(cv.clientHeight || cv.height);
  if (cw > 0 && ch > 0 && (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr))) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, u = W / Math.max(1, cw || W); // u = pixlar per CSS-pixel

  // banans utbredning (huvudspår, lisälenkki och startfålla) + marginal
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const add = (x, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; };
  for (let i = 0; i < t.n; i++) add(t.X[i], t.Z[i]); for (let k = 0; k < t.joker.JM; k++) add(t.joker.JX[k], t.joker.JZ[k]);
  if (t.startChute) { add(t.startChute.x0, t.startChute.z0); add(t.startChute.x1, t.startChute.z1); }
  const m = 22; x0 -= m; x1 += m; z0 -= m; z1 += m;
  const s = Math.min(W / Math.max(40, x1 - x0), H / Math.max(40, z1 - z0)), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const P = (x, z) => [W / 2 + (x - cx) * s, H / 2 + (z - cz) * s];

  // flygfotot (vinterbanor får ett snötäcke) – innan det har laddats ritas en mörk bakgrund
  g.fillStyle = '#1b2218'; g.fillRect(0, 0, W, H);
  const G = t.ground, im = G?.img ? photo(G.img, () => { if (cv.isConnected) drawTrackMap(cv, trackId); }) : null;
  if (im) {
    const gx = G.sx ?? G.size, gz = G.sz ?? G.size, [ax, az] = P(G.x0, G.z0), [bx, bz] = P(G.x0 + gx, G.z0 + gz);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, ax, az, bx - ax, bz - az);
    if (t.surface === 'is') { g.fillStyle = 'rgba(226,236,246,0.55)'; g.fillRect(ax, az, bx - ax, bz - az); } // snötäcke på vinterbanorna
  }
  g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, 0, W, H); // lite mörkare så att linjerna syns

  g.lineJoin = 'round'; g.lineCap = 'round';
  const line = (pts, col, wd, closed) => {
    const path = () => { g.beginPath(); pts.forEach(([x, z], i) => { const [px, pz] = P(x, z); i ? g.lineTo(px, pz) : g.moveTo(px, pz); }); if (closed) g.closePath(); };
    path(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = (wd + 2.6) * u; g.stroke();
    path(); g.strokeStyle = col; g.lineWidth = wd * u; g.stroke();
  };
  // startfålla
  if (t.startChute) { const c = t.startChute; line([[c.x0, c.z0], [c.x1, c.z1]], 'rgba(255,255,255,0.75)', 2, false); }
  // körlinjen och lisälenkkin
  const main = []; for (let i = 0; i < t.n; i++) main.push([t.X[i], t.Z[i]]);
  line(main, '#ffffff', 2.4, true);
  const jk = []; for (let k = 0; k < t.joker.JM; k++) jk.push([t.joker.JX[k], t.joker.JZ[k]]);
  line(jk, '#ff3b2f', 2.4, false);

  // körriktning: små pilar längs banan
  const step = Math.max(8, Math.round(t.n / 7));
  for (let i = step >> 1; i < t.n; i += step) {
    const [px, pz] = P(t.X[i], t.Z[i]), [qx, qz] = P(t.X[(i + 2) % t.n], t.Z[(i + 2) % t.n]), a = Math.atan2(qz - pz, qx - px), r = 5.5 * u;
    g.save(); g.translate(px, pz); g.rotate(a); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, -r * 0.75); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.7, r * 0.75); g.closePath();
    g.fillStyle = '#ffd400'; g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 1.2 * u; g.fill(); g.stroke(); g.restore();
  }

  // mållinjen: rutig bom tvärs över vägen
  { const f = t.finishIdx || 0, i2 = (f + 1) % t.n, a = Math.atan2(t.Z[i2] - t.Z[f], t.X[i2] - t.X[f]), hw = (t.hwAt ? t.hwAt(f) : t.hw || 5) + 1, [px, pz] = P(t.X[f], t.Z[f]), L = Math.max(10 * u, hw * 2 * s), q = 3.2 * u;
    g.save(); g.translate(px, pz); g.rotate(a + Math.PI / 2); g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(-L / 2 - 1.5 * u, -q - 1.5 * u, L + 3 * u, 2 * q + 3 * u);
    const n = Math.max(4, Math.round(L / q)); for (let c = 0; c < n; c++) for (let r = 0; r < 2; r++) { g.fillStyle = (c + r) % 2 ? '#111' : '#fff'; g.fillRect(-L / 2 + c * L / n, -q + r * q, L / n + 0.5, q); }
    g.restore(); }

  // flaggposter och byggnader (små, så att flygfotot syns)
  const label = (txt, x, z, col) => { g.font = `700 ${9.5 * u}px system-ui, sans-serif`; g.textAlign = 'center'; g.lineWidth = 3 * u; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(txt, x, z); g.fillStyle = col; g.fillText(txt, x, z); };
  for (const b of t.buildings || []) { const [px, pz] = P(b.x, b.z); label(b.name.split(/[ /]/)[0], px, pz + 3 * u, '#e8eef4'); }
  for (const fp of t.posts || []) {
    const [px, pz] = P(fp.x, fp.z); g.beginPath(); g.arc(px, pz, 5.5 * u, 0, 6.3); g.fillStyle = 'rgba(16,20,24,0.85)'; g.fill(); g.strokeStyle = '#ffd400'; g.lineWidth = 1.2 * u; g.stroke();
    g.fillStyle = '#ffd400'; g.font = `700 ${8 * u}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(fp.n, px, pz + 3 * u);
  }
  // L = lähtö (start), M = maali (mål)
  if (t.startChute) { const [px, pz] = P(t.startChute.x0, t.startChute.z0); label('L', px, pz - 7 * u, '#ffffff'); }
  { const [px, pz] = P(t.X[t.finishIdx || 0], t.Z[t.finishIdx || 0]); label('M', px + 12 * u, pz - 9 * u, '#ffd400'); }
}

// Ritar alla bankartor på sidan (anropas från after() efter varje render)
export function drawTrackMaps(root = document) { for (const cv of root.querySelectorAll('canvas[data-trkmap]')) drawTrackMap(cv, cv.dataset.trkmap); }
