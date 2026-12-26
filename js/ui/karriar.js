// Karriär, banval och banprofil.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { CLASSES, TRACKS, SURF, CAREER, baseTrack } from '../data.js';
import { carById, fmt } from '../engine.js';
import { S } from '../state.js';
import { getTrack } from '../track.js';
import { fmtTime } from '../race.js';
import { TOD, U, WEATHER, currentInsp, clsChips, drvNote, ddPanel, eur, levelOpen, levelPts, tabBar, topLevel } from './core.js';
import { sponsorPanel } from './garage.js';
import { carModeRow, champCfg } from './tavling.js';
import { trackMapCanvas, trackMapLegend } from './trackmap.js';

// ---------- karriär & banprofil ----------
export function karriar() {
  const insp = currentInsp(), ok = !insp.drvBlock && (insp.ok || (U.view === 'play' ? !!U.quick.cm : !!champCfg().cm)), car = carById(S.active), rules = insp.rules; // spec-läge: egen bil behöver inte vara besiktad
  const aid = (k, name, on, off) => `<button class="aid ${S.aids[k] ? 'on' : ''}" data-act="aid" data-arg="${k}"><b>${name}</b><i>${S.aids[k] ? 'PÅ' : 'AV'}</i><small>${S.aids[k] ? on : off}</small></button>`;
  const q = U.quick, trkObj = getTrack(q.track), trkDef = TRACKS.find(t => t.id === q.track) || TRACKS[0], rec = S.records[q.track];
  let h = tabBar('play', U.view === 'play' ? 'play' : 'karriar'); // Spela: flikarna Snabbstart och Karriär
  if (S.lippumies > 0) {
    h += `<div class="warnbox">🚩 <b>LIPPUMIESPESTI (TÄVLINGSFÖRBUD 1 HELG)</b>: Du har fått 3 varningar / hylky (eller kört på ett flaggat hinder B7). Enligt Sääntökirja s. 13–15 måste du stå flaggvakt under en tävlingsdag innan du får tävla i någon klass igen.
      <div class="row" style="margin-top:8px"><button class="btn small" data-act="do-lippumies">🚩 Gör lippumiespesti (kvittera avstängningen)</button></div></div>`;
  }
  if (!ok) {
    h += `<div class="warnbox">⚠ <b>${car.name}</b> går inte igenom besiktningen för <b>${rules.name}</b>:<br>${insp.issues.map(x => `• ${x}`).join('<br>')}
      <div class="row" style="margin-top:8px"><button class="btn small" data-act="go" data-arg="garage">Gå till Garaget & åtgärda</button></div></div>`;
  }
  h += `<section class="panel"><h2>Aktiv klass & Regelsammanfattning</h2>
    <div class="chips">${clsChips(`Bilens klass (${CLASSES[insp.spec.cls] || CLASSES[car.cls]})`)}</div>${drvNote()}
    <p class="dim" style="margin-top:8px"><b>${rules.name} (${rules.age})</b>: ${rules.desc}</p>
    <div class="pills">
      <div><span>Anmälningsavgift</span><b>${eur(rules.fee)}</b><small>${S.vouchers > 0 ? 'Hyvityskuitti finns (0 €)' : 'Betalas före kuljettajakokous'}</small></div>
      <div><span>Start & Varv</span><b>${rules.gridRows} led · min ${rules.minLaps} varv</b><small>${rules.gridRows === 2 ? '7 m mellan leden' : 'Alla på en linje'}</small></div>
      <div><span>Lisälenkki</span><b>${rules.joker ? 'KÖRS (1 gång)' : 'KÖRS EJ'}</b><small>${rules.joker ? 'Glömd/vält kon = Li (sist)' : 'Endast huvudspåret'}</small></div>
      <div><span>Myyntivelvoite</span><b>${rules.salePrice ? eur(rules.salePrice) : 'Ingen'}</b><small>${rules.saleFrom === 'semi' ? 'Semifinal- & finalbilar' : rules.saleFrom ? `${rules.saleFrom}-final & uppåt` : 'Behålls alltid'}</small></div>
    </div></section>`;

  if (U.view !== 'play') { const cc = champCfg(), F = (a, v, cur) => `<button class="chip s ${cur === v ? 'on' : ''}" data-act="${a}" data-arg="${v}">${v}</button>`;
    h += `<section class="panel"><h2>Mästerskapsinställningar</h2><div class="row"><span class="lbl">Förare per start</span>${[4, 5, 6, 7, 8].map(n => F('cc-per', n, cc.perStart)).join('')}</div>
      <div class="row"><span class="lbl">Alkuerä-heat</span>${[2, 3, 4, 5, 6, 7, 8].map(n => F('cc-heats', n, cc.heats)).join('')}<span class="dim">= ${cc.perStart * cc.heats} startplatser</span></div>
      <div class="row"><span class="lbl">AI-svårighet ${cc.diff} %</span><input type="range" min="1" max="100" step="1" value="${cc.diff}" data-in="cc-diff"></div>
      ${carModeRow('cc-cm', cc.cm)}</section>`; }
  h += `<section class="panel"><h2>Förarhjälpmedel</h2><div class="aids">
    ${aid('abs', 'ABS', 'Hjulen låser sig inte vid hård broms.', 'Full broms låser hjulen – bilen går rakt fram.')}
    ${aid('tc', 'Antispinn', 'Drivhjulen spinner inte loss.', 'Fullgas ger hjulspinn; bakhjulsdrivare sladdar på gasen.')}
    ${aid('auto', 'Automatväxling', 'Bilen växlar själv vid effekttoppen.', 'Växla själv med E / Q.')}</div></section>`;

  if (U.view !== 'play') return h + sponsorPanel() + careerLevels(insp, rules);
  h += `<section class="panel"><h2>Spela – välj bana</h2>
    <div class="chips">${TRACKS.filter(t => t.surface !== 'is').map(t => {
      const gt = getTrack(t.id);
      return `<button class="chip ${baseTrack(q.track) === t.id ? 'on' : ''}" data-act="q-track" data-arg="${t.id}">${t.name}<small>${SURF[t.surface].name.split(' ')[0]} · ${fmt(Math.round(gt.len))} m${gt.asphaltLoopM > 0 && t.surface === 'grus' ? ' + asfalt' : ''}</small></button>`;
    }).join('')}</div>
    <div class="row" style="margin-top:8px"><span class="lbl">Säsong</span><button class="chip s ${trkDef.surface !== 'is' ? 'on' : ''}" data-act="q-ice" data-arg="0">☀️ Sommar</button><button class="chip s ${trkDef.surface === 'is' ? 'on' : ''}" data-act="q-ice" data-arg="1">❄️ Vinter – snö och is</button></div>
    <div class="g-top" style="margin-top:12px">
      <div class="g-info">
        <h3>${trkDef.name}</h3>
        ${trkDef.addr ? `<p class="dim">📍 <b>${trkDef.addr}</b></p>` : ''}
        <table class="stats">
          <tr><td>Banlängd (huvudspår / med lisälenkki)</td><td>${Math.round(trkObj.len)} m / ${trkObj.lenJoker} m</td></tr>
          <tr><td>Banbredd (smalast – bredast)</td><td>${trkObj.minWidth === trkObj.maxWidth ? `${fmt(trkObj.minWidth, trkObj.minWidth % 1 ? 1 : 0)} m` : `${fmt(trkObj.minWidth, trkObj.minWidth % 1 ? 1 : 0)} m – ${fmt(trkObj.maxWidth, trkObj.maxWidth % 1 ? 1 : 0)} m`}</td></tr>
          <tr><td>Underlag & Kestopäällyste (asfalt)</td><td>${SURF[trkDef.surface].name}${trkObj.asphaltLoopM > 0 && trkDef.surface === 'grus' ? ` · ${trkObj.asphalt2Lap} m asfalt på 2 varv` : ''}</td></tr>
          <tr><td>Banrekord</td><td>${rec ? fmtTime(rec) : 'Inget rekord ännu'}</td></tr>
        </table>
        ${trkDef.info ? `<ul style="margin:8px 0 12px 18px;font-size:.9rem;color:#cfd6de">${trkDef.info.map(line => `<li>${line}</li>`).join('')}</ul>` : ''}
        <div class="row"><span class="lbl">Varv</span>${[2, 3, 4, 6].map(n => `<button class="chip s ${q.laps === n ? 'on' : ''}" data-act="q-laps" data-arg="${n}">${n}</button>`).join('')}
          <span class="lbl">Motståndare</span>${[3, 5].map(n => `<button class="chip s ${q.opp === n ? 'on' : ''}" data-act="q-opp" data-arg="${n}">${n}</button>`).join('')}
          <span class="lbl">Lisälenkki</span><button class="chip s ${q.joker ? 'on' : ''}" data-act="q-joker">${q.joker ? 'PÅ' : 'AV'}</button></div>
        <div class="row"><span class="lbl">Väder</span>${WEATHER.map(([k, n]) => `<button class="chip s ${(q.weather || 'sol') === k ? 'on' : ''}" data-act="q-weather" data-arg="${k}">${n}</button>`).join('')}</div>
        <div class="row"><span class="lbl">Tid på dygnet</span>${TOD.map(([k, n]) => `<button class="chip s ${(q.tod || 'dag') === k ? 'on' : ''}" data-act="q-tod" data-arg="${k}">${n}</button>`).join('')}</div>
        <div class="row"><span class="lbl">AI-svårighet ${q.ai} %</span><input type="range" min="1" max="100" step="1" value="${q.ai}" data-in="q-ai"></div>
        ${carModeRow('q-cm', q.cm)}
        <div class="row"><button class="btn" data-act="quick-race" ${ok ? '' : 'disabled'}>🏁 Starta träningsheat</button><button class="btn ghost" data-act="quick-time" ${ok ? '' : 'disabled'}>⏱ Tidskörning</button></div>
      </div>
      <div class="g-curve" style="display:flex;flex-direction:column;align-items:center">
        ${trackMapCanvas(q.track)}
        ${trackMapLegend()}
      </div>
    </div></section>`;

  return h;
}
export function careerLevels(insp, rules) {
  const ok = !insp.drvBlock && (insp.ok || !!champCfg().cm); let h = '';
  CAREER.forEach((L, li) => {
    const open = levelOpen(li), pts = levelPts(li), laps = Math.max(rules.minLaps, L.id === 'mestari' ? 3 : rules.minLaps);
    const done = L.events.filter(e => S.career.res[e.id]).length;
    h += ddPanel('lv:' + L.id, L.name, () => `${open ? '' : `<p class="dim">Låses upp med ${L.need} poäng i ${CAREER[li - 1].name} (du har ${levelPts(li - 1)}).</p>`}
      <div class="evs">${L.events.map(e => {
        const t = TRACKS.find(x => x.id === e.track), r = S.career.res[e.id];
        return `<div class="ev"><div><b>${e.name}</b><small>${t.name} · ${SURF[t.surface].name.split(' ')[0]} · ${rules.name} (${laps} varv${rules.joker ? ' + lisälenkki' : ''}) · Avgift ${S.vouchers > 0 ? '0 € (kuitti)' : eur(rules.fee)} · A-seger ${eur(L.prize)}</small></div>
          <span class="ev-res ${r ? 'done' : ''}">${r ? (r.final === 'out' ? 'Utslagen' : r.final === 'DQ' ? 'Hylky (0 p)' : `${r.final}-final ${r.pos}:a`) + ` · ${r.pts} p` : 'Ej körd'}</span>
          ${open ? `<button class="btn small" data-act="ev-start" data-arg="${li}:${e.id}" ${ok && !S.lippumies && (S.money >= rules.fee || S.vouchers > 0) ? '' : 'disabled'}>Anmäl (${S.vouchers > 0 ? 'Kuitti' : eur(rules.fee)})</button>` : '<span class="lock">LÅST</span>'}</div>`;
      }).join('')}</div>`, { open: li === topLevel(), cls: `level ${open ? '' : 'locked'}`, ico: `<i class="lv-n">${open ? li + 1 : '🔒'}</i>`, sub: `${L.sub} · ${pts} p · ${done}/${L.events.length} körda` });
  });
  return h;
}
