// Handkontroll i menyerna (PS4/PS5, Xbox och andra standardkontroller).
// Styrkorset eller vänster spak flyttar en markering mellan knapparna, ✕ (Xbox A) väljer, ○ (Xbox B) går tillbaka,
// ◀ ▶ ändrar reglage, höger spak scrollar och L1/R1 bläddrar en skärmsida. Markeringen syns bara när handkontrollen
// används – rör man musen eller skärmen försvinner den.
// Under själva körningen är menystyrningen av (där styr input.js gas, broms, styrning …). I pausmenyn och i
// åskådarläget / reprisen är den på. Medan inställningarna väntar på en ny knappbindning står den still.
import { U } from './ui/core.js';
import { capturing } from './input.js';

const SEL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [data-act]';
const PS = /054c|dualshock|dualsense|wireless controller|playstation/i;
const REPEAT0 = 380, REPEAT = 110; // ms: första upprepningen när man håller kvar riktningen, sedan var 110:e ms

let cur = null, curKey = '', curPt = null, curView = '', mode = false, hintEl = null, hintTxt = '';
let prev = [], held = null, heldT = 0, lastT = 0;

// Första kontrollen med standardlayout (ratt/pedaler utan standardlayout används inte i menyerna)
function pad() {
  try { const l = [...(navigator.getGamepads?.() || [])].filter(Boolean); return l.find(g => g.mapping === 'standard') || null; } catch (e) { return null; }
}

// Vilken del av sidan handkontrollen styr just nu (null = av)
function scope() {
  if (capturing() || document.getElementById('rk-gate') || document.querySelector('.rk-load')) return null;
  if (U.city) return U.city.paused ? document.getElementById('cPauseBox') : null; // stadskörning: bara pausmenyn
  const r = U.race;
  if (U.view === 'race' && r && !r.dead) {
    if (r.paused) return document.getElementById('hPauseBox');
    if (r.spectate || r.replay) return r.host; // åskådarläge och repris: knapparna i bilden
    return null; // man kör – handkontrollen styr bilen
  }
  if (U.view === 'race') return null;
  return document.querySelector('.songdd.open') || document.getElementById('app');
}
const sc0 = () => scope();
const viewKey = sc => `${U.view}|${U.city ? 'c' : ''}|${U.race?.paused ? 'p' : ''}|${sc?.id || sc?.className || ''}`;

function vis(el) {
  if (el.disabled || el.closest('[hidden], .touch, [aria-hidden="true"]')) return false;
  if (!el.getClientRects().length) return false;
  const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.pointerEvents === 'none') return false;
  const b = el.getBoundingClientRect(); return b.width > 2 && b.height > 2;
}
// Knappar som går att välja i området (en knapp inuti en annan räknas inte)
function cands(sc) {
  const out = [];
  for (const el of sc.querySelectorAll(SEL)) { const up = el.parentElement?.closest(SEL); if (up && sc.contains(up)) continue; if (vis(el)) out.push(el); }
  return out;
}
const keyOf = el => [el.tagName, el.id, el.dataset.act, el.dataset.arg, el.dataset.in, el.dataset.ph, el.dataset.fly, el.dataset.act || el.id ? '' : (el.textContent || '').trim().slice(0, 24)].join('|');
const inView = el => { const b = el.getBoundingClientRect(); return b.bottom > 4 && b.top < innerHeight - 4 && b.right > 0 && b.left < innerWidth; };

function setCur(el, scroll = true) {
  if (cur && cur !== el) cur.classList.remove('padfocus');
  cur = el; if (!el) return;
  const b = el.getBoundingClientRect(); curKey = keyOf(el); curPt = [b.left + b.width / 2, b.top + b.height / 2]; curView = viewKey(scope());
  if (mode) el.classList.add('padfocus');
  if (scroll && !inView(el)) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  else if (scroll && !el.closest('.topbar, .pause, .songdd') && sc0() === document.getElementById('app')) { const top = 68, bot = 64; if (b.top < top) scrollBy(0, b.top - top); else if (b.bottom > innerHeight - bot) scrollBy(0, b.bottom - innerHeight + bot); } // toppraden och hjälpraden täcker kanterna
}

