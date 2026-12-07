// Åskådare live: datorförarna kör ett heat och man tittar på – från läktaren (följ en bil) eller fritt flygande runt banan
// som en drönare (fri flygning sköts i js/race.js). Under tiden spelas åskådarmusiken ("Ei riemulla rajaa").
import { TRACKS, SURF, CLASSES } from '../data.js';
import { U, esc, tabBar, WEATHER, TOD } from './core.js';
import { fmtTime } from '../race.js';
import { startRace, makeOpps } from './tavling.js';
import { render } from '../ui.js';
import { getTrack } from '../track.js';

const LV = () => U.live ||= { track: 'tammisaari', cls: 'vetari', n: 6, laps: 3, weather: 'sol', tod: 'dag', ai: 0.85 };
const CLS = [['vetari', 'Vetari Rock'], ['kardaani', 'Kardaani Rock'], ['super', 'Super Rock']];
const chip = (act, v, cur, label) => `<button class="chip s ${cur === v ? 'on' : ''}" data-act="${act}" data-arg="${v}">${label ?? v}</button>`;

export function liveView() {
  const L = LV(), t = TRACKS.find(x => x.id === L.track) || TRACKS[0], gt = getTrack(t.id), last = U.liveRes;
  const res = last ? `<section class="panel"><h2>Senaste heatet – ${esc(last.track)}</h2><table class="res"><tr><th>#</th><th>Förare</th><th>Tid</th><th>Bästa varv</th></tr>
    ${last.order.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}${r.flag ? ` <small class="dim">${esc(r.flag)}</small>` : ''}</td><td>${r.time != null ? fmtTime(r.time) : r.flag === 'K' ? 'Bröt' : '–'}</td><td>${r.best ? fmtTime(r.best) : '–'}</td></tr>`).join('')}</table></section>` : '';
  return tabBar('play', 'live') + `<section class="panel"><span class="kick">ÅSKÅDARE LIVE</span><h1>Titta på ett heat live</h1>
    <p>Datorförarna kör ett heat med formation, start och lisälenkki. Följ en bil från läktaren eller tryck <b>🚁 Flyg fritt</b> och rör dig fritt i luften runt hela banan.</p>
    <div class="achs">
      <div class="ach on"><span class="ai">⌨️</span><div><b>Dator</b><small>W A S D / pilarna flyttar · E eller mellanslag upp · Q eller Shift ner · dra med musen för att titta · mushjulet ändrar farten</small></div></div>
      <div class="ach on"><span class="ai">📱</span><div><b>Mobil</b><small>Dra med fingret för att titta · knapparna nere till höger flyttar dig och höjer eller sänker drönaren</small></div></div>
      <div class="ach on"><span class="ai">🎥</span><div><b>Följ en bil</b><small>G växlar mellan fri flygning och att följa en bil · ◀ ▶ byter bil · C byter kamera · Esc lämnar när som helst</small></div></div></div>
    <h2>Bana</h2><div class="chips">${TRACKS.map(x => `<button class="chip ${L.track === x.id ? 'on' : ''}" data-act="lv-track" data-arg="${x.id}">${esc(x.name)}<small>${SURF[x.surface].name.split(' ')[0]} · ${Math.round(getTrack(x.id).len)} m</small></button>`).join('')}</div>
    <div class="row"><span class="lbl">Klass</span>${CLS.map(([k, n]) => chip('lv-cls', k, L.cls, n)).join('')}</div>
    <div class="row"><span class="lbl">Bilar</span>${[4, 5, 6, 7, 8].map(n => chip('lv-n', n, L.n)).join('')}<span class="lbl">Varv</span>${[2, 3, 4, 6].map(n => chip('lv-laps', n, L.laps)).join('')}</div>
    <div class="row"><span class="lbl">Väder</span>${WEATHER.map(([k, n]) => chip('lv-wx', k, L.weather, n)).join('')}</div>
    <div class="row"><span class="lbl">Tid på dygnet</span>${TOD.map(([k, n]) => chip('lv-tod', k, L.tod, n)).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-act="lv-go">👁 Starta live på ${esc(t.name.split(' – ')[0])}</button><span class="dim">${Math.round(gt.len)} m · ${L.n} bilar · ${L.laps} varv</span></div></section>` + res;
}

export const ACT_LIVE = {
  'lv-track'(a) { if (TRACKS.some(t => t.id === a)) LV().track = a; },
  'lv-cls'(a) { if (CLASSES[a]) LV().cls = a; },
  'lv-n'(a) { LV().n = Math.max(4, Math.min(8, +a || 6)); },
  'lv-laps'(a) { LV().laps = Math.max(1, Math.min(8, +a || 3)); },
  'lv-wx'(a) { if (WEATHER.some(w => w[0] === a)) LV().weather = a; },
  'lv-tod'(a) { if (TOD.some(w => w[0] === a)) LV().tod = a; },
  'lv-go'() {
    const L = LV(), t = TRACKS.find(x => x.id === L.track) || TRACKS[0], li = { vetari: 1, kardaani: 2, super: 3 }[L.cls] ?? 1;
    const defs = makeOpps(L.n, li, L.ai, L.cls, undefined, 0); if (!defs.length) return;
    startRace({ trackId: t.id, laps: L.laps, opps: defs.slice(1), player: defs[0], spectate: true, live: true, grid: 0, gridRows: 2, useJoker: true, sideContact: true,
      title: '👁 Live – ' + t.name.split(' – ')[0], mode: 'heat', weather: L.weather, tod: L.tod,
      onDone: r => { if (r?.order) U.liveRes = { track: t.name.split(' – ')[0], order: r.order }; U.view = 'live'; render(); } });
    return false;
  },
};
