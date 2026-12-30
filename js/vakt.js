// Rokkivakten: kassabokens regler, bilarnas värde och kontrollen av att webbläsarens egna funktioner inte har bytts ut.
// Själva kassaboken förs i js/state.js. Spelet körs i spelarens webbläsare utan server: det här stoppar konsolen, tillägg, ändrade
// sparningar och färdiga fuskskript, men den som bygger om hela spelet kan bara stoppas av en server som räknar pengarna.
import { CARS, ENGINES, GEARBOXES, UPG, BUILD, TYRES, SPONSORS, CAREER } from './data.js';

// personliga engångskoder: bara SHA-256-summorna finns här, själva koderna vet bara ägaren
export const KODER = Object.freeze({ '81afbefeea7f5c78f397572e3cbe5ae098074b53899f6610335cb547e92dfdfb': 20000, '96b73c55ac1fef46e5181e7cad3e7b45b64e61a848f66879f31572350fb6940d': 50000, '37fc61d348006100a72d0db722a1fa6bfdc1c4ad931bdd20a3e39cb6a5042c3d': 10000, '69d6890c77565c4f7c859c5930bf9813f22b88a0b86c6d965e638a7272c3631e': 200000, 'f0241ad2e6d48770c08e94fb6bafd774617739289acec7edd97809e5a22138be': 5000, '64010c57f52f4a850b06022f9b744d1bf379ef2d9687a0e876789caa439e7dbe': 300000 });
export const BILKOD = '9079674645377aee3ffd02df647575691a6782f06d6163097459355538113d05', DELKOD = '483641c3e82bcc15d1fde47f16bbe507dd91ca85953194f017e0cc4fc6418740';

// Vad varje inkomst får vara. max = mest per gång, lopp = kräver ett nytt godkänt lopp sedan förra gången, en = betalas en gång per id
const SPMAX = Math.max(...SPONSORS.map(x => x.base + x.bonus));
export const REGLER = Object.freeze({
  'money:lopp': { max: 450, lopp: 1 }, 'money:online': { max: 450, lopp: 1 }, 'money:sponsor': { max: SPMAX, lopp: 1 }, 'money:dag': { max: 150, lopp: 1 },
  'money:protest': { max: 50, lopp: 1 }, 'money:lott': { max: 850, lopp: 1 },
  'money:kod': { max: 3e5, en: 1, ok: r => KODER[r] > 0 }, 'money:prestation': { max: 600, en: 1, antal: 30 },
  'money:karriärmål': { max: 12000, en: 1, antal: CAREER.length, ok: r => CAREER.some(c => c.id === r), minst: r => CAREER.findIndex(c => c.id === r) + 1 },
  'money:säsong': { max: 16000, en: 1, ok: r => { const t = Date.parse(r + 'T00:00:00Z'); return t > Date.UTC(2026, 9, 1) && t < Date.now(); }, minst: () => 1 },
  'money:marknad': { max: 1e6, en: 1, perDag: 3 }, 'xp:lopp': { max: 120, lopp: 2 },
});

// vad en bil är värd som ny, med alla delar (högsta pris på Marketplace)
const engP = e => (ENGINES[e]?.price || 0) + (ENGINES[e]?.fee || 0), boxP = b => (GEARBOXES[b]?.price || 0) + (GEARBOXES[b]?.fee || 0);
export const pris = { eng: engP, box: boxP, dack: t => TYRES[t]?.price || 0 };
export function bilvarde(id, c) {
  const m = CARS.find(x => x.id === id); if (!m || !c) return 0; let v = m.price || 0;
  for (const b of BUILD) if (c.build?.[b.id]) v += b.price || 0;
  for (const u of UPG) for (let l = 0; l < (c.upg?.[u.id] || 0); l++) v += u.levels[l]?.price || 0;
  for (const e of new Set([...(c.ownedEngs || []), c.eng].filter(Boolean))) if (e !== m.defaultEng) v += engP(e);
  for (const b of new Set([...(c.ownedBoxes || []), c.box].filter(Boolean))) v += boxP(b);
  for (const t of new Set(c.tyres || [])) v += pris.dack(t);
  return Math.round(v); }

// mest som en kassabok kan ha fått in på ärligt vis
const REFS = (b, n) => Object.keys(b.ref || {}).filter(k => k.startsWith(n + ':'));
export function tak(b) {
  const n = b.n || 0, koder = REFS(b, 'kod').reduce((s, k) => s + (KODER[k.slice(4)] || 0), 0), T = { kod: koder, prestation: Math.min(30, REFS(b, 'prestation').length) * 600, 'karriärmål': Math.min(CAREER.length, REFS(b, 'karriärmål').length) * 12000, 'säsong': REFS(b, 'säsong').length * 16000, marknad: REFS(b, 'marknad').length * 1e6 };
  for (const k of ['lopp', 'online', 'sponsor', 'dag', 'protest', 'lott']) T[k] = n * REGLER['money:' + k].max;
  return T; }

// ---------- webbläsarens egna funktioner: byts någon ut medan spelet är igång betalas inget ut förrän sidan laddats om ----------
const g = globalThis, F = [[g.Date, 'now'], [g.Performance?.prototype, 'now'], [g.JSON, 'parse'], [g.JSON, 'stringify'], [g.Math, 'min'], [g.Math, 'max'], [g.Math, 'round'], [g.Math, 'hypot'], [g.Number, 'isFinite'], [g.Object, 'keys'], [g.Object, 'entries'],
  [Array.prototype, 'includes'], [Array.prototype, 'join'], [Array.prototype, 'map'], [Array.prototype, 'some'], [Array.prototype, 'filter'], [Array.prototype, 'reduce'], [String.prototype, 'padStart'], [String.prototype, 'startsWith'], [Set.prototype, 'has'], [Map.prototype, 'get'], [WeakMap.prototype, 'get'], [g.TextEncoder?.prototype, 'encode']].filter(x => x[0]).map(([o, k]) => [o, k, o[k]]);
export function intakt() { for (let i = 0; i < F.length; i++) if (F[i][0][F[i][1]] !== F[i][2]) return false; return !Object.prototype.hasOwnProperty.call(g.performance || {}, 'now'); }