// Var markeringen börjar på en ny skärm: första huvudknappen som syns (inte språkknapparna eller toppraden)
function first(list) {
  const seen = list.filter(inView), main = seen.filter(e => !e.closest('.topbar')), pool = main.length ? main : seen.length ? seen : list;
  return pool.find(e => e.matches('.mcard, .btn:not(.ghost), #hResume, #cResume, #hWExit')) || pool[0] || null;
}
function nearest(list, [x, y]) {
  let best = null, bd = Infinity;
  for (const e of list) { const b = e.getBoundingClientRect(), d = Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y); if (d < bd) { bd = d; best = e; } }
  return best;
}
// Efter att menyn ritats om: samma knapp om den finns kvar, annars den som ligger närmast (samma skärm) eller den första (ny skärm)
function resolve(sc, list) {
  if (cur && cur.isConnected && sc.contains(cur) && list.includes(cur)) return cur;
  if (curKey && viewKey(sc) === curView) { const same = list.find(e => keyOf(e) === curKey); if (same) return same; if (curPt) return nearest(list, curPt); }
  return first(list);
}

// Rumslig navigering: närmaste knapp i den riktningen (avstånd i riktningen + straff för sidoförskjutning)
function move(list, dx, dy) {
  if (!cur || !inView(cur)) { setCur(first(list)); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity, wide = null, ws = Infinity;
  for (const e of list) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    let main, side;
    if (dx) { if ((bx - ax) * dx <= 2) continue; main = Math.max(0, dx > 0 ? b.left - a.right : a.left - b.right); side = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)); }
    else { if ((by - ay) * dy <= 2) continue; main = Math.max(0, dy > 0 ? b.top - a.bottom : a.top - b.bottom); side = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)); }
    const s = main + side * 3 + Math.abs(dx ? by - ay : bx - ax) * 0.15 + (dx ? Math.abs(bx - ax) : Math.abs(by - ay)) * 0.05;
    // i första hand knappar som ligger i riktningen (inom 45°/56°), annars närmaste var som helst åt det hållet (bara upp/ner)
    const inCone = dx ? side === 0 || Math.abs(by - ay) <= Math.abs(bx - ax) : side === 0 || Math.abs(bx - ax) <= Math.abs(by - ay) * 1.5;
    if (inCone) { if (s < bs) { bs = s; best = e; } } else if (dy && s < ws) { ws = s; wide = e; }
  }
  best ||= wide;
  if (best) setCur(best);
  else if (dy) scrollBy({ top: dy * innerHeight * 0.5, behavior: 'smooth' }); // längst ner/upp: visa resten av sidan
}

function activate(el) {
  if (!el) return;
  if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|file|color)$/.test(el.type)) { el.focus(); return; } // textfält: tangentbordet tar över
  if (el.tagName === 'INPUT' && el.type === 'range') return; // reglage ändras med ◀ ▶
  el.click();
}
// ◀ ▶ på reglage och sifferfält
function adjust(el, d) {
  if (!el || el.tagName !== 'INPUT' || !/^(range|number)$/.test(el.type)) return false;
  const before = el.value; try { d > 0 ? el.stepUp() : el.stepDown(); } catch (e) { return true; }
  if (el.value !== before) { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  return true;
}
// ○: stäng/fortsätt/tillbaka beroende på var man är
function back() {
  if (U.city?.paused) { document.getElementById('cResume')?.click(); return; }
  if (U.view === 'race' && U.race?.paused) { document.getElementById('hResume')?.click(); return; }
  if (U.view === 'race') return;
  const sd = document.querySelector('.songdd.open .songbtn'); if (sd) { sd.click(); return; }
  const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName)) { ae.blur(); return; }
  const app = document.getElementById('app'), own = [...app.querySelectorAll('main button, main [data-act]')].find(e => vis(e) && /^\s*[‹←]/.test(e.textContent || ''));
  const b = own || app.querySelector('.topbar .back'); if (b && vis(b)) b.click();
}
// Höger spak: scrollar den närmaste rullbara rutan runt markeringen, annars hela sidan
function scrollBox(v, dt) {
  let el = cur?.parentElement;
  while (el && el !== document.body) { const cs = getComputedStyle(el); if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4) break; el = el.parentElement; }
  const px = Math.sign(v) * (Math.abs(v) - 0.2) / 0.8 * 1400 * dt;
  if (el && el !== document.body) el.scrollTop += px; else scrollBy(0, px);
}

