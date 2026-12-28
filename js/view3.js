// 3D-vyn: three.js-scen med kuperad terräng, skog, himmel, skuggor och formade bilar.
// three.js (r187, MIT) laddas som global THREE från js/vendor/three-r187.min.js (byggs med tools/three/bygg.sh).
import { ensureTerrain } from './terrain.js';
import { exitNear, EXIT } from './exit.js';
import { Glare, Windshield, windify, gust, SUN_Y, WIND_U } from './weatherfx.js';
import { hash, mulberry } from './gl.js';
import { buildGloves, buildForearm, poseArms, trimDriverArms, ELBOW_GLB, ELBOW_SIMPLE } from './gloves.js';
import * as GFX from './gfx.js';
import { applyVehicleModel, freeTextures, applyLook, lookMaterial, ownLook, poseModelWheels, driverScene, driverStandScene, rimScene, cabinScene, crowdScene, treesScene, makeDriver, DRIVER_HEAD, pitPropScenes } from '../graphics/assets/ModelLoader.js';
import { patchShaders, leafLight, carContactTexture, SunBlob, treeSpots, studioEnvironment } from './ljus.js';
import { PRESETS, roadTextures, terrainTextures, makeEnvironment, grassMaterial, grassGeometry, dustTexture, TrackMarks } from './gfx.js';

const T = () => window.THREE;
// Mark ur en 3D-skanning av banan (trackgeo: ground): flygfoto (img) och bitmaskar i 2 m-rutor för var skanningen täcker (cov),
// var det står träd (trees) och var det växer gräs (veg). Avkodas en gång per bana.
function groundMasks(trk) {
  const G = trk.ground; if (!G) return null; if (trk._gm) return trk._gm;
  const dec = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  const M = { G, nx: G.nx ?? G.n, nz: G.nz ?? G.n, sx: G.sx ?? G.size, sz: G.sz ?? G.size, cell: G.cell, cov: dec(G.cov), trees: dec(G.trees), veg: dec(G.veg) };
  const bit = (A, i, j) => i < 0 || j < 0 || i >= M.nx || j >= M.nz ? 0 : (A[(j * M.nx + i) >> 3] >> (7 - ((j * M.nx + i) & 7))) & 1;
  M.at = (A, x, z) => bit(A, Math.floor((x - G.x0) / M.cell), Math.floor((z - G.z0) / M.cell));
  M.covAt = (x, z) => { const fx = (x - G.x0) / M.cell - 0.5, fz = (z - G.z0) / M.cell - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; // mjuk kant
    return (bit(M.cov, i, j) * (1 - u) + bit(M.cov, i + 1, j) * u) * (1 - v) + (bit(M.cov, i, j + 1) * (1 - u) + bit(M.cov, i + 1, j + 1) * u) * v; };
  return (trk._gm = M);
}
const SPONSORS = ['HITSIPILLI RACING', 'TEAM SORAKUOPPA', 'NAVETTA MOTORSPORT', 'PÄRINÄPOJAT', 'KURARALLI', 'RAUTAKANKI RT', 'LÖYSÄ PULTTI', 'SAUNAN TAKA RACING', 'ROKKIKRAFT'];

