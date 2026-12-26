// Namnbyte och global topplista.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { TRACKS } from '../data.js';
import { fmt } from '../engine.js';
import { S, save } from '../state.js';
import { fmtTime } from '../race.js';
import { Board, clean } from '../net.js';
import { getTrack } from '../track.js';
import { U, esc, stats, toast } from './core.js';
import { render } from '../ui.js';

// ---------- byt namn ----------
export function nameView() {
  return `<section class="panel"><span class="kick">FÖRARE</span><h1>Byt namn</h1><p class="dim">Namnet visas i resultatlistor, online-rum och den globala topplistan.</p>
    <div class="row"><input class="on-in" id="newName" maxlength="18" value="${esc(S.name && S.name !== 'Du' ? S.name : '')}" placeholder="Ditt namn"><button class="btn" data-act="name-save">Spara</button></div></section>`;
}
// ---------- global topplista ----------
export const TOP = { board: null, sort: 'sec' };
export const pid = () => S.pid || (S.pid = 'p' + Math.random().toString(36).slice(2, 12), save(), S.pid);
export function myEntry() { const st = stats(); return { id: pid(), name: (S.name && S.name !== 'Du' ? S.name : 'Förare').slice(0, 18), sec: Math.round(st.sec), races: st.races, wins: st.wins, best: S.records || {}, t: Date.now() }; }
export function pushBoard() { try { if (!TOP.board) TOP.board = new Board(() => { if (U.view === 'top') render(); }); TOP.board.publish(myEntry()); } catch (e) { } }
// Rimlighetskontroll av rekord från nätet: ett varv får inte gå fortare än ett snitt på 300 km/h runt banan
// (ingen bil i spelet kommer i närheten). Påhittade supertider sorteras bort ur topplistan och banrekorden.
const MINLAP = {};
export function minLap(id) { if (MINLAP[id] == null) { try { const k = getTrack(id); MINLAP[id] = k.n * k.ds / 83.3; } catch (e) { MINLAP[id] = 5; } } return MINLAP[id]; }
export const plausibleLap = (id, t) => Number.isFinite(+t) && +t >= Math.max(5, minLap(id)) && +t < 3600;
// Topp 3 banrekord för en bana (formationen före start): den globala topplistan + ditt eget bästa varv
export function trackTop3(id) {
  try { if (!TOP.board) TOP.board = new Board(() => { if (U.view === 'top') render(); }); } catch (e) { }
  const me = pid(), rows = [...(TOP.board ? TOP.board.list.values() : [])].filter(e => e.best && plausibleLap(id, e.best[id])).map(e => ({ name: e.name, t: +e.best[id], me: e.id === me }));
  const mine = S.records?.[id]; if (mine && !rows.some(r => r.me)) rows.push({ name: S.name && S.name !== 'Du' ? S.name : 'Du', t: mine, me: true });
  for (const r of rows) if (r.me && mine && mine < r.t) r.t = mine;
  return rows.sort((a, b) => a.t - b.t).slice(0, 3);
}
export function topView() {
  if (!TOP.board) pushBoard();
  const B = TOP.board, me = pid(), list = [...(B ? B.list.values() : [])];
  const tk = TOP.sort.startsWith('trk:') ? TOP.sort.slice(4) : null;
  const rows = tk ? list.filter(e => e.best && plausibleLap(tk, e.best[tk])).sort((a, b) => a.best[tk] - b.best[tk]) : list.sort((a, b) => b[TOP.sort] - a[TOP.sort]);
  const hrs = v => v >= 3600 ? fmt(v / 3600, 1) + ' h' : fmt(v / 60) + ' min';
  return `<section class="panel"><span class="kick">ALLA SPELARE</span><h1>Global topplista</h1>
    <p class="dim">${B && B.connected ? `Ansluten · ${list.length} spelare` : 'Ansluter till topplistan…'} Din statistik skickas automatiskt efter varje lopp.</p>
    <div class="chips">${[['sec', 'Speltid'], ['races', 'Antal lopp'], ['wins', 'Segrar']].map(([k, n]) => `<button class="chip s ${TOP.sort === k ? 'on' : ''}" data-act="top-sort" data-arg="${k}">${n}</button>`).join('')}
      ${TRACKS.map(t => `<button class="chip s ${TOP.sort === 'trk:' + t.id ? 'on' : ''}" data-act="top-sort" data-arg="trk:${t.id}">⏱ ${t.name.split(' – ')[0].split(' (')[0]}${t.surface === 'is' ? ' ❄' : ''}</button>`).join('')}</div>
    <table class="stats"><tr><th>#</th><th>Förare</th><th>${tk ? 'Bästa varv' : 'Speltid'}</th><th>Lopp</th><th>Segrar</th></tr>
    ${rows.slice(0, 100).map((e, i) => `<tr class="${e.id === me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(e.name)}</td><td>${tk ? fmtTime(e.best[tk]) : hrs(e.sec)}</td><td>${e.races}</td><td>${e.wins}</td></tr>`).join('') || '<tr><td colspan="5">Inga spelare ännu.</td></tr>'}</table></section>`;
}
export const ACT_TOP = {
  'name-save'() { const v = clean((document.getElementById('setName') || document.getElementById('newName'))?.value.trim() || '', 18); if (v) { S.name = v; save(); pushBoard(); toast('Namnet är sparat.'); } }, // namnet byts under Inställningar
  'top-sort'(a) { TOP.sort = a; },
};
