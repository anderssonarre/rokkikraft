// Säsong: en vecka i verkligheten är ett år i spelet. Varje dag är en tävlingshelg: lördagstävlingen körs 12:00–17:59 och
// söndagstävlingen 18:00–23:59. Klasserna lottas per dag (Super kör båda), måndag–fredag sommarbanor och lördag–söndag is.
// Varje tävling körs som en tävlingsdag i karriären (kval, heat och finaler) och ger säsongspoäng i bilens klass. Allas poäng delas på en topplista per vecka och klass (SeasonBoard i js/net.js).
// Säsongen börjar måndag 00:00 och slutar söndag 23:59 (finsk tid). När den är slut betalas prispengarna ut
// (Super: 10 000 / 5 000 / 1 000 €, övriga klasser 10 % av det) och topp 10 får en pokal.
import { TRACKS, SURF, CLASSES, CAREER } from '../data.js';
import { S, save, nyckel, sparrad } from '../state.js';
import { SeasonBoard, SessionBoard, trophyPlaces } from '../net.js';
import { U, esc, eur, toast, currentInsp, topLevel, WEATHER, tabBar, carNick, clsBlock, ddPanel } from './core.js';
import { carById } from '../engine.js';
import { evStart, champCfg, EV_HOOKS } from './tavling.js';
import { kid } from '../identity.js';
import { render } from '../ui.js';

import { DAYS, PRIZES, prizeFor, seasonNow, seasonYear, seasonCal, roundName, roundOpen, roundClosed, fmtLeft, SESS, clsRounds, sesKey, dayDate } from '../season.js';
const PAY = nyckel('säsong', 20000, 3000);
export { PRIZES, prizeFor, seasonNow, seasonYear, seasonCal, roundName };
const short = id => (TRACKS.find(t => t.id === id)?.name || id).split(/\s[–-]\s/)[0];

// spelarens säsong; när veckan bytts sparas den gamla för utbetalning
// resultaten sparas per klass och deltävling: res['vetari:r1'] – samma deltävling kan köras en gång i varje klass
const rk = (cls, round) => cls + ':' + round;
const migrate = s => { if (s?.res) for (const k of Object.keys(s.res)) { if (!k.includes(':')) { const r = s.res[k]; s.res[rk(r.cls || 'vetari', k + 'l')] = r; delete s.res[k]; } else if (/:r\d$/.test(k)) { s.res[k + 'l'] = s.res[k]; delete s.res[k]; } } return s; }; // äldre: en deltävling per dag → dagens lördagstävling
export function mySeason() {
  const now = seasonNow();
  if (S.season?.id !== now.id) { if (S.season && Object.keys(S.season.pts || {}).length) (S.seasonPend ||= []).push(migrate(S.season)); S.season = { id: now.id, res: {}, pts: {}, n: {} }; save(); }
  migrate(S.season); return S.season;
}
const resOf = (s, cls, round) => s.res[rk(cls, round)];
const doneIn = (s, cls) => Object.keys(s.res).filter(k => k.startsWith(cls + ':')).length;
const myName = () => (S.name && S.name !== 'Du' ? S.name : 'Förare').slice(0, 20);
const B = { board: null, id: '', old: null, settling: false };
function board(id) {
  if (!B.board || B.id !== id) { try { B.board?.close(); } catch (e) { } B.id = id; try { B.board = new SeasonBoard(id, () => { if (U.view === 'sasong' || U.view === 'sastab') render(); }); } catch (e) { B.board = null; } }
  return B.board;
}
function publish() { if (sparrad()) return; const s = mySeason(), b = board(s.id); if (b && Object.keys(s.pts).length) b.publish({ id: kid(), name: myName(), team: S.team || '', pts: s.pts, n: s.n, t: Date.now() }); }