// Modellstil per bil: proportioner och typiska drag (utan emblem). nose: box = upprätt, wedge = sluttande kil, shark = framåtlutad nos
const STYLE = {
  mazda626: { L: 4.52, H: 1.37, nose: 'wedge', lights: 'wideRect', grille: 'slot', tails: 'wide', tailT: 'liftback', rub: 1, round: 0.2 },
  passat_rx: { L: 4.67, H: 1.46, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'wide', tailT: 'notch', deck: 0.7, arch: 1, alloy: 1, round: 0.34 },
  passat_vetari: { L: 4.67, H: 1.46, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'wide', tailT: 'notch', deck: 0.7, arch: 1, alloy: 1, round: 0.34 },
  passat_kardaani: { L: 4.67, H: 1.46, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'wide', tailT: 'notch', deck: 0.7, arch: 1, alloy: 1, round: 0.34 },
  passat_k265: { L: 4.67, H: 1.46, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'wide', tailT: 'notch', deck: 0.7, arch: 1, alloy: 1, round: 0.34 },
  mondeo_st: { L: 4.73, H: 1.42, nose: 'wedge', lights: 'slim', grille: 'trapezoid', tails: 'tall', tailT: 'hatch', round: 0.3 },
  mondeo: { L: 4.73, H: 1.42, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'wide', tailT: 'notch', deck: 0.78, round: 0.3 },
  mondeo_j11: { L: 4.73, H: 1.42, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'wide', tailT: 'notch', deck: 0.78, round: 0.3 },
  mazda3: { L: 4.42, H: 1.46, nose: 'wedge', lights: 'slim', grille: 'trapezoid', tails: 'round', tailT: 'hatch', round: 0.32 },
  kadett: { L: 4.25, H: 1.43, nose: 'wedge', lights: 'rect', grille: 'slot', tails: 'tall', tailT: 'hatch', round: 0.26 },
  sunny: { L: 4.48, H: 1.42, nose: 'wedge', lights: 'rect', grille: 'volvo', tails: 'wide', tailT: 'notch', deck: 0.7 },
  civic: { L: 4.71, H: 1.45, nose: 'box', lights: 'rect', grille: 'volvo', tails: 'vertical', tailT: 'wagon', rails: 1, round: 0.12 },
  volvo_j22: { L: 4.71, H: 1.45, nose: 'box', lights: 'rect', grille: 'volvo', tails: 'vertical', tailT: 'wagon', rails: 1, round: 0.12 },
  v940: { L: 4.79, H: 1.44, nose: 'box', lights: 'squareWide', grille: 'volvo', tails: 'vertical', tailT: 'wagon', rails: 1, round: 0.08, bigBumper: 1 },
  volvo_v8_super: { L: 4.79, H: 1.42, nose: 'box', lights: 'squareWide', grille: 'volvo', tails: 'tall', tailT: 'notch', deck: 0.95, round: 0.08, bigBumper: 1 },
  bmw325: { L: 4.43, H: 1.34, nose: 'shark', lights: 'twinRound', grille: 'kidney', tails: 'wide', tailT: 'notch', deck: 0.78, kink: 1, coupe: 1, gtwing: 1, lip: 1, alloy: 1, round: 0.26 },
  v343: { L: 4.2, H: 1.38, nose: 'box', W: 1.6, lights: 'round', grille: 'bars', tails: 'wide', tailT: 'notch', deck: 0.78, round: 0.14 },
  ascona_super: { L: 4.32, H: 1.38, nose: 'box', W: 1.62, lights: 'rect', grille: 'bars', tails: 'wide', tailT: 'notch', deck: 0.8, round: 0.14 },
  sierra: { L: 4.43, H: 1.40, nose: 'wedge', lights: 'rect', grille: 'blackbar', tails: 'wide', tailT: 'notch', deck: 0.7, round: 0.32 },
  sierra_super: { L: 4.46, H: 1.38, nose: 'wedge', lights: 'rect', grille: 'blackbar', tails: 'wide', tailT: 'hatch', wing: 1, round: 0.32 },
  saab9000: { L: 3.98, H: 1.38, nose: 'box', W: 1.57, lights: 'round', grille: 'bars', tails: 'wide', tailT: 'notch', deck: 0.72, round: 0.14 },
  ka: { L: 3.62, H: 1.37, nose: 'wedge', W: 1.64, lights: 'wideRect', grille: 'slot', tails: 'tall', tailT: 'hatch', round: 0.4 },
  starlet_super: { L: 3.7, H: 1.38, nose: 'box', W: 1.54, lights: 'rect', grille: 'bars', tails: 'tall', tailT: 'hatch', round: 0.14 },
  mini_cooper: { L: 3.104, H: 1.36, nose: 'wedge', W: 1.50, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  lancia_fulvia: { L: 3.954, H: 1.24, nose: 'wedge', W: 1.64, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  bmw_m3_e30: { L: 4.341, H: 1.40, nose: 'wedge', W: 1.70, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  fiat_131: { L: 3.999, H: 1.33, nose: 'wedge', W: 1.76, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  escort_rs1800: { L: 4.161, H: 1.42, nose: 'wedge', W: 1.75, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  porsche_911: { L: 4.152, H: 1.27, nose: 'wedge', W: 1.79, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  alpine_a110: { L: 3.818, H: 1.13, nose: 'wedge', W: 1.63, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  lancia_stratos: { L: 3.661, H: 1.11, nose: 'wedge', W: 1.81, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  renault5_turbo: { L: 3.666, H: 1.33, nose: 'wedge', W: 1.78, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  audi_quattro: { L: 4.243, H: 1.37, nose: 'wedge', W: 1.85, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  lancia_s4: { L: 3.956, H: 1.50, nose: 'wedge', W: 1.96, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  peugeot_205: { L: 3.868, H: 1.53, nose: 'wedge', W: 1.85, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  ford_rs200: { L: 4.037, H: 1.37, nose: 'wedge', W: 1.80, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  lancia_delta: { L: 3.902, H: 1.45, nose: 'wedge', W: 1.77, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  toyota_celica: { L: 4.405, H: 1.34, nose: 'wedge', W: 1.82, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  escort_cosworth: { L: 4.250, H: 1.43, nose: 'wedge', W: 1.78, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  subaru_impreza: { L: 4.206, H: 1.34, nose: 'wedge', W: 1.74, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  lancer_evo: { L: 4.397, H: 1.43, nose: 'wedge', W: 1.76, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', round: 0.3 },
  peugeot_206: { L: 4.005, H: 1.37, nose: 'wedge', W: 1.77, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'hatch', round: 0.3 },
  mazda121: { L: 3.80, H: 1.55, nose: 'wedge', W: 1.65, lights: 'rect', grille: 'slot', tails: 'wide', tailT: 'notch', deck: 0.75, round: 0.42 },
  mazda626_gd: { L: 4.515, H: 1.37, nose: 'wedge', W: 1.69, lights: 'rect', grille: 'slat', tails: 'wide', tailT: 'hatch', round: 0.22 },
  corsa_b: { L: 3.73, H: 1.42, nose: 'wedge', W: 1.61, lights: 'rect', grille: 'slot', tails: 'tall', tailT: 'hatch', round: 0.4 },
  racing_puma: { L: 3.98, H: 1.34, nose: 'wedge', W: 1.74, lights: 'round', grille: 'slot', tails: 'round', tailT: 'hatch', round: 0.42 },
  xsara_picasso: { L: 4.28, H: 1.64, nose: 'wedge', lights: 'rect', grille: 'slot', tails: 'tall', tailT: 'wagon', round: 0.38 },
  passat_variant: { L: 4.68, H: 1.50, nose: 'wedge', lights: 'slim', grille: 'slat', tails: 'tall', tailT: 'wagon', rails: 1, arch: 1, alloy: 1, round: 0.34 },
  lada2107: { L: 4.15, H: 1.44, nose: 'box', W: 1.62, lights: 'squareWide', grille: 'bars', tails: 'wide', tailT: 'notch', deck: 0.78, round: 0.08 },
  corolla_dx: { L: 4.05, H: 1.38, nose: 'box', W: 1.61, lights: 'squareWide', grille: 'bars', tails: 'wide', tailT: 'notch', deck: 0.78, round: 0.1 },
  bmw116: { L: 4.23, H: 1.43, nose: 'shark', lights: 'slim', grille: 'kidney', tails: 'wide', tailT: 'hatch', alloy: 1, round: 0.34 },
  bmw_e30: { L: 4.35, H: 1.37, nose: 'shark', W: 1.68, lights: 'twinRound', grille: 'kidney', tails: 'wide', tailT: 'notch', deck: 0.8, coupe: 1, wing: 1, round: 0.12 },
  bmw_e90: { L: 4.52, H: 1.42, nose: 'shark', lights: 'slim', grille: 'kidney', tails: 'wide', tailT: 'notch', deck: 0.75, alloy: 1, round: 0.3 },
};
// Ritningsmått per modell (meter, ungefärliga tillverkardata): L längd, W bredd, H höjd, wb hjulbas, fo överhäng fram,
// belt midjelinje, hoodF huvens framkant, ws/rf/rr/cb = avstånd från främre stötfångaren till vindrutans fot, takets början,
// takets slut och bakrutans/C-stolpens fot
const BP = {
  mazda626: { L: 4.52, W: 1.69, H: 1.37, wb: 2.575, fo: 0.92, belt: 0.90, hoodF: 0.72, ws: 1.46, rf: 2.18, rr: 3.55, cb: 4.30 },
  passat_rx: { L: 4.675, W: 1.74, H: 1.46, wb: 2.70, fo: 0.98, belt: 0.97, hoodF: 0.76, ws: 1.42, rf: 2.24, rr: 3.58, cb: 4.02 },
  passat_vetari: { L: 4.675, W: 1.74, H: 1.46, wb: 2.70, fo: 0.98, belt: 0.97, hoodF: 0.76, ws: 1.42, rf: 2.24, rr: 3.58, cb: 4.02 },
  passat_kardaani: { L: 4.675, W: 1.74, H: 1.46, wb: 2.70, fo: 0.98, belt: 0.97, hoodF: 0.76, ws: 1.42, rf: 2.24, rr: 3.58, cb: 4.02 },
  passat_k265: { L: 4.675, W: 1.74, H: 1.46, wb: 2.70, fo: 0.98, belt: 0.97, hoodF: 0.76, ws: 1.42, rf: 2.24, rr: 3.58, cb: 4.02 },
  mondeo_st: { L: 4.73, W: 1.81, H: 1.42, wb: 2.754, fo: 0.97, belt: 1.00, hoodF: 0.78, ws: 1.50, rf: 2.26, rr: 3.66, cb: 4.36 },
  mondeo: { L: 4.73, W: 1.81, H: 1.42, wb: 2.754, fo: 0.97, belt: 1.00, hoodF: 0.78, ws: 1.50, rf: 2.26, rr: 3.62, cb: 4.08 },
  mondeo_j11: { L: 4.73, W: 1.81, H: 1.42, wb: 2.754, fo: 0.97, belt: 1.00, hoodF: 0.78, ws: 1.50, rf: 2.26, rr: 3.62, cb: 4.08 },
  sunny: { L: 4.48, W: 1.72, H: 1.42, wb: 2.56, fo: 0.92, belt: 0.95, hoodF: 0.74, ws: 1.40, rf: 2.10, rr: 3.42, cb: 3.87 },
  mazda3: { L: 4.42, W: 1.755, H: 1.465, wb: 2.64, fo: 0.94, belt: 0.98, hoodF: 0.76, ws: 1.36, rf: 2.10, rr: 3.66, cb: 4.26 },
  kadett: { L: 4.0, W: 1.66, H: 1.43, wb: 2.606, fo: 0.82, belt: 0.92, hoodF: 0.72, ws: 1.25, rf: 1.96, rr: 3.55, cb: 4.00 },
  civic: { L: 4.71, W: 1.76, H: 1.43, wb: 2.665, fo: 0.98, belt: 0.92, hoodF: 0.78, ws: 1.42, rf: 2.10, rr: 4.46, cb: 4.62 },
  volvo_j22: { L: 4.71, W: 1.76, H: 1.43, wb: 2.665, fo: 0.98, belt: 0.92, hoodF: 0.78, ws: 1.42, rf: 2.10, rr: 4.46, cb: 4.62 },
  v940: { L: 4.79, W: 1.71, H: 1.45, wb: 2.64, fo: 0.99, belt: 0.88, hoodF: 0.82, ws: 1.50, rf: 2.15, rr: 4.56, cb: 4.70 },
  volvo_v8_super: { L: 4.79, W: 1.75, H: 1.41, wb: 2.77, fo: 0.95, belt: 0.88, hoodF: 0.80, ws: 1.50, rf: 2.20, rr: 3.66, cb: 4.02 },
  bmw325: { L: 4.433, W: 1.71, H: 1.366, wb: 2.70, fo: 0.78, belt: 0.88, hoodF: 0.70, ws: 1.46, rf: 2.16, rr: 3.30, cb: 3.86 },
  v343: { L: 4.32, W: 1.67, H: 1.38, wb: 2.518, fo: 0.85, belt: 0.86, hoodF: 0.80, ws: 1.35, rf: 2.00, rr: 3.26, cb: 3.66 },
  ascona_super: { L: 4.32, W: 1.67, H: 1.38, wb: 2.518, fo: 0.85, belt: 0.86, hoodF: 0.80, ws: 1.35, rf: 2.00, rr: 3.26, cb: 3.66 },
  sierra: { L: 4.47, W: 1.70, H: 1.36, wb: 2.61, fo: 0.90, belt: 0.88, hoodF: 0.68, ws: 1.35, rf: 2.05, rr: 3.40, cb: 3.86 },
  sierra_super: { L: 4.43, W: 1.70, H: 1.36, wb: 2.61, fo: 0.90, belt: 0.88, hoodF: 0.68, ws: 1.35, rf: 2.05, rr: 3.56, cb: 4.26 },
  saab9000: { L: 3.98, W: 1.57, H: 1.38, wb: 2.40, fo: 0.70, belt: 0.84, hoodF: 0.80, ws: 1.15, rf: 1.76, rr: 2.96, cb: 3.36 },
  ka: { L: 3.62, W: 1.64, H: 1.37, wb: 2.448, fo: 0.70, belt: 0.92, hoodF: 0.70, ws: 1.08, rf: 1.70, rr: 2.80, cb: 3.40 },
  starlet_super: { L: 3.68, W: 1.52, H: 1.38, wb: 2.30, fo: 0.62, belt: 0.85, hoodF: 0.78, ws: 1.05, rf: 1.60, rr: 3.26, cb: 3.58 },
  mini_cooper: { L: 3.104, W: 1.50, H: 1.36, wb: 2.000, fo: 0.49, belt: 0.84, hoodF: 0.68, ws: 1.13, rf: 1.59, rr: 2.39, cb: 2.85 },
  lancia_fulvia: { L: 3.954, W: 1.64, H: 1.24, wb: 2.328, fo: 0.81, belt: 0.77, hoodF: 0.62, ws: 1.56, rf: 2.09, rr: 3.02, cb: 3.70 },
  bmw_m3_e30: { L: 4.341, W: 1.70, H: 1.40, wb: 2.591, fo: 0.75, belt: 0.87, hoodF: 0.70, ws: 1.58, rf: 2.17, rr: 3.21, cb: 4.09 },
  fiat_131: { L: 3.999, W: 1.76, H: 1.33, wb: 2.435, fo: 0.62, belt: 0.83, hoodF: 0.67, ws: 1.40, rf: 1.96, rr: 2.93, cb: 3.75 },
  escort_rs1800: { L: 4.161, W: 1.75, H: 1.42, wb: 2.478, fo: 0.68, belt: 0.88, hoodF: 0.71, ws: 1.48, rf: 2.05, rr: 3.04, cb: 3.91 },
  porsche_911: { L: 4.152, W: 1.79, H: 1.27, wb: 2.241, fo: 0.91, belt: 0.79, hoodF: 0.64, ws: 1.62, rf: 2.14, rr: 3.03, cb: 3.90 },
  alpine_a110: { L: 3.818, W: 1.63, H: 1.13, wb: 2.098, fo: 0.84, belt: 0.70, hoodF: 0.57, ws: 1.51, rf: 2.00, rr: 2.84, cb: 3.57 },
  lancia_stratos: { L: 3.661, W: 1.81, H: 1.11, wb: 2.090, fo: 0.86, belt: 0.69, hoodF: 0.56, ws: 1.53, rf: 2.01, rr: 2.84, cb: 3.41 },
  renault5_turbo: { L: 3.666, W: 1.78, H: 1.33, wb: 2.411, fo: 0.63, belt: 0.83, hoodF: 0.67, ws: 1.40, rf: 1.96, rr: 2.92, cb: 3.42 },
  audi_quattro: { L: 4.243, W: 1.85, H: 1.37, wb: 2.207, fo: 1.09, belt: 0.85, hoodF: 0.69, ws: 1.79, rf: 2.30, rr: 3.18, cb: 3.99 },
  lancia_s4: { L: 3.956, W: 1.96, H: 1.50, wb: 2.352, fo: 0.77, belt: 0.93, hoodF: 0.75, ws: 1.52, rf: 2.07, rr: 3.01, cb: 3.71 },
  peugeot_205: { L: 3.868, W: 1.85, H: 1.53, wb: 2.552, fo: 0.73, belt: 0.95, hoodF: 0.77, ws: 1.54, rf: 2.13, rr: 3.15, cb: 3.62 },
  ford_rs200: { L: 4.037, W: 1.80, H: 1.37, wb: 2.620, fo: 0.74, belt: 0.85, hoodF: 0.69, ws: 1.58, rf: 2.18, rr: 3.23, cb: 3.79 },
  lancia_delta: { L: 3.902, W: 1.77, H: 1.45, wb: 2.462, fo: 0.78, belt: 0.90, hoodF: 0.72, ws: 1.57, rf: 2.13, rr: 3.12, cb: 3.65 },
  toyota_celica: { L: 4.405, W: 1.82, H: 1.34, wb: 2.519, fo: 0.98, belt: 0.83, hoodF: 0.67, ws: 1.79, rf: 2.37, rr: 3.37, cb: 4.16 },
  escort_cosworth: { L: 4.250, W: 1.78, H: 1.43, wb: 2.561, fo: 0.81, belt: 0.89, hoodF: 0.72, ws: 1.63, rf: 2.22, rr: 3.24, cb: 4.00 },
  subaru_impreza: { L: 4.206, W: 1.74, H: 1.34, wb: 2.431, fo: 0.89, belt: 0.83, hoodF: 0.67, ws: 1.66, rf: 2.22, rr: 3.20, cb: 3.96 },
  lancer_evo: { L: 4.397, W: 1.76, H: 1.43, wb: 2.630, fo: 0.87, belt: 0.89, hoodF: 0.72, ws: 1.71, rf: 2.32, rr: 3.37, cb: 4.15 },
  peugeot_206: { L: 4.005, W: 1.77, H: 1.37, wb: 2.468, fo: 0.80, belt: 0.85, hoodF: 0.69, ws: 1.59, rf: 2.16, rr: 3.14, cb: 3.75 },
  mazda121: { L: 3.80, W: 1.65, H: 1.55, wb: 2.40, fo: 0.67, belt: 0.97, hoodF: 0.73, ws: 0.85, rf: 1.62, rr: 2.85, cb: 3.40 },
  mazda626_gd: { L: 4.515, W: 1.69, H: 1.37, wb: 2.48, fo: 1.00, belt: 0.93, hoodF: 0.78, ws: 1.28, rf: 1.95, rr: 3.45, cb: 4.35 },
  corsa_b: { L: 3.73, W: 1.61, H: 1.42, wb: 2.443, fo: 0.66, belt: 0.90, hoodF: 0.72, ws: 1.05, rf: 1.75, rr: 3.05, cb: 3.55 },
  racing_puma: { L: 3.98, W: 1.74, H: 1.34, wb: 2.446, fo: 0.80, belt: 0.92, hoodF: 0.66, ws: 1.28, rf: 1.90, rr: 3.05, cb: 3.70 },
  xsara_picasso: { L: 4.276, W: 1.751, H: 1.637, wb: 2.76, fo: 0.82, belt: 1.02, hoodF: 0.78, ws: 1.00, rf: 1.75, rr: 3.95, cb: 4.15 },
  passat_variant: { L: 4.68, W: 1.74, H: 1.50, wb: 2.703, fo: 0.98, belt: 0.97, hoodF: 0.76, ws: 1.42, rf: 2.24, rr: 4.40, cb: 4.58 },
  lada2107: { L: 4.145, W: 1.62, H: 1.44, wb: 2.424, fo: 0.82, belt: 0.88, hoodF: 0.80, ws: 1.30, rf: 1.95, rr: 3.20, cb: 3.60 },
  corolla_dx: { L: 4.05, W: 1.61, H: 1.38, wb: 2.40, fo: 0.78, belt: 0.86, hoodF: 0.78, ws: 1.25, rf: 1.92, rr: 3.12, cb: 3.52 },
  bmw116: { L: 4.227, W: 1.751, H: 1.43, wb: 2.66, fo: 0.72, belt: 0.92, hoodF: 0.72, ws: 1.45, rf: 2.15, rr: 3.55, cb: 4.05 },
  bmw_e30: { L: 4.345, W: 1.68, H: 1.37, wb: 2.565, fo: 0.82, belt: 0.86, hoodF: 0.72, ws: 1.40, rf: 2.05, rr: 3.25, cb: 3.70 },
  bmw_e90: { L: 4.52, W: 1.817, H: 1.421, wb: 2.76, fo: 0.82, belt: 0.98, hoodF: 0.72, ws: 1.50, rf: 2.25, rr: 3.62, cb: 4.05 },
};
// Arvids Tripo-bilar och bussen: formen (som syns innan 3D-modellen har laddats) lånas från en liknande bil och sträcks till
// fordonets riktiga längd (L) och bredd (W); H skalar också höjden (bussen)
for (const [id, base, L, W, H] of [['mazda3_v365', 'mazda3', 4.42, 1.76], ['passat_v65', 'passat_vetari', 4.67, 1.74], ['volvo_v215', 'volvo_j22', 4.71, 1.80],
  ['golf_243', 'mazda3', 4.02, 1.70], ['passat_manda', 'passat_variant', 4.68, 1.74], ['ka_kaj', 'ka', 3.62, 1.64], ['passat_k165', 'passat_variant', 4.68, 1.74],
  ['sierra_215', 'sierra', 4.43, 1.70], ['omega_163', 'v940', 4.82, 1.79], ['passat_ruinen', 'passat_variant', 4.68, 1.74], ['volvo740_s233', 'volvo_v8_super', 4.79, 1.75],
  ['flixbus', 'v940', 12.1, 3.1, 3.9], ['mazda626_vit', 'mazda626_gd', 4.50, 1.69], ['mazda626_coupe', 'mazda626_gd', 4.50, 1.69], ['primera_p11', 'sunny', 4.52, 1.715],
  ['primera_hatch', 'sunny', 4.43, 1.715],
  ['audi_a6_v8', 'v940', 4.933, 1.855]]) {
  const b = BP[base], k = L / b.L, h = H ? H / b.H : 1;
  BP[id] = { ...b, L, W, wb: b.wb * k, fo: b.fo * k, ws: b.ws * k, rf: b.rf * k, rr: b.rr * k, cb: b.cb * k, H: b.H * h, belt: b.belt * h, hoodF: b.hoodF * h };
  STYLE[id] = { ...STYLE[base], L, H: (STYLE[base].H || b.H) * h };
}
function carStyle(model, body) {
  const b = STYLE[model] || { L: body === 'wagon' ? 4.5 : body === 'sedan' ? 4.3 : 3.95, H: 1.39, nose: 'wedge', lights: 'rect', grille: 'slot', tails: 'wide', tailT: body === 'wagon' ? 'wagon' : body === 'sedan' ? 'notch' : 'hatch', deck: 0.75 };
  const st = { W: 1.68, round: 0.22, deck: 0.75, belt: 0.92, ...b };
  const bp = BP[model]; if (bp) { st.bp = bp; st.L = bp.L; st.W = bp.W; st.H = bp.H; st.belt = bp.belt; }
  st.hood = st.nose === 'box' ? 1.2 : st.nose === 'shark' ? 1.3 : 1.25; st.rake = st.nose === 'box' ? 0.48 : st.nose === 'shark' ? 0.62 : 0.72;
  return st;
}
// Rundade hörn på en polygonprofil (mjukare karossformer)
function roundShape(pts, r) { const THREE = T(), s = new THREE.Shape(), n = pts.length;
  const at = (a, b, d) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, k = Math.min(d, L / 2.2) / L; return [a[0] + dx * k, a[1] + dy * k]; };
  for (let i = 0; i < n; i++) { const p = pts[i], prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n], a = at(p, prev, r), b = at(p, next, r);
    if (i === 0) s.moveTo(a[0], a[1]); else s.lineTo(a[0], a[1]); s.quadraticCurveTo(p[0], p[1], b[0], b[1]); }
  s.closePath(); return s; }
// Nascar-nät (verkko): svarta remmar i rutnät, genomskinligt mellan
let _netMat = null;
function netMat() { const THREE = T(); if (_netMat) return _netMat;
  const tex = canvasTex(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#0d0d0f'; g.lineWidth = 7;
    for (let x = 4; x <= w; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 4; y <= h; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.lineWidth = 12; g.strokeRect(3, 3, w - 6, h - 6); });
  return _netMat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }); }
function canvasTex(w, h, draw, repeat) { const THREE = T(), c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; }
// gråskalebrus som multipliceras med hörnfärgen: ger grus-, asfalt- och gräsyta
function noiseTex(seed, lo, hi, streak) { return canvasTex(256, 256, (g, w, h) => { const r = mulberry(seed), im = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = lo + (hi - lo) * r(); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v * 255; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
  if (streak) { g.globalAlpha = 0.10; for (let k = 0; k < 40; k++) { g.fillStyle = r() > 0.5 ? '#000' : '#fff'; g.fillRect(r() * w, 0, 1 + r() * 5, h); } g.globalAlpha = 1; }
  g.filter = 'blur(0.6px)'; g.drawImage(g.canvas, 0, 0); }, true); }
const bannerTex = (txt, bg, fg) => canvasTex(512, 96, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = '900 54px "Arial Narrow", Impact, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 3, w - 30); });

let _tyreG = null, _rimM = null, _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  return (_glowTex = canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,245,215,1)');
    gr.addColorStop(0.32, 'rgba(255,135,35,0.78)');
    gr.addColorStop(0.68, 'rgba(220,42,10,0.22)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }));
}
// Delade detaljmaterial för bilarna (skapas en gång)
let _det = null;
// Däck med rundad profil runt axeln z (hjulets lokala system, radie 0,31, bredd 0,21): grupp 0 = slitbanan (mönstertexturen), grupp 1 = sidoväggarna
function tyreGeo(THREE) {
  const P = [[0.197, -0.097], [0.222, -0.106], [0.252, -0.112], [0.281, -0.108], [0.299, -0.096], [0.308, -0.082], [0.311, -0.05], [0.312, 0], [0.311, 0.05], [0.308, 0.082], [0.299, 0.096], [0.281, 0.108], [0.252, 0.112], [0.222, 0.106], [0.197, 0.097]];
  const tread = j => j >= 5 && j < 9, S = 48, pos = [], nor = [], uv = [], idx = [];
  const N = P.map((p, j) => { const a = P[Math.max(0, j - 1)], b = P[Math.min(P.length - 1, j + 1)], tr = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tr, tz); return [tz / l, -tr / l]; }); // utåtriktad normal i (r, z)
  for (let j = 0; j < P.length; j++) for (let i = 0; i <= S; i++) { const a = i / S * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), [r, z] = P[j], [nr, nz] = N[j];
    pos.push(r * c, r * s, z); nor.push(nr * c, nr * s, nz); uv.push(i / S, Math.min(1, Math.max(0, (P[j][1] + 0.082) / 0.164))); }
  const g = new THREE.BufferGeometry(); let start = 0;
  for (const want of [true, false]) { const n0 = idx.length;
    for (let j = 0; j < P.length - 1; j++) { if (tread(j) !== want) continue; for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    g.addGroup(start, idx.length - n0, want ? 0 : 1); start = idx.length; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const disc = new THREE.CylinderGeometry(0.15, 0.15, 0.022, 28); disc.rotateX(Math.PI / 2);
  return { tyre: g, disc };
}
function detMats() { const THREE = T(); if (_det) return _det;
  const tread = canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#151517'; g.fillRect(0, 0, w, h); g.fillStyle = '#2c2c30'; for (let x = 0; x < w; x += 8) { g.fillRect(x, 0, 4, h * 0.45); g.fillRect(x + 4, h * 0.55, 4, h * 0.45); } });
  tread.wrapS = THREE.RepeatWrapping; tread.repeat.set(4, 1);
  const plate = canvasTex(256, 56, (g, w, h) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d3f9a'; g.fillRect(0, 0, 30, h); g.fillStyle = '#ffd400'; g.font = '700 12px Arial'; g.textAlign = 'center'; g.fillText('FIN', 15, h - 8);
    g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3); g.fillStyle = '#111'; g.font = '900 40px "Arial Narrow", Arial'; g.fillText('RKK-' + (100 + Math.floor(Math.random() * 899)), 143, 43, 210); });
  const sun = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#0e1a3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 40px "Arial Narrow", Impact, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ROKKIKRAFT', w / 2, h / 2 + 2); });
  const door = SPONSORS.map(t => canvasTex(256, 48, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = '900 30px "Arial Narrow", Impact, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 2, w - 12); }));
  _det = { tread: new THREE.MeshStandardMaterial({ map: tread, roughness: 0.95 }), side: new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.8 }),
    plate: new THREE.MeshBasicMaterial({ map: plate }), sun: new THREE.MeshBasicMaterial({ map: sun, side: THREE.DoubleSide }), door: door.map(t => new THREE.MeshBasicMaterial({ map: t, transparent: true })),
    seam: new THREE.MeshBasicMaterial({ color: 0x0b0b0c }), red: new THREE.MeshLambertMaterial({ color: 0xd0201a }), flap: new THREE.MeshLambertMaterial({ color: 0x101012 }) };
  return _det; }

// Förarvyn: bilens kaross (huven och dörrarna runt kupén) ligger så här långt till höger om kupén och ögat, så att föraren
// sitter ute vid vänster dörr som i en riktig bil (ögat är 0,31 m till vänster om kupéns mitt, och 0,41 m från bilens mitt)
const SEAT_Z = 0.10;
// Lampornas styrka: three.js räknar sedan r155 med fysiska ljusenheter, där en matt yta delar ljuset med π. Värdena i spelet är
// inställda för det gamla sättet, så de räknas om här.
const LJUS = Math.PI;

// three.js r187 kräver WebGL 2 (iPhone: iOS 15 eller nyare). Kontrolleras innan ett lopp startar.
let _gl2 = null;
export function canDraw3D() {
  if (_gl2 == null) { try { const g = document.createElement('canvas').getContext('webgl2'); _gl2 = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { _gl2 = false; } }
  return _gl2;
}

export class View3 {
  constructor(canvas, trk, opt = {}) {
    const THREE = T(); this.ok = !!THREE; if (!THREE) return;
    ensureTerrain(trk); this.trk = trk; this.blurLvl = opt.blur ?? 1; this.level = opt.level ?? (opt.quality ? 2 : 0); const P = this.P = PRESETS[this.level]; this.q = this.level >= 1 ? 1 : 0; this.winter = trk.winter; this.canvas = canvas; this.dyn = 1; this.autoQ = !!opt.auto;
    const R = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping;
    R.shadowMap.enabled = P.smap > 0; R.shadowMap.type = THREE.PCFShadowMap; R.autoClear = false; this.aniso = Math.min(P.aniso, R.capabilities.getMaxAnisotropy());
    this.res = opt.res || 'auto';
    const S = this.scene = new THREE.Scene(), w = this.winter;
    const wx = this.weather = opt.weather || 'sol', grey = wx === 'mulet' || wx === 'regn' || wx === 'dimma' || wx === 'sno', wet = wx === 'regn';
    // Väderpaletter: varm nordisk eftermiddagssol med långa skuggor, dramatiskt mulen himmel, regn med våt vägreflektion m.m.
    const wp = wx === 'regn' ? {
      hor: w ? 0x8d97a2 : 0x7b8691, zen: w ? 0x56616d : 0x45505c,
      fogN: 36, fogF: 430, sun: [0.34, 0.74, 0.56], sunCol: 0xc2d2e2, sunI: 0.44,
      hemiSky: 0x99a9ba, hemiGnd: w ? 0x626b75 : 0x353c42, hemiI: 0.78,
      gnd: w ? 0x727c88 : 0x262d32, exp: 1.06, sRad: 4.8, wind: [2.8, 1.5], dustTint: [0.76, 0.79, 0.84],
    } : wx === 'mulet' ? {
      hor: w ? 0xbcc5cf : 0xa3adb8, zen: w ? 0x778492 : 0x5d6876,
      fogN: 68, fogF: 640, sun: [0.42, 0.68, 0.58], sunCol: 0xdce4ee, sunI: 0.58,
      hemiSky: 0xb6c4d2, hemiGnd: w ? 0x7d8896 : 0x464a42, hemiI: 0.74,
      gnd: w ? 0x86909c : 0x343830, exp: 1.10, sRad: 4.2, wind: [2.1, 1.1], dustTint: [0.86, 0.88, 0.90],
    } : wx === 'dimma' ? {
      hor: w ? 0xcfd6dd : 0xc2cbd2, zen: w ? 0x9aa7b4 : 0x93a2ae,
      fogN: 16, fogF: 210, sun: [0.48, 0.56, 0.54], sunCol: 0xebe8e0, sunI: 0.46,
      hemiSky: 0xc8d2da, hemiGnd: w ? 0x8e98a4 : 0x565b50, hemiI: 0.76,
      gnd: w ? 0x96a0ac : 0x484d42, exp: 1.08, sRad: 5.0, wind: [0.8, 0.4], dustTint: [0.90, 0.91, 0.92],
    } : wx === 'sno' ? {
      hor: 0xd5dde6, zen: 0x8c9bad,
      fogN: 38, fogF: 450, sun: [0.44, 0.58, 0.56], sunCol: 0xeaf2fc, sunI: 0.56,
      hemiSky: 0xdce6f2, hemiGnd: 0x96a4b4, hemiI: 0.80,
      gnd: 0x9eaab8, exp: 1.10, sRad: 4.0, wind: [2.4, 1.3], dustTint: [0.94, 0.96, 1.0],
    } : {
      hor: w ? 0xdde7f3 : 0xc8daea, zen: w ? 0x4c7bb6 : 0x1e56a8,
      fogN: w ? 105 : 115, fogF: w ? 880 : 1150, sun: w ? [0.74, 0.34, 0.54] : [0.72, 0.42, 0.55],
      sunCol: w ? 0xfff0d4 : 0xffe2b2, sunI: w ? 1.04 : 1.24,
      hemiSky: w ? 0xd8e8ff : 0xbad7ff, hemiGnd: w ? 0x92a0b2 : 0x64543c, hemiI: w ? 0.62 : 0.56,
      gnd: w ? 0x98a4b2 : 0x423d28, exp: 1.15, sRad: this.level >= 2 ? 1.8 : 2.5, wind: [1.5, 0.8], dustTint: [1.10, 1.01, 0.90],
    };
    // Tid på dygnet: flyttar solen och färgar om ljuset (morgon = låg kall sol + dis, kväll = låg gyllene sol, skymning = blå timme)
    const tod = this.tod = opt.tod || 'dag';
    this.farLight = null; const lum = () => { const S0 = new THREE.Color(wp.sunCol), H0 = new THREE.Color(wp.hemiSky), G0 = new THREE.Color(wp.hemiGnd); return ['r', 'g', 'b'].map(k => S0[k] * wp.sunI * 0.32 + (H0[k] * 0.7 + G0[k] * 0.3) * wp.hemiI); };
    if (tod !== 'dag') { const L0 = lum();
      const C = h => new THREE.Color(h), mix = (a, b, t) => C(a).lerp(C(b), t).getHex(), sunny = !grey;
      const M = {
        morgon: { sunY: 0.20, sunRot: -1.9, sunCol: 0xffd9b0, sunK: 0.82, hor: 0xf2d6c4, zen: 0x6f8fbf, t: 0.45, hemiK: 1.12, fogK: 0.62, exp: 1.2 },
        kvall: { sunY: 0.14, sunRot: 1.7, sunCol: 0xffa458, sunK: 1.6, hor: 0xffb070, zen: 0x4a6aa4, t: 0.62, hemiK: 1.05, fogK: 0.85, exp: 1.24 },
        skymning: { sunY: 0.035, sunRot: 2.1, sunCol: 0xff7a4a, sunK: 0.34, hor: 0xd9877a, zen: 0x1c2550, t: 0.75, hemiK: 0.7, fogK: 0.7, exp: 1.36 },
        natt: { sunY: 0.42, sunRot: 1.2, sunCol: 0xa9c0ff, sunK: 0.42, hor: 0x26345f, zen: 0x050a20, t: 0.93, hemiK: w ? 0.5 : 0.85, fogK: 0.75, exp: w ? 1.2 : 1.5 }, // bara i event: månsken och stjärnor
      }[tod];
      if (M) {
        const a0 = Math.atan2(wp.sun[2], wp.sun[0]) + M.sunRot, rr = Math.sqrt(1 - M.sunY * M.sunY);
        wp.sun = [Math.cos(a0) * rr, M.sunY, Math.sin(a0) * rr];
        const night = tod === 'natt', t = sunny || night ? M.t : M.t * 0.5;
        wp.sunCol = mix(wp.sunCol, M.sunCol, night ? 1 : sunny ? 0.85 : 0.4); wp.sunI *= M.sunK;
        wp.hor = mix(wp.hor, M.hor, t); wp.zen = mix(wp.zen, M.zen, t);
        wp.hemiSky = mix(wp.hemiSky, M.zen, t * 0.6); wp.hemiI *= M.hemiK; wp.gnd = mix(wp.gnd, 0x1a1c24, night ? 0.8 : tod === 'skymning' ? 0.5 : 0.15);
        wp.fogN *= M.fogK; wp.fogF *= M.fogK; wp.exp = Math.max(wp.exp, M.exp); wp.sRad *= 1.3;
        this.farLight = lum().map((v, i) => Math.min(1.25, v / L0[i])); // hur mycket ljuset skiljer sig från dagsljuset
      }
    }
    // finsk sol: lägre än man tror (vintern ännu lägre), riktningen varierar per bana – låg sol ger långa skuggor och kan blända
    { const sy = tod === 'dag' ? (w ? SUN_Y.vinter : SUN_Y.sommar) : SUN_Y[tod] ?? wp.sun[1], h = hash(trk.id + 'sun') % 1000 / 1000;
      const a0 = Math.atan2(wp.sun[2], wp.sun[0]) + (tod === 'dag' ? (h - 0.5) * 1.6 : 0), rr = Math.sqrt(1 - sy * sy); wp.sun = [Math.cos(a0) * rr, sy, Math.sin(a0) * rr];
      if (wx === 'sol') { wp.sunI *= 1.12; wp.hemiI *= 0.9; } }
    R.toneMappingExposure = wp.exp; this.exp0 = wp.exp;
    this.windBase = wp.wind.slice(); this.wind = wp.wind.slice(); this.windU = WIND_U; WIND_U.uWind.value = new THREE.Vector3(wp.wind[0], wp.wind[1], 0);
    this.windAmp = wx === 'regn' ? 0.075 : wx === 'sno' ? 0.06 : wx === 'mulet' ? 0.05 : wx === 'dimma' ? 0.015 : 0.035;
    const horizon = new THREE.Color(wp.hor), zenith = new THREE.Color(wp.zen);
    S.fog = new THREE.Fog(horizon, wp.fogN, wp.fogF); // atmosfäriskt dis ger djup
    { const d = new THREE.Vector3(...wp.sun).normalize(), c = horizon.clone().lerp(new THREE.Color(wp.sunCol), 0.7); // diset lyser upp mot solen
      patchShaders(wx === 'sol' && this.level > 0 ? { dir: [d.x, d.y, d.z], col: [c.r * 1.12, c.g * 1.08, c.b], k: tod === 'dag' ? 0.5 : 0.7 } : null); }
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.08, 4000);
    // 3D-himmelkupol med atmosfärisk solgloria, horisontgradient och belysta moln (via gfx.js makeSkyDome med fallback)
    const sunDir = this.sunDir = new THREE.Vector3(...wp.sun).normalize();
    const skySun = grey ? new THREE.Vector3(wp.sun[0], -0.35, wp.sun[2]).normalize() : sunDir;
    const sky = typeof GFX.makeSkyDome === 'function'
      ? GFX.makeSkyDome(zenith, horizon, skySun, w)
      : this._fallbackSkyDome(zenith, horizon, skySun, w, grey);
    if (sky?.material?.uniforms?.uCloud) {
      sky.material.uniforms.uCloud.value = wx === 'regn' ? 0.94 : wx === 'mulet' ? 0.85 : wx === 'sno' ? 0.88 : wx === 'dimma' ? 0.78 : w ? 0.36 : 0.42;
    }
    this.sky = sky; S.add(sky);
    if (P.env || wet) {
      const env = makeEnvironment(R, zenith, horizon, grey ? new THREE.Vector3(0.25, 0.88, 0.35).normalize() : sunDir, new THREE.Color(wp.gnd));
      if (env) S.environment = env;
    }
    this.hemi = new THREE.HemisphereLight(wp.hemiSky, wp.hemiGnd, wp.hemiI * LJUS);
    S.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(wp.sunCol, wp.sunI * LJUS); sun.castShadow = P.smap > 0;
    if (wx === 'sol') this.glare = new Glare(this, wp.sunCol); // bländning när man kör mot den låga solen
    if (wx === 'regn' || wx === 'sno') { // nederbörd: partiklar som följer kameran
      const N = [1200, 2200, 3500, 5000][this.level], g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) pos[i] = (Math.random() - 0.5) * 60;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.precip = new THREE.Points(g, new THREE.PointsMaterial({ color: wx === 'sno' ? 0xffffff : 0xb2c2d4, size: wx === 'sno' ? 0.13 : 0.065, transparent: true, opacity: wx === 'sno' ? 0.9 : 0.58, depthWrite: false }));
      this.precip.frustumCulled = false; S.add(this.precip); this.precipV = wx === 'sno' ? 1.8 : 16.5;
    }
    const sc = sun.shadow.camera, sr = P.shadowR; sc.left = -sr; sc.right = sr; sc.top = sr; sc.bottom = -sr; sc.near = 1; sc.far = 440; sun.shadow.mapSize.set(P.smap || 512, P.smap || 512); sun.shadow.radius = wp.sRad; sun.shadow.bias = -0.00045; sun.shadow.normalBias = 0.03; this.shR = sr; sc.layers.enable(1); /* lager 1: skuggan av spelarens bil i full detalj (den lätta modellen) */
    S.add(sun); S.add(sun.target);
    this.flags = [];
    this.buildTerrain(); this.buildTrack(); this.buildForest(); this.buildProps(); this.buildDetails(); this.buildGrass(); this.buildClouds(); if (trk.exit) { this.clearExit(); this.buildExit(); } this.marks = new TrackMarks(S, P.marks, w);
    S.traverse(o => { if (o.isInstancedMesh && !o.userData.chunk) o.frustumCulled = false; }); // utspridda instanser: rita alltid (deras geometri ligger vid origo)
    // fylliga dammoln: mjuk vinddrift, stabil rullrotation och solbelyst volymkänsla
    const pg = this.pGeo = new THREE.BufferGeometry(), N = this.pMax = P.parts;
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    pg.setAttribute('col', new THREE.BufferAttribute(new Float32Array(N * 4), 4));
    pg.setAttribute('sz', new THREE.BufferAttribute(new Float32Array(N), 1));
    pg.setAttribute('rot', new THREE.BufferAttribute(new Float32Array(N), 1));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { sc: { value: 600 }, tx: { value: dustTexture() }, sunc: { value: new THREE.Color(...wp.dustTint) }, amb: { value: new THREE.Color(wp.hemiSky).multiplyScalar(0.85) } },
      vertexShader: 'attribute vec4 col;attribute float sz;attribute float rot;varying vec4 c;varying float vRot;uniform float sc;void main(){c=col;vRot=rot;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=min(sz*sc/max(0.15,-mv.z),920.0);gl_Position=projectionMatrix*mv;}',
      fragmentShader: 'uniform sampler2D tx;uniform vec3 sunc;uniform vec3 amb;varying vec4 c;varying float vRot;void main(){vec2 p=gl_PointCoord-0.5;float cs=cos(vRot),sn=sin(vRot);vec2 uv=vec2(cs*p.x-sn*p.y,sn*p.x+cs*p.y)+0.5;float a=texture2D(tx,uv).a*2.6;float d=length(p)*2.0;float topLight=clamp(1.0-gl_PointCoord.y,0.0,1.0);vec3 lit=mix(amb*0.76,sunc,0.38+0.62*topLight);vec3 col=c.rgb*lit;float alpha=c.a*a*smoothstep(1.0,0.22,d);if(alpha<0.004)discard;gl_FragColor=vec4(col,min(0.88,alpha));}',
    });
    this.pMat = pm; this.points = new THREE.Points(pg, pm); this.points.frustumCulled = false; S.add(this.points);
    // kupén ritas i en egen scen ovanpå
    // kupéns ljus: ljuset studsar in genom rutorna, så innertaket och brädans undersida får lite ljus underifrån
    this.cock = new THREE.Scene(); // kupén får samma ljus som banan: himlens färg, och solens riktning och färg
    { const W1 = new THREE.Color(0xffffff), sunny = wx === 'sol', dark = tod === 'natt' ? 0.5 : tod === 'skymning' ? 0.72 : grey ? 0.98 : 1, hs = new THREE.Color(wp.hemiSky).lerp(W1, 0.55);
      this.cock.add(new THREE.HemisphereLight(hs, 0x7c797e, 0.72 * dark * LJUS)); const cl = new THREE.DirectionalLight(new THREE.Color(wp.sunCol).lerp(W1, 0.5), (sunny ? 0.58 : 0.36) * dark * LJUS);
      cl.position.set(sunDir.x, Math.max(0.45, sunDir.y), sunDir.z); this.cock.add(cl); }
    this.cars = [];
    // grussprut: tydliga runda grusstenar / snöklumpar från hjulen med storleks- och nyansvariation
    { const sg = this.sGeo = new THREE.BufferGeometry(), M = this.sMax = Math.round(P.parts * 0.8);
      sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3));
      sg.setAttribute('sz', new THREE.BufferAttribute(new Float32Array(M), 1));
      sg.setAttribute('col', new THREE.BufferAttribute(new Float32Array(M * 3), 3));
      const sm = this.sMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: true,
        uniforms: { sc: { value: 600 } },
        vertexShader: 'attribute float sz;attribute vec3 col;varying vec3 vCol;uniform float sc;void main(){vCol=col;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=clamp(sz*sc/max(0.25,-mv.z),2.0,18.0);gl_Position=projectionMatrix*mv;}',
        fragmentShader: 'varying vec3 vCol;void main(){vec2 p=gl_PointCoord-0.5;float r=dot(p,p);if(r>0.25)discard;float shade=0.72+0.42*(0.5-p.y);gl_FragColor=vec4(vCol*shade,1.0);}',
      });
      this.stones = new THREE.Points(sg, sm); this.stones.frustumCulled = false; S.add(this.stones); }
    // plåtgnistor vid bilkollisioner: glödande hastighetsstreck (LineSegments)
    { const spMax = this.sparkMax = [64, 120, 200, 280][this.level];
      const spg = this.sparkGeo = new THREE.BufferGeometry();
      spg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(spMax * 6), 3));
      spg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(spMax * 6), 3));
      spg.setDrawRange(0, 0);
      this.sparks = new THREE.LineSegments(spg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.sparks.frustumCulled = false; this.sparks.renderOrder = 3; S.add(this.sparks);
      this.sparkList = []; }
  }
  // Reserv-himmelkupol om gfx.js ännu inte exporterar makeSkyDome
  _fallbackSkyDome(zenith, horizon, sunDir, winter, grey) {
    const THREE = T();
    return new THREE.Mesh(new THREE.SphereGeometry(3200, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: zenith.clone() }, hor: { value: horizon.clone() }, sun: { value: sunDir.clone() },
        uTime: { value: 0 }, uCloud: { value: grey ? 0.78 : winter ? 0.34 : 0.42 },
      },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun;uniform float uTime,uCloud;
        float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),f.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),f.x),f.y);}
        float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*n2(p);p*=2.04;a*=0.5;}return v;}
        void main(){
          vec3 dir=normalize(d);float h=clamp(dir.y,0.0,1.0);
          vec3 c=mix(hor,top,pow(h,0.52));
          float sunUp=step(-0.05,sun.y);
          float s=max(dot(dir,normalize(sun)),0.0)*sunUp;
          float mie=pow(s,6.0)*0.22+pow(s,48.0)*0.32+pow(s,420.0)*1.9;
          vec3 sunCol=vec3(1.0,0.88,0.68);
          c+=sunCol*mie*(1.0-0.55*uCloud);
          if(dir.y>0.02){
            vec2 uv=dir.xz/(dir.y+0.18)*1.35+vec2(uTime*0.008,uTime*0.004);
            float cl=fbm(uv*1.6+fbm(uv*0.9)*0.8);
            float mask=smoothstep(0.56-uCloud*0.26,0.82-uCloud*0.18,cl)*smoothstep(0.02,0.22,dir.y);
            vec3 clCol=mix(hor*0.86,vec3(1.0,0.97,0.92),0.55+0.45*pow(s,3.0));
            c=mix(c,clCol,mask*(0.42+0.35*uCloud));
          }
          c=mix(hor,c,smoothstep(-0.02,0.12,dir.y));
          gl_FragColor=vec4(c,1.0);
        }`,
    }));
  }
  hAt(x, z) { return this.trk.heightAt(x, z); }
  // Exakt höjd på det ritade terrängnätets triangel i (x, z) – så inget längs sidorna någonsin svävar över marken
  meshH(x, z) {
    const g = this._tg;
    if (!g) return this.trk.heightAt(x, z);
    const fx = (x - g.ox) / g.cell, fz = (z - g.oz) / g.cell;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix < 0 || ix >= g.nx || iz < 0 || iz >= g.nz) return this.trk.heightAt(x, z);
    const u = fx - ix, v = fz - iz, stride = g.nx + 1, a = iz * stride + ix, c = a + stride, P = g.pos;
    const ya = P[a * 3 + 1], yb = P[(a + 1) * 3 + 1], yc = P[c * 3 + 1], yd = P[(c + 1) * 3 + 1];
    return u + v <= 1 ? ya + u * (yb - ya) + v * (yc - ya) : yd + (1 - u) * (yc - yd) + (1 - v) * (yb - yd);
  }

  buildTerrain() { const THREE = T(), trk = this.trk, b = trk.bbox, w = this.winter, margin = 620, cell = this.P.cell;
    const nx = Math.ceil((b.x1 - b.x0 + 2 * margin) / cell), nz = Math.ceil((b.z1 - b.z0 + 2 * margin) / cell), ox = b.x0 - margin, oz = b.z0 - margin;
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3), col = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2), o = {}; let k = 0;
    const GM = w ? null : groundMasks(trk), gw = GM?.G.img ? new Float32Array((nx + 1) * (nz + 1)) : null; // markfotot (bara Kouvolas skanning) bara på sommaren
    const grassA = w ? [0.93, 0.95, 0.98] : [0.30, 0.47, 0.20], grassB = w ? [0.86, 0.90, 0.96] : [0.40, 0.52, 0.22], dirt = w ? [0.90, 0.93, 0.97] : [0.50, 0.42, 0.30], rock = w ? [0.62, 0.66, 0.72] : [0.42, 0.44, 0.47], snow = [0.96, 0.97, 1.0];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) { const x = ox + i * cell, z = oz + j * cell; trk.heightAt(x, z, o);
      if (gw) { const t = Math.min(1, Math.max(0, (o.d - 3.5) / 6)); gw[k] = GM.covAt(x, z) * t * t * (3 - 2 * t); } // inte närmast vägen: där är spelets egen vägkant
      const y = o.d < 0 ? o.h - 0.22 : o.h - Math.max(0, 0.22 * (1 - o.d / 3)); pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; uv[k * 2] = x / 18; uv[k * 2 + 1] = z / 18;
      const nz2 = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2) * Math.sin(z * 0.052 + 1.3); let c = [grassA[0] + (grassB[0] - grassA[0]) * nz2, grassA[1] + (grassB[1] - grassA[1]) * nz2, grassA[2] + (grassB[2] - grassA[2]) * nz2];
      const near = Math.max(0, 1 - o.d / (trk.verge + 3.5)); if (near > 0) c = c.map((v, q) => v + (dirt[q] - v) * Math.min(1, near * 1.4));
      if (o.h > 26) { const t = Math.min(1, (o.h - 26) / 22); c = c.map((v, q) => v + (rock[q] - v) * t); } if (o.h > 58) { const t = Math.min(1, (o.h - 58) / 14); c = c.map((v, q) => v + (snow[q] - v) * t); }
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2]; }
    // Håll alla terrängceller som rör körbanan (huvudspår, lisälenkki & startfålla) under vägytan så vallar aldrig skär in på vägen
    const clampCell = (x, z, maxY) => {
      const ix = Math.floor((x - ox) / cell), iz = Math.floor((z - oz) / cell);
      for (let dj = 0; dj <= 1; dj++) for (let di = 0; di <= 1; di++) {
        const ci = ix + di, cj = iz + dj;
        if (ci < 0 || ci > nx || cj < 0 || cj > nz) continue;
        const p = (cj * (nx + 1) + ci) * 3 + 1;
        if (pos[p] > maxY) pos[p] = maxY;
      }
    };
    const wStep = Math.min(2.5, cell * 0.45);
    if (trk.exit) for (const p of [...trk.exit.pts, ...(trk.exit.start?.pts || [])]) for (let q = -1; q <= 1; q += 0.5) clampCell(p.x + q * (EXIT.hw + 0.6), p.z, p.y - 0.12), clampCell(p.x, p.z + q * (EXIT.hw + 0.6), p.y - 0.12);
    { const F = trk.exit?.field; if (F) for (let u = -F.L / 2; u <= F.L / 2; u += 2) for (let v = -F.W / 2; v <= F.W / 2; v += 2) clampCell(F.x + F.ux * u + F.vx * v, F.z + F.uz * u + F.vz * v, F.y - 0.12); }
    for (let i = 0; i < trk.n; i++) {
      const hwi = trk.hwAt(i) + 0.8, yLim = trk.Y[i] - 0.22;
      for (let lat = -hwi; lat <= hwi + 1e-3; lat = Math.min(hwi, lat + wStep)) {
        clampCell(trk.X[i] + trk.NX[i] * lat, trk.Z[i] + trk.NZ[i] * lat, yLim);
        if (lat >= hwi) break;
      }
    }
    { const J = trk.joker, jhw = J.w * 0.5 + 0.8;
      for (let k = 0; k < J.JM; k++) for (let off = -jhw; off <= jhw + 1e-3; off = Math.min(jhw, off + wStep)) {
        clampCell(J.JX[k] + J.JNX[k] * off, J.JZ[k] + J.JNZ[k] * off, J.JY[k] - 0.22);
        if (off >= jhw) break;
      } }
    if (trk.startChute) {
      const sc = trk.startChute, dx = sc.x1 - sc.x0, dz = sc.z1 - sc.z0, L = Math.hypot(dx, dz) || 1;
      const sx = -dz / L, sz = dx / L, chw = (sc.w || 14) * 0.5 + 0.8, yLim = trk.chuteY - 0.22;
      for (let d = 0; d <= L + 1e-3; d = Math.min(L, d + 2)) {
        const px = sc.x0 + dx * d / L, pz = sc.z0 + dz * d / L;
        for (let off = -chw; off <= chw + 1e-3; off = Math.min(chw, off + wStep)) {
          clampCell(px + sx * off, pz + sz * off, yLim);
          if (off >= chw) break;
        }
        if (d >= L) break;
      }
    }
    this._tg = { ox, oz, cell, nx, nz, pos };
    // naturligare mark: branta slänter (vallar, diken) blir jord/sten, stora fläckar av torrt gräs och mörkare mossa
    { const st = nx + 1, earth = w ? [0.80, 0.83, 0.88] : [0.47, 0.40, 0.31], dry = w ? [0.95, 0.96, 0.99] : [0.55, 0.53, 0.30], moss = w ? [0.88, 0.91, 0.96] : [0.22, 0.36, 0.17];
      for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) { const q = j * st + i, hx = pos[(q + 1) * 3 + 1] - pos[(q - 1) * 3 + 1], hz = pos[(q + st) * 3 + 1] - pos[(q - st) * 3 + 1], sl = Math.hypot(hx, hz) / (2 * cell);
        const x = pos[q * 3], z = pos[q * 3 + 2], n1 = Math.sin(x * 0.011 + Math.sin(z * 0.007) * 3) * Math.sin(z * 0.013 + 2.1), n2 = Math.sin(x * 0.023 + 1.7) * Math.sin(z * 0.019 + Math.sin(x * 0.009) * 2);
        let r = col[q * 3], g = col[q * 3 + 1], b = col[q * 3 + 2];
        const td = Math.max(0, n1 - 0.25) * 0.55, tm = Math.max(0, n2 - 0.3) * 0.5; r += (dry[0] - r) * td; g += (dry[1] - g) * td; b += (dry[2] - b) * td; r += (moss[0] - r) * tm; g += (moss[1] - g) * tm; b += (moss[2] - b) * tm;
        const te = Math.min(0.85, Math.max(0, (sl - 0.32) / 0.45)); r += (earth[0] - r) * te; g += (earth[1] - g) * te; b += (earth[2] - b) * te;
        col[q * 3] = r; col[q * 3 + 1] = g; col[q * 3 + 2] = b; } }
    const idx = new Uint32Array(nx * nz * 6); let q = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; idx[q++] = a; idx[q++] = c; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = c; idx[q++] = c + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    const tt = terrainTextures(w, this.aniso), wet = this.weather === 'regn';
    tt.map.repeat.set(3, 3); tt.normal.repeat.set(3, 3); if (tt.rough) tt.rough.repeat.set(3, 3);
    const mat = this.P.std
      ? new THREE.MeshStandardMaterial({ vertexColors: true, map: tt.map, normalMap: tt.normal, normalScale: new THREE.Vector2(w ? 0.8 : 1.05, w ? 0.8 : 1.05), ...(tt.rough ? { roughnessMap: tt.rough } : {}), roughness: wet ? 0.72 : w ? 0.88 : 0.96, metalness: 0, envMapIntensity: wet ? 0.42 : w ? 0.28 : 0.22 })
      : new THREE.MeshLambertMaterial({ vertexColors: true, map: tt.map });
    if (gw) { // skanningens flygfoto ovanpå terrängen (detaljtexturen ger fortfarande struktur på nära håll)
      g.setAttribute('gw', new THREE.BufferAttribute(gw, 1)); const G = GM.G, UG = { uGround: { value: null }, uGRect: { value: new THREE.Vector4(G.x0, G.z0, 1 / GM.sx, 1 / GM.sz) }, uGMix: { value: 0 } };
      new THREE.TextureLoader().load(G.img, tex => { tex.flipY = false; tex.anisotropy = this.aniso || 4; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true; UG.uGround.value = tex; UG.uGMix.value = 1; });
      mat.customProgramCacheKey = () => 'rk-ground';
      mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, UG);
        sh.vertexShader = 'attribute float gw;\nvarying float vGW;\nvarying vec2 vGPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGW = gw; vGPos = (modelMatrix * vec4(transformed, 1.0)).xz;');
        sh.fragmentShader = 'uniform sampler2D uGround;\nuniform vec4 uGRect;\nuniform float uGMix;\nvarying float vGW;\nvarying vec2 vGPos;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 guv = (vGPos - uGRect.xy) * uGRect.zw; float gwm = vGW * uGMix * smoothstep(0.0, 0.07, min(min(guv.x, 1.0 - guv.x), min(guv.y, 1.0 - guv.y))); // mjuk övergång vid fotots kanter
    if (gwm > 0.002) { vec3 gc = pow(texture2D(uGround, guv).rgb, vec3(2.2));
    float det = clamp(dot(sampledDiffuseColor.rgb, vec3(0.3333)) / 0.3, 0.7, 1.3); diffuseColor.rgb = mix(diffuseColor.rgb, gc * mix(1.0, det, 0.4) * 1.12, gwm); } }`); }; }
    const m = new THREE.Mesh(g, mat); m.userData.yta = 'mark'; m.receiveShadow = true; this.scene.add(m); }

  // remsa längs banan mellan två sidoavstånd (funktioner av index)
  // fr: annan mittlinje (lisälenkkin: { X, Z, NX, NZ, Y, w }); standard är huvudspåret
  jframe() { const J = this.trk.joker; return { X: J.JX, Z: J.JZ, NX: J.JNX, NZ: J.JNZ, Y: J.JY, w: k => Math.min(J.JM - 1, Math.max(0, Math.round(k))) }; }
  // ligger punkten på huvudspåret (med vägren)? / på någon annan väg än huvudspåret (lisälenkkin, startfållan)?
  onMain(x, z, pad = 1.2) { const t = this.trk, l = t.locateFull(x, z); return Math.abs(l.lat) < t.hwAt(l.i) + pad; }
  // lisälenkkins kant följer huvudspårets höjd där den går in i det (inget trappsteg i mynningen)
  jokerY(x, z, y) { const t = this.trk, l = t.locateFull(x, z), u = Math.min(1, Math.max(0, (Math.abs(l.lat) - t.hwAt(l.i)) / 4)); return y + (t.yAt(l.i + l.f + t.n) + 0.012 - y) * (1 - u * u * (3 - 2 * u)); }
  onOther(i, lat, m = 0.15) { const t = this.trk, k = t.w(i), o = this._od ||= {}; t.heightAt(t.X[k] + t.NX[k] * lat, t.Z[k] + t.NZ[k] * lat, o); return o.d < -m; }
  strip(i0, i1, la, lb, colf, dy, vScale = 0.12, fr = null, hole = null, yf = null) { const THREE = T(), trk = fr || this.trk, n = trk.n, cnt = i1 - i0 + 1, pos = new Float32Array(cnt * 6), col = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), nor = new Float32Array(cnt * 6);
    for (let s = 0; s < cnt; s++) { const i = trk.w(i0 + s), a = la(i0 + s), b = lb(i0 + s), y = trk.Y[i] + dy, c = colf(i0 + s);
      const xa = trk.X[i] + trk.NX[i] * a, za = trk.Z[i] + trk.NZ[i] * a, xb = trk.X[i] + trk.NX[i] * b, zb = trk.Z[i] + trk.NZ[i] * b; pos.set([xa, yf ? yf(xa, za, y) : y, za, xb, yf ? yf(xb, zb, y) : y, zb], s * 6); col.set([c[0], c[1], c[2], c[0], c[1], c[2]], s * 6); uv.set([a * 0.12, s * vScale, b * 0.12, s * vScale], s * 4); nor.set([0, 1, 0, 0, 1, 0], s * 6); }
    const flip = la(i0) > lb(i0), idx = []; for (let s = 0; s < cnt - 1; s++) { const a = s * 2; if (hole && hole(i0 + s) && hole(i0 + s + 1)) continue; if (flip) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } // alltid uppåtvänd (annars blir vänster vägkant svart)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); return g; }

  // jordkant från en vägkant ner (eller upp) till det ritade marknätet, så att ingen väg har luft under kanten.
  // E = kantpunkter { x, y, z, ox, oz } (ox/oz = riktning ut från vägen). Bredden följer höjdskillnaden: litet glapp = smal kant.
  apron(E, closed = false) { const THREE = T(), n = E.length; if (n < 2) return; this.curtain(E, closed);
    const wd = E.map(e => { const dy = e.y - Math.min(this.meshH(e.x + e.ox * 0.5, e.z + e.oz * 0.5), this.meshH(e.x + e.ox * 1.6, e.z + e.oz * 1.6)); return Math.min(3.2, Math.max(0.55, Math.abs(dy) * 1.5)); });
    const cnt = closed ? n + 1 : n, pos = new Float32Array(cnt * 6), col = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [], c = this.winter ? [0.86, 0.9, 0.95] : [0.46, 0.39, 0.29]; let u = 0;
    for (let s = 0; s < cnt; s++) { const k = s % n, e = E[k], p = E[closed ? (k + n - 1) % n : Math.max(0, k - 1)], q = E[closed ? (k + 1) % n : Math.min(n - 1, k + 1)], b = (wd[E.indexOf(p)] + 2 * wd[k] + wd[E.indexOf(q)]) / 4;
      const xb = e.x + e.ox * b, zb = e.z + e.oz * b, yb = Math.min(this.meshH(xb, zb), e.y + 1) - 0.05; if (s) u += Math.hypot(e.x - p.x, e.z - p.z);
      pos.set([e.x - e.ox * 0.05, e.y - 0.012, e.z - e.oz * 0.05, xb, yb, zb], s * 6); col.set([...c, ...c.map(v => v * 0.92)], s * 6); uv.set([0, u * 0.12, b * 0.12, u * 0.12], s * 4);
      if (s < cnt - 1 && !e.hole && !E[(s + 1) % n].hole) { const r = s * 2; idx.push(r, r + 1, r + 2, r + 1, r + 3, r + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.bankMat); m.userData.yta = 'bank'; m.receiveShadow = true; this.scene.add(m); }
  // lodrät jordkant rakt ner från vägkanten till marken: syns bara i de små springor där ingen bank får plats (mynningar och skarvar)
  curtain(E, closed = false) { const THREE = T(), n = E.length, cnt = closed ? n + 1 : n, pos = new Float32Array(cnt * 6), col = new Float32Array(cnt * 6), nor = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [], c = this.winter ? [0.8, 0.84, 0.9] : [0.42, 0.36, 0.27];
    for (let s = 0; s < cnt; s++) { const e = E[s % n]; pos.set([e.x, e.y - 0.004, e.z, e.x, Math.min(this.meshH(e.x, e.z), e.y) - 0.25, e.z], s * 6); col.set([...c, ...c], s * 6); nor.set([0, 1, 0, 0, 1, 0], s * 6); uv.set([0, s * 0.2, 0.1, s * 0.2], s * 4); if (s < cnt - 1) { const r = s * 2; idx.push(r, r + 1, r + 2, r + 1, r + 3, r + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, this.bankMat); m.userData.yta = 'kant'; m.receiveShadow = true; this.scene.add(m); }
  // kantpunkter runt en rektangel (startfållan, depåplanen): mitt, längsriktning, längd, bredd
  rectEdge(cx, cz, ux, uz, L, W, y) { const vx = -uz, vz = ux, E = [], put = (a, b, oa, ob) => { const l = Math.hypot(oa, ob) || 1; oa /= l; ob /= l; E.push({ x: cx + ux * a + vx * b, y, z: cz + uz * a + vz * b, ox: ux * oa + vx * ob, oz: uz * oa + vz * ob }); };
    for (const [a0, b0, a1, b1, oa, ob] of [[-1, -1, 1, -1, 0, -1], [1, -1, 1, 1, 1, 0], [1, 1, -1, 1, 0, 1], [-1, 1, -1, -1, -1, 0]]) { const len = a0 === a1 ? W : L, N = Math.max(2, Math.round(len / 2));
      put(a0 * L / 2, b0 * W / 2, a0, b0); for (let k = 0; k <= N; k++) { const t = k / N; put((a0 + (a1 - a0) * t) * L / 2, (b0 + (b1 - b0) * t) * W / 2, oa, ob); } }
    return E; }

  buildTrack() { const THREE = T(), trk = this.trk, n = trk.n, S = this.scene, w = this.winter, wet = this.weather === 'regn';
    const SC = { asfalt: wet ? [0.27, 0.29, 0.33] : [0.36, 0.37, 0.40], grus: wet ? [0.51, 0.41, 0.30] : [0.66, 0.54, 0.39], is: [0.80, 0.89, 0.96] };
    const cAt = i => { let r = 0, g = 0, b = 0; for (let q = -2; q <= 2; q++) { const c = SC[trk.surfTypeAt(i + q)] || SC.grus; r += c[0]; g += c[1]; b += c[2]; } return [r / 5, g / 5, b / 5]; };
    let na = 0; for (let i = 0; i < n; i += 5) if (trk.surfTypeAt(i) === 'asfalt') na++; const kind = w ? 'is' : na * 5 > n * 0.6 ? 'asfalt' : 'grus', rt = roadTextures(kind, this.aniso);
    for (const t of [rt.map, rt.normal, rt.rough]) if (t) t.repeat.set(3, 3); // finare grus/asfalt
    const nSc = kind === 'grus' ? (wet ? 0.88 : 1.0) : kind === 'is' ? 0.45 : 0.68;
    const road = new THREE.MeshStandardMaterial({
      vertexColors: true, map: rt.map, normalMap: rt.normal, normalScale: new THREE.Vector2(nSc, nSc),
      roughnessMap: rt.rough,
      roughness: w ? 0.38 : wet ? (kind === 'asfalt' ? 0.24 : 0.36) : 0.96,
      metalness: wet ? (kind === 'asfalt' ? 0.14 : 0.06) : w ? 0.08 : 0.0,
      envMapIntensity: wet ? (kind === 'asfalt' ? 1.55 : 1.1) : w ? 0.65 : 0.28,
      side: THREE.DoubleSide,
    });
    const add = (g, mat = road) => { const m = new THREE.Mesh(g, mat); m.userData.yta = 'väg'; m.receiveShadow = true; S.add(m); return m; };
    add(this.strip(0, n, i => -trk.hwAt(i), i => trk.hwAt(i), cAt, 0.02));
    const j = trk.joker, jf = this.jframe(); add(this.strip(0, j.JM - 1, () => -j.w / 2, () => j.w / 2, k => (j.surface && SC[j.surface] ? SC[j.surface] : cAt(j.iOf(k))).map(v => v * 1.05), 0.012, 0.12, jf, null, (x, z, y) => this.jokerY(x, z, y)));
    // kantlinjer på asfalt, röd-vita kerbs i asfaltkurvor
    const flat = this.P.std ? new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, map: rt.map, roughness: wet ? 0.42 : 0.92, metalness: 0, envMapIntensity: wet ? 0.8 : 0.2 }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: rt.map }); // vägren med grustextur
    this.flatMat = flat;
    for (const sd of [-1, 1]) { add(this.strip(0, n, i => sd * (trk.hwAt(i) - 0.32), i => sd * trk.hwAt(i), i => trk.surfTypeAt(i) === 'asfalt' ? [0.93, 0.93, 0.90] : cAt(i).map(v => v * 0.82), 0.035), flat);
      add(this.strip(0, n, i => sd * trk.hwAt(i), i => sd * (trk.hwAt(i) + 1.1), i => { const k = trk.K[trk.w(i)] * sd; return trk.surfTypeAt(i) === 'asfalt' && k > 0.012 ? ((i >> 1) & 1 ? [0.85, 0.10, 0.08] : [0.95, 0.95, 0.93]) : (w ? [0.90, 0.93, 0.97] : [0.50, 0.42, 0.30]); }, 0.03, 0.12, null, i => this.onOther(i, sd * (trk.hwAt(i) + 0.75))), flat); } // ingen vägren eller kerb tvärs över lisälenkkins och startfållans mynning
    // slitage på vägytan: två hårt packade hjulspår, löst grus i mitten och dammiga kanter (genomskinligt lager ovanpå vägen)
    { const c = document.createElement('canvas'); c.width = 128; c.height = 4; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 128, 0);
      const dk = w ? '120,135,150' : kind === 'asfalt' ? '20,20,22' : '70,55,38', lt = w ? '245,248,255' : kind === 'asfalt' ? '150,145,135' : '205,185,150';
      [[0, lt, 0.55], [0.1, lt, 0.12], [0.24, dk, 0.0], [0.31, dk, 0.32], [0.38, dk, 0.0], [0.5, lt, 0.14], [0.62, dk, 0.0], [0.69, dk, 0.32], [0.76, dk, 0.0], [0.9, lt, 0.12], [1, lt, 0.55]].forEach(([o, c2, a2]) => gr.addColorStop(o, `rgba(${c2},${a2})`));
      g.fillStyle = gr; g.fillRect(0, 0, 128, 4); const tex = new THREE.CanvasTexture(c); tex.wrapT = THREE.RepeatWrapping;
      const wear = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), cnt = n + 1, pos = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [];
      for (let s2 = 0; s2 < cnt; s2++) { const i = trk.w(s2), hw = trk.hwAt(s2), y = trk.Y[i] + 0.03; pos.set([trk.X[i] - trk.NX[i] * hw, y, trk.Z[i] - trk.NZ[i] * hw, trk.X[i] + trk.NX[i] * hw, y, trk.Z[i] + trk.NZ[i] * hw], s2 * 6); uv.set([0, s2 * 0.1, 1, s2 * 0.1], s2 * 4); if (s2 < cnt - 1) { const q = s2 * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); gg.setIndex(idx); const m = new THREE.Mesh(gg, wear); m.renderOrder = 1; S.add(m); }
    // vägbank: sluttande jordkant från vägrenen ner (eller upp) till terrängnätet, så att vägen aldrig svävar i luften
    { const ttB = terrainTextures(w, this.aniso);
      const bank = this.P.std ? new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, map: ttB.map, normalMap: ttB.normal, normalScale: new THREE.Vector2(0.85, 0.85), ...(ttB.rough ? { roughnessMap: ttB.rough } : {}), roughness: wet ? 0.72 : 0.95, metalness: 0, envMapIntensity: wet ? 0.4 : 0.2 }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: ttB.map });
      this.bankMat = bank; const dirt = w ? [0.86, 0.9, 0.95] : [0.46, 0.39, 0.29], jj = trk.joker;
      const slope = (i0, i1, inner, sd, base, fr = trk, hole = null) => { const cnt = i1 - i0 + 1, pos = new Float32Array(cnt * 6), col = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [];
        for (let s2 = 0; s2 < cnt; s2++) { const i = fr.w(i0 + s2), a = inner(i0 + s2), b = a + sd * 3.2, xa = fr.X[i] + fr.NX[i] * a, za = fr.Z[i] + fr.NZ[i] * a, xb = fr.X[i] + fr.NX[i] * b, zb = fr.Z[i] + fr.NZ[i] * b, ya = fr === trk ? fr.Y[i] + base : this.jokerY(xa, za, fr.Y[i] + base) - 0.01, yb = Math.min(this.meshH(xb, zb), ya + 1.5) - 0.04;
          pos.set([xa, ya, za, xb, yb, zb], s2 * 6); col.set([...dirt, ...dirt.map(v => v * 0.92)], s2 * 6); uv.set([0, s2 * 0.25, 0.4, s2 * 0.25], s2 * 4); if (s2 < cnt - 1 && !(hole && (hole(i0 + s2) || hole(i0 + s2 + 1)))) { const q = s2 * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, bank); m.userData.yta = 'bank'; m.receiveShadow = true; S.add(m); };
      const inJ = i => { const k = trk.w(i); if (k < jj.i1 - 2 || k > jj.i2 + 2) return false; if (!jj.path) return true; const b = trk.bulge(Math.min(jj.i2 - 1, Math.max(jj.i1 + 1, k))); return Math.abs(b) - jj.w / 2 - trk.hwAt(k) < 4.6; }, jSide = jj.side || 1;
      for (const sd of [-1, 1]) { let st = null; for (let i = 0; i <= n; i++) { const skip = i === n || (sd === jSide && inJ(i)); if (!skip && st === null) st = i; if (skip && st !== null) { const e = i === n ? n : i - 1; if (e > st) slope(st, e, k => sd * (trk.hwAt(k) + 1.1), sd, 0.03, trk, k => this.onOther(k, sd * (trk.hwAt(k) + 1.1))); st = null; } } }
      for (const sd of [-1, 1]) { const E = [], jf = this.jframe(); for (let i = 0; i <= n; i++) { const k = trk.w(i), a = sd * (trk.hwAt(k) + (this.onOther(k, sd * (trk.hwAt(k) + 0.75)) ? 0 : 1.1)); E.push({ x: trk.X[k] + trk.NX[k] * a, y: trk.Y[k] + 0.02, z: trk.Z[k] + trk.NZ[k] * a }); } this.curtain(E);
        const F = []; for (let k = 0; k < jj.JM; k++) { const x = jf.X[k] + jf.NX[k] * sd * jj.w / 2, z = jf.Z[k] + jf.NZ[k] * sd * jj.w / 2; F.push({ x, y: this.jokerY(x, z, jf.Y[k] + 0.012) - 0.015, z }); } this.curtain(F); }
      // sidan mot lisälenkkin: där får bara en smal bank plats
      { const E = []; for (let i = jj.i1 - 4; i <= jj.i2 + 4; i++) { const k = trk.w(i), a = jSide * (trk.hwAt(k) + 1.1); E.push({ x: trk.X[k] + trk.NX[k] * a, y: trk.Y[k] + 0.03, z: trk.Z[k] + trk.NZ[k] * a, ox: trk.NX[k] * jSide, oz: trk.NZ[k] * jSide, hole: this.onOther(k, a) }); } this.apron(E); }
      // lisälenkki: bank på båda sidor av jokervägen
      { const jf = this.jframe(); for (const sd of [-1, 1]) slope(0, jj.JM - 1, () => sd * (jj.w / 2), sd, 0.012, jf, k => { const q = jf.w(k); return this.onMain(jf.X[q] + jf.NX[q] * sd * jj.w / 2, jf.Z[q] + jf.NZ[q] * sd * jj.w / 2); }); } }
    // mållinje
    { const i = trk.finishIdx || 0, hw = trk.hwAt(i), tex = canvasTex(256, 32, (g, W, H) => { for (let a = 0; a < 16; a++) for (let b = 0; b < 2; b++) { g.fillStyle = (a + b) & 1 ? '#f4f4f4' : '#111'; g.fillRect(a * 16, b * 16, 16, 16); } });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 1.6), new THREE.MeshBasicMaterial({ map: tex })); m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(trk.TZ[i], trk.TX[i]) + Math.PI / 2; m.position.set(trk.X[i], trk.Y[i] + 0.05, trk.Z[i]); S.add(m); }
    // startfålla
    const ch = trk.startChute; if (ch) { const L = Math.hypot(ch.x1 - ch.x0, ch.z1 - ch.z0), wd = ch.w || 14, c = SC[w ? 'is' : (ch.surface || 'asfalt')];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(L + 4, wd), new THREE.MeshStandardMaterial({ color: new THREE.Color(c[0] * 1.05, c[1] * 1.05, c[2] * 1.05), map: noiseTex(5, 0.7, 1, true), roughness: wet ? 0.30 : 0.88, metalness: wet ? 0.1 : 0, envMapIntensity: wet ? 1.2 : 0.25 }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(ch.z1 - ch.z0, ch.x1 - ch.x0); m.position.set((ch.x0 + ch.x1) / 2, trk.chuteY + 0.015, (ch.z0 + ch.z1) / 2); m.userData.yta = 'väg'; m.receiveShadow = true; S.add(m);
      this.apron(this.rectEdge((ch.x0 + ch.x1) / 2, (ch.z0 + ch.z1) / 2, (ch.x1 - ch.x0) / L, (ch.z1 - ch.z0) / L, L + 4, wd, trk.chuteY + 0.015).map(e => ({ ...e, hole: this.onMain(e.x, e.z) })), true); }
  }

  // Skog i rutor (chunkar) för frustum-culling + LOD: nära = flera våningar barr med skuggor, långt bort = en enkel kon
  buildForest() { const THREE = T(), trk = this.trk, b = trk.bbox, rnd = mulberry(hash(trk.id + 'forest')), w = this.winter, o = {}, N = this.P.trees;
    const spruce = [], birch = []; let tries = 0; const GM = groundMasks(trk);
    if (GM) { const G = GM.G, cells = []; // skanningens/flygbildens skog: rutorna i slumpad ordning så att träden sprids över hela skogen
      for (let j = 0; j < GM.nz; j++) for (let i = 0; i < GM.nx; i++) if (GM.at(GM.trees, G.x0 + (i + 0.5) * GM.cell, G.z0 + (j + 0.5) * GM.cell)) cells.push(i, j);
      const nc = cells.length / 2, take = Math.min(nc, Math.round(N * 0.6 / 0.8), Math.round(nc * GM.cell * GM.cell / 14)); // högst ett träd per ca 14 m²
      for (let q = 0; q < take; q++) { const r = q + Math.floor(rnd() * (nc - q)); [cells[2 * q], cells[2 * r]] = [cells[2 * r], cells[2 * q]]; [cells[2 * q + 1], cells[2 * r + 1]] = [cells[2 * r + 1], cells[2 * q + 1]];
        const x = G.x0 + (cells[2 * q] + rnd()) * GM.cell, z = G.z0 + (cells[2 * q + 1] + rnd()) * GM.cell; trk.heightAt(x, z, o); if (o.d < trk.verge + 4 || this.nearExit(x, z, 4)) continue;
        (rnd() < 0.6 ? spruce : birch).push([x, this.meshH(x, z), z, 0.75 + rnd() * 0.8, rnd() * 6.28, rnd()]); if (spruce.length + birch.length >= N * 0.6) break; } }
    while (spruce.length + birch.length < N && tries++ < N * 12) { const x = b.x0 - 330 + rnd() * (b.x1 - b.x0 + 660), z = b.z0 - 330 + rnd() * (b.z1 - b.z0 + 660); trk.heightAt(x, z, o);
      if (o.d < trk.verge + 7 || o.h > 52 || this.nearExit(x, z, 4)) continue; if (GM && GM.covAt(x, z) > 0.3) continue; // inom skanningen: bara de verkliga träden ovan if (Math.sin(x * 0.02) * Math.sin(z * 0.017 + 1) < -0.35 && rnd() < 0.8) continue;      // gläntor
      (rnd() < 0.72 ? spruce : birch).push([x, this.meshH(x, z), z, 0.75 + rnd() * 0.8, rnd() * 6.28, rnd()]); }
    // trädtopparnas höjd i ett rutnät (4 m) – används för att se om solen skyms av skogen (bländningen)
    { const c = 4, x0 = b.x0 - 340, z0 = b.z0 - 340, nx = Math.ceil((b.x1 - b.x0 + 680) / c), nz = Math.ceil((b.z1 - b.z0 + 680) / c), top = new Float32Array(nx * nz), den = new Uint8Array(nx * nz);
      for (const t of spruce.concat(birch)) { const k = Math.floor((t[0] - x0) / c) + Math.floor((t[2] - z0) / c) * nx; if (k < 0 || k >= top.length) continue; top[k] = Math.max(top[k], t[1] + 7 + (t[3] - 0.75) * 9); den[k] = Math.min(3, den[k] + 1); }
      // kronan är bredare än en ruta: sprid till grannarna (lite lägre)
      const top2 = top.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = i + j * nx; if (top[k]) continue; let m = 0; for (const q of [k - 1, k + 1, k - nx, k + nx]) m = Math.max(m, top[q]); top2[k] = m * 0.92; }
      this.treeGrid = { x0, z0, c, nx, top: top2, den }; }
    { const sp = treeSpots(spruce.concat(birch), (x, z) => this.meshH(x, z), this.weather === 'sol' ? this.sunDir : null, w ? 0.3 : 0.5); if (sp) this.scene.add(sp); }
    const CH = 170, chunks = new Map(), key = t => Math.floor(t[0] / CH) + ',' + Math.floor(t[2] / CH);
    for (const [arr, kind] of [[spruce, 's'], [birch, 'b']]) for (const t of arr) { const k = key(t); if (!chunks.has(k)) chunks.set(k, { s: [], b: [], cx: (Math.floor(t[0] / CH) + 0.5) * CH, cz: (Math.floor(t[2] / CH) + 0.5) * CH }); chunks.get(k)[kind].push(t); }
    const bark = new THREE.MeshLambertMaterial({ color: 0x4a3524 }), white = new THREE.Color(), cone = (r, h, y, seg = 9) => new THREE.ConeGeometry(r, h, seg).translate(0, y + h / 2, 0);
    const nG = [cone(2.4, 4.4, 1.3), cone(1.95, 3.9, 3.2), cone(1.45, 3.4, 5.1), cone(0.9, 2.8, 7.0)], nM = (w ? [0x4c6c58, 0xd6e0e8, 0xe6edf3, 0xf4f7fa] : [0x1c4524, 0x22512a, 0x2a5c2e, 0x346a34]).map(c => new THREE.MeshLambertMaterial({ color: c }));
    const farG = cone(2.3, 9.2, 0.6, 6), farM = new THREE.MeshLambertMaterial({ color: w ? 0xc8d4dc : 0x244e2a }), trunkG = new THREE.CylinderGeometry(0.16, 0.26, 2.4, 6).translate(0, 1.2, 0);
    const bTrunk = new THREE.CylinderGeometry(0.10, 0.16, 5.2, 6).translate(0, 2.6, 0), bTrunkM = new THREE.MeshLambertMaterial({ color: 0xe8e6de }), bLeaf = new THREE.IcosahedronGeometry(2.1, 1).translate(0, 6.2, 0), bLeafM = new THREE.MeshLambertMaterial({ color: w ? 0xc9d3da : 0x6f9a3a, flatShading: true }), bFar = new THREE.IcosahedronGeometry(2.2, 0).translate(0, 6.0, 0);
    const inst = (geo, mat, list, f, shadow, tint) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D();
      list.forEach((t, i) => { d.position.set(t[0], t[1], t[2]); d.rotation.y = t[4]; f(d, t[3]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (tint) m.setColorAt(i, white.setRGB(0.82 + t[5] * 0.3, 0.86 + t[5] * 0.24, 0.8 + t[5] * 0.25)); });
      m.castShadow = !!shadow; m.receiveShadow = false; m.computeBoundingSphere?.(); this.scene.add(m); return m; };
    for (const m of nM) windify(m, this.windU, 9, 0.8); windify(bLeafM, this.windU, 7, 1.2); windify(farM, this.windU, 9, 0.6); // träden svajar i vinden
    this.forest = [];
    for (const c of chunks.values()) { const sh = this.P.smap > 0, ss = (d, s) => d.scale.set(s, s * 1.15, s), u = (d, s) => d.scale.set(s, s, s);
      const near = [inst(trunkG, bark, c.s, u, sh), ...nG.map((g, k) => inst(g, nM[k], c.s, ss, sh, true)), inst(bTrunk, bTrunkM, c.b, u, sh), inst(bLeaf, bLeafM, c.b, (d, s) => d.scale.set(s, s * 1.25, s), sh, true)].filter(Boolean);
      const far = this.P.lodNear ? [inst(farG, farM, c.s, ss, false, true), inst(bFar, bLeafM, c.b, (d, s) => d.scale.set(s, s * 1.25, s), false, true)].filter(Boolean) : [];
      // instansernas gemensamma begränsningssfär (för culling) – sätts från chunkens mitt
      const bs = new THREE.Sphere(new THREE.Vector3(c.cx, c.s.concat(c.b).reduce((a, t) => a + t[1], 0) / Math.max(1, c.s.length + c.b.length), c.cz), CH * 0.75 + 20);
      for (const m of [...near, ...far]) { m.geometry = m.geometry.clone(); m.geometry.boundingSphere = bs; m.frustumCulled = true; m.userData.chunk = 1; }
      this.forest.push({ cx: c.cx, cz: c.cz, near, far, st: -1, bs }); }
    // träden i trees.glb (granar och lövträd) ersätter de enkla granarna och björkarna när de har laddats: 3D-träd nära, platta korsade bilder långt bort
    treesScene().then(TR => { if (TR && this.forest) this.forestGlb(TR, [...chunks.values()]); }).catch(() => { });
  }
  // 6 olika träd (3 granar, 3 lövträd). Nära: stam + barr/lövkrona (skuggor). Långt bort: två korsade plan med en förrenderad bild (en ritning per ruta).
  // Vinter: kala lövträd (bara stammen), frostiga granar och vinterbilderna.
  forestGlb(TR, chunks) {
    const THREE = T(), w = this.winter, S = this.scene, { sc, far, farW } = TR, nV = 6, bark = [], leaf = [], TH = [];
    // kinds: 's' = gran (på granarnas platser, barren kvar på vintern), 'b' = lövträd (björkarnas platser, kala på vintern);
    // TH = trädets höjd i filen delad med hMul, så att granarna blir högre än lövträden vid samma trädhöjd i spelet
    const kinds = TR.kinds || Array(nV).fill('b'), hMul = TR.hMul || Array(nV).fill(1);
    for (let k = 0; k < nV; k++) { const b = sc.getObjectByName('bark' + k), l = sc.getObjectByName('leaf' + k); if (!b || !l) return; b.geometry.computeBoundingBox(); l.geometry.computeBoundingBox(); bark.push(b.geometry); leaf.push(l.geometry);
      TH.push(TR.kinds ? Math.max(b.geometry.boundingBox.max.y, l.geometry.boundingBox.max.y) / hMul[k] : b.geometry.boundingBox.max.y); }
    const ofKind = q => { const L = []; kinds.forEach((k, i) => { if (k === q) L.push(i); }); return L.length ? L : null; }, vS = ofKind('s'), vB = ofKind('b');
    const lin = m => { if (m) { m.colorSpace = THREE.NoColorSpace; m.anisotropy = 4; m.needsUpdate = true; } return m; };
    const barkT = lin(sc.getObjectByName('bark0').material.map), leafT = lin(sc.getObjectByName('leaf0').material.map), dim = (this.weather === 'regn' ? 0.78 : this.weather === 'mulet' ? 0.88 : 1) * 0.84; /* bilderna har ljuset inbakat – lite mörkare så de möter 3D-träden */
    const barkM = new THREE.MeshLambertMaterial({ map: barkT, color: w ? 0xd8d4ce : 0xffffff }), leafM = new THREE.MeshLambertMaterial({ map: leafT, alphaTest: 0.5, side: THREE.DoubleSide });
    windify(leafM, this.windU, 12, 1.1); windify(barkM, this.windU, 16, 0.35);
    const leafMW = w ? leafM.clone() : null; if (leafMW) { leafMW.color = new THREE.Color(0.86, 0.9, 0.93); leafMW.emissive = new THREE.Color(0.16, 0.17, 0.18); windify(leafMW, this.windU, 12, 1.1); leafLight(leafMW, { dark: 0.72, r: 2.6, h: 12 }); } // frost på granarna
    leafLight(leafM, { dark: 0.68, r: 2.6, h: 12 });
    const leafD = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafT, alphaTest: 0.5 }); // bladens skuggor följer bladens form
    const fT = lin(w ? farW.tex : far.tex), fS = w ? farW.size : far.size, FL = this.farLight || [1, 1, 1], impM = new THREE.MeshBasicMaterial({ map: fT, alphaTest: 0.45, side: THREE.DoubleSide, color: new THREE.Color(dim * FL[0], dim * FL[1], dim * FL[2]) });
    impM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVar;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aVar) / 6.0;'); };
    if (!this._impG) { const g = new THREE.BufferGeometry(), P = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5], U = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); this._impG = g; }
    const d = new THREE.Object3D(), col = new THREE.Color(), sh = this.P.smap > 0, nearOK = !!this.P.lodNear;
    chunks.forEach((c, ci) => { const F = this.forest[ci]; if (!F) return; const all = c.s.concat(c.b), byV = Array.from({ length: nV }, () => []);
      const put0 = (t, L) => { const v = L ? L[Math.floor(t[5] * 997) % L.length] : Math.floor(t[5] * 997) % nV, hd = 7 + (t[3] - 0.75) * 9; byV[v].push([t, hd / TH[v]]); };
      for (const t of c.s) put0(t, vS); for (const t of c.b) put0(t, vB);
      const put = (m, k, t, s, sx = s, sy = s) => { d.position.set(t[0], t[1] - 0.1, t[2]); d.rotation.set(0, t[4], 0); d.scale.set(sx, sy, sx); d.updateMatrix(); m.setMatrixAt(k, d.matrix);
        if (m.instanceColor !== undefined) m.setColorAt(k, col.setRGB(0.86 + t[5] * 0.22, 0.9 + ((t[5] * 7) % 1) * 0.16, 0.8 + ((t[5] * 13) % 1) * 0.2)); };
      const near = [];
      if (nearOK) for (let v = 0; v < nV; v++) { const L = byV[v]; if (!L.length) continue;
        const bm = new THREE.InstancedMesh(bark[v].clone(), barkM, L.length); L.forEach(([t, s], k) => put(bm, k, t, s)); bm.castShadow = sh; near.push(bm);
        if (!w || kinds[v] === 's') { const lm = new THREE.InstancedMesh(leaf[v].clone(), w ? leafMW : leafM, L.length); L.forEach(([t, s], k) => put(lm, k, t, s)); lm.castShadow = sh; lm.customDepthMaterial = leafD; near.push(lm); } }
      // bilderna: en InstancedMesh per ruta, vilket träd som visas väljs i atlasen med attributet aVar
      const im = new THREE.InstancedMesh(this._impG.clone(), impM, all.length), av = new Float32Array(all.length); let k = 0;
      byV.forEach((L, v) => L.forEach(([t, s]) => { put(im, k, t, s, fS[v][0] * s, fS[v][1] * s); av[k++] = v; })); im.geometry.setAttribute('aVar', new THREE.InstancedBufferAttribute(av, 1));
      for (const m of [...near, im]) { m.geometry.boundingSphere = F.bs; m.frustumCulled = true; m.userData.chunk = 1; m.receiveShadow = this.level >= 3 && m !== im; /* bara ultra: träden skuggar varandra */ S.add(m); }
      for (const m of [...F.near, ...F.far]) { S.remove(m); m.geometry.dispose(); }
      F.near = nearOK ? near : [im]; F.far = nearOK ? [im] : []; F.st = -1; });
  }
  // gräs-tuvor längs banan (inte på vägen), i rutor för culling
  buildGrass() { const THREE = T(), trk = this.trk, N = this.P.grass; if (!N) return; const GMg = this.winter ? null : groundMasks(trk); const rnd = mulberry(hash(trk.id + 'grass')), o = {}, n = trk.n, gm0 = grassMaterial(this.winter), mat = gm0.userData.windy ? gm0 : leafLight(windify(gm0, WIND_U, 1.0, 0.7)), geo = grassGeometry(), d = new THREE.Object3D(), CH = 120, chunks = new Map(), col = new THREE.Color();
    for (let k = 0, tries = 0; k < N && tries < N * 4; tries++) { const i = Math.floor(rnd() * n), sd = rnd() < 0.5 ? 1 : -1, lat = sd * (trk.hwAt(i) + trk.verge * 0.3 + Math.pow(rnd(), 1.6) * 34), x = trk.X[i] + trk.NX[i] * lat, z = trk.Z[i] + trk.NZ[i] * lat; trk.heightAt(x, z, o); if (o.d < 1.2 || trk.bulge?.(i) && Math.abs(lat) < 12) continue; if (GMg && GMg.covAt(x, z) > 0.5 && !GMg.at(GMg.veg, x, z)) continue; // skanning: inga grästuvor på sand och asfalt
      const kk = Math.floor(x / CH) + ',' + Math.floor(z / CH); if (!chunks.has(kk)) chunks.set(kk, { l: [], cx: (Math.floor(x / CH) + 0.5) * CH, cz: (Math.floor(z / CH) + 0.5) * CH }); chunks.get(kk).l.push([x, this.meshH(x, z) - 0.04, z, 0.6 + rnd() * 0.9, rnd() * 6.28, rnd()]); k++; }
    for (const c of chunks.values()) { const m = new THREE.InstancedMesh(geo, mat, c.l.length); c.l.forEach((t, i) => { d.position.set(t[0], t[1], t[2]); d.rotation.set(0, t[4], 0); d.scale.set(t[3], t[3] * (0.8 + t[5] * 0.6), t[3]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col.setRGB(0.8 + t[5] * 0.35, 0.85 + t[5] * 0.25, 0.75 + t[5] * 0.2)); });
      m.geometry = geo.clone(); m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.cx, c.l[0][1], c.cz), CH * 0.75 + 30); m.receiveShadow = true; m.userData.chunk = 1; this.scene.add(m); (this.grass ||= []).push({ m, cx: c.cx, cz: c.cz }); } }
  // däckspår (anropas från loppet)
  // Bestående hjulspår (js/ruts.js): genomskinligt lager på vägen vars textur är spårdjupet – mörka fåror på grus, ljusa repor på is
  setRuts(R) {
    const THREE = T(), trk = this.trk, n = trk.n, w = this.winter, wet = this.weather === 'regn'; this.ruts = R;
    const pix = this.rutPix = new Uint8Array(R.nL * R.nA * 2), LUT = this.rutLUT = new Uint8Array(1025);
    for (let i = 0; i <= 1024; i++) { const d = i / 1024; LUT[i] = d < 0.004 ? 0 : Math.round(255 * Math.min(1, 0.3 + d * 1.2) * Math.min(1, d / 0.015)); }
    const tex = this.rutTex = new THREE.DataTexture(pix, R.nL, R.nA, THREE.RGFormat); /* bumpMap läser R, alphaMap läser G */ tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.unpackAlignment = 1;
    const cnt = n + 1, pos = new Float32Array(cnt * 6), nor = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [], VL = R.nA * R.AL;
    for (let s2 = 0; s2 < cnt; s2++) { const i = trk.w(s2), e = Math.min(R.LAT, trk.hwAt(s2) + 0.9), y = trk.Y[i] + 0.04, v = s2 * trk.ds / VL;
      pos.set([trk.X[i] - trk.NX[i] * e, y, trk.Z[i] - trk.NZ[i] * e, trk.X[i] + trk.NX[i] * e, y, trk.Z[i] + trk.NZ[i] * e], s2 * 6); nor.set([0, 1, 0, 0, 1, 0], s2 * 6);
      uv.set([(R.LAT - e) / (2 * R.LAT), v, (R.LAT + e) / (2 * R.LAT), v], s2 * 4); if (s2 < cnt - 1) { const q = s2 * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ color: w ? 0xe4edf6 : wet ? 0x261c12 : 0x35281b, alphaMap: tex, bumpMap: tex, bumpScale: w ? 0.6 : -1.4, roughness: w ? 0.3 : wet ? 0.35 : 0.97, metalness: 0,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide });
    const m = this.rutMesh = new THREE.Mesh(g, mat); m.renderOrder = 2; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); R.r0 = 0; R.r1 = R.nA - 1; this.updateRuts(true);
  }
  updateRuts(force) {
    const R = this.ruts; if (!R || R.r1 < 0) return; const now = performance.now(); if (!force && now - (this.rutT || 0) < 250) return; this.rutT = now;
    const D = R.D, P = this.rutPix, L = this.rutLUT, a = R.r0 * R.nL, b = (R.r1 + 1) * R.nL;
    for (let k = a; k < b; k++) P[k * 2] = P[k * 2 + 1] = L[(D[k] * 1024) | 0]; R.clearDirty(); this.rutTex.needsUpdate = true;
  }
  mark(x0, z0, x1, z1, w, rgb) { if (this.marks) this.marks.add(x0, z0, x1, z1, this.hAt((x0 + x1) / 2, (z0 + z1) / 2) + 0.03, w, rgb); }
  buildProps() { const THREE = T(), trk = this.trk, S = this.scene, n = trk.n, w = this.winter, rnd = mulberry(hash(trk.id + 'props')), std = !!this.P.std;
    const lam = c => new THREE.MeshLambertMaterial({ color: c });
    const pbr = (c, rough = 0.78, met = 0.05, extra = {}) => std
      ? new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: met, envMapIntensity: 0.75, ...extra })
      : new THREE.MeshLambertMaterial({ color: c, ...(extra.side ? { side: extra.side } : {}), ...(extra.emissive ? { emissive: extra.emissive } : {}) });
    const box = (x, y, z, sx, sy, sz, mat, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y + sy / 2, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; S.add(m); return m; };
    const edge = (i, sd, extra) => { i = trk.w(i); const l = trk.limits(i), lat = (sd > 0 ? l[1] : l[0]) + sd * extra, x = trk.X[i] + trk.NX[i] * lat, z = trk.Z[i] + trk.NZ[i] * lat; return [x, this.meshH(x, z), z, -Math.atan2(trk.TZ[i], trk.TX[i])]; };
    // målportal: fackverkstorn i galvaniserat stål och belyst banderoll
    { const i = trk.finishIdx || 0, a = edge(i, -1, 1.6), b = edge(i, 1, 1.6), steel = new THREE.MeshStandardMaterial({ color: 0x9098a0, metalness: this.P.env ? 0.78 : 0.1, /* utan miljökarta (låg grafik) blir metall svart */ roughness: 0.34, envMapIntensity: 0.95 }), top = Math.max(a[1], b[1]) + 6.2;
      for (const p of [a, b]) for (const [ox, oz] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) box(p[0] + ox, p[1], p[2] + oz, 0.1, top - p[1], 0.1, steel);
      const L = Math.hypot(b[0] - a[0], b[2] - a[2]), mid = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2], ry = -Math.atan2(b[2] - a[2], b[0] - a[0]);
      for (const dy of [0, 0.9]) box(mid[0], top - 1 + dy, mid[1], L + 1, 0.1, 0.8, steel, ry);
      const banTex = bannerTex('LÄHTÖ · MAALI', '#12151a', '#ffd400');
      const banMat = std ? new THREE.MeshStandardMaterial({ map: banTex, roughness: 0.75, metalness: 0.05, emissive: 0x181508, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ map: banTex, emissive: 0x181508, side: THREE.DoubleSide });
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.86, 1.1), banMat); ban.position.set(mid[0], top - 0.05, mid[1]); ban.rotation.y = ry; S.add(ban); }
    // byggnader ur bandata (torn, kansli, kiosk) med sadeltak i plåt/snö och reflekterande rutor
    const roofM = pbr(w ? 0xe9eef4 : 0x3b4048, w ? 0.88 : 0.42, w ? 0.0 : 0.45);
    const winM = new THREE.MeshStandardMaterial({ color: 0x1d2b38, roughness: 0.15, metalness: 0.78, envMapIntensity: 1.15 });
    for (const bd of trk.buildings || []) { const y = this.meshH(bd.x, bd.z), c = new THREE.Color(bd.col[0], bd.col[1], bd.col[2]); box(bd.x, y - 0.3, bd.z, bd.sx, bd.sy + 0.3, bd.sz, pbr(c, 0.86, 0.04));
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, Math.max(bd.sx, bd.sz) * 0.74, 1.5, 4, 1), roofM); roof.position.set(bd.x, y + bd.sy + 0.75, bd.z); roof.rotation.y = Math.PI / 4; roof.scale.set(bd.sx >= bd.sz ? 1 : bd.sx / bd.sz, 1, bd.sz > bd.sx ? 1 : bd.sz / bd.sx); roof.castShadow = true; roof.receiveShadow = true; S.add(roof);
      for (let k = 0; k < Math.floor(bd.sx / 3); k++) box(bd.x - bd.sx / 2 + 1.5 + k * 3, y + bd.sy * 0.45, bd.z + bd.sz / 2 + 0.02, 1.3, 1.0, 0.05, winM); }
    // reklamskyltar längs rakorna (tar emot solljus & skuggor naturligt)
    { const mats = SPONSORS.map((s, k) => { const tx = bannerTex(s, ['#ffd400', '#e0352b', '#1f5fb8', '#f4f1e8', '#1b1f1d'][k % 5], ['#111', '#fff', '#fff', '#111', '#ffd400'][k % 5]); return std ? new THREE.MeshStandardMaterial({ map: tx, roughness: 0.68, metalness: 0.06, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }); });
      const postM = pbr(0x555a60, 0.52, 0.55); let last = -99, k = 0;
      for (let i = 0; i < n; i += 4) { if (Math.abs(trk.K[i]) > 0.006 || i - last < 14 || trk.bulge(i)) continue; last = i; const sd = k % 2 ? 1 : -1, p = edge(i, sd, trk.verge + 1.5);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.15), mats[k % mats.length]); m.position.set(p[0], p[1] + 0.75, p[2]); m.rotation.y = p[3]; m.receiveShadow = true; S.add(m); for (const o of [-3.3, 3.3]) box(p[0] + Math.cos(p[3]) * o, p[1] - 0.2, p[2] - Math.sin(p[3]) * o, 0.08, 1.6, 0.08, postM); k++; } }
    // däckstaplar i ytterkurvor (matt gummi på High/Ultra)
    { const list = []; for (let i = 0; i < n; i += 2) { const k = trk.K[i]; if (Math.abs(k) < 0.018) continue; const sd = k > 0 ? -1 : 1; if (trk.bulge(i) * sd > 0) continue; list.push(edge(i, sd, trk.verge - 0.3)); }
      const g = new THREE.TorusGeometry(0.25, 0.1, 8, 16).rotateX(Math.PI / 2).scale(1, 1.2, 1), m1 = new THREE.InstancedMesh(g, pbr(0xffffff, 0.90, 0.04), list.length * 3), d = new THREE.Object3D(), col = new THREE.Color();
      list.forEach((p, i) => { for (let s = 0; s < 3; s++) { d.position.set(p[0], p[1] + 0.12 + s * 0.25, p[2]); d.updateMatrix(); m1.setMatrixAt(i * 3 + s, d.matrix); m1.setColorAt(i * 3 + s, col.set(s === 2 && i % 2 ? 0xd8d8d8 : s === 2 ? 0xc2261d : 0x1a1a1d)); } }); m1.castShadow = true; m1.receiveShadow = true; S.add(m1); }
    // koner på ön vid lisälenkkin
    { const j = trk.joker, list = []; for (let k = 2; k < j.JM - 2; k += 3) { const l = trk.locate(j.JX[k], j.JZ[k], trk.w(j.iOf(k)), 40), hw = trk.hwAt(l.i), gap = Math.abs(l.lat) - hw - j.w / 2; if (gap < 1.5 || gap > 12) continue; const [kx, kz] = trk.point(l.i, Math.sign(l.lat) * (hw + gap / 2)); list.push([kx, this.meshH(kx, kz), kz]); }
      const m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.26, 0.75, 10).translate(0, 0.375, 0), pbr(0xff6a12, 0.38, 0.05), Math.max(1, list.length)), d = new THREE.Object3D(); list.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.count = list.length; m.castShadow = true; S.add(m); }
    // portkoner i början och slutet av lisälenkkin: två stora koner per port, med vit reflexrand
    if (trk.joker.gates) { const pts = trk.joker.gates.flatMap(g => g.cones), body = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 0.95, 14).translate(0, 0.475, 0), pbr(0xff5a0a, 0.35, 0.06), pts.length),
        band = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.155, 0.215, 0.16, 14).translate(0, 0.56, 0), pbr(0xf8f8f8, 0.24, 0.12, { emissive: 0x383838 }), pts.length),
        base = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.05, 0.62).translate(0, 0.025, 0), pbr(0x1a1a1a, 0.88, 0.04), pts.length), d = new THREE.Object3D();
      pts.forEach(([x, z], i) => { d.position.set(x, this.meshH(x, z), z); d.updateMatrix(); for (const m of [body, band, base]) m.setMatrixAt(i, d.matrix); });
      for (const m of [body, band, base]) { m.castShadow = true; S.add(m); } }
    // flaggposter
    const posts = (trk.posts && trk.posts.length ? trk.posts.map(p => [p.x, p.z]) : [...Array(7)].map((_, q) => { const p = edge(Math.round((q + 0.5) * n / 7), 1, trk.verge + 4); return [p[0], p[2]]; }));
    // gul flagga som lippumiehen viftar med vid incident (dold tills race.js säger till via setYellow)
    this.yFlags = []; const yMat = new THREE.MeshLambertMaterial({ color: 0xffd400, side: THREE.DoubleSide, emissive: 0x3a3000 });
    const postFlagM = new THREE.MeshLambertMaterial({ color: 0xffe100, side: THREE.DoubleSide });
    for (const [q, [x, z]] of posts.entries()) { const o = {}; trk.heightAt(x, z, o); if (o.d < 1.5) continue; const yh = this.meshH(x, z);
      { const fg = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 5).translate(0, 0.9, 0), lam(0x222222)), cl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8).translate(0.55, 0, 0), yMat);
        cl.position.y = 1.45; fg.add(pole, cl); fg.position.set(x - 1.2, this.meshH(x - 1.2, z) + 1.35, z); fg.visible = false; S.add(fg); this.yFlags[q] = { g: fg, cl }; }
      box(x, yh, z, 1.8, 0.25, 1.8, lam(0x6b5a45)); box(x, yh + 0.25, z, 1.6, 1.0, 1.6, pbr(0xf0b415, 0.65, 0.08)); box(x + 0.7, yh + 1.25, z + 0.7, 0.06, 1.9, 0.06, pbr(0x333333, 0.45, 0.6));
      const pfGeo = new THREE.PlaneGeometry(0.62, 0.44, 5, 1).translate(0.31, 0, 0);
      const pf = new THREE.Mesh(pfGeo, postFlagM); pf.position.set(x + 0.7, yh + 2.84, z + 0.7); S.add(pf);
      this.flags.push({ geo: pfGeo, len: 0.62, phase: q * 1.9 + 0.7, amp: 0.55 }); }
    // depå: tält utanför startområdet
    { const i0 = trk.finishIdx || 0, sd = -trk.outSign || 1, tent = [0xd92b20, 0x1f5fb8, 0xf4f1e8, 0xffd400, 0x1e8a4a], o = {};
      for (let k = 0; k < (this.q ? 16 : 7); k++) { const p = edge(i0 - 40 + k * 7, sd, trk.verge + 16 + (k % 3) * 9 + rnd() * 4); trk.heightAt(p[0], p[2], o); if (o.d < trk.verge + 8) continue; const yh = this.meshH(p[0], p[2]);
        if (k % 3) { for (const [ox, oz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) box(p[0] + ox, yh, p[2] + oz, 0.07, 2.2, 0.07, lam(0xcccccc)); const r = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.1, 4), lam(tent[k % 5])); r.position.set(p[0], yh + 2.75, p[2]); r.rotation.y = Math.PI / 4; r.castShadow = true; S.add(r); } } }
    // STOP-skylt efter mål
    if (!trk.exit) { const p = edge((trk.finishIdx || 0) + 70, 1, 1.2); box(p[0], p[1], p[2], 0.08, 2.1, 0.08, lam(0x555555)); const s = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#c8201a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = '900 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOP', 64, 66); }), side: THREE.DoubleSide })); s.position.set(p[0], p[1] + 2.3, p[2]); s.rotation.y = p[3] + Math.PI / 2; S.add(s); }
  }
  // Fler detaljer längs banan: kantstolpar, stenar, buskar/tuvor, publik bakom avspärrningsband, funktionärer, strålkastarmaster
  buildDetails() { const THREE = T(), trk = this.trk, S = this.scene, n = trk.n, w = this.winter, q = this.q, rnd = mulberry(hash(trk.id + 'details')), o = {}, d = new THREE.Object3D(), col = new THREE.Color();
    const at = (i, sd, extra) => { i = trk.w(i); const l = trk.limits(i), lat = (sd > 0 ? l[1] : l[0]) + sd * extra, x = trk.X[i] + trk.NX[i] * lat, z = trk.Z[i] + trk.NZ[i] * lat; trk.heightAt(x, z, o); return [x, this.meshH(x, z), z, -Math.atan2(trk.TZ[i], trk.TX[i]), o.d]; };
    const inst = (geo, mat, list, shadow = false) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((e, k) => { d.position.set(e.x, e.y, e.z); d.rotation.set(e.rx || 0, e.ry || 0, 0); d.scale.set(e.sx ?? e.s ?? 1, e.sy ?? e.s ?? 1, e.s ?? 1); d.updateMatrix(); m.setMatrixAt(k, d.matrix); if (e.c !== undefined) m.setColorAt(k, col.set(e.c)); });
      m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; S.add(m); return m; };
    const V = trk.verge;
    // kantstolpar (vita med svart band och reflex) längs båda sidorna
    { const posts = [], bands = []; for (let i = 0; i < n; i += 10) { if (trk.bulge(i)) continue; for (const sd of [1, -1]) { const p = at(i, sd, V - 0.2); if (p[4] < 0) continue; posts.push({ x: p[0], y: p[1], z: p[2], ry: p[3] }); bands.push({ x: p[0], y: p[1] + 0.72, z: p[2], ry: p[3] }); } }
      inst(new THREE.BoxGeometry(0.1, 0.9, 0.1).translate(0, 0.45, 0), new THREE.MeshLambertMaterial({ color: 0xf2f2ee }), posts); inst(new THREE.BoxGeometry(0.11, 0.12, 0.11), new THREE.MeshLambertMaterial({ color: 0x111111, emissive: 0x220000 }), bands); }
    // stenar och tuvor/buskar på och bakom vallarna
    { const rocks = [], tufts = []; for (let k = 0; k < (q ? 520 : 240); k++) { const i = Math.floor(rnd() * n), sd = rnd() < 0.5 ? 1 : -1, p = at(i, sd, V + 0.5 + rnd() * 14); if (p[4] < V - 0.5) continue;
        if (k % 3 === 0) rocks.push({ x: p[0], y: p[1] - 0.05, z: p[2], ry: rnd() * 6, rx: rnd(), s: 0.25 + rnd() * 0.5, sy: 0.18 + rnd() * 0.3, c: w ? 0x9aa0a8 : [0x7d7a72, 0x8e8a80, 0x6a675f][k % 3 ? 1 : 0] });
        else tufts.push({ x: p[0], y: p[1] - 0.05, z: p[2], ry: rnd() * 6, s: 0.4 + rnd() * 0.7, sy: 0.3 + rnd() * 0.6, c: w ? 0xe8edf2 : [0x4f6b2a, 0x5d7a30, 0x6f7f3a, 0x3f5a24][k % 4] }); }
      inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), rocks, true);
      inst(new THREE.ConeGeometry(0.7, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), tufts); }
    // publikplatser i ytterkurvorna: avspärrningsband på stolpar + åskådare
    { const spots = []; for (let i = 0; i < n; i += 6) { const k = trk.K[i]; if (Math.abs(k) < 0.02 || trk.bulge(i)) continue; if (spots.length && i - spots[spots.length - 1][0] < 60) continue; spots.push([i, k > 0 ? -1 : 1]); }
      { const f0 = trk.w((trk.finishIdx || 0) + 10); if (!trk.bulge(f0) && !spots.some(sp => Math.abs(sp[0] - f0) < 30)) spots.unshift([f0, trk.outSign || 1]); } // publik vid start och mål
      const posts = [], tape = [], bodies = [], heads = [], shirts = [0xd92b20, 0x1f5fb8, 0xf4f1e8, 0xffd400, 0x1e8a4a, 0x222222, 0xff7a1a, 0x6a3d9a, 0x8a8f96];
      for (const [i0, sd] of spots.slice(0, q ? 10 : 6)) { let prev = null;
        for (let i = i0 - 14; i <= i0 + 14; i += 2) { const p = at(i, sd, V + 5.2); if (p[4] < V + 2) { prev = null; continue; } posts.push({ x: p[0], y: p[1], z: p[2] });
          if (prev) { const dx = p[0] - prev[0], dz = p[2] - prev[2], dy = p[1] - prev[1], L = Math.hypot(dx, dz); tape.push({ x: (p[0] + prev[0]) / 2, y: (p[1] + prev[1]) / 2 + 0.95, z: (p[2] + prev[2]) / 2, ry: -Math.atan2(dz, dx), s: L, sy: 1, rx: 0, c: (i / 2) % 2 ? 0xe01e1e : 0xf4f4f4 }); }
          prev = p;
          for (let r = 0; r < (q ? 3 : 2); r++) { if (rnd() < 0.3) continue; const pp = at(i + rnd() * 2, sd, V + 6.2 + r * 0.9 + rnd() * 0.4); if (pp[4] < V + 3 || this.nearExit(pp[0], pp[2], 1.2)) continue; const hgt = 0.9 + rnd() * 0.25;
            const ii = trk.w(Math.round(i)), fx = -sd * trk.NX[ii], fz = -sd * trk.NZ[ii]; // ansiktet mot banan, lite olika håll (tittar efter bilarna)
            bodies.push({ x: pp[0], y: pp[1], z: pp[2], ry: rnd() * 6, face: Math.atan2(-fz, fx) + (rnd() - 0.5) * 1.1, s: 1, sy: hgt, c: shirts[Math.floor(rnd() * shirts.length)] }); heads.push({ x: pp[0], y: pp[1] + hgt * 1.55 + 0.13, z: pp[2], s: 1, c: [0xf0c8a0, 0xe0b088, 0xc89070, 0x8a5a3c][Math.floor(rnd() * 4)] }); } } }
      inst(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 5).translate(0, 0.55, 0), new THREE.MeshLambertMaterial({ color: 0xe8e8e8 }), posts);
      const tg = new THREE.BoxGeometry(1, 0.07, 0.01); inst(tg, new THREE.MeshBasicMaterial({ color: 0xffffff }), tape.map(t => ({ ...t, s: 1, sx: t.s, sy: 1 })));
      const bodM = inst(new THREE.CylinderGeometry(0.17, 0.2, 1.55, 7).translate(0, 0.78, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), bodies, true);
      const headM = inst(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), heads);
      // riktiga åskådare (crowd.glb: 16 personer i olika poser och kläder) ersätter cylindrarna när modellen har laddats
      if (bodies.length) crowdScene().then(sc => { if (!sc || this.scene !== S) return; const P = []; sc.traverse(m => { if (m.isMesh) P.push(m); }); if (!P.length) return;
        const mat = new THREE.MeshLambertMaterial({ map: P[0].material.map, side: THREE.DoubleSide }); if (mat.map) { mat.map.anisotropy = 4; mat.map.colorSpace = THREE.NoColorSpace; mat.map.needsUpdate = true; } // linjärt som resten av scenen, annars blir kläderna för mörka
        const groups = P.map(() => []); bodies.forEach((b, k) => groups[(((k * 7 + Math.floor(b.x * 13 + b.z * 7)) % P.length) + P.length) % P.length].push(b));
        groups.forEach((L, g) => { if (!L.length) return; const im = new THREE.InstancedMesh(P[g].geometry, mat, L.length);
          L.forEach((b, k) => { d.position.set(b.x, b.y, b.z); d.rotation.set(0, b.face, 0); const sc2 = 0.94 + ((k * 37 + g * 11) % 13) / 100; d.scale.set(sc2, sc2, sc2); d.updateMatrix(); im.setMatrixAt(k, d.matrix); });
          im.receiveShadow = true; im.frustumCulled = false; S.add(im); (this.crowd ||= []).push({ im, L, sc: L.map((_, k) => 0.94 + ((k * 37 + g * 11) % 13) / 100), ph: L.map((_, k) => (k * 2.39 + g * 1.7) % 6.28) }); });
        if (bodM) bodM.visible = false; if (headM) headM.visible = false; }).catch(() => { }); }
    // funktionärer i orange västar vid flaggposterna
    { const list = [], hd = []; for (const pst of trk.posts && trk.posts.length ? trk.posts : []) { trk.heightAt(pst.x - 1.2, pst.z, o); if (o.d < 1.5) continue; const yh = this.meshH(pst.x - 1.2, pst.z); list.push({ x: pst.x - 1.2, y: yh, z: pst.z, sy: 1.05, s: 1, c: 0xff6a12 }); hd.push({ x: pst.x - 1.2, y: yh + 1.75, z: pst.z, s: 1, c: 0xf0c8a0 }); }
      inst(new THREE.CylinderGeometry(0.18, 0.2, 1.55, 7).translate(0, 0.78, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), list, true); inst(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), hd); }
    // strålkastarmaster vid start/mål (galvaniserat stål + varmare strålkastarsken vid regn/mulet)
    { const i0 = trk.finishIdx || 0, greyW = this.weather !== 'sol';
      const pole = this.P.std ? new THREE.MeshStandardMaterial({ color: 0x868e96, metalness: 0.72, roughness: 0.36 }) : new THREE.MeshLambertMaterial({ color: 0x7c8288 });
      const lampM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: greyW ? 0xffe4b0 : 0x8a8a70, emissiveIntensity: greyW ? 1.5 : 0.7 });
      for (const [di, sd] of [[-30, 1], [25, -1], [80, 1]]) { const p = at(i0 + di, sd, V + 7); if (p[4] < V + 3) continue; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 14, 8), pole); m.position.set(p[0], p[1] + 7, p[2]); m.castShadow = true; S.add(m);
        const hb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 2.2), lampM); hb.position.set(p[0], p[1] + 14, p[2]); hb.rotation.y = p[3] + Math.PI / 2; S.add(hb); } }
    // däckspår (mörka gummi-/grusränder) i kurvorna längs idealspåret
    { const marks = []; for (let i = 0; i < n; i += 2) { const k = trk.K[i]; if (Math.abs(k) < 0.012 || trk.bulge(i)) continue; const ii = trk.w(i), l = trk.limits(ii), lat = (l[0] + l[1]) / 2 - Math.sign(k) * (l[1] - l[0]) * 0.18, hd = -Math.atan2(trk.TZ[ii], trk.TX[ii]);
        for (const off of [-0.75, 0.75]) { const x = trk.X[ii] + trk.NX[ii] * (lat + off), z = trk.Z[ii] + trk.NZ[ii] * (lat + off); marks.push({ x, y: this.hAt(x, z) + 0.025, z, rx: -Math.PI / 2, ry: 0, s: 1 }); marks[marks.length - 1].hd = hd; } }
      if (marks.length) { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.3, 0.32), new THREE.MeshBasicMaterial({ color: w ? 0x8b939c : 0x2a241c, transparent: true, opacity: w ? 0.35 : 0.28, depthWrite: false }), marks.length);
        marks.forEach((e, k) => { d.position.set(e.x, e.y, e.z); d.rotation.set(0, e.hd, 0); d.rotateX(-Math.PI / 2); d.scale.set(1, 1, 1); d.updateMatrix(); m.setMatrixAt(k, d.matrix); }); m.renderOrder = 1; S.add(m); } }
    // höbalar (runda, inplastade) i några ytterkurvor
    { const bales = []; for (let i = 0; i < n; i += 8) { const k = trk.K[i]; if (Math.abs(k) < 0.015 || trk.bulge(i) || rnd() < 0.5) continue; const p = at(i, k > 0 ? -1 : 1, V + 3.2); if (p[4] < V + 1) continue; bales.push({ x: p[0], y: p[1] + 0.6, z: p[2], rx: Math.PI / 2, ry: p[3], s: 1, c: rnd() < 0.5 ? 0xf2f2ee : 0x2e4a2a }); }
      inst(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 14), new THREE.MeshLambertMaterial({ color: 0xffffff }), bales, true); }
    // finska flaggor (levande vindrörelse i frame()), bajamajor, parasoller och grillkiosk vid publikplatserna och starten
    { const i0 = trk.finishIdx || 0, flagTex = canvasTex(96, 60, (g, W2, H2) => { g.fillStyle = '#fff'; g.fillRect(0, 0, W2, H2); g.fillStyle = '#1a3d8f'; g.fillRect(26, 0, 16, H2); g.fillRect(0, 22, W2, 16); }), flagM = new THREE.MeshLambertMaterial({ map: flagTex, side: THREE.DoubleSide }), poleM = this.P.std ? new THREE.MeshStandardMaterial({ color: 0xe8ecef, metalness: 0.65, roughness: 0.35 }) : new THREE.MeshLambertMaterial({ color: 0xf0f0f0 });
      let fIdx = 0;
      for (const [di, sd] of [[-14, -1], [-6, -1], [2, -1], [40, 1], [140, 1]]) { const p = at(i0 + di, sd, V + 9); if (p[4] < V + 4) continue; const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 8, 6), poleM); pl.position.set(p[0], p[1] + 4, p[2]); pl.castShadow = true; S.add(pl);
        const fGeo = new THREE.PlaneGeometry(1.8, 1.1, 8, 2).translate(0.9, 0, 0);
        const f = new THREE.Mesh(fGeo, flagM); f.position.set(p[0], p[1] + 7.3, p[2]); f.rotation.y = p[3]; S.add(f);
        this.flags.push({ geo: fGeo, len: 1.8, phase: fIdx++ * 1.7, amp: 1.0 }); }
      const toilets = [], troofs = [], umb = [], ustick = []; const spotsI = []; for (let i = 0; i < n; i += 6) { const k = trk.K[i]; if (Math.abs(k) < 0.02 || trk.bulge(i)) continue; if (spotsI.length && i - spotsI[spotsI.length - 1][0] < 60) continue; spotsI.push([i, k > 0 ? -1 : 1]); }
      for (const [i, sd] of spotsI.slice(0, q ? 8 : 4)) { const t = at(i + 18, sd, V + 10); if (t[4] > V + 5) for (let r = 0; r < 2; r++) { const x = t[0] + Math.cos(t[3]) * r * 1.4, z = t[2] - Math.sin(t[3]) * r * 1.4, y = this.meshH(x, z); toilets.push({ x, y, z, ry: t[3], s: 1, c: 0x2a6fd6 }); troofs.push({ x, y: y + 2.25, z, ry: t[3], s: 1, c: 0xe8e8e8 }); }
        for (const di of [-8, 6]) { const u = at(i + di, sd, V + 9.5 + rnd() * 2); if (u[4] < V + 4) continue; umb.push({ x: u[0], y: u[1] + 2.1, z: u[2], s: 1, c: [0xd92b20, 0xffd400, 0x1f5fb8, 0x1e8a4a][Math.floor(rnd() * 4)] }); ustick.push({ x: u[0], y: u[1], z: u[2], s: 1 }); } }
      inst(new THREE.BoxGeometry(1.2, 2.2, 1.2).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), toilets, true); inst(new THREE.BoxGeometry(1.3, 0.1, 1.3), new THREE.MeshLambertMaterial({ color: 0xffffff }), troofs);
      inst(new THREE.ConeGeometry(1.3, 0.5, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), umb, true); inst(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 5).translate(0, 1.1, 0), new THREE.MeshLambertMaterial({ color: 0xdddddd }), ustick);
      // grillkiosk
      { const p = at(i0 + 20, -(trk.outSign || 1), V + 14); if (p[4] > V + 9) { const kio = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 2.2), new THREE.MeshLambertMaterial({ color: 0xc23a22 })); kio.position.set(p[0], p[1] + 1.2, p[2]); kio.rotation.y = p[3]; kio.castShadow = true; S.add(kio);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.55), new THREE.MeshBasicMaterial({ map: bannerTex('GRILLI · MAKKARA · KAHVI', '#ffd400', '#111'), side: THREE.DoubleSide })); sign.position.set(p[0], p[1] + 2.75, p[2]); sign.rotation.y = p[3]; S.add(sign);
        const smokeM = new THREE.MeshBasicMaterial({ color: 0xcfd2d6, transparent: true, opacity: 0.35, depthWrite: false }); for (let k = 0; k < 5; k++) { const sm = new THREE.Mesh(new THREE.SphereGeometry(0.35 + k * 0.18, 8, 6), smokeM); sm.position.set(p[0] + k * 0.25, p[1] + 3.2 + k * 0.7, p[2] + k * 0.15); S.add(sm); } } } }
    // elledning med trästolpar längs en sida av området
    { const polesL = [], pts = []; const sd = -(trk.outSign || 1); for (let i = 0; i < n; i += 22) { const p = at(i, sd, V + 34); if (p[4] < V + 26) continue; polesL.push({ x: p[0], y: p[1], z: p[2], s: 1 }); pts.push([p[0], p[1] + 8.6, p[2]]); }
      inst(new THREE.CylinderGeometry(0.13, 0.17, 9, 6).translate(0, 4.5, 0), new THREE.MeshLambertMaterial({ color: 0x5a4632 }), polesL, true);
      const seg = []; for (let k = 1; k < pts.length; k++) { const a0 = pts[k - 1], a1 = pts[k]; if (Math.hypot(a1[0] - a0[0], a1[2] - a0[2]) > 70) continue; for (const o2 of [-0.5, 0, 0.5]) { for (let t = 0; t < 6; t++) { const f0 = t / 6, f1 = (t + 1) / 6, sag = f => -1.1 * 4 * f * (1 - f); seg.push(a0[0] + (a1[0] - a0[0]) * f0, a0[1] + (a1[1] - a0[1]) * f0 + sag(f0) + o2 * 0.1, a0[2] + (a1[2] - a0[2]) * f0 + o2, a0[0] + (a1[0] - a0[0]) * f1, a0[1] + (a1[1] - a0[1]) * f1 + sag(f1) + o2 * 0.1, a0[2] + (a1[2] - a0[2]) * f1 + o2); } } }
      if (seg.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg), 3)); S.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x222222 }))); } }
  }
  // ---------- utkörningen efter mål (exit.js): väg, funktionär med straffskylt och STOP-skylt ----------
  nearExit(x, z, m = 1) { const r = exitNear(this.trk.exit, x, z); return !!r && r.d < EXIT.hw + m; }
  // landskapet hålls borta från vägen: instanser (stenar, tuvor, gräs, stolpar, publik …) och små föremål som står på den döljs
  clearExit() { const THREE = T(), M = new THREE.Matrix4(), P = new THREE.Vector3(), Z = new THREE.Matrix4().makeScale(0, 0, 0), sph = new THREE.Sphere(); this.scene.updateMatrixWorld(true);
    this.scene.traverse(o => {
      if (o.isInstancedMesh) { let ch = false; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); P.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); if (this.nearExit(P.x, P.z, 1.0)) { o.setMatrixAt(i, Z); ch = true; } } if (ch) o.instanceMatrix.needsUpdate = true; return; }
      if (!o.isMesh || !o.geometry) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere) return; sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); if (sph.radius > 9) return;
      if (this.nearExit(sph.center.x, sph.center.z, Math.min(3, sph.radius) + 0.5)) o.visible = false; }); }
  buildExit() { const THREE = T(), trk = this.trk, ex = trk.exit, S = this.scene, w = this.winter, H = EXIT.hw;
    // vägarna (utkörningen och en egen startväg): grus (snö på vintern), lite mörkare än banan
    for (const [P, CUM] of [[ex.pts, ex.cum], ex.start ? [ex.start.pts, ex.start.cum] : null].filter(Boolean)) { const cnt = P.length, pos = new Float32Array(cnt * 6), col = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), nor = new Float32Array(cnt * 6), idx = [], c0 = w ? [0.86, 0.89, 0.94] : [0.55, 0.45, 0.33], o = {}, ED = [[], []];
      for (let k = 0; k < cnt; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(cnt - 1, k + 1)], tx = b.x - a.x, tz = b.z - a.z, L = Math.hypot(tx, tz) || 1, nx = -tz / L, nz = tx / L, v = CUM[k] / 8;
        for (const [q, sd] of [[0, -1], [1, 1]]) { const x = P[k].x + nx * sd * H, z = P[k].z + nz * sd * H; const y = trk.heightAt(x, z, o) + 0.045; pos.set([x, y, z], k * 6 + q * 3); if (k % 2 === 0 || k === cnt - 1) ED[q].push({ x, y, z, ox: nx * sd, oz: nz * sd }); col.set(c0.map(c => c * (0.94 + 0.06 * Math.sin(k * 0.7 + q))), k * 6 + q * 3); nor.set([0, 1, 0], k * 6 + q * 3); uv.set([q, v], k * 4 + q * 2); }
        if (k < cnt - 1) { const r = k * 2; idx.push(r, r + 1, r + 2, r + 1, r + 3, r + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
      const mat = this.flatMat || new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), m = new THREE.Mesh(g, mat); m.userData.yta = 'väg'; m.receiveShadow = true; S.add(m); for (const e of ED) this.apron(e.map(q => ({ ...q, hole: this.onMain(q.x, q.z) }))); for (const k of [0, ED[0].length - 1]) this.curtain([ED[0][k], ED[1][k]]); }
    // depåplanen: grus (snö på vintern) med ljusa linjer längs körgångarna
    const FD = ex.field; if (FD) { const g = new THREE.PlaneGeometry(FD.L, FD.W, 1, 1); g.rotateX(-Math.PI / 2); const col = new Float32Array(g.attributes.position.count * 3), c0 = w ? [0.88, 0.9, 0.95] : [0.6, 0.5, 0.37];
      for (let k = 0; k < col.length; k += 3) col.set(c0, k); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * FD.L / 8, uv.getY(k) * FD.W / 8);
      const m = new THREE.Mesh(g, this.flatMat || new THREE.MeshLambertMaterial({ vertexColors: true })); m.userData.yta = 'väg'; m.position.set(FD.x, FD.y + 0.04, FD.z); m.rotation.y = -Math.atan2(FD.uz, FD.ux); m.receiveShadow = true; S.add(m); this.apron(this.rectEdge(FD.x, FD.z, FD.ux, FD.uz, FD.L, FD.W, FD.y + 0.04), true);
      const lanes = FD.W >= 92 ? [-FD.W / 4, FD.W / 4] : [0], lineM = new THREE.MeshBasicMaterial({ color: w ? 0x8a6a4a : 0xe8e2d0 });
      for (const lv of lanes) for (const sg of [-1, 1]) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(FD.L - 10, 0.18).rotateX(-Math.PI / 2), lineM); ln.position.set(FD.x + FD.vx * (lv + sg * 3.6), FD.y + 0.06, FD.z + FD.vz * (lv + sg * 3.6)); ln.rotation.y = -Math.atan2(FD.uz, FD.ux); S.add(ln); } }
    // funktionären: orange väst med reflexband, mössa, och en arm som håller upp straffskylten
    const lam = c => new THREE.MeshLambertMaterial({ color: c }), F = new THREE.Group(), add = (geo, mat, x, y, z, par = F) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };
    const pants = lam(0x1f2733), vest = lam(0xff6a12), refl = new THREE.MeshLambertMaterial({ color: 0xd8dde2, emissive: 0x30343a }), skin = lam(0xe2b48c), cap = lam(0x16181c), shirt = lam(0x2c3e66);
    for (const sx of [-0.1, 0.1]) { add(new THREE.CylinderGeometry(0.075, 0.07, 0.86, 8), pants, sx, 0.43, 0); add(new THREE.BoxGeometry(0.11, 0.07, 0.24), cap, sx, 0.035, 0.05); }
    add(new THREE.BoxGeometry(0.4, 0.62, 0.24), vest, 0, 1.17, 0); for (const y of [1.0, 1.2]) add(new THREE.BoxGeometry(0.405, 0.045, 0.245), refl, 0, y, 0);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), skin, 0, 1.52, 0); add(new THREE.SphereGeometry(0.115, 14, 10), skin, 0, 1.64, 0);
    add(new THREE.SphereGeometry(0.12, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0, 1.67, 0); add(new THREE.BoxGeometry(0.2, 0.02, 0.12), cap, 0, 1.68, 0.12);
    const arm = (x, par) => { const pv = new THREE.Group(); pv.position.set(x, 1.43, 0); par.add(pv); add(new THREE.CylinderGeometry(0.045, 0.042, 0.6, 8).translate(0, -0.3, 0), shirt, 0, 0, 0, pv); add(new THREE.SphereGeometry(0.045, 8, 6), skin, 0, -0.62, 0, pv); return pv; };
    arm(-0.25, F); const ra = arm(0.25, F);
    // skylten i handen: vit skiva med svart kant, texten ritas om för varje bil (canvas)
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const tex = new THREE.CanvasTexture(cv);
    const board = new THREE.Group(); board.position.set(0, -0.66, 0); ra.add(board); add(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 6).translate(0, 0.25, 0), lam(0x6b5a45), 0, 0, 0, board);
    const plate = add(new THREE.PlaneGeometry(0.92, 0.69), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), 0, 0.78, 0.02, board); plate.castShadow = false;
    board.visible = false;
    const o = ex.off, i0 = trk.w(Math.round(trk.finishIdx || 0)); F.position.set(o.x, trk.heightAt(o.x, o.z), o.z); F.rotation.y = Math.atan2(-trk.NX[i0] + 0.75 * trk.TX[i0], -trk.NZ[i0] + 0.75 * trk.TZ[i0]); S.add(F); // vänd snett mot bilarna som kommer
    this.exitF = { F, ra, board, cv, tex, k: 0, tgt: 0 };
    // STOP-skylten strax före funktionären (vänd mot bilarna som kommer)
    { const p = ex.stop, y = trk.heightAt(p.x, p.z), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 6).translate(0, 1.05, 0), lam(0x555555)); pole.position.set(p.x, y, p.z); pole.castShadow = true; S.add(pole);
      const st = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#c8201a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = '900 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOP', 64, 66); }), side: THREE.DoubleSide }));
      st.position.set(p.x, y + 2.3, p.z); st.rotation.y = p.ry; S.add(st); }
  }
  // Teamens depåplatser i rader: bussen och tälten kommer från modellerna (pitProps). Platser utan bil i heatet står tomma
  // (de fylldes förut med enkla lådbilar).
  buildPits() { const ex = this.trk.exit; if (!ex?.field || this.pitsBuilt) return; this.pitsBuilt = true; this.pitProps(ex.field, ex); }
  // varje teamplats: ett tält som rallybilen kör in under (rakt in med nosen först), en buss bakom tältet (den svarta eller den
  // orange, slumpvis) och ibland ett tält till bredvid (manifest.pitProps). Tälten är Arvids depåtält med öppna sidor, i olika färger.
  pitProps(F, ex) { const S0 = this.scene; pitPropScenes().then(P0 => { if (this.scene !== S0) return; const THREE = T(), S = this.scene, trk = this.trk, P = { ...(P0 || {}) };
    const prep = k => { const it = P[k]; if (!it) return null; if (it.parts) return it; const sc = it.scene; sc.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(sc), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3())
      , s = it.def.scale || 1, rot = sz.z > sz.x ? Math.PI / 2 : 0;
      // normalisering: centrera, ställ på marken, längsta axeln längs x, skala till riktig storlek
      const N = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeRotationY(rot)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -b.min.y - (it.def.sink || 0) / s, -c.z));
      const parts = []; sc.traverse(m => { if (m.isMesh) parts.push({ geo: m.geometry, mat: m.material, M: N.clone().multiply(m.matrixWorld) }); });
      it.parts = parts; it.len = (rot ? sz.z : sz.x) * s; it.wid = (rot ? sz.x : sz.z) * s; return it; };
    // ny modell av de trianglar i en modell som klarar testet keep(a, b, c) (hörnen i meter, normaliserade), centrerad på nytt
    const subset = (k, keep) => { const it = prep(k); if (!it) return null; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), bb = new THREE.Box3(), parts = [];
      for (const pt of it.parts) { const g = pt.geo, pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count, kept = [];
        for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
          A.fromBufferAttribute(pos, i0).applyMatrix4(pt.M); B.fromBufferAttribute(pos, i1).applyMatrix4(pt.M); C.fromBufferAttribute(pos, i2).applyMatrix4(pt.M);
          if (keep(A, B, C)) { kept.push(i0, i1, i2); bb.expandByPoint(A); bb.expandByPoint(B); bb.expandByPoint(C); } }
        if (!kept.length) continue; const g2 = new THREE.BufferGeometry(); for (const a in g.attributes) g2.setAttribute(a, g.attributes[a]); g2.setIndex(kept); parts.push({ geo: g2, mat: pt.mat, M: pt.M.clone() }); }
      if (!parts.length) return null; const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()), Tm = new THREE.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z);
      for (const pt of parts) pt.M.premultiply(Tm); return { parts, len: sz.x, wid: sz.z }; };
    const D = {};
    // Arvids depåtält (tre tält i rad, öppna sidor): hela raden, två tält eller ett tält (manifestets bays = stolparnas x i
    // meter). Tyget har ingen textur – varje tält får en egen färg (instansfärg på nätet 'fabric')
    if (P.tent) { const bx = P.tent.def.bays || [-4.42, -1.30, 1.65, 4.43], cx = (a, b, c) => (a.x + b.x + c.x) / 3;
      D.tent3 = prep('tent'); D.tent2 = subset('tent', (a, b, c) => cx(a, b, c) < bx[2] + 0.15); D.tent1 = subset('tent', (a, b, c) => cx(a, b, c) < bx[1] + 0.15); }
    for (const k in D) if (!D[k]) delete D[k];
    const COLS = [0xd8241c, 0xf2c418, 0x1f8a3a, 0xf07a12, 0x1d1d22, 0xeeeeea, 0x2a6fd6, 0x7a3ab8, 0x18a3b0, 0xc2185b, 0x6b8e23, 0x9aa3ad];
    // vanliga bussfärger (vit, silver, grå, svart, mörkblå, blå, mörkgrön, beige, gul) – tälten får ha brokigare färger
    const BUSC = [0xeeeeea, 0xeeeeea, 0xb9bec4, 0x5c636b, 0x1d1d22, 0x16294f, 0x2a5a9c, 0x1f4a30, 0xcfc3a4, 0xd9b23a];
    // bussarnas lackering: karossens lack (svarta bussens mörka plåt, orange bussens orange delar) får bussens egen färg och
    // ovanpå den en dekor i en annan färg (rand, svep, tvåfärgad eller dubbla ränder) – räknat i modellens mått, rutorna lämnas
    const BUS_MODE = new Map([[P.bus_black, 1], [P.bus_orange, 2]]);
    const busMat = (mt, mode) => { const m = mt.clone(); m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMain; attribute vec4 aDecor; varying vec3 vMain; varying vec4 vDecor; varying vec3 vMP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMP = position; vMain = aMain; vDecor = aDecor;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMain; varying vec4 vDecor; varying vec3 vMP;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 tc = diffuseColor.rgb; float lum = dot(tc, vec3(0.299, 0.587, 0.114)), body = 0.0, shade = 1.0; vec3 base = tc;
          ${mode === 1 ? `bool win = (abs(vMP.z) > 1.25 && vMP.y > 2.55 && vMP.y < 3.35) || (vMP.x > 5.6 && vMP.y > 1.15 && vMP.y < 3.4) || (vMP.x < -6.2 && vMP.y > 1.6 && vMP.y < 3.3);
          body = (!win && lum < 0.075 && vMP.y > 0.2) ? 1.0 : 0.0; shade = clamp(lum / 0.022, 0.55, 1.45); base = vMain * shade;`
          : `float sat = (max(tc.r, max(tc.g, tc.b)) - min(tc.r, min(tc.g, tc.b))) / max(max(tc.r, max(tc.g, tc.b)), 1e-3);
          float orange = step(0.45, sat) * step(tc.g * 1.15, tc.r) * step(tc.b * 1.6, tc.r), cream = (1.0 - orange) * step(0.22, lum) * step(sat, 0.3) * step(0.45, vMP.y) * step(vMP.y, 2.18);
          body = max(orange, cream); shade = orange > 0.5 ? clamp(lum / 0.11, 0.5, 1.5) : clamp(lum / 0.55, 0.6, 1.25); base = orange > 0.5 ? vMain * shade : tc;`}
          float p = vDecor.w, y = vMP.y, d = 0.0;
          if (p > 0.5 && p < 1.5) d = step(1.25, y) * step(y, 1.55);
          else if (p > 1.5 && p < 2.5) d = step(abs(y - (0.45 + 0.17 * (vMP.x + 6.5))), 0.22) * step(y, 2.5);
          else if (p > 2.5 && p < 3.5) d = step(y, 1.0);
          else if (p > 3.5) d = max(step(1.62, y) * step(y, 1.72), step(1.82, y) * step(y, 1.92));
          diffuseColor.rgb = mix(tc, mix(base, vDecor.rgb * shade, d), body); }`); };
      m.customProgramCacheKey = () => 'bus' + mode; return m; };
    const place = (it, list) => { if (!it || !list.length) return; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), One = new THREE.Vector3(1, 1, 1), col = new THREE.Color(), mode = BUS_MODE.get(it) || 0;
      for (const pt of it.parts) { const cloth = pt.mat?.name === 'fabric'; // tunt dubbelsidigt tyg tar inte emot skuggor: annars skuggfläckar på taket
        const bus = mode && pt.mat?.map, geo = bus ? pt.geo.clone() : pt.geo, im = new THREE.InstancedMesh(geo, bus ? busMat(pt.mat, mode) : pt.mat, list.length); im.castShadow = true; im.receiveShadow = !cloth; im.frustumCulled = false; const tint = pt.mat?.name === 'fabric';
        const aM = bus ? new Float32Array(list.length * 3) : null, aD = bus ? new Float32Array(list.length * 4) : null;
        list.forEach((p, i) => { Q.setFromAxisAngle(Y, -p.ry); V.set(p.x, p.y, p.z); M.compose(V, Q, One).multiply(pt.M); im.setMatrixAt(i, M); if (tint) im.setColorAt(i, col.setHex(p.col));
          if (bus) { col.setHex(p.col); aM.set([col.r, col.g, col.b], i * 3); col.setHex(p.dec); aD.set([col.r, col.g, col.b, p.pat], i * 4); } });
        if (bus) { geo.setAttribute('aMain', new THREE.InstancedBufferAttribute(aM, 3)); geo.setAttribute('aDecor', new THREE.InstancedBufferAttribute(aD, 4)); }
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; S.add(im); } };
    let lastCol = -1; const rnd = mulberry(hash(trk.id + 'pitprops')), L = new Map(), pickCol = () => { let k; do k = Math.floor(rnd() * COLS.length); while (k === lastCol); lastCol = k; return COLS[k]; };
    const add = (it, x, z, ry) => { if (!it) return; if (!L.has(it)) L.set(it, []); L.get(it).push({ x, y: F.y + 0.02, z, ry, col: pickCol() }); };
    const lumOf = h => 0.3 * ((h >> 16) & 255) + 0.59 * ((h >> 8) & 255) + 0.11 * (h & 255);
    const addBus = (it, x, z, ry) => { add(it, x, z, ry); const p = L.get(it).at(-1); p.col = BUSC[Math.floor(rnd() * BUSC.length)]; let dec, n = 0; do dec = BUSC[Math.floor(rnd() * BUSC.length)]; while ((dec === p.col || Math.abs(lumOf(dec) - lumOf(p.col)) < 60) && ++n < 30); p.dec = dec; p.pat = Math.floor(rnd() * 5); };
    const veh = ['bus_black', 'bus_orange'].map(prep).filter(Boolean);
    // tältet över bilens plats: två tält efter varandra (bilen kör in under dem) eller hela raden på tvären (bilen i mittentältet)
    const ports = [];
    if (D.tent2) ports.push(sl => { add(D.tent2, sl.port.x, sl.port.z, sl.port.h); return 1; }, sl => { add(D.tent2, sl.port.x, sl.port.z, sl.port.h); return 1; });
    if (D.tent3) ports.push(sl => { add(D.tent3, sl.port.x, sl.port.z, sl.port.h + Math.PI / 2); return 2; });
    for (const sl of ex.slots) {
      if (veh.length) addBus(veh[Math.floor(rnd() * veh.length)], sl.veh.x, sl.veh.z, sl.laneH + (rnd() < 0.5 ? Math.PI : 0));
      const n = ports.length ? ports[Math.floor(rnd() * ports.length)](sl) : 0, sp = sl.side[rnd() < 0.5 ? 0 : 1];
      if (n === 1 && D.tent1 && rnd() < 0.6) add(D.tent1, sp.x, sp.z, sl.laneH + (rnd() < 0.5 ? Math.PI : 0)); } // ibland ett tält till bredvid
    for (const [it, list] of L) place(it, list); }); }
  // funktionären visar straffet: tags = [[kod, namn], …] eller null (inget straff → han säger ingenting, armen nere)
  exitBoard(tags) { const E = this.exitF; if (!E) return; E.tgt = tags && tags.length ? 1 : 0; if (!E.tgt) return;
    const g = E.cv.getContext('2d'), W = E.cv.width, Hh = E.cv.height; g.fillStyle = '#fff'; g.fillRect(0, 0, W, Hh); g.lineWidth = 18; g.strokeStyle = '#111'; g.strokeRect(9, 9, W - 18, Hh - 18);
    g.fillStyle = '#c8201a'; g.font = '800 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VAROITUS', W / 2, 62);
    const codes = tags.map(t => t[0]).join(' '), fs = Math.min(190, Math.floor(820 / Math.max(2, codes.length))); g.fillStyle = '#111'; g.font = `900 ${fs}px Arial`; g.fillText(codes, W / 2, 200);
    g.font = '700 30px Arial'; g.fillStyle = '#333'; const nm = tags.map(t => t[1]).filter(Boolean).join(' · '); g.fillText(nm.length > 34 ? nm.slice(0, 33) + '…' : nm, W / 2, 322); E.tex.needsUpdate = true; }
  exitTick(o) { const E = this.exitF; if (!E) return; const dt = Math.min(0.05, o.dt || 0.016); E.k += Math.max(-dt * 3, Math.min(dt * 3, E.tgt - E.k)); const u = E.k * E.k * (3 - 2 * E.k);
    E.ra.rotation.x = -2.35 * u; E.board.rotation.x = 2.35 * u; E.board.visible = E.k > 0.25; E.F.children[0] && (E.F.rotation.z = Math.sin((o.t || 0) * 1.3) * 0.012); }
  buildClouds() { const THREE = T(), rnd = mulberry(77), wx = this.weather;
    const cCol = this.tod === 'natt' ? 0x1b2444 : wx === 'regn' ? 0x6c7682 : wx === 'mulet' ? 0x9aa4b0 : wx === 'dimma' ? 0xc2cbd2 : wx === 'sno' ? 0xd2dae2 : 0xfff8ee;
    const op = wx === 'regn' ? 0.55 : wx === 'mulet' ? 0.62 : 0.48;
    const m = new THREE.MeshBasicMaterial({ color: cCol, transparent: true, opacity: op, fog: false, depthWrite: false }), g = new THREE.SphereGeometry(1, 10, 8);
    for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, r = 850 + rnd() * 1450, grp = new THREE.Group(); for (let q = 0; q < 5; q++) { const s = new THREE.Mesh(g, m); s.position.set((rnd() - 0.5) * 140, (rnd() - 0.5) * 14, (rnd() - 0.5) * 65); s.scale.set(55 + rnd() * 60, 14 + rnd() * 12, 36 + rnd() * 36); grp.add(s); } grp.position.set(Math.cos(a) * r, 360 + rnd() * 260, Math.sin(a) * r); this.scene.add(grp); } }

  // ---------- bilar ----------
  addCar(body, paint, opt = {}) { const THREE = T(), G = new THREE.Group(), st = carStyle(opt.model, body), L = st.L, W = st.W, h = L / 2, bp = st.bp;
    // ritningsmått (bp): axlarna ligger på ±hjulbas/2, fram-/bakparti efter verkliga överhäng; profilen är 0,11 m mindre än ytterkanten (rundningen)
    const WB = bp ? bp.wb : L * 0.6, hF = bp ? WB / 2 + bp.fo - 0.11 : h, hR = bp ? bp.L - bp.fo - WB / 2 - 0.11 : h, XD = d => hF + 0.11 - d;
    const col = new THREE.Color(paint[0], paint[1], paint[2]);
    const pm = new THREE.MeshStandardMaterial({ color: col, metalness: 0.14, roughness: 0.48, envMapIntensity: 0.72 }), dark = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.85 }), glass = new THREE.MeshStandardMaterial({ color: 0x182430, roughness: 0.16, metalness: 0.35, envMapIntensity: 0.95, side: THREE.DoubleSide }), steel = new THREE.MeshStandardMaterial({ color: 0xa2a8b0, metalness: 0.82, roughness: 0.28, envMapIntensity: 0.9 }); pm.userData.paint = 1; // markör för skadesystemet (bucklor)
    const lamp = new THREE.MeshStandardMaterial({ color: 0xf6f4e8, emissive: 0x4a4430, roughness: 0.32, metalness: 0.15 }), amber = new THREE.MeshStandardMaterial({ color: 0xe8901c, emissive: 0x3a2008, roughness: 0.3 });
    const tail = new THREE.MeshBasicMaterial({ color: 0x8a0f0a }); G.userData.brake = tail;
    { const sh = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.75, W + 0.8), new THREE.MeshBasicMaterial({ map: carContactTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -24 })); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.035; sh.renderOrder = 2; sh.userData.keep = 1; sh.userData.noShadow = 1; G.add(sh); G.userData.aoShadow = sh;
      if (this.P && !this.P.smap && this.weather === 'sol') { const b = new SunBlob(L, W); G.add(b.mesh); G.userData.sunBlob = b; } } // kontaktskugga under bilen, och på låg grafik en enkel solskugga
    const ext = (pts, width, mat, bevel = 0.11) => { const s = roundShape(pts, st.round); const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 8 }); g.translate(0, 0, -width / 2 + bevel); const m = new THREE.Mesh(g, mat); m.castShadow = true; G.add(m); return m; };
    const box = (x, y, z, sx, sy, sz, m, ry = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.rotation.y = ry; G.add(b); return b; };
    const disc = (x, y, z, r, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 18), m); c.rotation.z = Math.PI / 2; c.position.set(x, y, z); G.add(c); return c; };
    // ---- kaross: framparti efter modellens stil (rak "låda" eller sluttande kil), bakparti efter karosstyp
    const nb = st.nose === 'box', fx = hF, belt = bp ? bp.belt : st.belt, kH = bp ? Math.max(0.7, (bp.ws - 0.11) / (st.nose === 'shark' ? 1.3 : 1.25)) : 1, hoodY = bp?.hoodF ? bp.hoodF - 0.11 : 0.70;
    const front = nb ? [[fx - 0.02, 0.36], [fx + 0.02, 0.62], [fx, belt - 0.06], [fx - 0.12, belt]]
      : st.nose === 'shark' ? [[fx - 0.04, 0.36], [fx + 0.02, 0.5], [fx + 0.03, 0.66], [fx - 0.22 * kH, belt - 0.03], [fx - 0.7 * kH, belt]]
      : [[fx - 0.04, 0.34], [fx + 0.01, 0.52], [fx - 0.12, hoodY], [fx - 0.75 * kH, belt - 0.03], [fx - 1.15 * kH, belt]];
    const rear = st.tailT === 'notch' ? [[-hR + 0.35, belt + 0.03], [-hR + 0.02, belt], [-hR, 0.62], [-hR + 0.04, 0.36]] : [[-hR + 0.1, belt + 0.02], [-hR, belt - 0.05], [-hR - 0.01, 0.62], [-hR + 0.04, 0.36]];
    // öppna hjulhus: halvcirkelformade urtag i karossens underkant vid varje hjulaxel
    const axX = WB / 2, AR = 0.41, arch = cx => { const pts = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; pts.push([cx + AR * Math.cos(a), 0.31 + AR * Math.sin(a) + (k === 0 || k === 10 ? 0.01 : 0)]); } return pts; };
    const bodyPts = [[-hR + 0.06, 0.32], ...rear.slice().reverse(), ...front.slice().reverse(), [hF - 0.06, 0.32], ...arch(axX), ...arch(-axX)]; ext(bodyPts, W, pm);
    { const lin = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.95 }); for (const cx of [axX, -axX]) { const b = new THREE.Mesh(new THREE.BoxGeometry(AR * 2 + 0.04, AR + 0.02, W - 0.46), lin); b.position.set(cx, 0.31 + (AR + 0.02) / 2, 0); G.add(b); } } // hjulhusens innerskärmar
    const rr = mulberry(hash((opt.model || body) + ':' + (opt.num || 0) + ':' + paint.join(','))); // samma bil ser alltid likadan ut
    // växthus: vindrutans lutning och taklinje efter stil
    const top = bp ? bp.H - 0.09 : st.H, aB = bp ? XD(bp.ws) : hF - st.hood, aT = bp ? XD(bp.rf) : aB - st.rake;
    const rT = bp ? XD(bp.rr) : st.tailT === 'notch' ? -hR + st.deck + 0.42 : st.tailT === 'liftback' ? -hR + 1.3 : st.tailT === 'hatch' ? -hR + 0.45 : -hR + 0.12,
      rB = bp ? XD(bp.cb) : st.tailT === 'notch' ? -hR + st.deck : st.tailT === 'liftback' ? -hR + 0.18 : st.tailT === 'hatch' ? -hR + 0.12 : -hR + 0.04;
    ext(st.arch ? [[rB, belt - 0.02], [rT, top - 0.03], [(rT + aT) / 2, top + 0.05], [aT, top - 0.01], [aB, belt - 0.02]] : [[rB, belt - 0.02], [rT, top], [aT, top + 0.01], [aB, belt - 0.02]], W - 0.2, pm, 0.09);
    const win = (pts, z) => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), glass); m.position.z = z; G.add(m); };
    const bx = (aT + rT) / 2 - 0.05 + (st.tailT === 'wagon' ? -0.25 : 0) - (st.coupe ? 0.35 : 0) + (st.tailT === 'liftback' ? 0.1 : 0), zs = (W - 0.2) / 2 + 0.006, wb0 = belt + 0.03, wt = top - 0.07;
    for (const z of [zs, -zs]) { win([[aB - 0.16, wb0], [aT + 0.02, wt], [bx + 0.06, wt], [bx + 0.06, wb0]], z);
      const kink = st.kink ? [[rT + 0.2, wt], [rT + 0.32, wt - 0.08], [rB + 0.36, wb0]] : [[rT + 0.12, wt], [rB + 0.2, wb0]];
      win([[bx - 0.06, wb0], [bx - 0.06, wt], ...kink], z);
      if (st.tailT === 'wagon') win([[rT + 0.08, wt], [rT - 0.02, wb0 + 0.02], [rT + 0.2, wb0]], z); }
    const slant = (x0, y0, x1, y1, wd) => { const len = Math.hypot(x1 - x0, y1 - y0); let nx = (y1 - y0) / len, ny = -(x1 - x0) / len; if (ny < 0) { nx = -nx; ny = -ny; }
      const ax = x0 + (x1 - x0) * 0.1 + nx * 0.1, ay = y0 + (y1 - y0) * 0.1 + ny * 0.1, bx2 = x0 + (x1 - x0) * 0.93 + nx * 0.1, by = y0 + (y1 - y0) * 0.93 + ny * 0.1, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ax, ay, -wd / 2, ax, ay, wd / 2, bx2, by, wd / 2, bx2, by, -wd / 2]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); G.add(new THREE.Mesh(g, glass)); };
    slant(aB, belt - 0.02, aT, top, W - 0.42); slant(rB, belt - 0.02, rT, top, W - 0.42);
    // ---- front: strålkastare och grill efter märkesstil (inga emblem)
    const BV = 0.11, ly = nb ? belt - 0.2 : st.nose === 'shark' ? 0.6 : 0.6, lx = (nb ? fx + 0.025 : st.nose === 'shark' ? fx + 0.035 : fx - 0.005) + BV, lz = W / 2 - 0.3;
    for (const sd of [1, -1]) {
      if (st.lights === 'twinRound') { disc(lx, ly, sd * (lz + 0.04), 0.085, lamp); disc(lx - 0.01, ly, sd * (lz - 0.17), 0.075, lamp); box(lx - 0.01, ly, sd * (lz - 0.06), 0.02, 0.2, 0.5, dark); }
      else if (st.lights === 'round') { box(lx - 0.005, ly, sd * lz, 0.02, 0.22, 0.24, dark); disc(lx, ly, sd * lz, 0.09, lamp); }
      else if (st.lights === 'squareWide') { box(lx, ly, sd * (lz - 0.02), 0.03, 0.17, 0.42, lamp); box(lx, ly, sd * (lz + 0.24), 0.03, 0.17, 0.09, amber); }
      else if (st.lights === 'wideRect') { box(lx - 0.02, ly - 0.02, sd * (lz - 0.06), 0.03, 0.11, 0.5, lamp); box(lx - 0.025, ly - 0.02, sd * (lz + 0.24), 0.03, 0.09, 0.1, amber); }
      else if (st.lights === 'slim') { box(lx - 0.03, ly + 0.05, sd * (lz - 0.02), 0.06, 0.1, 0.4, lamp, sd * 0.15); }
      else { box(lx, ly, sd * lz, 0.03, 0.14, 0.34, lamp); box(lx - 0.01, ly - 0.12, sd * (lz + 0.1), 0.02, 0.05, 0.16, amber); }
    }
    const gy = ly - (st.grille === 'kidney' ? 0.0 : 0.0);
    if (st.grille === 'kidney') { for (const sd of [1, -1]) { const k = box(lx + 0.005, gy, sd * 0.085, 0.03, 0.17, 0.12, dark); const fr = box(lx + 0.0, gy, sd * 0.085, 0.025, 0.2, 0.15, steel); fr.scale.set(1, 1, 1); } }
    else if (st.grille === 'volvo') { box(lx + 0.005, gy, 0, 0.03, 0.2, 0.62, steel); for (let i = -2; i <= 2; i++) box(lx + 0.015, gy + i * 0.035, 0, 0.02, 0.012, 0.56, dark); }
    else if (st.grille === 'trapezoid') { box(lx - 0.02, 0.48, 0, 0.04, 0.16, 0.7, dark); box(lx - 0.01, 0.48, 0, 0.03, 0.18, 0.74, steel).scale.set(1, 1, 1); }
    else if (st.grille === 'blackbar') { box(lx + 0.0, ly, 0, 0.03, 0.12, W - 0.7, dark); }
    else if (st.grille === 'bars') { box(lx + 0.005, gy, 0, 0.03, 0.16, 0.66, dark); for (let i = -1; i <= 1; i++) box(lx + 0.015, gy + i * 0.05, 0, 0.02, 0.018, 0.64, steel); }
    else if (st.grille === 'slat') { box(lx, gy - 0.02, 0, 0.03, 0.12, 0.7, dark); box(lx + 0.01, gy - 0.02, 0, 0.02, 0.025, 0.72, steel); }
    else box(lx, gy - 0.04, 0, 0.03, 0.07, 0.6, dark);
    // ---- bak: baklyktor (lyser vid inbromsning)
    const tx = -hR - 0.012 - BV, ty = st.tailT === 'notch' ? belt - 0.1 : 0.72;
    for (const sd of [1, -1]) {
      if (st.tails === 'vertical') { box(tx + 0.02, 0.95, sd * (W / 2 - 0.12), 0.05, 0.62, 0.14, tail); }
      else if (st.tails === 'round') { disc(tx, ty, sd * (W / 2 - 0.25), 0.07, tail); disc(tx, ty, sd * (W / 2 - 0.45), 0.07, tail); }
      else box(tx, ty, sd * (W / 2 - 0.3), 0.03, st.tails === 'tall' ? 0.2 : 0.13, 0.42, tail);
    }
    if (st.wing) { box(-hR + 0.35, top - 0.12, 0, 0.32, 0.03, W - 0.2, pm); for (const sd of [1, -1]) box(-hR + 0.38, top - 0.22, sd * (W / 2 - 0.2), 0.12, 0.2, 0.04, pm); box(-hR + 0.22, belt + 0.12, 0, 0.26, 0.025, W - 0.25, pm); }
    if (st.rub) for (const sd of [1, -1]) { const e0 = 0.1 - (L - 0.9) / 2, e1 = 0.1 + (L - 0.9) / 2; for (const [x0, x1] of [[e0, -axX - AR - 0.02], [-axX + AR + 0.02, axX - AR - 0.02], [axX + AR + 0.02, e1]]) if (x1 > x0) box((x0 + x1) / 2, 0.56, sd * (W / 2 + 0.105), x1 - x0, 0.07, 0.03, dark); box(hF + 0.06, 0.4, 0, 0.12, 0.14, W - 0.1, dark); box(-hR - 0.06, 0.42, 0, 0.12, 0.13, W - 0.1, dark); }
    if (st.lip) { box(hF + 0.04, 0.25, 0, 0.14, 0.04, W - 0.16, dark); for (const sd of [1, -1]) box(0.0, 0.3, sd * (W / 2 + 0.1), 2 * (axX - AR - 0.04), 0.06, 0.05, pm); }
    if (st.gtwing) { const wx = -hR + 0.32, wy = belt + 0.42; box(wx, wy, 0, 0.36, 0.035, W - 0.08, pm); for (const sd of [1, -1]) { box(wx + 0.04, wy - 0.17, sd * 0.42, 0.14, 0.34, 0.03, pm); box(wx, wy + 0.02, sd * (W / 2 - 0.04), 0.4, 0.14, 0.02, pm); } }
    if (st.rails) for (const sd of [1, -1]) box((aT + rT) / 2 - 0.1, top + 0.05, sd * (W / 2 - 0.28), Math.abs(aT - rT) * 0.8, 0.035, 0.035, dark);
    G.userData.style = st;
    // tävlingsnummer: svart plåt över hela bakre sidorutan med stora vita siffror (som på riktiga rokkibilar)
    if (opt.num) { const numTxt = String(opt.num), tex = canvasTex(256, 160, (g, w2, h2) => { g.fillStyle = '#0d0d0f'; g.fillRect(0, 0, w2, h2); g.fillStyle = '#f7f6f0'; g.font = '900 128px "Arial Black", Impact, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(numTxt, w2 * 0.42, h2 / 2 + 6, w2 * 0.72); });
      const plateM = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const kink = st.kink ? [[rT + 0.2, wt], [rT + 0.32, wt - 0.08], [rB + 0.36, wb0]] : [[rT + 0.12, wt], [rB + 0.2, wb0]], poly = [[bx - 0.08, wb0 - 0.02], [bx - 0.08, wt + 0.02], ...kink.map(p => [p[0] - 0.01, p[1]])];
      for (const z of [zs + 0.006, -zs - 0.006]) { const sh = new THREE.Shape(); poly.forEach((p, k) => k ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); const g = new THREE.ShapeGeometry(sh), pa = g.attributes.position, uv = g.attributes.uv;
        const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        for (let k = 0; k < pa.count; k++) { const u = (pa.getX(k) - x0) / (x1 - x0); uv.setXY(k, z > 0 ? u : 1 - u, (pa.getY(k) - y0) / (y1 - y0)); }
        const m = new THREE.Mesh(g, plateM); m.position.z = z; G.add(m); } }
    { const net = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.36), netMat()); net.position.set((aB - 0.16 + bx + 0.06) / 2 - 0.02, 1.13, -zs - 0.012); net.rotation.y = Math.PI; G.add(net); }
    // hjul, hjulhus, bromsskivor (med glöd vid hård inbromsning), stötfångare, bromsljus
    const wb = WB, wheels = [], frontWheels = [], rearWheels = [];
    const brakeDiscMatF = new THREE.MeshStandardMaterial({ color: 0x969ca4, metalness: 0.8, roughness: 0.34, emissive: 0x000000, emissiveIntensity: 0 });
    const brakeDiscMatR = new THREE.MeshStandardMaterial({ color: 0x969ca4, metalness: 0.8, roughness: 0.34, emissive: 0x000000, emissiveIntensity: 0 });
    const brakeHaloMatF = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff5a18, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const brakeHaloMatR = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff4812, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const x of [wb / 2, -wb / 2]) for (const z of [W / 2 - 0.1, -W / 2 + 0.1]) {
      const isF = x > 0, piv = new THREE.Group(); piv.position.set(x, 0.31, z); const wh = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.21, 24), [detMats().tread, detMats().side, detMats().side]); t.rotation.x = Math.PI / 2; t.castShadow = true; wh.add(t);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.22, 10), steel); rim.rotation.x = Math.PI / 2; wh.add(rim); for (let s = 0; s < (st.alloy ? 5 : 4); s++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(st.alloy ? 0.045 : 0.06, 0.34, 0.225), st.alloy ? steel : dark); sp.rotation.z = s * Math.PI / (st.alloy ? 5 : 4); wh.add(sp); }
      for (let s = 0; s < 4; s++) { const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.235, 6), dark); nut.rotation.x = Math.PI / 2; nut.position.set(Math.cos(s * 1.571 + 0.785) * 0.07, Math.sin(s * 1.571 + 0.785) * 0.07, 0); wh.add(nut); }
      const bDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16), isF ? brakeDiscMatF : brakeDiscMatR); bDisc.rotation.x = Math.PI / 2; bDisc.position.z = z > 0 ? -0.08 : 0.08; piv.add(bDisc);
      const cal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.06), detMats().red); cal.position.set(-0.1, 0.06, z > 0 ? -0.06 : 0.06); piv.add(cal);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), isF ? brakeHaloMatF : brakeHaloMatR); halo.position.z = z > 0 ? 0.025 : -0.025; halo.visible = false; halo.userData.noShadow = 1; halo.renderOrder = 3; piv.add(halo);
      piv.add(wh); G.add(piv);
      const wRef = { piv, wh, front: isF, halo, baseY: 0.31, tyre: t };
      wheels.push(wRef); (isF ? frontWheels : rearWheels).push(wRef);
    }
    // Fifteen52-fälgen (rim.glb) ersätter den enkla fälgen på alla bilar: snurrar och svänger med de riktiga hjulen, två detaljnivåer
    rimScene().then(R => { if (!R) return; const lv = [0, 1].map(l => ['spoke', 'badge'].map(n => R.getObjectByName(n + l)).filter(Boolean));
      for (const w of wheels) { const lod = new THREE.LOD();
        _rimM ||= [new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.3, roughness: 0.36 }), new THREE.MeshStandardMaterial({ color: 0x18191c, metalness: 0.2, roughness: 0.3 })]; // ljus aluminiumfälg + mörk navkapsel
        lv.forEach((ms, l) => { const g = new THREE.Group(); for (const m of ms) g.add(new THREE.Mesh(m.geometry, m.material?.map ? m.material : _rimM[m.name.startsWith('spoke') ? 0 : 1])); lod.addLevel(g, l ? 16 : 0); }); // fälgens egen färgbild, mörk navkapsel
        if (w.piv.position.z < 0) lod.rotation.y = Math.PI; // fälgen är i hjulets mått (falg.py); utsidan utåt på båda sidor
        for (const ch of w.wh.children) if (ch !== w.tyre) ch.visible = false; lod.userData.rim = 1; w.wh.add(lod);
        // riktigt däck runt fälgen: rundad profil (utbuktande sidoväggar, rundade axlar) + bromsskiva bakom ekrarna
        _tyreG ||= tyreGeo(THREE); const T0 = w.tyre; T0.geometry = _tyreG.tyre; T0.rotation.x = 0;
        _rimM[2] ||= new THREE.MeshStandardMaterial({ color: 0x74777c, metalness: 0.4, roughness: 0.45 });
        const disc = new THREE.Mesh(_tyreG.disc, _rimM[2]); disc.position.z = w.piv.position.z < 0 ? 0.06 : -0.06; w.wh.add(disc); } }).catch(() => { });
    G.userData.wheels = wheels; G.userData.frontWheels = frontWheels; G.userData.rearWheels = rearWheels;
    G.userData.brakeGlow = { discF: brakeDiscMatF, discR: brakeDiscMatR, haloF: brakeHaloMatF, haloR: brakeHaloMatR };
    const bm = opt.bars ? steel : dark; for (const [x, s] of [[hF + 0.02, 1], [-hR - 0.02, -1]]) { const br = st.bigBumper ? 0.13 : 0.1; const b = new THREE.Mesh(new THREE.CylinderGeometry(br, br, W - 0.16, 14), st.bigBumper && !opt.bars ? dark : bm); b.rotation.x = Math.PI / 2; b.scale.set(0.85, 1, 1); b.position.set(x + Math.sign(x) * (st.bigBumper ? 0.06 : 0), 0.42, 0); G.add(b);
      for (const z of [(W - 0.16) / 2, -(W - 0.16) / 2]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), bm); e.scale.set(0.85, 1, 1); e.position.set(x, 0.42, z); G.add(e); } }
    if (opt.mirrors) for (const z of [W / 2 + 0.08, -W / 2 - 0.08]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.16), dark); m.position.set(aB - 0.1, 0.99, z); G.add(m); }
    // ---- detaljer: dörrfogar, handtag, backspeglar, registerskyltar, solskydd, torkare, stänkskydd, bogserkrokar, avgasrör, takventil, dekaler
    { const D = detMats(), zS = W / 2 + 0.004, doors4 = !st.coupe && body !== 'coupe', aPil = aB - 0.08, dEnd = doors4 ? -wb / 2 + 0.42 : bx - 0.02;
      const seam = (x, y0, y1, z) => box(x, (y0 + y1) / 2, z, 0.012, y1 - y0, 0.006, D.seam);
      for (const sd of [1, -1]) { const z = sd * zS;
        seam(aPil, 0.4, belt - 0.02, z); seam(bx - 0.02, 0.36, belt - 0.02, z); if (doors4) seam(dEnd, 0.42, belt - 0.02, z);
        box((aPil + dEnd) / 2, 0.37, z, aPil - dEnd, 0.008, 0.006, D.seam);
        box(bx + 0.12, belt - 0.1, z + sd * 0.01, 0.13, 0.028, 0.02, steel); if (doors4) box(dEnd + 0.18, belt - 0.1, z + sd * 0.01, 0.13, 0.028, 0.02, steel);
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.15), D.door[(opt.num ? +opt.num || 0 : 3) % D.door.length]); dec.position.set((aPil + bx) / 2, 0.62, z + sd * 0.002); if (sd < 0) dec.rotation.y = Math.PI; G.add(dec);
        if (!opt.mirrors) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.15), dark); m.position.set(aB - 0.12, belt + 0.07, sd * (W / 2 + 0.07)); G.add(m); }
        // stänkskydd bakom bakhjulen
        box(-wb / 2 - 0.4, 0.2, sd * (W / 2 - 0.13), 0.012, 0.26, 0.24, D.flap); }
      // registerskyltar fram och bak
      const plTxt = ['ABC', 'RKK', 'ZXL', 'GHT', 'NOP', 'KJU', 'VBG', 'EFT'][(String(opt.num || 0).length + (+opt.num || 0)) % 8] + '-' + (100 + ((+opt.num || 7) * 37) % 899), plateMat = new THREE.MeshBasicMaterial({ map: canvasTex(256, 56, (g, w2, h2) => { g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w2, h2); g.fillStyle = '#1d3f9a'; g.fillRect(0, 0, 30, h2); g.fillStyle = '#ffd400'; g.font = '700 12px Arial'; g.textAlign = 'center'; g.fillText('FIN', 15, h2 - 8); g.strokeStyle = '#111'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w2 - 3, h2 - 3); g.fillStyle = '#111'; g.font = '900 40px "Arial Narrow", Arial'; g.fillText(plTxt, 143, 43, 210); }) });
      for (const [x, ry] of [[hF + 0.125, Math.PI / 2], [-hR - 0.125, -Math.PI / 2]]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.115), plateMat); pl.position.set(x, 0.43, 0); pl.rotation.y = ry; G.add(pl); }
      // bogserkrokar (röda band), avgasrör och kort avgasflamma vid backfire
      box(hF + 0.13, 0.27, 0.36, 0.04, 0.05, 0.06, D.red); box(-hR - 0.13, 0.27, -0.36, 0.04, 0.05, 0.06, D.red);
      { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 10), steel); ex.rotation.z = Math.PI / 2; ex.position.set(-hR - 0.02, 0.24, W / 2 - 0.38); G.add(ex);
        const bf = new THREE.Group(); bf.position.set(-hR - 0.17, 0.24, W / 2 - 0.38); bf.visible = false;
        const bfOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const bfCoreMat = new THREE.MeshBasicMaterial({ color: 0xbce8ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const bfGlowMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff8c2a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const fOuter = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.48, 8, 1, true).rotateZ(Math.PI / 2).translate(-0.24, 0, 0), bfOuterMat);
        const fCore = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 8, 1, true).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), bfCoreMat);
        const fGlowA = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), bfGlowMat); fGlowA.position.x = -0.06; fGlowA.rotation.y = Math.PI / 2;
        const fGlowB = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), bfGlowMat); fGlowB.position.x = -0.14;
        for (const fm of [fOuter, fCore, fGlowA, fGlowB]) { fm.userData.noShadow = 1; fm.renderOrder = 4; bf.add(fm); }
        G.add(bf); G.userData.backfire = { g: bf, outerMat: bfOuterMat, coreMat: bfCoreMat, glowMat: bfGlowMat }; }
      // solskyddsremsa överst på vindrutan + torkare
      { const x0 = aB, y0 = belt - 0.02, x1 = aT, y1 = top, len = Math.hypot(x1 - x0, y1 - y0); let nx = (y1 - y0) / len, ny = -(x1 - x0) / len; if (ny < 0) { nx = -nx; ny = -ny; }
        const P = f => [x0 + (x1 - x0) * f + nx * 0.104, y0 + (y1 - y0) * f + ny * 0.104], a0 = P(opt.num ? 0.66 : 0.78), a1 = P(0.95), wd = W - 0.44, g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([a0[0], a0[1], wd / 2, a0[0], a0[1], -wd / 2, a1[0], a1[1], -wd / 2, a1[0], a1[1], wd / 2]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); G.add(new THREE.Mesh(g, opt.num ? new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, map: canvasTex(512, 112, (c, w2, h2) => { c.fillStyle = 'rgba(10,14,22,0.35)'; c.fillRect(0, 0, w2, h2); c.fillStyle = '#fff'; c.font = '900 96px "Arial Black", Impact, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(opt.num), w2 / 2, h2 / 2 + 3); }) }) : D.sun));
        const w0 = P(0.14); for (const zc of [0.28, -0.22]) { const wp = box(w0[0], w0[1], zc, 0.02, 0.02, 0.5, D.seam); wp.rotation.y = 0.25; } }
      // regnljus, motorhuvslås, tanklock, främre stänkskydd
      {
        const rl = box(-hR + (st.tailT === 'notch' ? st.deck : 0.25) + 0.02, belt + 0.12, 0, 0.04, 0.07, 0.16, new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0x7a0a04 })); rl.rotation.z = 0.4;
        for (const sd of [1, -1]) { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), steel); pin.position.set(fx - 0.25, (nb ? belt : 0.72) + 0.01, sd * 0.5); G.add(pin);
          box(wb / 2 - 0.42, 0.2, sd * (W / 2 - 0.13), 0.012, 0.2, 0.22, D.flap); }
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 14), dark); cap.rotation.x = Math.PI / 2; cap.position.set(-wb / 2 - 0.05, belt - 0.12, W / 2 + 0.006); G.add(cap); }
      // takventil
      box(aT - 0.3, top + 0.03, 0, 0.26, 0.06, 0.32, dark); }
    // ---- rokkiralli-look efter referensbilderna: omålade/felfärgade plåtar, smuts och repor, nätgrill, plåtade rutor, maskotar och flaggor
    { const D = detMats(), PANEL = [0x121214, 0x121214, 0x5d6266, 0x7a1812, 0xe9e7e0, 0xd8a21c, 0x1f3f8a, 0x3a4a2a], pick = () => { let c; do c = PANEL[Math.floor(rr() * PANEL.length)]; while (new THREE.Color(c).distanceTo ? false : false); return c; };
      const panelMat = c => { const m = new THREE.MeshStandardMaterial({ color: c, metalness: 0.02, roughness: 0.88, envMapIntensity: 0.35 }); m.userData.paint = 1; return m; };
      // huv i annan färg (vanligast svart) – följer huvens profil ovanpå karossen
      if (rr() < 0.55) { const hp = [[aB - 0.04, belt], ...front.filter(p => p[1] >= (nb ? belt - 0.1 : 0.62)).sort((p, q) => q[0] - p[0]).reverse().filter(p => p[0] > aB - 0.04)].sort((p, q) => p[0] - q[0]);
        if (hp.length >= 2) { const sh = new THREE.Shape(), up = 0.118, dn = 0.07; hp.forEach((p, k) => k ? sh.lineTo(p[0], p[1] + up) : sh.moveTo(p[0], p[1] + up)); for (let k = hp.length - 1; k >= 0; k--) sh.lineTo(hp[k][0] + (k === hp.length - 1 ? -0.04 : 0), hp[k][1] + up - dn);
          const g = new THREE.ExtrudeGeometry(sh, { depth: W - 0.34, bevelEnabled: false }); g.translate(0, 0, -(W - 0.34) / 2); const hm = new THREE.Mesh(g, panelMat(rr() < 0.6 ? 0x121214 : pick())); hm.castShadow = true; G.add(hm);
          if (rr() < 0.5) box(hp[0][0] + (hp[hp.length - 1][0] - hp[0][0]) * 0.55, (hp[0][1] + hp[hp.length - 1][1]) / 2 + up + 0.02, 0, 0.32, 0.04, 0.42, dark); } } // ventilationshål/scoop i huven
      // en dörr eller en skärm i annan färg
      if (rr() < 0.45) { const sd = rr() < 0.5 ? 1 : -1, c = pick(), x0 = rr() < 0.6 ? bx + 0.0 : -wb / 2 + 0.45, x1 = x0 === bx ? aB - 0.1 : bx - 0.04; const pl = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0) - 0.03, belt - 0.42), panelMat(c)); pl.position.set((x0 + x1) / 2, (belt + 0.38) / 2, sd * (W / 2 + 0.003)); if (sd < 0) pl.rotation.y = Math.PI; G.add(pl); }
      // smuts, repor, rost och dekor på sidorna (en canvas per bil, följer karossens sidoprofil)
      { const style = Math.floor(rr() * 5), accent = ['#f08a1c', '#e8d21a', '#e02a20', '#2bd0ff', '#f4f4f0'][Math.floor(rr() * 5)], seed = rr() * 1000;
        const tex = canvasTex(512, 160, (g, w2, h2) => { const r2 = mulberry(seed | 0);
          if (style === 1) { g.strokeStyle = accent; g.lineWidth = 9; g.beginPath(); let x = 40; g.moveTo(x, 110); while (x < 470) { x += 22 + r2() * 14; g.lineTo(x, 50 + r2() * 20); x += 22 + r2() * 14; g.lineTo(x, 105 + r2() * 15); } g.stroke(); }
          else if (style === 2) { g.fillStyle = accent; g.fillRect(70, 60, 380, 14); g.fillRect(70, 82, 380, 7); }
          else if (style === 3) { g.fillStyle = accent; g.beginPath(); g.moveTo(0, 160); g.lineTo(150, 160); g.lineTo(230, 0); g.lineTo(80, 0); g.fill(); }
          for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(${r2() < 0.5 ? '230,230,225' : '40,30,20'},${0.15 + r2() * 0.35})`; g.lineWidth = 0.6 + r2() * 1.6; const x = r2() * w2, y = 20 + r2() * 120; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r2() - 0.5) * 120, y + (r2() - 0.5) * 18); g.stroke(); }
          for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${120 + r2() * 40 | 0},${60 + r2() * 30 | 0},${20 + r2() * 15 | 0},${0.25 + r2() * 0.3})`; g.beginPath(); g.arc(r2() * w2, 60 + r2() * 100, 2 + r2() * 9, 0, 6.3); g.fill(); }
          const mud = g.createLinearGradient(0, h2, 0, h2 * 0.35); mud.addColorStop(0, 'rgba(70,58,42,0.85)'); mud.addColorStop(0.45, 'rgba(85,70,50,0.45)'); mud.addColorStop(1, 'rgba(85,70,50,0)'); g.fillStyle = mud; g.fillRect(0, 0, w2, h2);
          for (let k = 0; k < 220; k++) { g.fillStyle = `rgba(${70 + r2() * 30 | 0},${55 + r2() * 20 | 0},${38 + r2() * 15 | 0},${0.3 + r2() * 0.5})`; const y = h2 - Math.pow(r2(), 1.8) * h2 * 0.7; g.beginPath(); g.arc(r2() * w2, y, 0.8 + r2() * 3.5, 0, 6.3); g.fill(); }
          g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '700 16px Arial'; g.fillText(['PJJ-Rakennus Ky', 'www.hespel.fi', 'Andersson Motorsport', 'Kuljetus Oy', 'KONEPAJA'][Math.floor(r2() * 5)], 205 + r2() * 60, 100); });
        const sm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), xs = bodyPts.map(p => p[0]), ys = bodyPts.map(p => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
        for (const sd of [1, -1]) { const g = new THREE.ShapeGeometry(roundShape(bodyPts, st.round)), pa = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < pa.count; k++) { const u = (pa.getX(k) - X0) / (X1 - X0); uv.setXY(k, sd > 0 ? u : 1 - u, (pa.getY(k) - Y0) / (Y1 - Y0)); }
          const m = new THREE.Mesh(g, sm); m.position.z = sd * (W / 2 + 0.002); G.add(m); } }
      // nätgrill (perforerad plåt) i stället för grill, ibland nätplåt på stötfångaren
      { const meshTex = (bg, dot) => canvasTex(128, 64, (g, w2, h2) => { g.fillStyle = bg; g.fillRect(0, 0, w2, h2); g.fillStyle = dot; for (let y = 4; y < h2; y += 7) for (let x = (y / 7) % 2 ? 7 : 3.5; x < w2; x += 7) { g.beginPath(); g.arc(x, y, 2.2, 0, 6.3); g.fill(); } });
        const rust = rr() < 0.5, gm = new THREE.MeshLambertMaterial({ map: meshTex(rust ? '#9a5a26' : '#9aa0a6', '#1a1410') });
        box(lx + 0.012, ly - 0.06, 0, 0.02, 0.24, Math.max(0.5, 2 * (lz - 0.3)), gm);
        if (rr() < 0.4) box(hF + 0.14, 0.32, 0, 0.02, 0.17, 0.62, new THREE.MeshLambertMaterial({ map: meshTex('#b9bec4', '#33373b') })); }
      // plåtad bakruta (svart plåt) och ibland plåt i passagerarens sidoruta
      if (rr() < 0.55) { const x0 = rB, y0 = belt - 0.02, x1 = rT, y1 = top, len = Math.hypot(x1 - x0, y1 - y0); let nx = (y1 - y0) / len, ny = -(x1 - x0) / len; if (ny < 0) { nx = -nx; ny = -ny; } const o2 = 0.106, wd = W - 0.42, g = new THREE.BufferGeometry(), A = [x0 + (x1 - x0) * 0.08 + nx * o2, y0 + (y1 - y0) * 0.08 + ny * o2], B = [x0 + (x1 - x0) * 0.95 + nx * o2, y0 + (y1 - y0) * 0.95 + ny * o2];
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([A[0], A[1], -wd / 2, A[0], A[1], wd / 2, B[0], B[1], wd / 2, B[0], B[1], -wd / 2]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); G.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.8, side: THREE.DoubleSide }))); }
      { const pas = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.32), new THREE.MeshLambertMaterial({ map: canvasTex(64, 32, (g, w2, h2) => { g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, w2, h2); g.strokeStyle = '#8c9298'; g.lineWidth = 1.2; for (let k = -h2; k < w2; k += 5) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h2, h2); g.stroke(); g.beginPath(); g.moveTo(k + h2, 0); g.lineTo(k, h2); g.stroke(); } }), transparent: true }));
        pas.position.set((aB - 0.16 + bx + 0.06) / 2 - 0.02, (wb0 + wt) / 2, zs + 0.01); G.add(pas); } // metallnät i passagerarsidans ruta
      // gula/orange bogserpilar
      { const arrM = new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (g) => { g.fillStyle = '#e8e21a'; g.beginPath(); g.moveTo(32, 60); g.lineTo(8, 30); g.lineTo(22, 30); g.lineTo(22, 4); g.lineTo(42, 4); g.lineTo(42, 30); g.lineTo(56, 30); g.fill(); }), transparent: true, side: THREE.DoubleSide });
        const a1 = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), arrM); a1.position.set(hF + 0.135, 0.5, 0.36); a1.rotation.y = Math.PI / 2; G.add(a1); const a2 = a1.clone(); a2.position.set(-hR - 0.135, 0.5, -0.36); a2.rotation.y = -Math.PI / 2; G.add(a2); }
      // rörstötfångare bak (dubbla stålrör) ibland
      if (rr() < 0.3) for (const yy of [0.34, 0.5]) { const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, W - 0.1, 10), steel); tb.rotation.x = Math.PI / 2; tb.position.set(-hR - 0.2, yy, 0); G.add(tb); }
      // antenn, takräcke, finsk flagga och maskot (gås/anka) på taket
      const roofX = (aT + rT) / 2;
      if (rr() < 0.35) { const an = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.75, 4), dark); an.position.set(rT + 0.2, top + 0.4, -W / 2 + 0.45); an.rotation.z = 0.25; G.add(an); }
      if (!st.rails && rr() < 0.3) for (const sd of [1, -1]) box(roofX, top + 0.06, sd * (W / 2 - 0.3), Math.abs(aT - rT) * 0.85, 0.035, 0.04, dark);
      if (rr() < 0.25) { const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), dark); fp.position.set(rT + 0.15, top + 0.3, W / 2 - 0.35); G.add(fp);
        const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.19).translate(-0.15, 0, 0), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: canvasTex(48, 30, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 48, 30); g.fillStyle = '#1a3d8f'; g.fillRect(13, 0, 8, 30); g.fillRect(0, 11, 48, 8); }) })); fl.position.set(rT + 0.15, top + 0.5, W / 2 - 0.35); G.add(fl); G.userData.carFlag = fl; }
      if (rr() < 0.22) { const wm = new THREE.MeshLambertMaterial({ color: rr() < 0.7 ? 0xf2f2ee : 0x6b4a2a }), om = new THREE.MeshLambertMaterial({ color: 0xf08a1c }), GS = new THREE.Group(); // maskot: gås på taket
        const add = (geo, mat, x, y, z, rz = 0, sc) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; if (sc) m.scale.set(...sc); GS.add(m); };
        add(new THREE.SphereGeometry(0.16, 12, 10), wm, 0, 0.16, 0, 0, [1.55, 0.85, 0.8]); add(new THREE.ConeGeometry(0.1, 0.18, 8), wm, -0.27, 0.2, 0, Math.PI / 2 + 0.5);
        add(new THREE.CylinderGeometry(0.038, 0.055, 0.36, 8), wm, 0.2, 0.38, 0, -0.3); add(new THREE.SphereGeometry(0.065, 10, 8), wm, 0.26, 0.57, 0, 0, [1.25, 1, 1]);
        add(new THREE.ConeGeometry(0.03, 0.11, 6), om, 0.37, 0.56, 0, -Math.PI / 2); for (const zz of [0.06, -0.06]) add(new THREE.BoxGeometry(0.12, 0.02, 0.08), om, 0.02, 0.01, zz);
        GS.position.set((aT + rT) / 2 + 0.2, top + 0.02, 0); GS.scale.setScalar(1.5); G.add(GS); } }
    // Kontaktskuggan stannar på marken i G; hjul + fjädrad kaross ligger i liftG (lyfts vid hopp/airY)
    const bodyG = new THREE.Group(), rollP = new THREE.Group(), liftG = new THREE.Group();
    const wheelSet = new Set(wheels.map(w => w.piv)), groundSet = new Set(G.children.filter(c => c.userData.keep));
    for (const ch of [...G.children]) {
      if (groundSet.has(ch)) continue;
      if (wheelSet.has(ch)) liftG.add(ch);
      else bodyG.add(ch);
    }
    rollP.add(bodyG); liftG.add(rollP); G.add(liftG);
    G.userData.bodyG = bodyG; G.userData.chassis = bodyG; G.userData.rollP = rollP; G.userData.liftG = liftG; G.userData.halfW = W / 2;
    G.userData.halfL = L / 2; G.userData.halfW = W / 2; this.scene.add(G); this.cars.push(G);
    if (opt.model && opt.glb !== false && typeof indexedDB !== 'undefined') applyVehicleModel(G, opt.model, paint, { full: !!opt.full, shadowProxy: true, num: opt.num, bw: opt.bw }).then(ok => ok && opt.liv && this.r ? applyLook(G, opt.model, { renderer: this.r, liv: opt.liv, paint }) : 0).catch(() => { }); // riktig 3D-modell (GLB) om det finns en; spelarens bil i full detalj
    return G; }
  // Synliga skador: bucklar in lackerade delar (deterministiskt per bil) och gör lacken mattare/repig
  // Skador på karossen: riktiga bucklor där smällarna träffade (dents från fysiken) + lätt allmän tilltryckning och matt/smutsig lack
  damageCar(G, dmg, dents, dv = 0) {
    const lvl = Math.round(dmg / 5) * 5; if (G.userData.dl === lvl && G.userData.dv === dv && G.userData.dg === G.userData.glb) return; G.userData.dl = lvl; G.userData.dv = dv; G.userData.dg = G.userData.glb; /* en GLB-modell som laddas in senare bucklas också */
    const THREE = T(), seed = G.userData.seed ??= Math.random() * 100, k = lvl / 100, D = dents || [];
    G.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), v = new THREE.Vector3(), w = new THREE.Vector3();
    const hl = G.userData.halfL || 2.2, hw = G.userData.halfW || 0.86;
    // varje buckla: träffpunkt på karossens kant i riktningen (ux, uz)
    const P = D.map(d => { const t = Math.min(hl / Math.max(1e-3, Math.abs(d.ux)), hw / Math.max(1e-3, Math.abs(d.uz))); return { x: d.ux * t, z: d.uz * t, ux: d.ux, uz: d.uz, m: d.m }; });
    G.traverse(m => {
      if (!m.isMesh || !m.material || !m.material.userData?.paint) return; // lackerade delar
      if (!m.userData.orig) { m.geometry = m.geometry.clone(); m.userData.orig = m.geometry.attributes.position.array.slice(); } /* egen kopia: GLB-bilar delar geometri med cachen och andra bilar */
      const pos = m.geometry.attributes.position;
      const o = m.userData.orig, a = pos.array;
      const toCar = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), back = new THREE.Matrix4().copy(toCar).invert();
      for (let i = 0; i < a.length; i += 3) {
        const x = o[i], y = o[i + 1], z = o[i + 2], n = Math.sin(x * 3.1 + seed) * Math.cos(z * 2.7 + seed * 1.7) * Math.sin(y * 4.3 + seed * 0.3);
        const d = Math.max(0, n) * 0.06 * k; // lätt allmän tilltryckning
        let px = x - Math.sign(x) * d * 0.6, py = y - d * 0.5, pz = z - Math.sign(z) * d;
        if (P.length) { v.set(x, y, z).applyMatrix4(toCar); let ox = 0, oy = 0, oz = 0;
          for (const q of P) { const dist = Math.hypot(v.x - q.x, v.z - q.z), r = 0.55 + q.m * 3; if (dist >= r) continue; const f = (1 - dist / r) ** 2 * q.m * (0.7 + 0.3 * Math.sin(v.y * 9 + seed));
            ox -= q.ux * f; oz -= q.uz * f; oy -= f * 0.25; }
          if (ox || oy || oz) { w.set(v.x + ox, v.y + oy, v.z + oz).applyMatrix4(back); px += w.x - x; py += w.y - y; pz += w.z - z; } }
        a[i] = px; a[i + 1] = py; a[i + 2] = pz;
      }
      pos.needsUpdate = true; m.geometry.computeVertexNormals();
      if (!m.userData.c0) m.userData.c0 = m.material.color.clone();
      m.material.color.copy(m.userData.c0).lerp(new THREE.Color(0.35, 0.33, 0.3), k * 0.35); m.material.roughness = Math.min(0.98, 0.48 + k * 0.50);
    });
  }
  // Mjukkroppsfysik: hela bilens 3D-modell (kaross, lampor, stötfångare, hjulupphängning) följer nod-balk-nätets förskjutning
  softDeform(G, sb, dmg) {
    const now = performance.now(), U = G.userData, lvl = Math.round(dmg / 5) * 5;
    if (U.sbv === sb.ver && U.sbl === lvl) return; if (sb.awake > 0 && now - (U.sbT || 0) < 70) return; U.sbT = now; U.sbv = sb.ver; U.sbl = lvl;
    const THREE = T(), o = [0, 0, 0], v = new THREE.Vector3(), w = new THREE.Vector3(), k = lvl / 100;
    G.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), wheels = new Set((U.wheels || []).map(x => x.piv));
    for (const piv of wheels) { const p0 = piv.userData.p0 ||= piv.position.clone(); sb.disp(p0.x, p0.y + 0.3, p0.z, o); piv.position.set(p0.x + o[0], p0.y + o[1] * 0.5, p0.z + o[2]); }
    const inWheel = m => { for (let q = m; q && q !== G; q = q.parent) if (wheels.has(q)) return true; return false; };
    G.traverse(m => {
      if (!m.isMesh || !m.geometry?.attributes?.position || inWheel(m) || m.userData.keep) return;
      if (!m.userData.sbOrig) { m.geometry = m.geometry.clone(); m.userData.sbOrig = (m.userData.orig || m.geometry.attributes.position.array).slice(); }
      const pos = m.geometry.attributes.position, a = pos.array, or = m.userData.sbOrig, toCar = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), back = new THREE.Matrix4().copy(toCar).invert();
      let moved = false;
      for (let i = 0; i < a.length; i += 3) { v.set(or[i], or[i + 1], or[i + 2]).applyMatrix4(toCar); sb.disp(v.x, v.y, v.z, o);
        if (o[0] || o[1] || o[2]) { moved = true; w.set(v.x + o[0], v.y + o[1], v.z + o[2]).applyMatrix4(back); a[i] = w.x; a[i + 1] = w.y; a[i + 2] = w.z; } else { a[i] = or[i]; a[i + 1] = or[i + 1]; a[i + 2] = or[i + 2]; } }
      if (moved) { pos.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.computeBoundingSphere(); }
      if (m.material?.userData?.paint && !Array.isArray(m.material)) { if (!m.userData.c0) m.userData.c0 = m.material.color.clone(); m.material.color.copy(m.userData.c0).lerp(new THREE.Color(0.35, 0.33, 0.3), k * 0.35); m.material.roughness = Math.min(0.98, 0.48 + k * 0.5); }
    });
  }
  // Lera och smuts som byggs upp under loppet (k 0–1): mest längst ner på karossen, fläckigt, och mer i regn.
  // Läggs in i lackens shader (onBeforeCompile) så att den följer bucklor, GLB-modeller och skador.
  setMud(G, k) {
    const U = G.userData; if (Math.abs((U.mudK ?? -1) - k) < 0.01 && U.mudY === Math.round(G.position.y * 20)) return; U.mudK = k; U.mudY = Math.round(G.position.y * 20);
    G.traverse(m => { if (!m.isMesh) return; for (const mt of (Array.isArray(m.material) ? m.material : [m.material])) {
      if (!mt?.userData?.paint || !mt.isMeshStandardMaterial) continue;
      if (!mt.userData.mudU) { const uni = mt.userData.mudU = { uMud: { value: 0 }, uGround: { value: 0 }, uWet: { value: this.weather === 'regn' ? 1 : 0 } };
        mt.onBeforeCompile = sh => { Object.assign(sh.uniforms, uni);
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMudW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMudW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMudW; uniform float uMud, uGround, uWet;\nfloat mudH(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\nfloat mudN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(mudH(i), mudH(i + vec3(1,0,0)), f.x), mix(mudH(i + vec3(0,1,0)), mudH(i + vec3(1,1,0)), f.x), f.y), mix(mix(mudH(i + vec3(0,0,1)), mudH(i + vec3(1,0,1)), f.x), mix(mudH(i + vec3(0,1,1)), mudH(i + vec3(1,1,1)), f.x), f.y), f.z); }')
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            float hMud = vMudW.y - uGround, nM = mudN(vMudW * 3.0) * 0.6 + mudN(vMudW * 9.0) * 0.4;
            float mM = clamp(uMud * (1.5 - hMud * 1.25) + (nM - 0.5) * 0.9 * uMud, 0.0, 0.92);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.33, 0.26, 0.18), vec3(0.22, 0.17, 0.11), uWet), mM);
            roughnessFactor = mix(roughnessFactor, mix(0.95, 0.55, uWet), mM);`);
        }; mt.customProgramCacheKey = () => 'mud'; mt.needsUpdate = true; }
      mt.userData.mudU.uMud.value = k; mt.userData.mudU.uGround.value = G.position.y; } });
  }
  // roll/pitch = markens lutning (hjulen följer den). bRoll/bPitch/bY = karossens krängning, nickning och vibration ovanpå fjädringen.
  // Valfritt 15:e argument `car` matar in fysikfälten bodyRoll, bodyPitch, airY, steerVis, wheelSpin, brakeGlow och backfire.
  poseCar(G, x, y, z, hdg, roll, pitch, steer, spin, braking, visible, bRoll = 0, bPitch = 0, bY = 0, car = null) {
    G.visible = visible; if (!visible) return;
    G.position.set(x, y, z); G.rotation.order = 'YZX'; G.rotation.set(-roll, -hdg, pitch);
    const U = G.userData;
    const airY = Math.max(0, car?.airY || 0);
    const effRoll = car && car.bodyRoll != null ? car.bodyRoll + (car.vR || 0) : bRoll;
    const effPitch = car && car.bodyPitch != null ? car.bodyPitch + (car.vP || 0) : bPitch;
    const steerAng = car && car.steerVis != null ? -car.steerVis : -steer * 0.45;
    const wheelAng = car && car.wheelSpin != null ? car.wheelSpin : spin;
    if (U.glbWheels) poseModelWheels(U, -steerAng / 0.45, wheelAng);
    const bGlow = car?.brakeGlow || 0;
    const bFire = car?.backfire || 0;
    // Hopp över krön: lyft kaross & hjul med airY medan kontaktskuggan ligger kvar på vägytan och tonas mjukt
    if (U.liftG) U.liftG.position.y = airY;
    if (U.sunBlob) { const D = this.sunDir, h = Math.hypot(D.x, D.z) || 1, l = Math.min(3.6, 1.1 * h / Math.max(0.05, D.y)) + airY; U.sunBlob.update(-D.x / h * l, -D.z / h * l, hdg); }
    if (U.aoShadow) {
      const shScale = 1 + Math.min(0.55, airY * 0.34);
      U.aoShadow.scale.set(shScale, shScale, 1);
      U.aoShadow.material.opacity = airY > 0.005 ? Math.max(0.12, 1 / (1 + airY * 1.15)) : 1;
    }
    const pz = effRoll < 0 ? -U.halfW : U.halfW;
    if (U.rollP) {
      U.rollP.position.set(0, 0.28, pz); U.rollP.rotation.x = effRoll;
      U.bodyG.position.set(0, -0.28 + bY, -pz); U.bodyG.rotation.z = effPitch;
    }
    // Hjulrotation, framhjulsstyrning och utfjädring i luften
    const droop = Math.min(0.11, airY * 0.32), X = car?.X;
    for (const w of U.wheels) {
      w.wh.rotation.z = -wheelAng;
      if (X) { // extrem fysik: varje hjul följer sitt eget gupp/spår och hänger fritt i luften
        const k = (w.front ? 0 : 2) + (w.piv.position.z > 0 ? 1 : 0), xs = k < 2 ? X.a : -X.b, ys = k & 1 ? X.tw / 2 : -X.tw / 2, r0 = w.baseY ?? 0.31;
        w.piv.position.y = r0 + X.h + X.p * xs + X.r * ys + X.d[k];
      } else w.piv.position.y = (w.baseY ?? 0.31) - droop;
      if (w.front) w.piv.rotation.y = steerAng;
    }
    U.brake.color.setHex(braking ? 0xff2a1a : 0x8a0f0a);
    // Bromsglöd på skivorna vid hård inbromsning (c.brakeGlow > 0.4)
    if (U.brakeGlow) {
      const bg = U.brakeGlow, on = bGlow > 0.4;
      if (on) {
        const g = Math.min(1, (bGlow - 0.4) / 0.6), gR = g * 0.68;
        bg.discF.emissive.setRGB(g, g * g * 0.30, g * 0.04); bg.discF.emissiveIntensity = 0.45 + g * 2.1;
        bg.discR.emissive.setRGB(gR, gR * gR * 0.25, gR * 0.03); bg.discR.emissiveIntensity = 0.35 + gR * 1.6;
        bg.haloF.opacity = g * 0.52; bg.haloR.opacity = gR * 0.36;
      } else {
        bg.discF.emissiveIntensity = bg.discR.emissiveIntensity = 0;
        bg.haloF.opacity = bg.haloR.opacity = 0;
      }
      for (const w of U.wheels) if (w.halo) w.halo.visible = on;
    }
    // Kort synlig avgasflamma vid backfire (c.backfire > 0)
    if (U.backfire) {
      const bf = U.backfire;
      if (bFire > 0.02) {
        bf.g.visible = true;
        const fl = 0.6 + bFire * 0.95 + Math.random() * 0.35, wSc = 0.72 + bFire * 0.48;
        bf.g.scale.set(fl, wSc, wSc);
        bf.g.rotation.x = Math.random() * 6.283;
        bf.outerMat.opacity = Math.min(0.95, bFire * 1.15);
        bf.coreMat.opacity = Math.min(1.0, bFire * 1.35);
        bf.glowMat.opacity = Math.min(0.85, bFire * 0.78);
      } else bf.g.visible = false;
    }
    if (U.carFlag) U.carFlag.rotation.y = Math.sin((this._t || 0) * 14 + wheelAng * 0.2) * 0.24;
  }

  // kupén: Antigravitys in-car-modeller (samma hörndata som förut) som three-geometri
  setCockpit(parts, paint) { const THREE = T(); this.buildCockExtra(paint); this.cockParts = parts.map(arr => { const n = arr.length / 10, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const o = i * 10; pos.set([arr[o], arr[o + 1], arr[o + 2]], i * 3); nor.set([arr[o + 3], arr[o + 4], arr[o + 5]], i * 3); const p = arr[o + 9] < 0.5; col.set(p ? [paint[0] * arr[o + 6], paint[1] * arr[o + 6], paint[2] * arr[o + 6]] : [arr[o + 6], arr[o + 7], arr[o + 8]], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.matrixAutoUpdate = false; m.frustumCulled = false; this.cock.add(m); return m; });
    if (this.cockParts[1]) { const gv = this.procGloves = buildGloves({ R: 0.160, rr: 0.019 }); this.cockParts[1].add(gv.group); } } // handskarna på den enkla ratten (innan kupén har laddats)

  // Kupédetaljer med runda former (samma koordinater som cockpitMesh: x fram, y upp, z höger; föraren sitter vid z ≈ −0.31)
  buildCockExtra(paint) { const THREE = T(), L = (c) => new THREE.MeshLambertMaterial({ color: c }), col = new THREE.Color(paint[0], paint[1], paint[2]);
    const body = this.cockX = new THREE.Group(), helm = this.cockH = new THREE.Group(); body.matrixAutoUpdate = helm.matrixAutoUpdate = false;
    const suit = L(0x15161a), suitHi = L(0x23252b), cage = L(0x2a2d32), white = L(0xeef0f2), visor = new THREE.MeshLambertMaterial({ color: 0x0b0d10 }), paintM = L(col), raw = L(0x4a4448), trim = L(0x1c1e22);
    const tube = (a, b, r, m, caps = true, g = body) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), m); c.position.copy(A).add(B).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(c);
      if (caps) for (const P of [A, B]) { const sp = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), m); sp.position.copy(P); g.add(sp); } };
    // förardörr (rensad plåtdörr med mjuka hörn), dörrlist och dörrsträvor i buren
    const door = new THREE.Mesh(new THREE.ExtrudeGeometry(roundShape([[-0.58, 0.28], [0.50, 0.28], [0.56, 0.52], [0.50, 0.74], [-0.58, 0.74]], 0.09), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 8 }), paintM);
    door.position.z = -0.68; body.add(door);
    const inner = new THREE.Mesh(new THREE.ExtrudeGeometry(roundShape([[-0.5, 0.33], [0.42, 0.33], [0.46, 0.52], [0.42, 0.68], [-0.5, 0.68]], 0.07), { depth: 0.012, bevelEnabled: false, curveSegments: 8 }), raw);
    inner.position.z = -0.645; body.add(inner);
    tube([-0.6, 0.745, -0.655], [0.52, 0.745, -0.655], 0.024, trim);                        // dörrlist under sidorutan
    tube([-0.56, 0.36, -0.60], [0.46, 0.66, -0.60], 0.027, cage); tube([-0.56, 0.64, -0.60], [0.46, 0.38, -0.60], 0.027, cage); // oviputket (X)
    tube([0.46, 0.34, -0.60], [0.44, 0.74, -0.60], 0.028, cage); tube([0.44, 0.72, -0.60], [0.16, 1.22, -0.54], 0.027, cage); // vänster A-stolpe i buren
    // heltäckande golv, tröskel/sidobalkar, torpedvägg och bakre skott – så att man inte ser marken genom bilen
    const sheet = new THREE.MeshLambertMaterial({ color: 0x3a3d42 }), sheetD = new THREE.MeshLambertMaterial({ color: 0x2a2c30 });
    const slab = (x, y, z, sx, sy, sz, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); body.add(b); };
    slab(-0.35, 0.255, 0, 2.3, 0.03, 1.42, sheet);                    // golvplåt
    for (const sd of [1, -1]) slab(-0.35, 0.33, sd * 0.69, 2.3, 0.14, 0.08, sheetD); // trösklar
    slab(0.66, 0.45, 0, 0.03, 0.42, 1.42, sheetD);                     // torpedvägg bakom pedalerna
    slab(0.56, 0.29, 0, 0.22, 0.05, 1.3, sheet);                       // fotplåt
    slab(-1.4, 0.62, 0, 0.03, 0.75, 1.42, sheetD);                     // bakre skott (rensad baksätesplats)
    for (let i = -3; i <= 3; i++) slab(-0.35, 0.272, i * 0.18, 2.2, 0.008, 0.02, sheetD); // präglade förstyvningsräfflor
    // Nascar-nät i förarens sidoruta
    const net = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.4), netMat()); net.position.set(-0.1, 0.96, -0.63); body.add(net);
    // föraren: rundad bål, axlar och överarmar i overall (handskar och underarmar sitter på ratten)
    const nB = body.children.length; this.cockProc = body.children.slice(0, nB).filter(m => m !== net); this.cockNet = net; // enkel kupé som visas tills kupen.glb har laddats
    tube([-0.47, 0.42, -0.33], [-0.44, 0.80, -0.33], 0.155, suit);
    tube([-0.40, 0.84, -0.47], [-0.40, 0.83, -0.19], 0.075, suit);
    tube([-0.34, 0.80, -0.46], [0.01, 0.775, -0.44], 0.058, suit); tube([-0.34, 0.79, -0.20], [0.01, 0.765, -0.19], 0.060, suit);
    tube([-0.40, 0.84, -0.33], [-0.36, 0.95, -0.36], 0.05, suitHi);                           // nacke / HANS
    // hjälm (bara när kameran inte sitter i förarens ögon)
    const hel = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 18), white); hel.scale.set(1.05, 1.0, 0.95); hel.position.set(-0.30, 1.04, -0.37); helm.add(hel);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.132, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.32), L(0x14171b)); top.scale.copy(hel.scale); top.position.copy(hel.position); helm.add(top);
    const vis = new THREE.Mesh(new THREE.SphereGeometry(0.134, 20, 10, -0.75, 1.5, Math.PI * 0.40, Math.PI * 0.22), visor); vis.scale.copy(hel.scale); vis.position.copy(hel.position); vis.rotation.y = Math.PI / 2; helm.add(vis);
    // 3D-föraren (driver.glb) ersätter den enkla föraren när den har laddats: hjälmen där den enkla hjälmen satt, händerna vid ratten
    const prim = [...body.children.slice(nB), ...helm.children];
    // underarmarna (ärm + handskens krage) går från handlederna på ratten till armbågarna, som står still i bilen
    this.cockArms = [buildForearm(), buildForearm()]; for (const a of this.cockArms) { this.cock.add(a.sleeve); this.cock.add(a.cuff); } this.armElbow = ELBOW_SIMPLE;
    driverScene().then(sc => { if (!sc || this.cockX !== body) return; const d = makeDriver(sc), k = 0.75;
      for (const m of prim) m.parent?.remove(m);
      const at = g => { g.scale.setScalar(k); g.position.set(-0.30 - DRIVER_HEAD.x * k, 1.04 - DRIVER_HEAD.y * k, -0.33); return g; };
      body.add(at(d.body)); helm.add(at(d.head)); trimDriverArms(d.body); this.armElbow = ELBOW_GLB; }).catch(() => { }); // 3D-förarens egna händer sitter inte på ratten: de ersätts av handskarna
    // levande mätare: visare som följer varvtal, fart och temperatur (mätartavlorna sitter i brädan framför ratten)
    const ndM = new THREE.MeshBasicMaterial({ color: 0xff3a1e }); this.needles = [];
    for (const [gz, gr] of [[-0.41, 0.032], [-0.31, 0.042], [-0.21, 0.032]]) { const pv = new THREE.Group(); pv.position.set(0.243, 0.78, gz); const nd = new THREE.Mesh(new THREE.BoxGeometry(0.003, gr * 0.85, 0.004), ndM); nd.position.y = gr * 0.38; pv.add(nd);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), L(0x111111)); hub.rotation.z = Math.PI / 2; pv.add(hub); body.add(pv); this.needles.push(pv); }
    // vindruta: tunn smuts, stenskott och torkarbågar (genomskinlig) – ger känslan av att sitta bakom en riktig ruta
    { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = mulberry(17);
      const grd = g.createRadialGradient(256, 300, 60, 256, 300, 330); grd.addColorStop(0, 'rgba(120,105,80,0)'); grd.addColorStop(0.75, 'rgba(120,105,80,0.10)'); grd.addColorStop(1, 'rgba(110,95,70,0.42)'); g.fillStyle = grd; g.fillRect(0, 0, 512, 256);
      for (let k = 0; k < 900; k++) { const x = r() * 512, y = r() * 256, ed = Math.min(1, Math.abs(x - 256) / 256 + (1 - y / 256) * 0.4); g.fillStyle = `rgba(${90 + r() * 40 | 0},${80 + r() * 30 | 0},${60 + r() * 20 | 0},${0.05 + ed * 0.25 * r()})`; g.beginPath(); g.arc(x, y, 0.5 + r() * 2.2, 0, 6.3); g.fill(); }
      g.globalCompositeOperation = 'destination-out'; for (const cx of [150, 360]) { g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 120; g.beginPath(); g.arc(cx, 262, 140, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); } g.globalCompositeOperation = 'source-over';
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; g.beginPath(); g.moveTo(440, 60); g.lineTo(440 + Math.cos(a) * (10 + r() * 22), 60 + Math.sin(a) * (10 + r() * 22)); g.stroke(); }
      // levande ruta: regndroppar, vattenhinna, lera och damm ovanpå den fasta smutsen; torkarna torkar av (weatherfx.js)
      const WS = this.wsfx = new Windshield(c); WS.tex = new THREE.CanvasTexture(WS.cv); WS.draw();
      const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.6), new THREE.MeshBasicMaterial({ map: WS.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      ws.rotation.set(0, -Math.PI / 2, 0); ws.rotateX(-0.51); ws.position.set(0.30, 0.97, 0); ws.renderOrder = 5; body.add(ws); this.cockWs = ws; }
    this.cock.add(body); this.cock.add(helm); this.loadCabin(paint); }

  // Kupén (manifestets cabin: Arvids kupen.glb från Tripo, förenklad till 200 000 trianglar med tools/modeller/kupe_lod.py) ersätter allt annat i förar- och i-bil-vyn: den enkla
  // kupén, föraren, händerna, mätarvisarna och doftgranen göms. Bara rutans smuts och regn (weatherfx) ligger kvar på rutan.
  // manifest.cabin.fit: scale = meter per filenhet; eye = förarens öga i filen (hamnar i spelets öga −0,30; 1,08; −0,31);
  // wheel = rattens mitt, axel och radie i filen (ratten vrids runt axeln); glass = framrutans välvda yta y = f(z, x) i filen.
  loadCabin(paint) {
    const body = this.cockX; cabinScene().then(gl => { if (!gl || this.cockX !== body) return; const THREE = T(), fit = gl.fit || {};
      let src = null; gl.scene.traverse(m => { if (m.isMesh && !src) src = m; }); if (!src) return;
      const s = fit.scale || 2.35, e = fit.eye || [0, 0, 0];
      // filen → kupékoordinater (x fram, y upp, z höger): framåt i filen är −z, höger är +x
      const C = new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(s, s, s))
        .premultiply(new THREE.Matrix4().makeTranslation(-0.30 + s * e[2], 1.08 - s * e[1], -0.31 - s * e[0]));
      const g = src.geometry, P = g.attributes.position.array, I = g.index.array, nT = I.length / 3;
      const W = fit.wheel || null, G = fit.glass || null, lab = new Uint8Array(nT), res = new Float32Array(nT).fill(9); let nW = 0, nG = 0;
      for (let t = 0; t < nT; t++) {
        const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
        const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
        if (W) { const dx = cx - W.center[0], dy = cy - W.center[1], dz = cz - W.center[2], d = dx * W.axis[0] + dy * W.axis[1] + dz * W.axis[2];
          if (d > W.along[0] && d < W.along[1]) { const rx = dx - d * W.axis[0], ry = dy - d * W.axis[1], rz = dz - d * W.axis[2];
            if (rx * rx + ry * ry + rz * rz < W.r * W.r) { lab[t] = 1; nW++; continue; } } }
        if (G && cz > G.z[0] && cz < G.z[1] && cy > G.y[0] && cy < G.y[1] && Math.abs(cx) < G.x) {
          const [a0, a1, a2, a3, a4] = G.f, r = cy - (a0 + a1 * cz + a2 * cx * cx + a3 * cz * cz + a4 * cx); res[t] = r;
          if (Math.abs(r) < G.tol) { const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, sx = -(2 * a2 * cx + a4), sz = -(a1 + 2 * a3 * cz);
            const dot = Math.abs(nx * sx + ny + nz * sz) / (Math.hypot(nx, ny, nz) * Math.hypot(sx, 1, sz) || 1);
            if (dot > G.cos) { lab[t] = 2; nG++; } } }
      }
      // framrutan som EN yta: rutfiltrets trianglar ligger i flera lager (glasets in- och utsida och förenklingens veck) och där
      // lagren tog slut syntes kanter som streck i smutsen på rutan. I stället ett rutnät på rutans yta (G.f) över de rutor som
      // har glas; trianglar som inte är glas men ligger på ytan inne i rutan (torkarna i modellen) tas bort (lab 3).
      let wsGrid = null;
      if (G && nG) { const h = 0.008, x0 = -G.x - h, z0 = G.z[0] - h, NX = Math.ceil((2 * G.x + 2 * h) / h), NZ = Math.ceil((G.z[1] - G.z[0] + 2 * h) / h), occ = new Uint8Array(NX * NZ);
        const cell = t => { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, i = Math.floor(((P[a] + P[b] + P[c]) / 3 - x0) / h), k = Math.floor(((P[a + 2] + P[b + 2] + P[c + 2]) / 3 - z0) / h); return i >= 0 && i < NX && k >= 0 && k < NZ ? k * NX + i : -1; };
        for (let t = 0; t < nT; t++) if (lab[t] === 2) { const q = cell(t); if (q >= 0) occ[q] = 1; }
        const morph = (A, grow) => { const B = new Uint8Array(A.length); for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) { let v = grow ? 0 : 1;
          for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) { const kk = k + dk, ii = i + di, w = kk >= 0 && kk < NZ && ii >= 0 && ii < NX ? A[kk * NX + ii] : 0; if (grow ? w : !w) v = grow ? 1 : 0; } B[k * NX + i] = v; } return B; };
        const full = morph(morph(occ, true), false), inner = morph(morph(full, false), false); // hål fyllda; inre delen (utan kanterna)
        for (let t = 0; t < nT; t++) if (lab[t] === 0 && Math.abs(res[t]) < 0.022) { const q = cell(t); if (q >= 0 && inner[q]) lab[t] = 3; }
        // rutans kontur: för varje kolumn (x) glasets främsta och bakersta z, utjämnade med en andragradskurva i x (rutnätets
        // trappsteg syntes som taggiga kanter i smutsen), och ytan som ett slätt nät mellan kurvorna
        const fy = (x, z) => G.f[0] + G.f[1] * z + G.f[2] * x * x + G.f[3] * z * z + G.f[4] * x, cols = [];
        for (let i = 0; i < NX; i++) { let lo = -1, hi = -1; for (let k = 0; k < NZ; k++) if (full[k * NX + i]) { if (lo < 0) lo = k; hi = k; } if (lo >= 0) cols.push([x0 + (i + 0.5) * h, z0 + lo * h, z0 + (hi + 1) * h]); }
        const fit2 = j => { let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0; for (const c of cols) { const x = c[0], y = c[j], x2 = x * x; s0++; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2; t0 += y; t1 += x * y; t2 += x2 * y; }
          const M = [[s0, s1, s2, t0], [s1, s2, s3, t1], [s2, s3, s4, t2]]; for (let c = 0; c < 3; c++) { let m = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[m][c])) m = r; [M[c], M[m]] = [M[m], M[c]];
            for (let r = 0; r < 3; r++) if (r !== c) { const q = M[r][c] / (M[c][c] || 1e-12); for (let k = c; k < 4; k++) M[r][k] -= q * M[c][k]; } } const k = M.map((r, i) => r[3] / (r[i] || 1e-12)); return x => k[0] + k[1] * x + k[2] * x * x; };
        if (cols.length >= 6) { const zf = fit2(1), zr = fit2(2), xa = cols[0][0] - h / 2, xb = cols[cols.length - 1][0] + h / 2, NU = 28, NV = 14, pts = [], q = (u, v) => { const x = xa + (xb - xa) * u, z = zf(x) + (zr(x) - zf(x)) * v; return [x, fy(x, z) + 0.002, z]; };
          for (let a = 0; a < NU; a++) for (let c = 0; c < NV; c++) { const u0 = a / NU, u1 = (a + 1) / NU, v0 = c / NV, v1 = (c + 1) / NV; pts.push(q(u0, v0), q(u1, v0), q(u1, v1), q(u0, v0), q(u1, v1), q(u0, v1)); }
          wsGrid = pts;
          // solskyddsremsan: mörk remsa överst på rutan ned till burens främre tvärrör (kupékoordinater y ≈ 1,20), så att ingen himmel
          // syns ovanför röret; strax innanför glaset
          const yC = (u, w) => { const p = q(u, w); return new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(C).y; }, sp = [], YCUT = 1.225;
          const qi = (u, w) => { const p = q(u, w); return [p[0], p[1] - 0.003, p[2]]; };
          for (let a = 0; a < NU; a++) { const u0 = a / NU, u1 = (a + 1) / NU, cut = u => { let lo = 0, hi = 1; for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (yC(u, mid) < YCUT) lo = mid; else hi = mid; } return lo; };
            const c0 = cut(u0), c1 = cut(u1), V1 = 1.3; for (let r = 0; r < 5; r++) { const t0 = r / 5, t1 = (r + 1) / 5, a0 = c0 + (V1 - c0) * t0, a1 = c0 + (V1 - c0) * t1, b0 = c1 + (V1 - c1) * t0, b1 = c1 + (V1 - c1) * t1; // ända upp förbi rutans överkant, in under taket
              sp.push(qi(u0, a0), qi(u1, b0), qi(u1, b1), qi(u0, a0), qi(u1, b1), qi(u0, a1)); } }
          const sg = new THREE.BufferGeometry(), sa = new Float32Array(sp.length * 3); sp.forEach((p, k) => { sa[k * 3] = p[0]; sa[k * 3 + 1] = p[1]; sa[k * 3 + 2] = p[2]; });
          sg.setAttribute('position', new THREE.BufferAttribute(sa, 3)); sg.computeVertexNormals();
          this.sunStrip = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.85, metalness: 0, side: THREE.DoubleSide })); this.sunStrip.matrixAutoUpdate = false; this.sunStrip.matrix.copy(C); this.sunStrip.frustumCulled = false; } }
      const split = k => { let cnt = 0; for (let t = 0; t < nT; t++) if (lab[t] === k) cnt++; const out = new Uint32Array(cnt * 3); let o = 0;
        for (let t = 0; t < nT; t++) if (lab[t] === k) { out[o++] = I[t * 3]; out[o++] = I[t * 3 + 1]; out[o++] = I[t * 3 + 2]; } return out; };
      const part = idx => { const q = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) q.setAttribute(n, a); q.setIndex(new THREE.BufferAttribute(idx, 1)); return q; };
      // materialet som i Tripo (färg, grovhet och normalkarta), utan metall: kupén har ingen omgivningsbild att spegla
      const m0 = src.material, mat = new THREE.MeshStandardMaterial({ map: m0.map, normalMap: m0.normalMap, roughnessMap: m0.roughnessMap, roughness: 1, metalness: 0, side: THREE.DoubleSide });
      if (m0.normalMap) mat.normalScale.copy(m0.normalScale);
      // färgbilden läses rakt av (skärmen visar linjära värden): med sRGB-avkodning blev kupén nästan svart
      if (mat.map) { mat.map.anisotropy = 8; mat.map.colorSpace = THREE.NoColorSpace; mat.map.needsUpdate = true; }
      const cab = this.cabinG = new THREE.Group(), whl = this.cabinW = new THREE.Group(); cab.matrixAutoUpdate = whl.matrixAutoUpdate = false;
      const rest = new THREE.Mesh(part(split(0)), mat); rest.matrixAutoUpdate = false; rest.matrix.copy(C); rest.frustumCulled = false; cab.add(rest); if (this.sunStrip) cab.add(this.sunStrip);
      if (nW) { const wm = new THREE.Mesh(part(split(1)), mat); wm.matrixAutoUpdate = false; wm.matrix.copy(C); wm.frustumCulled = false; whl.add(wm);
        const c = new THREE.Vector3(...W.center).applyMatrix4(C), ax = new THREE.Vector3(...W.axis).transformDirection(C).negate(); // axeln pekar framåt, bort från föraren
        this.cabinWheel = { c, ax }; }
      // framrutan: genomskinlig, med spelets smuts och regn (Windshield) – egen geometri i kupékoordinater med plana UV
      if (nG && this.cockWs) { const gi = wsGrid ? null : split(2), nv = wsGrid ? wsGrid.length : gi.length, pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), v = new THREE.Vector3();
        let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let k = 0; k < nv; k++) { if (wsGrid) v.fromArray(wsGrid[k]); else v.fromArray(P, gi[k] * 3); v.applyMatrix4(C); v.toArray(pos, k * 3); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
        for (let k = 0; k < nv; k++) { uv[k * 2] = (pos[k * 3 + 2] - z0) / (z1 - z0); uv[k * 2 + 1] = (pos[k * 3 + 1] - y0) / (y1 - y0); }
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); wg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); wg.computeVertexNormals();
        // rutans fot (lägsta delen av glaset) – där förarvyns motorhuv börjar (cockpitFront)
        let bx = 0, by = 1e9; for (let k = 0; k < nv; k++) if (pos[k * 3 + 1] < by) { by = pos[k * 3 + 1]; bx = pos[k * 3]; } this.cabinGH = { belt: by, wsBase: [bx, by] };
        const ws = this.cockWs; ws.geometry = wg; ws.position.set(0, 0, 0); ws.rotation.set(0, 0, 0); ws.scale.set(1, 1, 1); ws.updateMatrix(); ws.frustumCulled = false; }
      else if (this.cockWs) this.cockWs.visible = false;
      this.cock.add(cab); this.cock.add(whl); this.cabinOn = true;
    }).catch(e => console.warn('Kupén kunde inte byggas:', e));
  }

  // Förarvyn: kupen.glb har ingen front, så kupén får en motorhuv. Bilar med egen Tripo-modell (livery) får en kopia av
  // modellens egen front (huven och skärmarna framför rutan, med modellens egen textur) – andra bilar en slät huv med
  // bilmodellens mått i bilens lackfärg (cockFit.hood, som i den första kupén). Ingen huv om måtten inte hittas.
  cockpitFront(G, on) {
    const U = G?.userData, holder = U?.glb && this.cabinG ? U.glb : null, key = holder ? holder.uuid + '|' + (U.lookKey || '') : null;
    if (on && this._cfKey !== key) { this._cfKey = key; // byggs när förarvyn används första gången (och om modellen eller dekoren byts), sedan bara visas/döljs den
      for (const k of ['cabinHood', 'cabinShell']) if (this[k]) { this[k].parent?.remove(this[k]); this[k].traverse(m => { if (m.isMesh) { m.geometry.dispose(); if (m.userData.ownMat) m.material.dispose(); } }); this[k] = null; }
      if (holder) {
        // samma släta huv för alla bilar (som på första modellerna); egna Tripo-bilar mäts på modellen (measureHood), och
        // huven får bilens egen dekor projicerad (ownLook), andra bilar lackfärgen
        try { const h = U.livery ? this.measureHood(G) : U.cockFit?.hood; this.cabinHood = h || U.livery ? this.buildHood(h || { len: 1.1, drop: 0.1, crown: 0.03, width: 0.76 }, U, G) : null; } catch (e) { console.warn('Motorhuven kunde inte byggas:', e); }
        if (this.cabinHood) this.cabinHood.position.z += SEAT_Z; // bilens mittlinje till höger om föraren: föraren sitter ute vid vänster dörr
        try { this.cabinShell = this.buildShell(G); } catch (e) { console.warn('Taket och dörrarna kunde inte byggas:', e); }
        for (const k of ['cabinHood', 'cabinShell']) if (this[k]) this.cabinG.add(this[k]); } }
    for (const k of ['cabinHood', 'cabinShell']) if (this[k]) this[k].visible = !!on && this._cfKey === key;
  }


  // kopia av bilmodellens front i bilens koordinater (x fram, y upp, z höger = kupéns): trianglarna framför rutans fot och
  // ungefär i huvens höjd (inte rutan, stolparna eller backspeglarna, inte stötfångarens underkant)
  // Motorhuvens mått på en egen (Tripo) bil, som ModelLoader mäter dem på andra modeller (cockFit.hood): längd, hur mycket den
  // sluttar, välvning och bredd. Profilen = högsta punkten i 2,5 cm-skivor längs mitten; framrutan = längsta branta sluttningen.
  measureHood(G) {
    const THREE = T(), U = G.userData; G.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), v = new THREE.Vector3(), BIN = 0.025, prof = new Map(), side = new Map(), lat = [];
    U.glb.traverse(m => { if (!m.isMesh || !m.visible || m.userData.glass || !m.geometry?.attributes?.position) return; for (let k = m.parent; k && k !== U.glb; k = k.parent) if (k === U.kit) return;
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); if (v.y < 0.45) continue; const k = Math.floor(v.x / BIN), az = Math.abs(v.z);
        if (az < 0.3) { if (!(prof.get(k) >= v.y)) prof.set(k, v.y); } else if (az > 0.37 && az < 0.53) { if (!(side.get(k) >= v.y)) side.set(k, v.y); }
        lat.push(v.x, v.y, az); } });
    const ks = [...prof.keys()].sort((p, q) => p - q), Y = ks.map(k => { const w = []; for (let d = -2; d <= 2; d++) if (prof.has(k + d)) w.push(prof.get(k + d)); w.sort((p, q) => p - q); return w[w.length >> 1]; });
    let iw = -1, best = 0.15, hl = U.halfL || 2.2;
    for (let i = 0, st = -1; i <= ks.length; i++) {
      const ok = i < ks.length && i >= 2 && i < ks.length - 2 && ks[i + 2] - ks[i - 2] === 4 && ks[i] * BIN > -0.3 && ks[i] * BIN < hl * 0.7 && (() => { const sl = (Y[i + 2] - Y[i - 2]) / (4 * BIN); return sl < -0.27 && sl > -2.7; })();
      if (ok) { if (st < 0) st = i; continue; } if (st >= 0) { const drop = Y[st] - Y[i - 1]; if (drop > best) { best = drop; iw = i; } st = -1; } }
    if (iw < 0) return null;
    const xb = ks[iw] * BIN, C = [], Sd = []; let last = null;
    for (let i = iw + 2; i < ks.length; i += 4) { const y = Y[i]; if (ks[i] - ks[iw] > 2.0 / BIN || (last != null && Math.abs(y - last) > 0.09)) break; C.push([ks[i] * BIN, y]); Sd.push(side.get(ks[i]) ?? y); last = y; }
    if (C.length < 5) return null;
    const len = Math.max(0.55, Math.min(1.7, C.at(-1)[0] - xb)), drop = Math.max(0.02, Math.min(0.30, C[0][1] - C.at(-1)[1]));
    const mid = C.map((c, i) => c[1] - Sd[i]).slice(1, -1).sort((a, b) => a - b), crown = Math.max(0, Math.min(0.06, mid[mid.length >> 1] ?? 0.02));
    const xm = xb + len * 0.5, ym = C[Math.min(C.length - 1, C.length >> 1)][1]; let width = 0.62;
    for (const z of [0.66, 0.72, 0.78, 0.84, 0.9]) { let hit = false; for (let i = 0; i < lat.length; i += 3) if (Math.abs(lat[i] - xm) < 0.06 && Math.abs(lat[i + 2] - z) < 0.03 && lat[i + 1] > ym - 0.14) { hit = true; break; } if (hit) width = z; }
    return { len, drop, crown, width };
  }
  copyHood(G) {
    const THREE = T(), ws = this.cabinGH?.wsBase || [0.62, 0.80], out = new THREE.Group(), U = G.userData;
    G.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), v = new THREE.Vector3(), toH = new THREE.Matrix4().copy(U.glb.matrixWorld).invert().multiply(G.matrixWorld);
    const meshes = []; U.glb.traverse(m => { if (!m.isMesh || !m.visible || m.userData.glass || !m.geometry?.attributes?.position) return; for (let k = m.parent; k && k !== U.glb; k = k.parent) if (k === U.kit) return;
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), P = m.geometry.attributes.position, n = P.count, Q = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); Q[i * 3] = v.x; Q[i * 3 + 1] = v.y; Q[i * 3 + 2] = v.z; } meshes.push({ m, M, Q }); });
    // profilen längs mitten (|z| < 0,3 m): högsta ytan i varje 2,5 cm-skiva
    const BIN = 0.025, prof = new Map(), tri = (I, t) => I ? [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (const { m, Q } of meshes) { const I = m.geometry.index?.array, nt = (I ? I.length : Q.length / 3) / 3;
      for (let t = 0; t < nt; t++) { const [a, b, c] = tri(I, t), x = (Q[a * 3] + Q[b * 3] + Q[c * 3]) / 3, y = (Q[a * 3 + 1] + Q[b * 3 + 1] + Q[c * 3 + 1]) / 3, z = (Q[a * 3 + 2] + Q[b * 3 + 2] + Q[c * 3 + 2]) / 3;
        if (Math.abs(z) > 0.3 || x < -0.4 || y < 0.45) continue; const k = Math.floor(x / BIN), o = prof.get(k); if (o && o.y >= y) continue;
        e1.set(Q[b * 3] - Q[a * 3], Q[b * 3 + 1] - Q[a * 3 + 1], Q[b * 3 + 2] - Q[a * 3 + 2]); e2.set(Q[c * 3] - Q[a * 3], Q[c * 3 + 1] - Q[a * 3 + 1], Q[c * 3 + 2] - Q[a * 3 + 2]); e1.cross(e2).normalize();
        prof.set(k, { y, ny: Math.abs(e1.y) }); } }
    // framrutan = den längsta branta sluttningen (15–70°) på mittprofilen mellan taket och fronten; dess främre ände är rutans fot.
    // Grillen och stötfångaren är lodräta (brantare) och huven flack, så de räknas inte. Höjderna jämnas med en median över 5 skivor.
    const ks = [...prof.keys()].sort((p, q) => p - q), hl = U.halfL || 2.2, Y = ks.map((k, i) => { const w = []; for (let d = -2; d <= 2; d++) { const o = prof.get(k + d); if (o) w.push(o.y); } w.sort((p, q) => p - q); return w[w.length >> 1]; });
    let xw = null, yw = null, best = 0.15;
    for (let i = 0, st = -1; i <= ks.length; i++) {
      const ok = i < ks.length && i >= 2 && i < ks.length - 2 && ks[i + 2] - ks[i - 2] === 4 && ks[i] * BIN > -0.3 && ks[i] * BIN < hl * 0.7 && (() => { const sl = (Y[i + 2] - Y[i - 2]) / (4 * BIN); return sl < -0.27 && sl > -2.7; })();
      if (ok) { if (st < 0) st = i; continue; }
      if (st >= 0) { const drop = Y[st] - Y[i - 1]; if (drop > best) { best = drop; xw = (ks[i - 1] + 1) * BIN; yw = Y[i - 1]; } st = -1; } }
    const found = xw !== null; if (!found) { xw = ws[0] - 0.04; yw = ws[1]; } // hittades inte: som förut, vid kupéns rutfot
    const x0 = xw - 0.01, yTop = yw + 0.05, yLow = yw - 0.55;
    // modellens rutfot flyttas till kupéns rutfot och huvens bakkant läggs strax ovanför instrumentbrädan: bara en smal remsa
    // av huven syns över brädan, som i en riktig bil (oflyttad stack huven upp och skymde vägen)
    if (found) out.position.set(ws[0] - xw, ws[1] + 0.09 - yw, 0);
    for (const { m, M, Q } of meshes) {
      const g = m.geometry, n = Q.length / 3, I = g.index ? g.index.array : null, nt = (I ? I.length : n) / 3, keep = [];
      for (let t = 0; t < nt; t++) { const a = I ? I[t * 3] : t * 3, b = I ? I[t * 3 + 1] : t * 3 + 1, c = I ? I[t * 3 + 2] : t * 3 + 2;
        const x = (Q[a * 3] + Q[b * 3] + Q[c * 3]) / 3, y = (Q[a * 3 + 1] + Q[b * 3 + 1] + Q[c * 3 + 1]) / 3, z = (Q[a * 3 + 2] + Q[b * 3 + 2] + Q[c * 3 + 2]) / 3;
        if (x > x0 && y < yTop && y > yLow && Math.abs(z) < 1.1) keep.push(a, b, c); }
      if (!keep.length) continue;
      const map = new Int32Array(n).fill(-1); let k = 0; for (const i of keep) if (map[i] < 0) map[i] = k++;
      const ng = new THREE.BufferGeometry(), pos = new Float32Array(k * 3);
      for (let i = 0; i < n; i++) if (map[i] >= 0) { pos[map[i] * 3] = Q[i * 3]; pos[map[i] * 3 + 1] = Q[i * 3 + 1]; pos[map[i] * 3 + 2] = Q[i * 3 + 2]; }
      ng.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const nm = new THREE.Matrix3().getNormalMatrix(M);
      for (const [name, att] of Object.entries(g.attributes)) { if (name === 'position') continue; const isz = att.itemSize, arr = new Float32Array(k * isz);
        for (let i = 0; i < n; i++) if (map[i] >= 0) for (let j = 0; j < isz; j++) arr[map[i] * isz + j] = j === 0 ? att.getX(i) : j === 1 ? att.getY(i) : j === 2 ? att.getZ(i) : att.getW(i);
        if (name === 'normal') { for (let i = 0; i < k; i++) { v.fromArray(arr, i * 3).applyMatrix3(nm).normalize(); v.toArray(arr, i * 3); } }
        ng.setAttribute(name, new THREE.BufferAttribute(arr, isz)); } // getX/getY räknar själva om packade heltal (Tripos UV) till 0–1
      ng.setIndex(new THREE.BufferAttribute(Uint32Array.from(keep, i => map[i]), 1));
      const base = m.userData.livOrig || m.material, hm = new THREE.Mesh(ng, U.look ? lookMaterial(U, base, toH) : base); hm.frustumCulled = false; hm.userData.ownMat = !!U.look; out.add(hm);
    }
    out.userData.node = 'carHood'; return out.children.length ? out : null;
  }
  // Karossens färg (dörrarnas plåt): lackfärgen, vald dekor eller medianen av modellens färgbild på framdörrarna
  bodyColor(G) {
    const THREE = T(), U = G.userData, L = U.look;
    if (L) return L.src ? L.src.body.clone() : new THREE.Color(L.paint.x, L.paint.y, L.paint.z);
    if (!U.livery && U.paintMat?.color) return U.paintMat.color.clone();
    if (U._bodyCol) return U._bodyCol.clone();
    G.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), v = new THREE.Vector3(), ch = [[], [], []], hw = U.halfW || 0.86;
    U.glb.traverse(m => { if (!m.isMesh || !m.visible || m.userData.glass) return; const mt = [].concat(m.userData.livOrig || m.material)[0], im = mt?.map?.image, uv = m.geometry.attributes.uv; if (!im?.width || !uv) return;
      const W = 128, cv = document.createElement('canvas'); cv.width = cv.height = W; const x2 = cv.getContext('2d'); x2.drawImage(im, 0, 0, W, W); const d = x2.getImageData(0, 0, W, W).data;
      const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), P = m.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 40000));
      for (let i = 0; i < P.count; i += step) { v.fromBufferAttribute(P, i).applyMatrix4(M); if (v.x < -0.6 || v.x > 0.4 || v.y < 0.5 || v.y > 0.85 || Math.abs(v.z) < hw - 0.12) continue;
        let u = uv.getX(i), w = uv.getY(i);
        u -= Math.floor(u); w -= Math.floor(w); const o = (Math.min(W - 1, Math.floor(w * W)) * W + Math.min(W - 1, Math.floor(u * W))) * 4; for (let k = 0; k < 3; k++) ch[k].push(d[o + k]); } });
    const med = a => { if (!a.length) return 110; a.sort((p, q) => p - q); return a[a.length >> 1]; };
    U._bodyCol = new THREE.Color(...ch.map(a => Math.pow(med(a) / 255, 2.2))); return U._bodyCol.clone(); // färgbilden är sRGB, scenen räknar linjärt
  }
  // Tak, dörrar och stolpar runt kupén (kupen.glb är bara ramen, instrumentbrädan och buren): plåt i karossens färg, byggd efter
  // kupéns framruta (fot 0,91 m, överkant 1,26 m) så att det ser ut som en avskalad tävlingsbil inifrån. Sidorutorna är öppna.
  buildShell(G) {
    const THREE = T(), gh = this.cabinGH || { wsBase: [0.745, 0.912] }, xA = gh.wsBase[0], yb = gh.wsBase[1] + 0.015, yr = 1.275, xT = 0.13, xR = -1.18, xB = -0.74;
    const col = this.bodyColor(G), pos = [], idx = [];
    const quad = (a, b, c, d) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (const s of [-1, 1]) {
      const zo = s < 0 ? -0.80 : 0.80 + 2 * SEAT_Z * 0.3, zi = zo - s * 0.07, zr = zo - s * 0.04;   // höger dörr lite längre ut: bilens mitt ligger till höger om föraren
      quad([xA - 0.05, 0.30, zo], [xR, 0.30, zo], [xR, yb, zo], [xA - 0.05, yb, zo]);                                   // dörrarna och bakre sidan, upp till rutornas underkant
      quad([xA - 0.05, yb, zo], [xR, yb, zo], [xR, yb + 0.01, zi], [xA - 0.05, yb + 0.01, zi]);                        // fönsterlisten (dörrens överkant inåt)
      quad([xA, gh.wsBase[1], s * 0.69], [xA - 0.05, yb, zo], [xT - 0.03, yr - 0.02, zr], [xT, 1.259, s * 0.68]);         // A-stolpen längs framrutans sida
      quad([xB + 0.05, yb, zo], [xB - 0.06, yb, zo], [xB - 0.06, yr - 0.01, zr], [xB + 0.05, yr - 0.01, zr]);            // B-stolpen
      quad([xR + 0.10, yb, zo], [xR, yb, zo], [xR, yr - 0.02, zr], [xR + 0.18, yr - 0.02, zr]);                          // C-stolpen
      quad([xT, yr - 0.02, zr], [xR, yr - 0.02, zr], [xR, yr, zo - s * 0.10], [xT, yr, zo - s * 0.10]);                // takets kant ned mot sidorutorna
    }
    const zL = -0.70, zH = 0.70 + 2 * SEAT_Z * 0.3, zc = (zL + zH) / 2, zw = (zH - zL) / 2, NZ = 8;
    for (let k = 0; k < NZ; k++) { const z0 = zL + (zH - zL) * k / NZ, z1 = zL + (zH - zL) * (k + 1) / NZ, c0 = 0.025 * (1 - ((z0 - zc) / zw) ** 2), c1 = 0.025 * (1 - ((z1 - zc) / zw) ** 2);
      quad([xT, yr + c0, z0], [xR, yr + c0, z0], [xR, yr + c1, z1], [xT, yr + c1, z1]); }                                     // taket (lätt välvt)
    quad([xR, 0.30, -0.80], [xR, 0.30, zH + 0.10], [xR, yr, zH], [xR, yr, zL]);                                         // bakväggen bakom kupén
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide, flatShading: true }));
    m.frustumCulled = false; m.userData.node = 'carShell'; m.userData.ownMat = true; return m;
  }
  buildHood(h, U, G) { // G = bilens grupp (bilens koordinater); huven byggs i kupékoordinater, som är desamma
    const THREE = T(), gh = this.cabinGH || { belt: 0.80, wsBase: [0.62, 0.80] }, x0 = gh.wsBase[0] - 0.02, NX = 16, NZ = 25, pos = [], idx = [];
    const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const y = (u, zz) => gh.belt - 0.004 - h.drop * Math.pow(u, 1.4) + h.crown * (1 - zz * zz) + 0.018 * Math.pow(zz, 8) - 0.04 * ss(0.88, 1, u);
    for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) { const u = i / (NX - 1), zz = -1 + 2 * k / (NZ - 1); pos.push(x0 + h.len * u, y(u, zz), zz * h.width); }
    const top = pos.length / 3;
    for (let k = 0; k < NZ; k++) { const zz = -1 + 2 * k / (NZ - 1); pos.push(x0 + h.len + 0.03, y(1, zz) - 0.06, zz * h.width); }             // nosen viker ned
    for (const s of [0, NZ - 1]) for (let i = 0; i < NX; i++) { const u = i / (NX - 1), zz = s ? 1 : -1; pos.push(x0 + h.len * u, y(u, zz) - 0.07, zz * (h.width + 0.02)); } // skärmarnas kant
    for (let i = 0; i < NX - 1; i++) for (let k = 0; k < NZ - 1; k++) { const a = i * NZ + k; idx.push(a, a + NZ, a + NZ + 1, a, a + NZ + 1, a + 1); }
    for (let k = 0; k < NZ - 1; k++) { const a = (NX - 1) * NZ + k, b = top + k; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    for (const [s, off] of [[0, top + NZ], [NZ - 1, top + NZ + NX]]) for (let i = 0; i < NX - 1; i++) { const a = i * NZ + s, b = off + i; idx.push(a, b, b + 1, a, b + 1, a + NZ); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    // lackad plåt: lackfärgen som kupéns karossdelar, med lite glans (huven speglar himlen)
    const pc = U?.paintMat?.color || (U?.livery && G ? this.bodyColor(G) : null) || this.cabinPaintMat?.color;
    const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: pc ? pc.clone() : new THREE.Color(0x888888), shininess: 40, specular: new THREE.Color(0x3a3a3a), side: THREE.DoubleSide }));
    const toH = G ? new THREE.Matrix4().copy(U.glb.matrixWorld).invert().multiply(G.matrixWorld) : null;
    if (U?.look && toH) { const lm = lookMaterial(U, m.material, toH, true); m.material.dispose(); m.material = lm; }
    else if (U?.livery && toH && this.r) ownLook(G, this.r).then(L => { if (!L || this.cabinHood !== m) return; const old = m.material; m.material = lookMaterial(U, old, toH, true, L); old.dispose(); }).catch(() => { });
    m.frustumCulled = false; m.userData.node = 'carHood'; m.userData.ownMat = true; return m;
  }

  // Kupéns delar på plats: oc = [i-bil-kupé, ratt, doftgran, förarvy] (kolumnvisa matriser eller null). gq = mätarvärden (frivilligt).
  // Används av render().
  poseCockpit(oc, gq) {
    if (gq && this.needles) { const a = u => -2.36 + Math.max(0, Math.min(1, u)) * 4.72; this.needles[0].rotation.x = -a(gq.kmh / 200); this.needles[1].rotation.x = -a(gq.rpm / Math.max(4000, gq.max)); this.needles[2].rotation.x = -a((gq.temp - 40) / 90); if (this.needles[3]) this.needles[3].rotation.x = -a(0.25 + 0.45 * Math.min(1, gq.rpm / Math.max(4000, gq.max))); }
    if (!oc || !this.cockParts) return;
    oc.forEach((m, i) => { const p = this.cockParts[i]; if (p) { p.visible = !!m && !this.cabinOn; if (m) p.matrix.fromArray(m); } });
    const base = oc[0] || oc[3];
    if (this.cabinOn) { const THREE = T(); this.cabinG.visible = !!base; if (base) this.cabinG.matrix.fromArray(base);
      // ratten: vridningen ur spelets rattmatris (oc[1] = bas · flytt · lutning runt z · vridning runt x), runt kupens egen rattaxel
      const W = this.cabinWheel; this.cabinW.visible = !!(base && oc[1]);
      if (base && oc[1]) { const B = this._mB || (this._mB = new THREE.Matrix4()), R = this._mR || (this._mR = new THREE.Matrix4()); B.fromArray(base);
        if (W) { R.copy(B).invert().multiply(new THREE.Matrix4().fromArray(oc[1])); const spin = Math.atan2(R.elements[6], R.elements[10]);
          R.makeTranslation(-W.c.x, -W.c.y, -W.c.z).premultiply(new THREE.Matrix4().makeRotationAxis(W.ax, spin)).premultiply(new THREE.Matrix4().makeTranslation(W.c.x, W.c.y, W.c.z)); B.multiply(R); }
        this.cabinW.matrix.copy(B); } }
    if (this.cockX) { this.cockX.visible = !!base; if (base) this.cockX.matrix.fromArray(base); this.cockH.visible = !!oc[0] && !this.cabinOn; if (oc[0]) this.cockH.matrix.fromArray(oc[0]);
      if (this.cabinOn) for (const c of this.cockX.children) c.visible = c === this.cockWs; } // bara kupen.glb (och rutans smuts) syns
    if (this.cabinOn) { for (const a of this.cockArms || []) { a.sleeve.visible = a.cuff.visible = false; } }
    else poseArms(this.cockArms, oc[1], base, this.procGloves?.wrists, this.armElbow);
  }

  resize() { const r = this.canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, target = { '540': 540, '720': 720, '1080': 1080, '1440': 1440 }[this.res];
    const ratio = (target ? Math.min(3, Math.max(0.3, target / Math.max(1, r.height))) : Math.min(dpr, this.P.pr)) * this.dyn;
    this.r.setPixelRatio(ratio); this.r.setSize(r.width, r.height, false); this.cam.aspect = r.width / Math.max(1, r.height); this.pxH = r.height * ratio; this.pxW = r.width * ratio; }

  // Korta plåtgnistor vid bilkollisioner (anropas från race.js vid kollision)
  emitSparks(x, y, z, strength = 3, vx = 0, vz = 0) {
    if (!this.ok || !this.sparkList) return;
    const n = Math.min(30, Math.max(6, Math.round(strength * 4.5)));
    const spd = Math.min(14, 3.2 + strength * 1.15);
    for (let i = 0; i < n; i++) {
      if (this.sparkList.length >= this.sparkMax) this.sparkList.shift();
      const ang = Math.random() * 6.283, rad = spd * (0.35 + Math.random() * 0.85);
      this.sparkList.push({
        x: x + (Math.random() - 0.5) * 0.35,
        y: y + 0.42 + Math.random() * 0.38,
        z: z + (Math.random() - 0.5) * 0.35,
        vx: vx * 0.55 + Math.cos(ang) * rad,
        vy: 1.4 + Math.random() * (2.6 + Math.min(4, strength * 0.45)),
        vz: vz * 0.55 + Math.sin(ang) * rad,
        life: 0,
        max: 0.16 + Math.random() * 0.32,
      });
    }
  }
  // Viftar med gul flagga på de poster (index i trk.posts / reservposterna) som har gul flagg just nu
  setYellow(set, t) { for (const [q, f] of (this.yFlags || []).entries()) { if (!f) continue; const on = set.has(q); f.g.visible = on;
      if (on) { const a = Math.sin(t * 7 + q); f.g.rotation.set(0, t * 1.3 % (Math.PI * 2), a * 0.9); f.cl.rotation.y = Math.sin(t * 11 + q) * 0.5; } } }
  // publiken lever: vaggar lite hela tiden och hoppar/jublar när bilen är nära (var annan bildruta, några hundra instanser)
  crowdTick(o) {
    if (!this.crowd || !o.focus || (this._cf = (this._cf || 0) + 1) % 2) return; const d = this._cd ||= new (T().Object3D)(), t = o.t || 0, [fx, , fz] = o.focus;
    for (const C of this.crowd) { const { im, L, sc, ph } = C;
      for (let k = 0; k < L.length; k++) { const b = L[k], r = Math.hypot(b.x - fx, b.z - fz), amp = r < 40 ? 1 - r / 40 : 0;
        d.position.set(b.x, b.y + (amp > 0 ? amp * 0.14 * Math.max(0, Math.sin(t * 8.5 + ph[k])) : 0), b.z); d.rotation.set(0, b.face + Math.sin(t * 0.6 + ph[k]) * 0.09 + amp * Math.sin(t * 3 + ph[k]) * 0.12, 0);
        d.scale.setScalar(sc[k]); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }
      im.instanceMatrix.needsUpdate = true; }
  }
  frame(o) { if (!this.ok) return; const THREE = T(), cam = this.cam, R = this.r; this.crowdTick(o); this.exitTick(o);
    const nowMs = performance.now();
    const dt = o.dt != null ? Math.min(0.05, Math.max(0, o.dt)) : Math.min(0.05, Math.max(0, (nowMs - (this._lastMs || nowMs)) / 1000));
    this._lastMs = nowMs;
    const tSec = this._t = o.t != null ? o.t : nowMs * 0.001;
    cam.fov = o.fov * 180 / Math.PI; cam.updateProjectionMatrix(); cam.position.set(o.eye[0], o.eye[1], o.eye[2]); cam.up.set(o.up[0], o.up[1], o.up[2]); cam.lookAt(o.at[0], o.at[1], o.at[2]);
    this.sky.position.copy(cam.position);
    if (this.sky.userData?.update) this.sky.userData.update(tSec);
    else if (this.sky.material?.uniforms?.uTime) this.sky.material.uniforms.uTime.value = tSec;
    // vind i byar: grundvinden varierar hela tiden; träd, gräs, flaggor, regn och damm följer den
    const gF = this.windBase ? gust(tSec) : 1; if (this.windBase) { this.wind[0] = this.windBase[0] * gF; this.wind[1] = this.windBase[1] * gF;
      const U = this.windU; U.uWT.value = tSec; const wl = Math.hypot(this.windBase[0], this.windBase[1]) || 1; U.uWind.value.set(this.windBase[0] / wl, this.windBase[1] / wl, this.windAmp * gF * (0.6 + wl * 0.25)); }
    // Subtil vindrörelse på flaggor
    if (this.flags && this.flags.length) {
      const wSpd = (this.weather === 'regn' ? 7.2 : this.weather === 'mulet' ? 5.6 : 4.2) * (0.7 + 0.3 * gF);
      const wAmp = (this.weather === 'regn' ? 0.16 : this.weather === 'mulet' ? 0.13 : 0.10) * gF;
      for (const fl of this.flags) {
        const pa = fl.geo.attributes.position, len = fl.len, amp = wAmp * (fl.amp || 1);
        for (let v = 0; v < pa.count; v++) {
          const u = pa.getX(v) / len;
          const wave = Math.sin(u * 4.8 - tSec * wSpd + fl.phase) * amp * u
            + Math.sin(u * 9.2 - tSec * wSpd * 1.6 + fl.phase * 1.7) * (amp * 0.25) * u * u;
          pa.setZ(v, wave);
        }
        pa.needsUpdate = true;
      }
    }
    // LOD: nära rutor visar detaljerade träd, avlägsna en enkel kon; gräs bara nära kameran
    if (this.forest) { const nr = this.P.lodNear; for (const c of this.forest) { const d = Math.hypot(c.cx - cam.position.x, c.cz - cam.position.z), st = !nr || d < nr ? 0 : 1; if (st !== c.st) { c.st = st; for (const m of c.near) m.visible = st === 0; for (const m of c.far) m.visible = st === 1; } } }
    if (this.grass) for (const g of this.grass) g.m.visible = Math.hypot(g.cx - cam.position.x, g.cz - cam.position.z) < 150 + this.level * 40;
    // Auto: dynamisk upplösning för stabil bildfrekvens
    if (this.autoQ) { const dtm = nowMs - (this.fT || nowMs); this.fT = nowMs; if (dtm > 0 && dtm < 500) { this.fAvg = (this.fAvg || 16.7) * 0.95 + dtm * 0.05; this.fN = (this.fN || 0) + 1;
        if (this.fN > 90 && this.fN % 30 === 0) { const prev = this.dyn; if (this.fAvg > 19.5) this.dyn = Math.max(0.55, this.dyn - 0.08); else if (this.fAvg < 17.4 && this.dyn < 1) this.dyn = Math.min(1, this.dyn + 0.05); /* 17,4 ms ≈ full fart på en 60 Hz-skärm */ if (prev !== this.dyn) this.resize(); } } }
    if (this.precip) { const a = this.precip.geometry.attributes.position, wxV = this.wind[0] * 0.9, wzV = this.wind[1] * 0.9;
      for (let i = 0; i < a.count; i++) {
        let x = a.array[i * 3] + wxV * dt, y = a.array[i * 3 + 1] - this.precipV * dt, z = a.array[i * 3 + 2] + wzV * dt;
        if (y < -30) y += 60; if (x > 30) x -= 60; else if (x < -30) x += 60; if (z > 30) z -= 60; else if (z < -30) z += 60;
        a.array[i * 3] = x; a.array[i * 3 + 1] = y; a.array[i * 3 + 2] = z;
      }
      a.needsUpdate = true; this.precip.position.copy(cam.position); }
    this.aimSun(o.focus, cam);
    // Damm, grussprut och gnistor
    const scVal = (this.pxH || 800) / (2 * Math.tan(o.fov / 2));
    const pl = o.particles || [], pa = this.pGeo.attributes;
    const sa = this.sGeo.attributes, sp = sa.position, sSz = sa.sz, sCol = sa.col;
    const spPos = this.sparkGeo.attributes.position, spCol = this.sparkGeo.attributes.color;
    let N = 0, M = 0, K = 0;
    const wx0 = this.wind[0], wz0 = this.wind[1], win = this.winter;
    for (let i = 0; i < pl.length; i++) {
      const q = pl[i], u = Math.max(0, Math.min(1, q.life / (q.max || 1)));
      if (q.spark) {
        if (K < this.sparkMax) {
          const fade = Math.max(0, 1 - u), vx = q.vx || 0, vy = q.vy || 0, vz = q.vz || 0, tl = 0.032;
          spPos.setXYZ(K * 2, q.x, q.y, q.z);
          spPos.setXYZ(K * 2 + 1, q.x - vx * tl, q.y - vy * tl, q.z - vz * tl);
          spCol.setXYZ(K * 2, fade, 0.94 * fade, 0.68 * fade);
          spCol.setXYZ(K * 2 + 1, fade, 0.32 * fade, 0.04 * fade);
          K++;
        }
        continue;
      }
      if (q.stone) {
        if (M < this.sMax) {
          const h = ((Math.sin(q.max * 437.5 + i * 1.37) * 0.5) + 0.5);
          sp.setXYZ(M, q.x, q.y, q.z);
          sSz.setX(M, (q.s > 0.02 ? q.s : 0.085 + h * 0.065));
          if (win) sCol.setXYZ(M, 0.84 + h * 0.14, 0.89 + h * 0.10, 0.95 + h * 0.05);
          else sCol.setXYZ(M, 0.30 + h * 0.24, 0.25 + h * 0.20, 0.19 + h * 0.15);
          M++;
        }
        continue;
      }
      if (N >= this.pMax) continue;
      const d = q.d || o.dust;
      const drift = q.life * (0.42 + u * 0.68), lift = Math.min(1.6, q.life * 0.26);
      pa.position.setXYZ(N, q.x + wx0 * drift, q.y + lift, q.z + wz0 * drift);
      const fadeIn = Math.min(1, u * 6.5), fadeOut = Math.pow(Math.max(0, 1 - u), 1.3);
      pa.col.setXYZW(N, d[0], d[1], d[2], 0.64 * fadeIn * fadeOut);
      pa.sz.setX(N, q.s * 2.75 * (0.80 + u * 1.45));
      pa.rot.setX(N, (q.max * 19.3 + q.s * 7.1) + q.life * 0.65);
      N++;
    }
    // Simulera & rita kollisionsgnistor ur egen pool
    if (this.sparkList.length) {
      for (let i = this.sparkList.length - 1; i >= 0; i--) {
        const s = this.sparkList[i];
        s.life += dt;
        if (s.life >= s.max) { this.sparkList[i] = this.sparkList[this.sparkList.length - 1]; this.sparkList.pop(); continue; }
        s.vy -= 14.5 * dt;
        const drag = Math.max(0, 1 - 1.4 * dt);
        s.vx *= drag; s.vz *= drag;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const gh = this.meshH(s.x, s.z) + 0.03;
        if (s.y < gh) { s.y = gh; s.vy = Math.abs(s.vy) * 0.38; s.vx *= 0.65; s.vz *= 0.65; }
        if (K < this.sparkMax) {
          const fade = Math.max(0, 1 - s.life / s.max), tl = 0.032;
          spPos.setXYZ(K * 2, s.x, s.y, s.z);
          spPos.setXYZ(K * 2 + 1, s.x - s.vx * tl, s.y - s.vy * tl, s.z - s.vz * tl);
          spCol.setXYZ(K * 2, fade, 0.95 * fade, 0.72 * fade);
          spCol.setXYZ(K * 2 + 1, fade, 0.34 * fade, 0.04 * fade);
          K++;
        }
      }
    }
    sp.needsUpdate = sSz.needsUpdate = sCol.needsUpdate = true; this.sGeo.setDrawRange(0, M); this.sMat.uniforms.sc.value = scVal;
    spPos.needsUpdate = spCol.needsUpdate = true; this.sparkGeo.setDrawRange(0, K * 2);
    pa.position.needsUpdate = pa.col.needsUpdate = pa.sz.needsUpdate = pa.rot.needsUpdate = true; this.pGeo.setDrawRange(0, N); this.pMat.uniforms.sc.value = scVal;
    const inCock = !!(o.cockpit && (o.cockpit[0] || o.cockpit[3]));
    if (this.wsfx && o.ws) this.wsfx.update({ dt, ...o.ws });
    // smutsen på rutan lyser bara upp när solen står framför; vänd bort från solen syns den som en svag mörk hinna
    if (this.cockWs) { const fw = cam.getWorldDirection(this._fw || (this._fw = new THREE.Vector3())), c = fw.dot(this.sunDir), t = Math.min(1, Math.max(0, (c - 0.2) / 0.75));
      this.cockWs.material.color.setScalar(this.weather === 'sol' ? 0.4 + 0.6 * t * t * (3 - 2 * t) : 0.55); }
    if (this.glare) { const gk = this.glare.update(cam, this.sunDir, dt, inCock && this.wsfx ? this.wsfx.dirt : 0, inCock); R.toneMappingExposure = this.exp0 * (1 - 0.2 * gk); } // ögat/kameran bländas: bilden mörknar lite
    if (this.blurLvl > 0 && this.blurOn !== false) this.renderBlur(R, cam); else { R.clear(); R.render(this.scene, cam); }
    if (o.gauges) this.poseCockpit(null, o.gauges); // visarna i mätarna
    if (o.cockpit && this.cockParts) { this.poseCockpit(o.cockpit); R.clearDepth(); R.render(this.cock, cam); }
    if (this.glare) this.glare.render(R);
  }
  // Solens skuggkarta: området läggs framför kameran (där skuggorna syns) och flyttas i hela skuggpixlar, så att kanterna inte flimrar
  aimSun(f, cam) {
    const THREE = T(), D = this.sunDir, V = this._sv || (this._sv = { f: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), p: new THREE.Vector3() });
    cam.updateMatrixWorld(); cam.getWorldDirection(V.f); V.f.y = 0; if (V.f.lengthSq() < 1e-6) V.f.set(1, 0, 0); V.f.normalize(); V.p.set(f[0], f[1], f[2]).addScaledVector(V.f, this.shR * 0.5);
    V.r.set(0, 1, 0).cross(D).normalize(); V.u.copy(D).cross(V.r); const tx = 2 * this.shR / (this.P.smap || 512), a = V.p.dot(V.r), b = V.p.dot(V.u);
    V.p.addScaledVector(V.r, Math.round(a / tx) * tx - a).addScaledVector(V.u, Math.round(b / tx) * tx - b);
    this.sun.target.position.copy(V.p); this.sun.position.copy(V.p).addScaledVector(D, 190);
  }
  // ---------- suddig omgivning: banan och det närmaste är skarpt, skogen/kullarna runt banan mjukt suddiga ----------
  // Scenen ritas till en bild med djup; ett efterpass räknar ut varje pixels plats i världen och hur långt den ligger
  // från vägkanten (avståndskarta över banan). Ju längre från vägen och kameran, desto suddigare (skivoskärpa med 16 prov).
  // Pixlar som hålls skarpa får en enkel kantutjämning (FXAA-light) eftersom bild-målet saknar MSAA.
  buildRoadDist() {
    const THREE = T(), trk = this.trk, n = trk.n; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, trk.X[i]); x1 = Math.max(x1, trk.X[i]); z0 = Math.min(z0, trk.Z[i]); z1 = Math.max(z1, trk.Z[i]); }
    const M = 40; x0 -= M; z0 -= M; x1 += M; z1 += M; const N = 512, sx = (x1 - x0) / N, sz = (z1 - z0) / N, F = 24, D = new Float32Array(N * N).fill(F);
    const stamp = (cx, cz, hw) => { const R = hw + F, ia = Math.max(0, Math.floor((cx - R - x0) / sx)), ib = Math.min(N - 1, Math.ceil((cx + R - x0) / sx)), ja = Math.max(0, Math.floor((cz - R - z0) / sz)), jb = Math.min(N - 1, Math.ceil((cz + R - z0) / sz));
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) { const d = Math.hypot(x0 + (i + 0.5) * sx - cx, z0 + (j + 0.5) * sz - cz) - hw, k = j * N + i; if (d < D[k]) D[k] = d; } };
    for (let i = 0; i < n; i++) stamp(trk.X[i], trk.Z[i], trk.HW[i] + 1.5); { const J = trk.joker; if (J?.JX) for (let k = 0; k < J.JM; k++) stamp(J.JX[k], J.JZ[k], J.w / 2 + 1.5); }
    const ch = trk.startChute; if (ch) { const L = Math.hypot(ch.x1 - ch.x0, ch.z1 - ch.z0); for (let t = 0; t <= L; t += 2) stamp(ch.x0 + (ch.x1 - ch.x0) * t / L, ch.z0 + (ch.z1 - ch.z0) * t / L, (ch.w || 14) / 2 + 1.5); }
    const px = new Uint8Array(N * N); for (let k = 0; k < N * N; k++) px[k] = Math.max(0, Math.min(255, Math.round(D[k] / F * 255)));
    const tex = new THREE.DataTexture(px, N, N, THREE.RedFormat, THREE.UnsignedByteType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    return { tex, box: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) };
  }
  renderBlur(R, cam) {
    const THREE = T(), sz = R.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(1, sz.x), h = Math.max(1, sz.y);
    if (!this.bl) {
      try {
        const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
        rt.depthTexture = new THREE.DepthTexture(w, h); rt.depthTexture.type = THREE.UnsignedIntType;
        rt.texture.colorSpace = R.outputColorSpace; rt.isXRRenderTarget = true; // three.js tonmappar annars bara det som ritas direkt till skärmen; bilden här ska vara färdig (efterpasset kopierar färgerna rakt av)
        const rd = this.buildRoadDist();
        const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
          uniforms: { tC: { value: rt.texture }, tD: { value: rt.depthTexture }, tR: { value: rd.tex }, box: { value: rd.box }, px: { value: new THREE.Vector2(1 / w, 1 / h) },
            pInv: { value: new THREE.Matrix4() }, vInv: { value: new THREE.Matrix4() }, maxR: { value: 3.5 }, near: { value: 14 }, far: { value: 60 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader: `precision highp float; varying vec2 vUv; uniform sampler2D tC, tD, tR; uniform vec4 box; uniform vec2 px; uniform mat4 pInv, vInv; uniform float maxR, near, far;
            vec3 viewPos(vec2 uv){ float d = texture2D(tD, uv).x; vec4 v = pInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
            float blurAmt(vec2 uv){ float d = texture2D(tD, uv).x; if (d >= 0.99999) return 1.0; vec3 v = viewPos(uv); vec3 wp = (vInv * vec4(v, 1.0)).xyz;
              vec2 q = (wp.xz - box.xy) * box.zw; float road = (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? 1.0 : smoothstep(0.08, 0.75, texture2D(tR, q).r);
              return road * smoothstep(near, far, length(v)); }
            vec3 fxaa(vec2 uv){ vec3 c = texture2D(tC, uv).rgb; vec3 L = vec3(0.299, 0.587, 0.114);
              float lM = dot(c, L), lN = dot(texture2D(tC, uv + vec2(0.0, px.y)).rgb, L), lS = dot(texture2D(tC, uv - vec2(0.0, px.y)).rgb, L), lE = dot(texture2D(tC, uv + vec2(px.x, 0.0)).rgb, L), lW = dot(texture2D(tC, uv - vec2(px.x, 0.0)).rgb, L);
              float mn = min(lM, min(min(lN, lS), min(lE, lW))), mx = max(lM, max(max(lN, lS), max(lE, lW))); if (mx - mn < max(0.06, mx * 0.12)) return c;
              vec2 dir = vec2(-((lN + lS) - (lE + lW)), (lN + lS) - (lE + lW)) * 0.0 + vec2(-(lN - lS), lE - lW); dir = normalize(dir + 1e-6) * px * 0.9;
              return 0.5 * c + 0.25 * texture2D(tC, uv + dir).rgb + 0.25 * texture2D(tC, uv - dir).rgb; }
            void main(){ float b = blurAmt(vUv) * maxR; if (b < 0.6) { gl_FragColor = vec4(fxaa(vUv), 1.0); return; }
              vec3 acc = texture2D(tC, vUv).rgb; float ws = 1.0; float dC = texture2D(tD, vUv).x;
              for (int i = 1; i < 16; i++) { float fi = float(i), r = sqrt(fi / 15.0) * b, a = fi * 2.39996; vec2 o = vec2(cos(a), sin(a)) * r * px; vec2 uv2 = vUv + o;
                float wq = texture2D(tD, uv2).x < dC - 0.0005 ? 0.25 : 1.0; acc += texture2D(tC, uv2).rgb * wq; ws += wq; }
              gl_FragColor = vec4(acc / ws, 1.0); }` });
        const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; const qs = new THREE.Scene(); qs.add(q);
        this.bl = { rt, mat, qs, qc: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
      } catch (e) { console.warn('Suddig omgivning stängs av:', e); this.blurOn = false; R.clear(); R.render(this.scene, cam); return; }
    }
    const B = this.bl; if (B.rt.width !== w || B.rt.height !== h) { B.rt.setSize(w, h); B.mat.uniforms.px.value.set(1 / w, 1 / h); }
    const U = B.mat.uniforms; U.maxR.value = (this.blurLvl >= 2 ? 6.5 : 3.6) * Math.max(0.6, h / 900); U.pInv.value.copy(cam.projectionMatrixInverse); U.vInv.value.copy(cam.matrixWorld);
    R.setRenderTarget(B.rt); R.clear(); R.render(this.scene, cam); R.setRenderTarget(null); R.render(B.qs, B.qc);
  }
  dispose() { try { if (this.bl) { this.bl.rt.dispose(); this.bl.mat.dispose(); } for (const s of [this.scene, this.cock]) if (s) { s.traverse(o => { if (o.geometry) o.geometry.dispose(); }); freeTextures(s); }
      this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.width = this.r.domElement.height = 1; } catch (e) { } } // grafikminnet släpps direkt, inte först när webbläsaren städar
}

