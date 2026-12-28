// Alla menyvyer + tävlingsdagens logik enligt ROKKIRALLI RY SÄÄNTÖKIRJA (21.04.2026).
// Styrning: render(), knapparnas åtgärder (ACT) och reglage (INP). Vyerna ligger i js/ui/*.js.
import { TYRES, CAREER } from './data.js';
import { formatCarNum } from './engine.js';
import { S, save, activeCar, bodyOf, lockKeys } from './state.js';
import { cleanCode, clean } from './net.js';
import { Showroom } from './view3.js';
import { MUSIC, SONGS } from './music.js';
import { U, app, currentInsp, esc, eur, fixDrvCls, paintOf, toast, topLevel } from './ui/core.js';
import { MIX } from './ljud.js';
import { ACT_GARAGE, carShop, dack, drawCurve, garage, glbUpload, liveryOf, setup, skick, trim } from './ui/garage.js';
import { ACT_MARKET, initMarket } from './ui/marketplace.js';
import { karriar } from './ui/karriar.js';
import { drawTrackMaps } from './ui/trackmap.js';
import { ACT_KOMP, komp, settings } from './ui/komp.js';
import { menu } from './ui/menu.js';
import { ACT_ONLINE, ON, inviteBox, netMe, online, startPresence } from './ui/online.js';
import { ACT_SKOLA, calcOut, curTask, dyno, formel, skola } from './ui/skola.js';
import { ACT_TAVLING, champCfg, eventView, result } from './ui/tavling.js';
import { ACT_TOP, nameView, pushBoard, topView } from './ui/top.js';
import { ACT_DAG, dagView } from './ui/dag.js';
import { checkAch, prestView } from './ui/prestationer.js';
import { ACT_INTRO } from './ui/intro.js';
import { ACT_SASONG, sasongView, sastabView, pokalerView } from './ui/sasong.js';
import { nuView, ACT_NU } from './ui/nu.js';
import { dataView, ACT_DATA } from './ui/data.js';
import { initPadNav } from './padnav.js';
import { ACT_EVENT, evAfter, handelseView } from './ui/handelse.js';
import { applyTheme } from './theme.js';