// Data: förarens tävlingsdag som eräkaavio (startordning, resultat, straff) – samma form som publiceras till SessionBoard
export function dayEntry(ev, me, key) {
  const ch = ev.ch, nums = ev.nums || {}, N = id => nums[id] || (id === 'me' ? String(S.cars[S.active]?.num || '') : String(id).replace(/\D/g, '') || '?');
  const rounds = ch.history.map(r => ({ r: r.round, l: r.letter, at: r.at || 0, heats: r.heats.map(h => ({ no: h.no, ids: h.ids.map(N), res: (h.res || []).map(x => [N(x.id), x.flag || '', x.time ?? null, x.best ?? null]) })) }));
  const who = Object.fromEntries(Object.entries(ch.E).map(([id, e]) => [N(id), id === 'me' ? myName() : e.name]));
  let time = null; for (const r of ch.history) for (const h of r.heats) { const x = (h.res || []).find(y => y.id === 'me'); if (x) time = x.time ?? null; } // totaltiden = sista loppet föraren körde
  return { id: kid(), key, cls: ev.cls, name: myName(), team: S.team || '', car: carNick(S.active) || carById(S.active)?.name || '', num: N('me'), pos: me.pos, final: ev.over?.final || 'out', time,
    pts: Math.max(0, Math.min(30, me.pts || 0)), of: Object.keys(ch.E || {}).length, sheet: { rounds, who, me: N('me'), t0: ev.t0 || 0, track: ev.e?.track || '', title: ev.e?.name || '' }, t: Date.now() };
}
const sesBoards = new Map(); // öppna Data-tavlor (en per tävling)
export function sesBoard(key) { if (!sesBoards.has(key)) try { sesBoards.set(key, new SessionBoard(key, () => { if (U.view === 'data') render(); })); } catch (e) { return null; } return sesBoards.get(key); }

// en tävling är klar: säsongspoängen (mästerskapspoängen från tävlingsdagen) läggs till i bilens klass och tävlingsdagen publiceras som Data
EV_HOOKS.end.push((ev, me) => {
  const cur = mySeason(), s = ev.season.id === cur.id ? cur : migrate((S.seasonPend || []).find(x => x.id === ev.season.id)), cls = ev.cls; if (!s || resOf(s, cls, ev.season.round)) return; // tävlingen började före måndag 00:00: räknas till den säsongen om den inte är avgjord än
  const pts = Math.max(0, Math.min(30, me.pts || 0)), of = Object.keys(ev.ch?.E || {}).length || null;
  s.res[rk(cls, ev.season.round)] = { pos: me.pos, pts, cls, final: ev.over?.final || 'out', of }; s.pts[cls] = (s.pts[cls] || 0) + pts; s.n[cls] = (s.n[cls] || 0) + 1;
  // Data och pokal: pokalen delas ut när tävlingen stängt och alla förares resultat i klassen kan jämföras (settleDays)
  const key = sesKey(s.id, ev.season.round), entry = dayEntry(ev, me, key), D = S.daySheets ||= {};
  D[key + ':' + cls] = entry; const ks = Object.keys(D).sort((a, b) => D[a].t - D[b].t); while (ks.length > 40) delete D[ks.shift()]; // de 40 senaste sparas lokalt
  (S.dayPend ||= []).push({ key, season: s.id, round: ev.season.round, cls, pos: me.pos, pts, t: Date.now() });
  ev.dataKey = key;
  try { if (!sparrad()) sesBoard(key)?.publish(entry); } catch (e) { }
  save(); if (s === cur) publish(); else if (!sparrad()) { const b = new SeasonBoard(s.id, () => { }); b.publish({ id: kid(), name: myName(), team: S.team || '', pts: s.pts, n: s.n, t: Date.now() }); setTimeout(() => b.close(), 15000); }
  toast(`📆 Säsongen: +${pts} p i ${CLASSES[cls] || cls} (totalt ${s.pts[cls]} p) · pokalen avgörs när tävlingen stängt`);
});

