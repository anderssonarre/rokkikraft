// Bankartan (den ritade layouten): banan i grus-/asfaltfärg med sin bredd, lisälenkki i rött, startfållan (L), mållinjen (M),
// byggnaderna och flaggposterna. Används i Snabbstart och i Online-rummet. Ingen flygbild – allt ritas ur banans egna data.
// Canvasen ritas om av after() i ui.js: <canvas data-trkmap="banans id">.
import { getTrack } from '../track.js';

export const trackMapLegend = () => `<div class="legend" style="margin-top:6px"><span><i style="background:#d9b88c"></i>Grus (sora)</span><span><i style="background:#7d8b99"></i>Asfalt (kestopäällyste)</span><span><i style="background:#ff3b2f"></i>Lisälenkki</span></div>`;
export const trackMapCanvas = (trackId, cls = '') => `<canvas class="trkmap ${cls}" width="380" height="300" data-trkmap="${trackId}" role="img" aria-label="Karta"></canvas>`;

export function drawTrackMap(cv, trackId) {
  const t = getTrack(trackId); if (!t) return;
  // skarp på mobil: bufferten följer skärmens pixeltäthet, ritningen görs i samma 380 × 300-mått som förut
  const dpr = Math.min(2.5, window.devicePixelRatio || 1), W = 380, H = 300;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; const add = (x, z) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; };
  for (let i = 0; i < t.n; i++) add(t.X[i], t.Z[i]); for (let k = 0; k < t.joker.JM; k++) add(t.joker.JX[k], t.joker.JZ[k]);
  if (t.startChute) { add(t.startChute.x0, t.startChute.z0); add(t.startChute.x1, t.startChute.z1); }
  const pad = 34, s = Math.min((W - pad * 2) / Math.max(40, maxX - minX), (H - pad * 2) / Math.max(40, maxZ - minZ));
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, P = (x, z) => [W / 2 + (x - cx) * s, H / 2 + (z - cz) * s];
  g.lineJoin = 'round'; g.lineCap = 'round';
  // startfållan (L)
  if (t.startChute) { const sc = t.startChute, p0 = P(sc.x0, sc.z0), p1 = P(sc.x1, sc.z1);
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.strokeStyle = '#7d8b99'; g.lineWidth = Math.max(6, (sc.w || 14) * s); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('L', p0[0] - 8, p0[1] - 6); }
  // huvudspåret med sin bredd och grus-/asfaltfärg
  for (let i = 0; i < t.n; i++) { const j = (i + 1) % t.n, p0 = P(t.X[i], t.Z[i]), p1 = P(t.X[j], t.Z[j]), st = t.surfTypeAt ? t.surfTypeAt(i) : t.surface;
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.strokeStyle = st === 'asfalt' ? '#7d8b99' : st === 'is' ? '#a8cbe8' : '#d9b88c';
    g.lineWidth = Math.max(5, (t.hwAt ? t.hwAt(i) * 2 : t.hw * 2) * s); g.stroke(); }
  // lisälenkki (röd)
  g.beginPath(); for (let k = 0; k < t.joker.JM; k++) { const p = P(t.joker.JX[k], t.joker.JZ[k]); k === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); }
  g.strokeStyle = '#ff3b2f'; g.lineWidth = Math.max(4, t.joker.w * s); g.stroke();
  const jm = Math.round(t.joker.Jmid), pm = P(t.joker.JX[jm], t.joker.JZ[jm]);
  g.fillStyle = '#ff6b60'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText('Lisälenkki', pm[0], pm[1] - 8);
  // mållinjen (M)
  const pf = P(t.X[t.finishIdx || 0], t.Z[t.finishIdx || 0]);
  g.fillStyle = '#fff'; g.fillRect(pf[0] - 3, pf[1] - 7, 6, 14); g.fillStyle = '#ffd400'; g.font = 'bold 11px sans-serif'; g.fillText('M', pf[0] + 10, pf[1] - 8);
  // byggnader
  if (t.buildings) { g.font = '9px sans-serif'; for (const b of t.buildings) { const pb = P(b.x, b.z);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(pb[0] - 5, pb[1] - 4, 10, 8); g.fillStyle = '#cfd6de'; g.fillText(b.name.split(' ')[0], pb[0], pb[1] + 13); } }
  // flaggposterna 1–8
  if (t.posts) { g.font = 'bold 9px sans-serif'; for (const fp of t.posts) { const pp = P(fp.x, fp.z);
    g.beginPath(); g.arc(pp[0], pp[1], 6.5, 0, 6.3); g.fillStyle = '#1b222a'; g.fill(); g.strokeStyle = '#ffd400'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#ffd400'; g.fillText(fp.n, pp[0], pp[1] + 3); } }
}
export function drawTrackMaps(root = document) { for (const cv of root.querySelectorAll('canvas[data-trkmap]')) drawTrackMap(cv, cv.dataset.trkmap); }