// ---------- Garage-showroom: vald bil roterar på en lysande plattform ----------
export class Showroom {
  constructor() {
    const THREE = T(); this.ok = !!THREE; if (!this.ok) return;
    const cv = this.canvas = document.createElement('canvas'); cv.className = 'showroom-cv';
    try { this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); } catch (e) { this.ok = false; return; }
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    const S = this.scene = new THREE.Scene(); S.fog = new THREE.Fog(0x0b0f14, 9, 22);
    this.cam = new THREE.PerspectiveCamera(32, 2, 0.1, 60);
    patchShaders(null); const env = studioEnvironment(this.r); if (env) { S.environment = env; S.environmentIntensity = 1.8; }
    S.add(new THREE.HemisphereLight(0xcfe3ff, 0x1a1410, 0.46 * LJUS));
    const key = new THREE.SpotLight(0xffffff, 0.8 * LJUS, 0, 0.6, 0.45, 0); key.position.set(4, 7, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 3; key.shadow.normalBias = 0.02; S.add(key);
    const rim = new THREE.DirectionalLight(0x6fc8ff, 0.55 * LJUS); rim.position.set(-5, 3, -4); S.add(rim);
    const warm = new THREE.PointLight(0xffb060, 0.36 * LJUS, 12, 0); warm.position.set(-3, 1.5, 3); S.add(warm);
    // plattform: mörk skiva, lysande kantring och mjukt sken på golvet
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.25, 0.18, 64), new THREE.MeshStandardMaterial({ color: 0x4a5663, metalness: 0.45, roughness: 0.4 }));
    const stage = this.stage = new THREE.Group(); S.add(stage); // plattformen (garaget) – döljs på huvudmenyn
    plat.position.y = -0.09; plat.receiveShadow = true; stage.add(plat);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x44d4ff }); this.ringMat = ringMat;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.045, 12, 96), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.0; stage.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.018, 8, 96), ringMat); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.005; stage.add(ring2);
    const glowTex = canvasTex(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, w * 0.28, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(68,212,255,0)'); gr.addColorStop(0.55, 'rgba(68,212,255,0.55)'); gr.addColorStop(1, 'rgba(68,212,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.rotation.x = -Math.PI / 2; glow.position.y = -0.17; stage.add(glow);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x0d1116, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.18; stage.add(floor);
    this.turn = new THREE.Group(); S.add(this.turn); this.key = '';
    // kontaktskugga under bilen så att den står på plattformen
    const shTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.004; this.turn.add(this.shadow);
    // huvudmenyn: genomskinlig mark som bara tar emot skuggor (scenen smälter in i menyns bakgrund) och chauffören bredvid bilen
    const ground = this.ground = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShadowMaterial({ opacity: 0.42 })); ground.rotation.x = -Math.PI / 2; ground.position.y = 0.002; ground.receiveShadow = true; ground.visible = false; S.add(ground);
    this.drv = new THREE.Group(); this.drv.visible = false; S.add(this.drv);
    this.fill = new THREE.DirectionalLight(0xfff1dc, 0.75 * LJUS); this.fill.position.set(6, 2.2, 5); this.fill.visible = false; S.add(this.fill); // fyllnadsljus framifrån (huvudmenyn)
    const ds = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), this.shadow.material); ds.rotation.x = -Math.PI / 2; ds.position.y = 0.005; ds.visible = false; this.drvSh = ds; this.drv.add(ds); // chaufförens skugga syns bara om det finns en chaufför
    this.mode = 'garage'; this.loop = this.loop.bind(this);
  }
  // Chauffören (stående, armarna i kors) laddas först när huvudmenyn visas
  loadDriver() {
    if (this.drvP) return; this.drvP = driverStandScene().then(sc => { if (!sc) return; const d = sc.clone(true); d.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); this.drv.add(d); this.drvM = d; this.drvSh.visible = true; }).catch(() => { });
  }
  setCar(o) {
    if (!this.ok) return; const k = JSON.stringify(o); if (k === this.key) return; this.key = k;
    this.dropCar();
    const holder = { scene: { add() { } }, cars: [] };
    const G = View3.prototype.addCar.call(holder, o.body, o.paint, { model: o.model, num: o.num, bw: o.bw, bars: o.bars, mirrors: o.mirrors, glb: false }); G.userData.bodyBase = 0;
    // karosskador från senaste loppen syns tills spelaren riktar plåtarna i garaget
    const dent = () => { if ((o.dmg || 0) > 0.5 || o.dents?.length) View3.prototype.damageCar.call(this, G, o.dmg || 0, o.dents || [], 1); };
    applyVehicleModel(G, o.model, o.paint, { full: true, num: o.num, bw: o.bw }).then(async ok => { if (ok) { G.traverse(m => { if (m.isMesh && !m.userData.noShadow) m.castShadow = true; }); dent(); if (o.liv && this.car === G) await applyLook(G, o.model, { renderer: this.r, liv: o.liv, paint: o.paint }); } }).catch(() => { });
    G.traverse(m => { if (m.isMesh && !m.userData.noShadow) m.castShadow = true; });
    for (const w of G.userData.wheels) w.wh.rotation.z = 0;
    dent();
    this.car = G; this.turn.add(G); const st = G.userData.style || { L: 4.3, W: 1.68 }; this.shadow.scale.set(st.L * 1.25, st.W * 1.5, 1);
  }
  dropCar() { const c = this.car; if (!c) return; this.car = null; c.userData.disposed = true; this.turn.remove(c); c.traverse(m => { if (m.geometry) m.geometry.dispose(); }); freeTextures(c); }
  // Garagets 3D-scen tar lika mycket grafikminne som ett helt lopp: den släpps när ett lopp startar och byggs upp igen i menyn
  dispose() { if (!this.ok || this.dead) return; this.dead = true; this.ok = false;
    try { this.dropCar(); this.scene.traverse(m => { if (m.geometry) m.geometry.dispose(); }); freeTextures(this.scene); this.scene.environment?.dispose(); this.canvas.remove(); this.r.dispose(); this.r.forceContextLoss(); this.canvas.width = this.canvas.height = 1; } catch (e) { } }
  // mode 'garage': snurrande plattform · 'menu': bilen står still snett framifrån med chauffören framför
  mount(el, mode = 'garage') {
    if (!this.ok || !el) return; el.appendChild(this.canvas); this.host = el; this.mode = mode; const menu = mode === 'menu';
    this.stage.visible = !menu; this.ground.visible = menu; this.drv.visible = menu; this.fill.visible = menu; this.scene.fog.far = menu ? 60 : 22; if (menu) this.loadDriver();
    if (!this.running) { this.running = true; patchShaders(null); this.t0 = performance.now(); requestAnimationFrame(this.loop); }
  }
  loop(now) {
    if (this.dead || !this.canvas.isConnected) { this.running = false; return; }
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w && h && (w !== this.w || h !== this.h)) { this.w = w; this.h = h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
    const t = (now - this.t0) / 1000;
    if (this.mode === 'menu') {
      // bilen pekar snett mot betraktaren; chauffören står framför bilens högra framhörn, vänd mot kameran
      // chauffören står snett framför bilen: framför fronten, en bit åt höger i bild och närmare kameran, vänd mot betraktaren
      const hl = this.car?.userData.halfL || 2.2, A0 = 0.62, A = A0 + 0.04 * Math.sin(t * 0.25), d = Math.max(6.9, 2.8 / (0.287 * this.cam.aspect)) + 0.4; // avståndet så att bil + förare fyller rutan
      this.turn.rotation.y = 0; const cx = Math.cos(A) * d, cz = Math.sin(A) * d, fx = Math.cos(A0), fz = Math.sin(A0), rx = Math.sin(A0), rz = -Math.cos(A0);
      const dx = hl + 0.62 * rx + 0.8 * fx, dz = 0.62 * rz + 0.8 * fz; this.drv.position.set(dx, 0, dz); this.drv.rotation.y = Math.atan2(-(cz - dz), cx - dx) + 0.28;
      if (this.drvM) this.drvM.scale.set(1, 1 + 0.005 * Math.sin(t * 1.7), 1); // andas
      const lx = 0.62 * rx, lz = 0.62 * rz; /* bildens mitt mellan bilens bakände och föraren */ this.cam.position.set(cx + lx, 1.45, cz + lz); this.cam.lookAt(lx, 0.82, lz);
      this.r.render(this.scene, this.cam); requestAnimationFrame(this.loop); return;
    }
    this.turn.rotation.y = t * 0.45;
    const d = this.cam.aspect < 1.2 ? 9.5 : 7.6; this.cam.position.set(Math.cos(0.5) * d, 1.85, Math.sin(0.5) * d); this.cam.lookAt(0, 0.6, 0);
    this.ringMat.color.setHSL(0.54, 0.9, 0.55 + 0.08 * Math.sin(t * 2.2));
    this.r.render(this.scene, this.cam); requestAnimationFrame(this.loop);
  }
}