// Pokal per tävling och klass: när lördags-/söndagstävlingen stängt jämförs alla förares resultat (placering, sedan snabbaste totaltid).
// Bara en etta, en tvåa osv. per dag och klass. Utan anslutning i tre dygn räknas bara den egna placeringen.
const DS = { settling: false };
function award(p, place, of) {
  const rd = seasonCal(p.season).find(r => r.id === p.round);
  if (place <= 10) { (S.trophies ||= []).push({ kind: 'round', season: p.season, year: seasonYear(p.season), cls: p.cls, pos: place, own: p.pos, of, pts: p.pts, round: p.round, day: rd?.day ?? 0, sess: rd?.kind || 'L', track: rd?.track || '', t: Date.now() });
    toast(`🏆 ${short(rd?.track || '')} ${(SESS[rd?.kind || 'L'].name).toLowerCase()}: pokal för plats ${place} i ${CLASSES[p.cls] || p.cls}`); }
}
export function settleDays() {
  const P = S.dayPend; if (!P?.length || DS.settling) return; const now = seasonNow();
  const i = P.findIndex(p => { const rd = seasonCal(p.season).find(r => r.id === p.round); return !rd || roundClosed(rd, now, p.season); }); if (i < 0) return;
  DS.settling = true; const p = P[i], ob = new SessionBoard(p.key, () => { }), t0 = Date.now();
  const done = () => { P.splice(P.indexOf(p), 1); save(); ob.close(); DS.settling = false; if (U.view !== 'race' && U.view !== 'event') render(); if (P.length) setTimeout(settleDays, 500); };
  const tick = () => {
    if (!ob.connected || !ob.t0 || Date.now() - ob.t0 < 5000) { if (Date.now() - t0 < 30000) return setTimeout(tick, 1000);
      if (Date.now() - p.t > 3 * 864e5) { award(p, p.pos, 1); return done(); } ob.close(); DS.settling = false; return; } // försöker igen nästa gång
    const mine = S.daySheets?.[p.key + ':' + p.cls]; if (mine && !ob.list.has(kid() + ':' + p.cls) && !sparrad()) ob.publish({ ...JSON.parse(JSON.stringify(mine)), id: kid() }); // saknas på tavlan: skicka igen
    const L = ob.ranked(p.cls), pl = trophyPlaces(L), k = L.findIndex(e => e.id === kid());
    award(p, k >= 0 ? pl[k] : p.pos, L.length || 1); done();
  };
  setTimeout(tick, 1000);
}

// slutställningen för en avslutad säsong: prispengar och pokaler (standings(cls) = topplistan i klassen)
export function payout(s, standings) {
  const year = seasonYear(s.id), msg = []; let money = 0;
  for (const cls of Object.keys(s.pts)) { const L = standings(cls), pos = L.findIndex(e => e.id === kid()) + 1; if (!pos || !s.pts[cls]) continue; // 0 poäng: varken pris eller pokal
    const prize = prizeFor(cls, pos); money += prize;
    if (pos <= 10) (S.trophies ||= []).push({ kind: 'season', season: s.id, year, cls, pos, of: L.length, pts: s.pts[cls], prize, t: Date.now() });
    msg.push(`${CLASSES[cls] || cls}: plats ${pos} av ${L.length}${prize ? `, ${eur(prize)}` : ''}${pos <= 10 ? ' 🏆' : ''}`); }
  PAY(money, s.id); S.seasonLast = { id: s.id, year, msg, money }; save();
  toast(`🏁 Säsongen ${year} är slut! ${msg.length ? msg.join(' · ') : 'Ingen placering med poäng.'}`);
  return { money, msg };
}
// säsongen är slut: slutställningen hämtas från topplistan, prispengar och pokaler delas ut (kräver anslutning)
export function settleSeasons() {
  mySeason(); const P = S.seasonPend; if (!P?.length || B.settling) return; B.settling = true;
  const s = P[0], ob = new SeasonBoard(s.id, () => { }), t0 = Date.now();
  const tick = () => {
    if (!ob.connected || !ob.t0 || Date.now() - ob.t0 < 5000) { if (Date.now() - t0 < 30000) return setTimeout(tick, 1000); ob.close(); B.settling = false; return; } // försöker igen nästa gång
    ob.recv({ id: kid(), name: myName(), season: s.id, pts: s.pts, n: s.n, t: 1 }); // egen rad om den saknas
    payout(s, cls => ob.standings(cls)); P.shift(); save(); ob.close(); B.settling = false; if (U.view !== 'race') render();
    if (P.length) setTimeout(settleSeasons, 500);
  };
  setTimeout(tick, 1000);
}

