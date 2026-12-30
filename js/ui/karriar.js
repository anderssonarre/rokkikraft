// Karriär, banval och banprofil.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { CLASSES, TRACKS, SURF, CAREER, baseTrack } from '../data.js';
import { carById, fmt } from '../engine.js';
import { S } from '../state.js';
import { getTrack } from '../track.js';
import { fmtTime } from '../race.js';
import { TOD, U, WEATHER, currentInsp, clsChips, drvNote, ddPanel, esc, eur, levelOpen, levelPts } from './core.js';
import { sponsorPanel } from './garage.js';
import { carModeRow, champCfg } from './tavling.js';
import { GIFTS, giftLine, giftState, goalOf, isMaster, nextRace } from './karriarmal.js';
import { readyState } from './enkelt.js';
import { trackMapCanvas, trackMapLegend } from './trackmap.js';

// ---------- karriär & banprofil ----------
export function karriar() {
  const insp = currentInsp(), ok = !insp.drvBlock && (insp.ok || (U.view === 'play' ? !!U.quick.cm : !!champCfg().cm)), car = carById(S.active), rules = insp.rules; // spec-läge: egen bil behöver inte vara besiktad
  const aid = (k, name, on, off) => `<button class="aid ${S.aids[k] ? 'on' : ''}" data-act="aid" data-arg="${k}"><b>${name}</b><i>${S.aids[k] ? 'PÅ' : 'AV'}</i><small>${S.aids[k] ? on : off}</small></button>`;
  const q = U.quick, trkObj = getTrack(q.track), trkDef = TRACKS.find(t => t.id === q.track) || TRACKS[0], rec = S.records[q.track];
  const play = U.view === 'play'; let h = play ? '' : karriarHero(insp, ok);
  if (S.lippumies > 0) {
    h += `<div class="warnbox">🚩 <b>LIPPUMIESPESTI (TÄVLINGSFÖRBUD 1 HELG)</b>: Du har fått 3 varningar / hylky (eller kört på ett flaggat hinder B7). Enligt Sääntökirja s. 13–15 måste du stå flaggvakt under en tävlingsdag innan du får tävla i någon klass igen.
      <div class="row" style="margin-top:8px"><button class="btn small" data-act="do-lippumies">🚩 Gör lippumiespesti (kvittera avstängningen)</button></div></div>`;
  }
  if (!ok && play) { const R = readyState(); h += `<div class="warnbox">⚠ <span>Bilen är inte redo att tävla. Gör den klar, eller välj en lånebil under Fler val.</span><div class="row">${R.missing.length ? `<button class="btn small" data-act="bygg-allt" ${R.can ? '' : 'disabled'}>Fixa allt · ${eur(R.cost)}</button>` : ''}<button class="btn small ghost" data-act="go" data-arg="garage">Visa i garaget</button><button class="btn small ghost" data-act="q-cm" data-arg="1">Kör lånebil</button></div></div>`; }
  const kls = ddPanel('k-cls', 'Klass och regler', () => `<div class="chips">${clsChips(`Bilens klass (${CLASSES[insp.spec.cls] || CLASSES[car.cls]})`)}</div>${drvNote()}
    <p class="dim" style="margin-top:8px"><b>${rules.name} (${rules.age})</b>: ${rules.desc}</p>
    <div class="pills">
      <div><span>Anmälningsavgift</span><b>${eur(rules.fee)}</b><small>${S.vouchers > 0 ? 'Hyvityskuitti finns (0 𝗋)' : 'Betalas före kuljettajakokous'}</small></div>
      <div><span>Start & Varv</span><b>${rules.gridRows} led · min ${rules.minLaps} varv</b><small>${rules.gridRows === 2 ? '7 m mellan leden' : 'Alla på en linje'}</small></div>
      <div><span>Lisälenkki</span><b>${rules.joker ? 'KÖRS (1 gång)' : 'KÖRS EJ'}</b><small>${rules.joker ? 'Glömd/vält kon = Li (sist)' : 'Endast huvudspåret'}</small></div>
      <div><span>Myyntivelvoite</span><b>${rules.salePrice ? eur(rules.salePrice) : 'Ingen'}</b><small>${rules.saleFrom === 'semi' ? 'Semifinal- & finalbilar' : rules.saleFrom ? `${rules.saleFrom}-final & uppåt` : 'Behålls alltid'}</small></div>
    </div>`, { ico: '🏷️', sub: rules.name });

  const hjalp = ddPanel('k-aid', 'Förarhjälp', () => `<div class="aids">
    ${aid('abs', 'ABS', 'Hjulen låser sig inte vid hård broms.', 'Full broms låser hjulen – bilen går rakt fram.')}
    ${aid('tc', 'Antispinn', 'Drivhjulen spinner inte loss.', 'Fullgas ger hjulspinn; bakhjulsdrivare sladdar på gasen.')}
    ${aid('auto', 'Automatväxling', 'Bilen växlar själv vid effekttoppen.', 'Växla själv med E / Q.')}</div>`, { ico: '🅰️', sub: `${['abs', 'tc', 'auto'].filter(k => S.aids[k]).length} av 3 på` });

  if (!play) { h += careerLevels(insp, rules); const cc = champCfg(), F = (a, v, cur) => `<button class="chip s ${cur === v ? 'on' : ''}" data-act="${a}" data-arg="${v}">${v}</button>`;
    h += ddPanel('k-cfg', 'Svårighet och format', () => `<div class="row"><span class="lbl">Förare per start</span>${[4, 5, 6, 7, 8].map(n => F('cc-per', n, cc.perStart)).join('')}</div>
      <div class="row"><span class="lbl">Alkuerä-heat</span>${[2, 3, 4, 5, 6, 7, 8].map(n => F('cc-heats', n, cc.heats)).join('')}<span class="dim">= ${cc.perStart * cc.heats} startplatser</span></div>
      <div class="row"><span class="lbl">AI-svårighet ${cc.diff} %</span><input type="range" min="1" max="100" step="1" value="${cc.diff}" data-in="cc-diff"></div>
      ${carModeRow('cc-cm', cc.cm)}`, { ico: '🎚️', sub: `Motstånd ${cc.diff} % · ${cc.perStart} bilar per heat` }); }
  if (!play) return h + kls + hjalp + ddPanel('k-sp', 'Sponsor', () => sponsorPanel(), { ico: '💼', sub: S.sponsor ? esc(S.sponsor.name) : 'Välj en sponsor och tjäna extra' });
  h += `<section class="panel"><h1>Snabbstart</h1><p class="dim">Välj bana och tryck på start. Inget står på spel – perfekt för att träna.</p>
    <div class="qs"><div class="qs-m">${trackMapCanvas(q.track)}</div><div class="qs-t"><h3>${trkDef.name}</h3><p class="dim">${SURF[trkDef.surface].name.split(' ')[0]} · ${Math.round(trkObj.len)} m · ${rec ? `ditt rekord ${fmtTime(rec)}` : 'inget rekord ännu'}</p>
      <div class="row"><button class="btn" data-act="quick-race" ${ok ? '' : 'disabled'}>🏁 Starta heat</button><button class="btn ghost" data-act="quick-time" ${ok ? '' : 'disabled'}>⏱ Kör på tid</button></div></div></div></section>`;
  h += `<section class="panel"><h2>Byt bana</h2>
    <div class="chips">${TRACKS.filter(t => t.surface !== 'is').map(t => {
      const gt = getTrack(t.id);
      return `<button class="chip ${baseTrack(q.track) === t.id ? 'on' : ''}" data-act="q-track" data-arg="${t.id}">${t.name}<small>${SURF[t.surface].name.split(' ')[0]} · ${fmt(Math.round(gt.len))} m${gt.asphaltLoopM > 0 && t.surface === 'grus' ? ' + asfalt' : ''}</small></button>`;
    }).join('')}</div>
    <div class="row" style="margin-top:8px"><span class="lbl">Årstid</span><button class="chip s ${trkDef.surface !== 'is' ? 'on' : ''}" data-act="q-ice" data-arg="0">☀️ Sommar</button><button class="chip s ${trkDef.surface === 'is' ? 'on' : ''}" data-act="q-ice" data-arg="1">❄️ Vinter – snö och is</button></div></section>`;
  h += ddPanel('q-val', 'Fler val', () => `
        <div class="row"><span class="lbl">Varv</span>${[2, 3, 4, 6].map(n => `<button class="chip s ${q.laps === n ? 'on' : ''}" data-act="q-laps" data-arg="${n}">${n}</button>`).join('')}</div>
        <div class="row"><span class="lbl">Motståndare</span>${[3, 5].map(n => `<button class="chip s ${q.opp === n ? 'on' : ''}" data-act="q-opp" data-arg="${n}">${n}</button>`).join('')}
          <span class="lbl">Lisälenkki</span><button class="chip s ${q.joker ? 'on' : ''}" data-act="q-joker">${q.joker ? 'PÅ' : 'AV'}</button></div>
        <div class="row"><span class="lbl">Väder</span>${WEATHER.map(([k, n]) => `<button class="chip s ${(q.weather || 'sol') === k ? 'on' : ''}" data-act="q-weather" data-arg="${k}">${n}</button>`).join('')}</div>
        <div class="row"><span class="lbl">Tid på dygnet</span>${TOD.map(([k, n]) => `<button class="chip s ${(q.tod || 'dag') === k ? 'on' : ''}" data-act="q-tod" data-arg="${k}">${n}</button>`).join('')}</div>
        <div class="row"><span class="lbl">AI-svårighet ${q.ai} %</span><input type="range" min="1" max="100" step="1" value="${q.ai}" data-in="q-ai"></div>
        ${carModeRow('q-cm', q.cm)}`, { ico: '🎚️', sub: `${q.laps} varv · ${q.opp} motståndare · AI ${q.ai} %` });
  h += ddPanel('q-ban', 'Om banan', () => `${trkDef.addr ? `<p class="dim">📍 <b>${trkDef.addr}</b></p>` : ''}<table class="stats">
          <tr><td>Banlängd (huvudspår / med lisälenkki)</td><td>${Math.round(trkObj.len)} m / ${trkObj.lenJoker} m</td></tr>
          <tr><td>Banbredd (smalast – bredast)</td><td>${trkObj.minWidth === trkObj.maxWidth ? `${fmt(trkObj.minWidth, trkObj.minWidth % 1 ? 1 : 0)} m` : `${fmt(trkObj.minWidth, trkObj.minWidth % 1 ? 1 : 0)} m – ${fmt(trkObj.maxWidth, trkObj.maxWidth % 1 ? 1 : 0)} m`}</td></tr>
          <tr><td>Underlag & Kestopäällyste (asfalt)</td><td>${SURF[trkDef.surface].name}${trkObj.asphaltLoopM > 0 && trkDef.surface === 'grus' ? ` · ${trkObj.asphalt2Lap} m asfalt på 2 varv` : ''}</td></tr>
          <tr><td>Banrekord</td><td>${rec ? fmtTime(rec) : 'Inget rekord ännu'}</td></tr></table>
        ${trkDef.info ? `<ul class="binfo">${trkDef.info.map(line => `<li>${line}</li>`).join('')}</ul>` : ''}${trackMapLegend()}`, { ico: '🗺️', sub: trkDef.name });
  return h + kls + hjalp;
}
// karriärens topp: stegen till mästartiteln, nästa tävling och belöningen för serien
function karriarHero(insp, ok) {
  const n = nextRace(), R = readyState(), li = n.li, pts = levelPts(li), goal = goalOf(li), t = TRACKS.find(x => x.id === n.e.track), fee = S.vouchers > 0 ? 0 : insp.rules.fee, L = n.L;
  const steps = CAREER.map((c, i) => { const st = giftState(i), open = levelOpen(i); return `<div class="kst ${i === li ? 'nu' : ''} ${st === 'got' || st === 'ready' ? 'klar' : open ? '' : 'las'}"><i>${st === 'got' ? '✓' : st === 'ready' ? '🎁' : open ? i + 1 : '🔒'}</i><span><b>${c.name}</b><small>${open ? `${Math.min(levelPts(i), goalOf(i))} / ${goalOf(i)} p` : 'Låst'}</small><small class="kg">${giftLine(i)}</small></span>${st === 'ready' ? `<button class="btn small" data-act="karr-gava" data-arg="${i}">Hämta</button>` : ''}</div>`; }).join('');
  return `<section class="khero"><span class="kick">🏆 KARRIÄR</span><h1>${isMaster() ? 'Du är Rokkimästare' : 'Bli Rokkimästare'}</h1><p>Kör tävlingar, samla poäng och klättra genom fyra serier. För varje serie du klarar får du bildelar och pengar.</p>
    <div class="knext"><div><small>${n.again ? 'Kör igen för fler poäng' : 'Nästa tävling'}</small><b>${n.e.name}</b><span>${SURF[t.surface].name.split(' ')[0]} · ${L.name} · seger ${eur(L.prize)}</span></div>
      ${!ok && R.missing.length ? `<button class="btn" data-act="bygg-allt" ${R.can ? '' : 'disabled'}>Gör bilen klar · ${eur(R.cost)}</button>` : !ok ? `<button class="btn" data-act="go" data-arg="garage">Visa i garaget</button>` : `<button class="btn" data-act="ev-start" data-arg="${li}:${n.e.id}" ${!S.lippumies && S.money >= fee ? '' : 'disabled'}>Kör nu · ${fee ? eur(fee) : 'gratis'}</button>`}</div>
    <div class="kprog"><span class="md-bar"><i data-w="${Math.min(100, pts / goal * 100).toFixed(1)}"></i></span><small>${pts >= goal ? 'Serien är klar' : `${goal - pts} poäng kvar till ${GIFTS[li].name}`}</small></div>
    <div class="kstege">${steps}</div></section>`;
}
export function careerLevels(insp, rules) {
  const ok = !insp.drvBlock && (insp.ok || !!champCfg().cm); let h = '';
  CAREER.forEach((L, li) => {
    const open = levelOpen(li), pts = levelPts(li), laps = Math.max(rules.minLaps, L.id === 'mestari' ? 3 : rules.minLaps);
    const done = L.events.filter(e => S.career.res[e.id]).length;
    h += ddPanel('lv:' + L.id, L.name, () => `${open ? '' : `<p class="dim">Låses upp med ${L.need} poäng i ${CAREER[li - 1].name} (du har ${levelPts(li - 1)}).</p>`}
      <div class="evs">${L.events.map(e => {
        const t = TRACKS.find(x => x.id === e.track), r = S.career.res[e.id];
        return `<div class="ev"><div><b>${e.name}</b><small>${t.name} · ${SURF[t.surface].name.split(' ')[0]} · ${rules.name} (${laps} varv${rules.joker ? ' + lisälenkki' : ''}) · Avgift ${S.vouchers > 0 ? '0 𝗋 (kuitti)' : eur(rules.fee)} · A-seger ${eur(L.prize)}</small></div>
          <span class="ev-res ${r ? 'done' : ''}">${r ? (r.final === 'out' ? 'Utslagen' : r.final === 'DQ' ? 'Hylky (0 p)' : `${r.final}-final ${r.pos}:a`) + ` · ${r.pts} p` : 'Ej körd'}</span>
          ${open ? `<button class="btn small" data-act="ev-start" data-arg="${li}:${e.id}" ${ok && !S.lippumies && (S.money >= rules.fee || S.vouchers > 0) ? '' : 'disabled'}>Anmäl (${S.vouchers > 0 ? 'Kuitti' : eur(rules.fee)})</button>` : '<span class="lock">LÅST</span>'}</div>`;
      }).join('')}</div>`, { cls: `level ${open ? '' : 'locked'}`, ico: `<i class="lv-n">${open ? li + 1 : '🔒'}</i>`, sub: `${L.sub} · ${pts} p · ${done}/${L.events.length} körda` });
  });
  return h;
}