// ---------- ram ----------
export function render() {
  const racing = U.view === 'race'; document.body.classList.toggle('racing', racing);
  try { applyTheme(); } catch (e) { }
  if (racing) { MUSIC.stop(); return; } try { checkAch(); } catch (e) { } MUSIC.vol = (S.settings.music ?? 40) / 100; MUSIC.setFile((SONGS[S.settings.menuSong] || SONGS.rsr)[0]); MUSIC.play(); // bakgrundsmusik i menyerna (låten väljs uppe till höger)
  let V = { menu, karriar, play: karriar, event: eventView, garage, trim, dyno, skola, formel, komp, settings, online, setup, dack, skick, result, name: nameView, top: topView, dag: dagView, prest: prestView, sasong: sasongView, sastab: sastabView, pokaler: pokalerView, nu: nuView, data: dataView, handelse: handelseView }[U.view] || menu;
  if (!activeCar() && !['menu', 'komp', 'settings', 'name', 'top'].includes(U.view) && !(U.view === 'garage' && U.gTab === 'mplace')) V = carShop; // ingen bil → bara bilhandeln (och Marketplace)
  const ae = document.activeElement, keep = ae && ae.id && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && ae.type !== 'range' && ae.type !== 'file' ? { id: ae.id, v: ae.value, a: ae.selectionStart, b: ae.selectionEnd } : null; // behåll det man skriver när sidan ritas om
  const ss = document.getElementById('sideSheet'), ssPos = ss && [ss.scrollLeft, ss.scrollTop, U.fPage, U.fZoom];
  app().innerHTML = `<header class="topbar">${U.view !== 'menu' && U.view !== 'event' ? '<button class="back" data-act="go" data-arg="menu">‹ Meny</button>' : '<span class="brand">ROKKI<b>KRAFT</b></span>'}
    <span class="top-title">${{ event: 'Tävlingsdag', handelse: 'Event', garage: U.gTab === 'marknad' && activeCar() ? 'Marknad' : U.gTab === 'mplace' ? 'Marketplace' : 'Garage & Besiktning', trim: 'Trimning', dyno: 'Räknebänken', skola: 'Motorskola', formel: 'Formelpapper', komp: 'Kompendium & Sääntökirja', dag: 'Dagens utmaning', prest: 'Prestationer', sasong: 'Säsong', nu: 'Race just nu', data: 'Data', sastab: 'Säsong – poängställning', pokaler: 'Säsong – pokaler', settings: 'Inställningar', setup: 'Bilinställningar', dack: 'Däck', skick: 'Bilens skick', result: 'Resultat', play: 'Spela', name: 'Byt namn', top: 'Global topplista', karriar: 'Karriär', online: 'Online – rumskod' }[U.view] || ''}</span>
    <div class="songdd ${U.songOpen ? 'open' : ''}"><button class="songbtn" data-act="song-dd" title="Välj musik i menyerna" aria-expanded="${!!U.songOpen}">🎵 <span>${(SONGS[S.settings.menuSong] || SONGS.rsr)[1]}</span><i>▾</i></button>${U.songOpen ? `<div class="songlist" role="listbox">${Object.entries(SONGS).map(([k, [, n]]) => `<button class="${(SONGS[S.settings.menuSong] ? S.settings.menuSong : 'rsr') === k ? 'on' : ''}" data-act="song" data-arg="${k}" role="option">${n}</button>`).join('')}</div>` : ''}</div>
    <span class="wallet">${S.warnings > 0 ? `<i style="color:#ff6a3d">⚠ ${S.warnings}/3 varningar</i>` : ''}${S.vouchers > 0 ? `<i style="color:#5ce080">🎟 ${S.vouchers} hyvityskuitti</i>` : ''}<b>${eur(S.money)}</b><i>${CAREER[topLevel()].name}</i></span></header>
    <main class="view v-${U.view}">${V()}</main>${U.toast ? `<div class="toast">${U.toast}</div>` : ''}${U.achQ?.length ? `<div class="toast achtoast"><span>🏆 PRESTATION UPPLÅST${U.achQ.length > 1 ? ` (+${U.achQ.length - 1} till)` : ''}</span><div>${U.achQ[0]}</div></div>` : ''}${inviteBox()}`;
  if (ssPos && ssPos[2] === U.fPage && ssPos[3] === U.fZoom) { const n = document.getElementById('sideSheet'); if (n) { n.scrollLeft = ssPos[0]; n.scrollTop = ssPos[1]; } }
  { const cb = document.getElementById('chatBox'); if (cb) cb.scrollTop = cb.scrollHeight; }
  if (keep) { const el = document.getElementById(keep.id); if (el) { el.value = keep.v; el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch (e) { } } }
  if (U.toast) { clearTimeout(U.toastT); U.toastT = setTimeout(() => { U.toast = ''; document.querySelector('.toast:not(.achtoast)')?.remove(); }, U.toastMs || 2800); U.toastMs = 0; }
  if (U.achQ?.length && !U.achT) U.achT = setTimeout(() => { U.achT = 0; U.achQ.shift(); if (U.view !== 'race') render(); }, 3200);
  after();
}
export function after() {
  evAfter();
  const cv = document.getElementById('curve'); if (cv) drawCurve(cv);
  drawTrackMaps(); // bankartorna
  // 3D-bilen: snurrande plattform i garaget, och på huvudmenyn står den stilla med chauffören framför (samma scen flyttas mellan vyerna)
  const sr = document.getElementById('showroom'), ms = document.getElementById('menuShow'), host = sr || ms;
  if (host) { try { SR ??= new Showroom(); if (SR.ok && activeCar()) { const cs = activeCar(), insp = currentInsp(), sp = insp.spec, b = bodyOf(cs);
    SR.setCar({ model: S.active, body: sp.body, paint: paintOf(cs.paint).rgb, num: formatCarNum(cs.num, insp.cls), bw: cs.bw || 'wb', bars: sp.dmg < 1, mirrors: insp.cls === 'super', glbv: U.glbV || 0, dmg: b?.dmg || 0, dents: b?.dents || null, liv: liveryOf(cs) });
    SR.mount(host, sr ? 'garage' : 'menu'); if (ms) ms.parentElement.classList.add('on3d'); } else if (sr) sr.parentElement.style.display = 'none'; } catch (e) { if (sr) sr.parentElement.style.display = 'none'; } }
}
export let SR = null;
U.freeShow = () => { const s = SR; SR = null; try { s?.dispose(); } catch (e) { } }; // startRace släpper garagets 3D-scen
// ---------- händelser ----------
// Knapparnas åtgärder: allmänna här, resten i respektive vy-modul (js/ui/*.js)
export const ACT = {
  // Rokkiralli Garage är ett eget läge (garage/) – som att byta spelläge i menyn; laddskärmen visas medan det öppnas
  mode(a) { if (a !== 'garage') return; document.body.classList.add('rk-leaving'); location.href = 'garage/'; },
  'song-dd'() { U.songOpen = !U.songOpen; },
  song(a) { U.songOpen = false; if (!SONGS[a]) return; S.settings.menuSong = a; save(); MUSIC.want = true; MUSIC.setFile(SONGS[a][0]); MUSIC.play(); }, // vald låt loopar i menyerna
  go(a) { if (a === 'name') a = 'settings'; /* Byt namn finns under Inställningar */ if (a === 'garage' || a === 'marknad' || a === 'mplace') { U.gTab = a; a = 'garage'; } U.view = a; U.preview = null; if (a === 'komp') U.kompOpen = null; if (a === 'online' && ON.room) ON.room.setMe(netMe()); window.scrollTo(0, 0); },
  dd(a, el) { (U.dd ||= {})[a] = el?.getAttribute('aria-expanded') !== 'true'; }, // fäll ut / fäll ihop en rubrik
  gtab(a) { U.gTab = a; U.preview = null; window.scrollTo(0, 0); }, // garagets flikar: Garage / Marknad
  ...ACT_KOMP, ...ACT_ONLINE, ...ACT_TAVLING, ...ACT_TOP, ...ACT_GARAGE, ...ACT_MARKET, ...ACT_SKOLA, ...ACT_DAG, ...ACT_INTRO, ...ACT_SASONG, ...ACT_NU, ...ACT_DATA, ...ACT_EVENT,
};
export const INP = {
  'on-laps'(v) { ON.room?.setCfg({ laps: +v }); }, 'on-ai'(v) { ON.room?.setCfg({ ai: +v }); }, 'on-diff'(v) { ON.room?.setCfg({ diff: +v }); },
  'cc-diff'(v) { champCfg().diff = +v; save(); },
  dead(v) { S.settings.binds = S.settings.binds || {}; S.settings.binds.dead = +v; save(); },
  'q-ai'(v) { U.quick.ai = +v; },
  num(v) { activeCar().num = Math.max(1, Math.min(999, Math.round(+v) || 1)); save(); return false; },
  liv(v) { activeCar().liv = v || null; save(); }, // dekor från en annan bil (eller bara lack)
  name(v) { S.name = clean(v.trim(), 18) || 'Du'; save(); pushBoard(); return false; },
  team(v) { S.team = clean(String(v).trim(), 30); save(); return false; }, // ett teamnamn per spelare
  nick(v) { const cs = activeCar(); if (!cs) return false; const n = clean(String(v).trim(), 24); // bilens eget namn – alla bilar ska ha olika namn
    if (n && Object.entries(S.cars).some(([id, c]) => id !== S.active && (c.nick || '').trim().toLowerCase() === n.toLowerCase())) { toast(`Du har redan en bil som heter ${n} – alla bilar ska ha olika namn.`); return; }
    cs.nick = n; save(); if (n) toast(`Bilen heter nu ${n}.`); },
  lambda(v) { activeCar().tune.lambda = +v; save(); }, ign(v) { activeCar().tune.ign = +v; save(); }, finalScale(v) { activeCar().tune.finalScale = +v; save(); }, bias(v) { activeCar().tune.bias = +v; save(); },
  vol(v) { S.settings.vol = +v; save(); },
  ...Object.fromEntries(MIX.map(([k]) => ['mix-' + k, v => { (S.settings.mix ||= {})[k] = +v; save(); }])),
  music(v) { S.settings.music = +v; save(); MUSIC.setVol(+v / 100); },
  age(v) { const n = Math.round(+v); S.settings.age = String(v).trim() === '' || !Number.isFinite(n) ? null : Math.max(15, Math.min(99, n)); fixDrvCls(); save(); },
};
export function initUI() {
  lockKeys(); // alla moduler har hämtat sina nycklar: från och med nu går det inte att få en ny (state.js)
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target?.id === 'chatIn') { e.preventDefault(); ACT['say-in']?.(); } });
  setTimeout(startPresence, 1500); // närvaro för inbjudningar online
  initPadNav(); // handkontroll i menyerna (styrkors/spak + ✕/○)
  initMarket(); // Marketplace: säljarens annonser hålls uppdaterade (sålda bilar ut ur garaget)
  document.addEventListener('focusin', e => { if (e.target.matches?.('input[data-sel]')) e.target.select(); }); // markera rumslänken vid klick (ersätter onclick= som säkerhetsregeln stoppar)
  document.addEventListener('click', e => { if (U.songOpen && !e.target.closest('.songdd')) { U.songOpen = false; render(); } const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; const f = ACT[el.dataset.act]; if (!f) return; if (f(el.dataset.arg, el) !== false) render(); });
  document.addEventListener('change', e => { const gf = e.target.closest?.('[data-glb]'); if (gf) { glbUpload(gf.dataset.glb, gf.files?.[0]); return; } });
  document.addEventListener('change', e => { const el = e.target.closest('[data-in]'); if (!el) return; if (el.dataset.in.startsWith('su:')) { const key = el.dataset.in.slice(3), cs = activeCar(), v = +el.value;
      // justeringar är gratis, men nya fälgar eller en annan däckbredd kräver nya delar
      const cost = key === 'rim' && v !== cs.tune.rim ? 220 : key === 'width' && v !== cs.tune.width ? TYRES[cs.tune.tyre || 'std'].price : 0;
      if (cost) { if (S.money < cost) { toast(`${key === 'rim' ? 'Nya fälgar' : 'Nya däck i den bredden'} kostar ${eur(cost)}.`); render(); return; } S.money -= cost; toast(`${key === 'rim' ? 'Nya fälgar' : 'Nya däck'} köpta (${eur(cost)}).`); if (key === 'width') cs.tyres = [cs.tune.tyre || 'std']; }
      cs.tune[key] = v; save(); render(); return; } const f = INP[el.dataset.in]; if (f && f(el.value) !== false) render(); });
  document.addEventListener('input', e => { if (e.target.id !== 'skscr') return; const t = curTask(), el = e.target; if (t) t.scratch = el.value;
    const o = document.getElementById('skscrOut'); if (o) o.textContent = calcOut(el.value); el.rows = Math.max(4, el.value.split('\n').length + 1); o && (o.scrollTop = el.scrollTop); });
  document.addEventListener('scroll', e => { if (e.target.id === 'skscr') { const o = document.getElementById('skscrOut'); if (o) o.scrollTop = e.target.scrollTop; } }, true);
  document.addEventListener('input', e => { const el = e.target.closest('input[type=range][data-in]'); if (!el) return; const b = el.closest('label')?.querySelector('span b'); if (b && ['lambda', 'finalScale'].includes(el.dataset.in)) b.textContent = (+el.value).toFixed(2).replace('.', ','); });
  // meddelanden från spelets egna ändringar (t.ex. bortplockade bilar): alla i samma ruta, som står kvar längre än vanligt
  if (S.notices?.length) { const n = S.notices; delete S.notices; save(); toast(n.map(t => esc(t)).join('<br>')); U.toastMs = 4000 + 3000 * n.length; }
  if (S.econReset) { delete S.econReset; save(); toast('Ny ekonomi: du börjar om med 10 000 € och en slumpad bil i originalskick. Namn, statistik och rekord är kvar.'); }
  try { const c = cleanCode(new URLSearchParams(location.search).get('rum')); if (c.length === 4) { ON.code = c; U.view = 'online'; } } catch (e) { }
  render();
}
