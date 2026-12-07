// Race just nu: alla som kör Rokkikraft just nu sänder sina lopp live (js/net.js LiveCast). Här listas loppen och
// "👁 Titta" öppnar loppet i realtid i åskådarläget – bilarna följer sändarens lägen, kameran kan bytas och G flyger fritt.
import { TRACKS, CLASSES } from '../data.js';
import { S, save } from '../state.js';
import { U, esc, tabBar, toast, WEATHER, TOD } from './core.js';
import { fmtTime } from '../race.js';
import { startRace } from './tavling.js';
import { render } from '../ui.js';
import { LiveDir, LiveFeed } from '../net.js';
import { pid } from './top.js';

const NU = { dir: null, join: null, rt: 0 };
const tname = id => (TRACKS.find(t => t.id === id)?.name || id || '').split(' – ')[0];
const redraw = () => { if (NU.rt) return; NU.rt = setTimeout(() => { NU.rt = 0; if (U.view === 'nu') render(); }, 900); }; // högst ungefär en gång per sekund
function dir() { if (!NU.dir && typeof WebSocket !== 'undefined') try { NU.dir = new LiveDir(() => { if (U.view === 'nu') redraw(); }); } catch (e) { NU.dir = null; } return NU.dir; }

export function nuView() {
  const D = dir(), me = S.pid, L = D ? D.sorted().filter(e => e.id !== me) : [], J = NU.join, last = U.nuRes;
  let h = tabBar('play', 'nu') + `<section class="panel"><span class="kick">📡 RACE JUST NU</span><h1>Race just nu</h1>
    <p>Alla som kör Rokkikraft just nu syns här: tävlingsdagar, säsong, snabbstart och online. Tryck på Titta så ser du loppet i realtid, eller Flyg fritt för att sväva runt banan i luften. ◀ ▶ byter bil, C byter kamera, G växlar mellan att följa en bil och flyga fritt, och Esc lämnar när som helst.</p>
    <p class="dim">${S.settings.liveCast === false ? 'Dina egna lopp sänds inte – det ändras under Inställningar → Race just nu.' : 'Dina egna lopp syns också här för andra medan du kör. Det kan stängas av under Inställningar → Race just nu.'}</p></section>`;
  if (J) h += `<section class="panel nu-join"><div class="row"><span class="nu-dot"></span><b>Ansluter till ${esc(J.name)}…</b><button class="btn small ghost" data-act="nu-cancel">Avbryt</button></div></section>`;
  h += `<section class="panel"><div class="row" style="justify-content:space-between"><h2>Pågår nu <span class="dim">(${L.length})</span></h2><span class="dim">${!D ? 'Ingen anslutning' : D.connected ? `<span class="nu-dot"></span> Ansluten` : 'Ansluter…'}</span></div>`;
  if (!L.length) h += `<p class="dim">${D && D.connected && D.t0 && Date.now() - D.t0 > 2500 ? 'Ingen kör just nu. Så fort någon startar ett lopp dyker det upp här – listan uppdateras av sig själv.' : 'Letar efter lopp…'}</p>`;
  else h += `<div class="nu-list">${L.map(e => `<div class="nu-card ${e.go ? 'run' : ''}"><div class="nu-l"><b>${esc(e.name)}</b>${e.team ? `<small class="nu-team">${esc(e.team)}</small>` : ''}
      <span>${esc(e.title || tname(e.track))}</span>
      <small>${esc(tname(e.track))}${CLASSES[e.cls] ? ' · ' + CLASSES[e.cls] : ''} · ${e.n} ${e.n === 1 ? 'bil' : 'bilar'} · ${e.go ? (e.mode === 'time' ? 'Tidskörning pågår' : `<span class="nu-live">● LIVE</span> varv ${Math.max(1, e.lap)}/${e.laps}`) : 'Väntar på start'}${e.w ? ` · 👁 ${e.w}` : ''}</small></div>
      <div class="nu-btns"><button class="btn small" data-act="nu-watch" data-arg="${e.id}" ${J ? 'disabled' : ''}>👁 Titta</button><button class="btn small ghost" data-act="nu-fly" data-arg="${e.id}" ${J ? 'disabled' : ''}>🚁 Flyg fritt</button></div></div>`).join('')}</div>`;
  h += `</section>`;
  if (last) h += `<section class="panel"><h2>Senast sett – ${esc(last.title)}</h2><table class="res"><tr><th>#</th><th>Förare</th><th>Tid</th><th>Bästa varv</th></tr>
    ${last.order.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}${r.flag ? ` <small class="dim">${esc(r.flag)}</small>` : ''}</td><td>${r.time != null ? fmtTime(r.time) : r.flag === 'K' ? 'Bröt' : '–'}</td><td>${r.best ? fmtTime(r.best) : '–'}</td></tr>`).join('')}</table></section>`;
  return h;
}

function stopJoin(msg) { const J = NU.join; if (!J) return; clearTimeout(J.to); NU.join = null; J.feed.close(); if (msg) toast(msg); if (U.view === 'nu') render(); }
function watch(feed, m, e) {
  const J = NU.join; if (!J || J.feed !== feed) return feed.close();
  if (!TRACKS.some(t => t.id === m.track)) return stopJoin('Loppet körs på en bana som inte finns i din version av spelet – ladda om sidan.');
  clearTimeout(J.to); NU.join = null;
  const defs = m.cars.map((c, i) => ({ nid: String(c.nid || 'c' + i).slice(0, 24), name: String(c.name || 'Förare').slice(0, 40), paint: c.paint, bw: typeof c.bw === 'string' ? c.bw : 'wb', num: c.num, spec: c.spec, remote: true }));
  const title = `📡 ${e.name} – ${m.title || tname(m.track)}`;
  startRace({ trackId: m.track, laps: Math.max(1, Math.min(20, Math.round(+m.laps) || 3)), opps: defs.slice(1), player: defs[0], spectate: true, liveFeed: true, live: NU.fly, net: feed, heatId: 'live', netLead: null,
    grid: 0, gridRows: m.gridRows === 1 ? 1 : 2, useJoker: !!m.useJoker, sideContact: !!m.sideContact, title, mode: m.mode === 'time' ? 'time' : 'heat',
    weather: WEATHER.some(w => w[0] === m.weather) ? m.weather : 'sol', tod: TOD.some(t => t[0] === m.tod) ? m.tod : 'dag',
    onDone: r => { feed.close(); if (r?.order?.length) U.nuRes = { title: `${e.name} – ${m.title || tname(m.track)}`, order: r.order }; U.view = 'nu'; render(); } });
}

export const ACT_NU = {
  'nu-watch'(id, fly) {
    if (NU.join) return; NU.fly = fly === true; /* andra argumentet är annars knappen som klickades */ const e = NU.dir?.list.get(id); if (!e) return toast('Loppet är redan slut.');
    const feed = new LiveFeed(id, { onMeta: m => watch(feed, m, e), onEnd: () => stopJoin('Loppet tog slut innan det hann öppnas.') });
    NU.join = { id, name: e.name, feed, to: setTimeout(() => stopJoin('Hittade inte loppet – det kan just ha tagit slut.'), 12000) };
  },
  'nu-fly'(id) { ACT_NU['nu-watch'](id, true); },
  'nu-cancel'() { stopJoin(); },
  livecast(a) { S.settings.liveCast = a === '1'; save(); },
};
export const nuCard = () => { const D = NU.dir, n = D ? D.sorted().filter(e => e.id !== S.pid).length : 0; return n; };