// ---------- vyer ----------
const tabs = cur => tabBar('sasong', cur);

export function sasongView() {
  settleSeasons(); settleDays(); const now = seasonNow(), s = mySeason(), cal = seasonCal(s.id), insp = currentInsp(), rules = insp.rules, ok = !insp.drvBlock && (insp.ok || !!champCfg().cm); publish();
  const total = Object.entries(s.pts).map(([c, p]) => `${CLASSES[c] || c}: <b>${p} p</b>`).join(' · ') || 'inga poäng än', cls = insp.cls, clsN = CLASSES[cls] || cls, nR = clsRounds(s.id, cls);
  const last = S.seasonLast ? `<div class="okbox" style="margin-top:10px">Förra säsongen (${S.seasonLast.year}): ${S.seasonLast.msg.length ? S.seasonLast.msg.join(' · ') : 'ingen placering med poäng'}</div>` : '';
  const can = !S.lippumies && (S.money >= rules.fee || S.vouchers > 0) && ok, myRes = rd => Object.keys(CLASSES).filter(c => resOf(s, c, rd.id));
  const row = rd => {
    const r = resOf(s, cls, rd.id), open = roundOpen(rd, now), closed = roundClosed(rd, now, s.id), inCls = rd.classes.includes(cls), w = (WEATHER.find(x => x[0] === rd.weather) || WEATHER[0])[1], S0 = SESS[rd.kind];
    const others = rd.classes.filter(c => c !== cls && resOf(s, c, rd.id)).map(c => `✓ ${CLASSES[c].replace(' Rock', '')} ${resOf(s, c, rd.id).pts} p`).join(' · ');
    const chips = rd.classes.map(c => `<span class="sas-cls ${c === cls ? 'me' : ''} ${clsBlock(c) ? 'no' : ''}">${CLASSES[c].replace(' Rock', '')}</span>`).join('');
    const state = r ? `${r.final === 'out' ? 'Utslagen' : `${r.final}-final, plats ${r.pos}`} · ${r.pts} p` : open ? (inCls ? 'Pågår nu' : 'Din klass körs inte') : closed ? 'Stängd' : `Öppnar ${now.day === rd.day ? '' : DAYS[rd.day].toLowerCase() + ' '}${String(S0.from).padStart(2, '0')}:00`;
    const btn = !r && open && inCls ? `<button class="btn small" data-act="sas-start" data-arg="${rd.id}" ${can ? '' : 'disabled'}>Anmäl (${S.vouchers > 0 ? 'Kuitti' : eur(rules.fee)})</button>` : '';
    const data = myRes(rd).length || closed ? `<button class="btn small ghost" data-act="data-open" data-arg="${sesKey(s.id, rd.id)}|${r ? cls : myRes(rd)[0] || cls}">📊 Data</button>` : '';
    return `<div class="ev ${open ? 'today' : ''}"><div><b>${S0.name} ${String(S0.from).padStart(2, '0')}–${S0.to === 24 ? '23:59' : String(S0.to - 1).padStart(2, '0') + ':59'}</b><small>${w} · ${rules.name} · Avgift ${S.vouchers > 0 ? '0 € (kuitti)' : eur(rules.fee)}</small><div class="sas-clss">${chips}</div>${others ? `<small class="dim" style="display:block;margin-top:2px">Andra klasser: ${others}</small>` : ''}</div>
      <span class="ev-res ${r ? 'done' : ''}">${state}</span>${btn}${data}${!btn && !data ? `<span class="lock">${closed ? '–' : open ? '' : '🔒'}</span>` : ''}</div>`;
  };
  const days = [0, 1, 2, 3, 4, 5, 6].map(d => { const L = cal.filter(r => r.day === d), t = TRACKS.find(x => x.id === L[0].track), past = d < now.day;
    return `<div class="sas-day ${d === now.day ? 'now' : ''} ${past ? 'past' : ''}"><h3>${DAYS[d]} ${dayDate(s.id, d)} · ${esc(short(L[0].track))} <small class="dim">${SURF[t.surface].name.split(' ')[0]}</small></h3><div class="evs">${L.map(row).join('')}</div></div>`; });
  const order = [now.day, ...[0, 1, 2, 3, 4, 5, 6].filter(d => d !== now.day)]; // dagens tävlingar först
  const L = B.board?.standings?.(cls) || [], pos = L.findIndex(e => e.id === kid()) + 1, P3 = cls === 'super' ? PRIZES.super : PRIZES.other, my = s.pts[cls] || 0, pod = [1, 0, 2].map(i => `<div class="pd p${i + 1}"><i>${['🥇', '🥈', '🥉'][i]}</i><b>${L[i]?.pts > 0 ? esc(L[i].name) : 'Ledig plats'}</b><small>${L[i]?.pts > 0 ? `${L[i].pts} p` : ''}</small><u>${eur(P3[i])}</u></div>`).join('');
  let h = tabs('sasong') + `<section class="shero"><div class="sh-t"><span class="kick">📆 SÄSONGEN ${now.year}</span><em>${now.winter ? '❄ Vinter' : '☀ Sommar'} · slutar om ${fmtLeft(now.left)}</em></div><h1>Slå de andra spelarna</h1><p>Alla kör samma tävlingar den här veckan. Flest poäng i klassen vinner prispengarna, och topp 10 får en pokal.</p>
    <div class="podium">${pod}</div>
    <div class="sstat"><div><small>Din klass</small><b>${esc(clsN)}</b></div><div><small>Dina poäng</small><b>${my}</b></div><div><small>Placering</small><b>${pos ? `${pos} av ${L.length}` : '–'}</b></div><div><small>Körda</small><b>${doneIn(s, cls)} / ${nR}</b></div></div></section>
    <section class="panel"><h2>Dagens tävlingar</h2>${days[now.day]}
    ${!ok ? `<p class="warnbox">${insp.drvBlock ? esc(insp.drvBlock) : 'Bilen måste vara redo för att få starta.'}</p>${insp.drvBlock ? '' : '<div class="row"><button class="btn small" data-act="go" data-arg="garage">Gör bilen klar i garaget</button></div>'}` : ''}${S.lippumies ? '<p class="warnbox">Du har lippumiespesti och får inte starta förrän den är avtjänad.</p>' : ''}</section>
    ${ddPanel('s-week', 'Hela veckan', () => order.filter(d => d !== now.day).map(d => days[d]).join(''), { ico: '🗓️', sub: 'Banor, väder och resultat' })}
    ${ddPanel('s-how', 'Så fungerar säsongen', () => `<p>En vecka i verkligheten är ett år i spelet. Varje dag är en tävlingshelg: lördagstävlingen körs 12:00–17:59 och söndagstävlingen 18:00–23:59. Måndag–fredag körs på sommarbanor och lördag–söndag på is.</p>
    <p>Klasserna lottas för varje dag: Super Rock körs både lördag och söndag, de andra klasserna antingen lördag eller söndag. Varje tävling är en hel tävlingsdag med kval, heat och finaler och kan köras en gång i varje klass. När tävlingen stängt jämförs alla förares resultat – en pokal för varje placering, och vid samma placering vinner snabbaste totaltid.</p>
    <p class="dim">Datorförarna kör alltid på 100 % i säsongen. Säsongen slutar söndag 23:59 – om ${fmtLeft(now.left)}.</p>
    <div class="pills"><div><span>Prispengar Super Rock</span><b>${eur(PRIZES.super[0])}</b><small>Tvåa ${eur(PRIZES.super[1])} · trea ${eur(PRIZES.super[2])}</small></div>
      <div><span>Övriga klasser</span><b>${eur(PRIZES.other[0])}</b><small>Tvåa ${eur(PRIZES.other[1])} · trea ${eur(PRIZES.other[2])}</small></div><div><span>Alla dina poäng</span><b>${Object.values(s.pts).reduce((a, b) => a + b, 0)} p</b><small>${total}</small></div></div>`, { ico: '❓', sub: 'Tider, klasser och priser' })}${last}`;
  return h;
}