function showHint(sc, gp) {
  if (!hintEl) { hintEl = document.createElement('div'); hintEl.id = 'padHint'; document.body.appendChild(hintEl); }
  const ps = PS.test(gp.id), X = ps ? '✕' : 'A', O = ps ? '○' : 'B', pause = U.view === 'race' && !!(U.city ? U.city.paused : U.race?.paused && !U.race.dead);
  const t = `<span><b>${X}</b> Välj</span><span><b>${O}</b> ${pause ? 'Fortsätt' : 'Tillbaka'}</span>${pause ? '' : '<span><b>◀ ▶</b> Ändra</span><span><b>Höger spak</b> Scrolla</span>'}`;
  if (t !== hintTxt) { hintTxt = t; hintEl.innerHTML = t; }
  hintEl.hidden = false;
}
function hide() { if (cur) cur.classList.remove('padfocus'); if (hintEl) hintEl.hidden = true; }

function tick(t) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
  const gp = pad(); if (!gp) { prev = []; held = null; return; }
  const now = gp.buttons.map(b => !!b && (b.pressed || b.value > 0.5)), was = prev; prev = now;
  const edge = i => now[i] && !was[i];
  const sc = scope(); if (!sc) { hide(); held = null; return; }
  const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, ry = gp.axes[3] || 0;
  const dir = now[12] ? 'u' : now[13] ? 'd' : now[14] ? 'l' : now[15] ? 'r'
    : Math.abs(ay) > 0.55 && Math.abs(ay) >= Math.abs(ax) ? (ay < 0 ? 'u' : 'd') : Math.abs(ax) > 0.55 ? (ax < 0 ? 'l' : 'r') : null;
  const act = edge(0), bk = edge(1), pg = edge(4) ? -1 : edge(5) ? 1 : 0, scr = Math.abs(ry) > 0.2 ? ry : 0;
  // vänta tills handkontrollen faktiskt används i menyn; utan tryck räcker det att markeringen finns kvar (ny knapp om menyn ritats om)
  const idle = !dir && !act && !bk && !pg && !scr;
  if (!mode && idle) return;
  if (idle) { held = null; if (cur && cur.isConnected && sc.contains(cur)) { showHint(sc, gp); return; } }
  const list = cands(sc); if (!list.length) return;
  const wasMode = mode; mode = true; showHint(sc, gp);
  const r = resolve(sc, list); if (r !== cur || !wasMode) setCur(r, false);
  if (cur && !cur.classList.contains('padfocus')) cur.classList.add('padfocus');
  if (!wasMode && !act && !bk) { held = dir; heldT = t + REPEAT0; return; } // första tryckningen visar bara markeringen
  // riktning med upprepning när man håller kvar
  let step = null;
  if (dir && dir !== held) { step = dir; held = dir; heldT = t + REPEAT0; }
  else if (dir && t >= heldT) { step = dir; heldT = t + REPEAT; }
  else if (!dir) held = null;
  if (step) {
    const ae = document.activeElement; if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.type !== 'range') ae.blur();
    if ((step === 'l' || step === 'r') && adjust(cur, step === 'r' ? 1 : -1)) { /* reglaget ändrades */ }
    else move(list, step === 'l' ? -1 : step === 'r' ? 1 : 0, step === 'u' ? -1 : step === 'd' ? 1 : 0);
  }
  if (act) activate(cur);
  if (bk) back();
  if (pg) { scrollBy(0, pg * innerHeight * 0.8); const l2 = cands(sc); setCur(first(l2), false); }
  if (scr) scrollBox(scr, dt);
}

export function initPadNav() {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
  // mus/pekskärm tar tillbaka: markeringen och hjälpraden göms tills handkontrollen används igen
  const off = () => { if (!mode) return; mode = false; hide(); };
  addEventListener('pointerdown', off, { passive: true, capture: true });
  addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) off(); }, { passive: true });
  requestAnimationFrame(tick);
}