export function sastabView() {
  settleSeasons(); const now = seasonNow(), s = mySeason(), b = board(s.id); publish();
  const mineCls = currentInsp().cls, cls = U.sasCls || mineCls, L = b ? b.standings(cls) : [], me = kid(), myPos = L.findIndex(e => e.id === me) + 1;
  const counts = Object.fromEntries(Object.keys(CLASSES).map(c => [c, b ? b.standings(c).length : 0]));
  return tabs('sastab') + `<section class="panel"><div class="lv-head"><h2>Poängställning – säsongen ${now.year}</h2><span>${b && b.connected ? `● ansluten · ${L.length} förare i klassen` : '○ ansluter…'}</span></div>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin:8px 0">${Object.entries(CLASSES).map(([k, n]) => `<button class="chip s ${k === cls ? 'on' : ''}" data-act="sas-cls" data-arg="${k}">${n}${counts[k] ? ` (${counts[k]})` : ''}${k === mineCls ? ' ★' : ''}</button>`).join('')}</div>
    <p class="dim">Datorförarna kör alltid på 100 % i säsongen. Säsongen slutar söndag 23:59 – om ${fmtLeft(now.left)}.</p><p class="dim">Topp 3 med poäng får prispengar: ${(cls === 'super' ? PRIZES.super : PRIZES.other).map(eur).join(' / ')}. Topp 10 får en pokal.</p>
    <p>${myPos ? `Din placering: ${myPos} av ${L.length}` : 'Du har inga poäng i den här klassen än.'}</p>
    ${L.length ? `<table class="res"><tr><th>#</th><th>Förare</th><th>Poäng</th><th>Deltävlingar</th><th>Pris</th></tr>${L.slice(0, 100).map((e, i) => `<tr class="${e.id === me ? 'me' : ''}"><td>${i + 1}${e.pts[cls] > 0 ? (i < 3 ? [' 🥇', ' 🥈', ' 🥉'][i] : i < 10 ? ' 🏆' : '') : ''}</td><td>${esc(e.name)}${e.team ? ` <small class="dim">${esc(e.team)}</small>` : ''}</td><td><b>${e.pts[cls]}</b></td><td>${e.n[cls]}</td><td>${prizeFor(cls, i + 1) && e.pts[cls] > 0 ? eur(prizeFor(cls, i + 1)) : '–'}</td></tr>`).join('')}</table>`
      : '<p class="dim">Ingen har poäng i den här klassen ännu den här säsongen.</p>'}</section>`;
}

// pokal: guld, silver, brons eller tenn med placeringen
const CUP = ['#f2c14e', '#c9d1d9', '#cd7f45'], cup = pos => { const c = CUP[pos - 1] || '#8f979f', d = '#00000070';
  return `<svg viewBox="0 0 64 72" width="64" height="72" aria-hidden="true"><path d="M14 6h36v14c0 13-8 22-18 22S14 33 14 20z" fill="${c}"/><path d="M14 10H5c0 10 5 16 12 17M50 10h9c0 10-5 16-12 17" fill="none" stroke="${c}" stroke-width="4"/>
    <path d="M28 42h8v10h-8z" fill="${c}"/><path d="M18 52h28l3 8H15z" fill="${c}"/><rect x="12" y="60" width="40" height="9" rx="2" fill="#3a3027"/><path d="M20 10h4v14c0 5 2 9 5 11-6-1-9-6-9-11z" fill="#ffffff55"/>
    <text x="32" y="29" text-anchor="middle" font-size="14" font-weight="800" fill="${d}" font-family="sans-serif">${pos}</text></svg>`; };
// pokal för en deltävling: mindre pokal på sockel med dagens bana
const plaque = pos => { const c = CUP[pos - 1] || '#8f979f';
  return `<svg viewBox="0 0 64 72" width="52" height="58" aria-hidden="true"><path d="M20 10h24v10c0 9-5 15-12 15s-12-6-12-15z" fill="${c}"/><path d="M20 13h-6c0 7 3 11 8 12M44 13h6c0 7-3 11-8 12" fill="none" stroke="${c}" stroke-width="3"/>
    <path d="M29 35h6v8h-6z" fill="${c}"/><rect x="16" y="43" width="32" height="22" rx="3" fill="#3a3027"/><rect x="20" y="47" width="24" height="10" rx="2" fill="${c}"/><text x="32" y="56" text-anchor="middle" font-size="9" font-weight="800" fill="#00000080" font-family="sans-serif">${pos}</text></svg>`; };
export function pokalerView() {
  const T = (S.trophies || []).slice().sort((a, b) => b.t - a.t), SZ = T.filter(t => t.kind !== 'round'), RD = T.filter(t => t.kind === 'round');
  const tname = id => (TRACKS.find(t => t.id === id)?.name || id).split(/\s[–-]\s/)[0];
  return tabs('pokaler') + `<section class="panel"><span class="kick">POKALSKÅPET</span><h1>Pokaler</h1><p class="dim">När en lördags- eller söndagstävling har stängt jämförs alla förares resultat i klassen: bästa placering först och vid samma placering snabbaste totaltid. Bara en etta, en tvåa och så vidare per dag och klass – topp 10 får en pokal. Topp 10 i en klass när säsongen tar slut ger en stor säsongspokal.</p>
    <h2>Säsongspokaler <small class="dim">(${SZ.length})</small></h2>
    ${SZ.length ? `<div class="trophies">${SZ.map(t => `<div class="trophy p${Math.min(4, t.pos)}">${cup(t.pos)}<b>${esc(CLASSES[t.cls] || t.cls)}</b><small>Plats ${t.pos}${t.of ? ` av ${t.of}` : ""}</small><small>Säsongen ${t.year} · ${t.pts} p</small>${t.prize ? `<small class="good">${eur(t.prize)}</small>` : ''}</div>`).join('')}</div>`
      : '<p class="dim">Inga säsongspokaler än – sluta topp 10 i en klass när veckan tar slut.</p>'}
    <h2 style="margin-top:18px">Tävlingspokaler <small class="dim">(${RD.length})</small></h2>
    ${RD.length ? `<div class="trophies">${RD.map(t => `<div class="trophy small p${Math.min(4, t.pos)}">${plaque(t.pos)}<b>${esc(tname(t.track))}</b><small>${esc(CLASSES[t.cls] || t.cls)} · plats ${t.pos}${t.of ? ` av ${t.of}` : ''}</small><small>${DAYS[t.day] || ''}${t.sess ? ' · ' + SESS[t.sess].name.toLowerCase() : ''} · säsongen ${t.year} · ${t.pts} p</small></div>`).join('')}</div>`
      : '<p class="dim">Inga tävlingspokaler än – sluta topp 10 i en lördags- eller söndagstävling i säsongen.</p>'}</section>`;
}
// huvudmenyns kort

export const ACT_SASONG = {
  'sas-start'(a) {
    const now = seasonNow(), s = mySeason(), rd = seasonCal(s.id).find(r => r.id === a), cls = currentInsp().cls; if (!rd || resOf(s, cls, rd.id) || !roundOpen(rd, now)) return;
    if (!rd.classes.includes(cls)) return toast(`${CLASSES[cls]} körs inte i den här tävlingen – i dag: ${rd.classes.map(c => CLASSES[c]).join(', ')}.`);
    const li = Math.min(3, topLevel()), L = { id: 'sasong', name: `Säsongen ${now.year}`, sub: '', ai: CAREER[li].ai, prize: CAREER[li].prize, need: 0, events: [] };
    const e = { id: `s${s.id}-${rd.id}`, track: rd.track, name: roundName(rd, now.year) };
    evStart(null, { li, L, e, season: { id: s.id, round: rd.id }, weather: rd.weather, tod: rd.tod });
    if (U.view === 'event') window.scrollTo(0, 0); else toast('Kunde inte anmäla – kontrollera besiktning, pengar och lippumiespesti.');
  },
  'sas-cls'(a) { if (CLASSES[a]) U.sasCls = a; },
};
