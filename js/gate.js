// Åtkomstkod och avstängning.
// 1) status.json: {"down": true, "msg": "…"} stänger spelet tillfälligt för alla (används av bevakningen vid kritiska hot).
// 2) Åtkomstkod: man måste skriva koden för att komma åt spelet, och igen efter mer än 10 minuter utan aktivitet.
//    Bara en saltad SHA-256-summa av koden finns i koden. OBS: allt körs i webbläsaren – det här håller obehöriga
//    borta från spelet, men är inget skydd för hemligheter (filerna på GitHub Pages är publika).
import { sha256 } from './lock.js';
const HASH = '4fce19c6976e56089da6c98ac68a0dfff7d35bef3bf0bfdff36e9cd2dc9a6ef5', SALT = 'rokkikraft-gate:';
const AFK_MS = 10 * 60 * 1000, KEY = 'rk_gate_last', CHEAT = 'rk_gate_cheat'; // CHEAT: fuskvarningen visas tills koden har skrivits (även efter omladdning)

const last = () => { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } };
const touch = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { } };
const fresh = () => Date.now() - last() < AFK_MS;

function overlay(html) {
  let el = document.getElementById('rk-gate');
  if (!el) { el = document.createElement('div'); el.id = 'rk-gate'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 30%,#1d2328,#0b0d0f);color:#eee;font:16px/1.45 system-ui,-apple-system,sans-serif';
  el.innerHTML = `<div style="width:100%;max-width:360px;text-align:center"><div style="font:900 34px/1 system-ui;letter-spacing:.06em">ROKKI<span style="color:#f5c518">KRAFT</span></div>${html}</div>`;
  return el;
}

const cheated = () => { try { return localStorage.getItem(CHEAT) === '1'; } catch (e) { return false; } };
const CHEAT_BOX = `<div role="alert" style="margin:18px 0 0;padding:16px 14px 14px;border-radius:14px;background:#3b0a0a;border:2px solid #ef4444;box-shadow:0 0 0 5px #ef444426">
  <div style="font-size:34px;line-height:1">⛔</div><div style="font:900 27px/1.15 system-ui;color:#fff;margin-top:8px;letter-spacing:.02em">Sluta fuska!</div>
  <div style="color:#fca5a5;margin-top:6px;font-size:14px">Du genade lisälenkkin över udden. Heatet är avbrutet.</div></div>`;

// Visar kodrutan och löser ut när rätt kod skrivits.
function askCode(reason) {
  return new Promise(res => {
    const el = overlay(`${cheated() ? CHEAT_BOX : ''}<p style="color:#9aa;margin:14px 0 18px">${reason}</p>
      <form id="rk-gate-f" autocomplete="off"><input id="rk-gate-i" type="password" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Kod"
        style="width:100%;box-sizing:border-box;font:600 20px system-ui;text-align:center;padding:14px;border-radius:12px;border:1px solid #333;background:#0c0f11;color:#fff">
      <button style="margin-top:12px;width:100%;font:700 17px system-ui;background:#f5c518;color:#111;border:0;border-radius:12px;padding:13px">Lås upp</button></form>
      <p id="rk-gate-m" style="color:#f77;min-height:1.4em;margin-top:10px"></p>`);
    const inp = el.querySelector('#rk-gate-i'); setTimeout(() => inp.focus(), 50);
    let fails = 0;
    el.querySelector('#rk-gate-f').onsubmit = e => {
      e.preventDefault();
      if (sha256(SALT + inp.value) === HASH) { touch(); try { localStorage.removeItem(CHEAT); } catch (e) { } el.remove(); res(); return; }
      fails++; inp.value = ''; el.querySelector('#rk-gate-m').textContent = 'Fel kod.';
      if (fails >= 5) { inp.disabled = true; setTimeout(() => { inp.disabled = false; inp.focus(); fails = 3; }, 30000); el.querySelector('#rk-gate-m').textContent = 'För många försök – vänta 30 s.'; }
    };
  });
}

async function checkDown() {
  try {
    const r = await fetch(new URL('../status.json', import.meta.url).href + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; // samma fil även från garage/
    const s = await r.json(); return s && s.down ? s : null;
  } catch (e) { return null; }
}
function showDown(s) {
  overlay(`<p style="margin:18px 0 6px;font-weight:700">🔧 Tillfälligt stängt</p><p style="color:#9aa">${String(s.msg || 'Spelet är stängt en stund av säkerhetsskäl. Försök igen senare.').replace(/</g, '&lt;')}</p>`);
}

// Anropas innan spelet startar. Returnerar först när spelaren har kommit in.
export async function initGate() {
  const down = await checkDown(); if (down) { showDown(down); await new Promise(() => { }); }
  if (!fresh() || cheated()) await askCode('Skriv åtkomstkoden för att spela.');
  touch();
  // aktivitet håller sessionen vid liv; mer än 10 min utan aktivitet → koden igen
  let t = 0; const act = () => { const now = Date.now(); if (now - t > 15000 && !document.getElementById('rk-gate')) { t = now; touch(); } };
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel', 'mousemove']) addEventListener(ev, act, { passive: true, capture: true });
  addEventListener('gamepadconnected', act);
  setInterval(async () => {
    if (document.getElementById('rk-gate')) return;
    try { for (const g of navigator.getGamepads?.() || []) if (g && (g.buttons.some(b => b.pressed || b.value > 0.1) || g.axes.some(a => Math.abs(a) > 0.2))) { touch(); break; } } catch (e) { }
    const d = await checkDown(); if (d) { showDown(d); return; }
    if (!fresh()) askCode('Du har varit borta i över 10 minuter. Skriv koden igen.');
  }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !fresh() && !document.getElementById('rk-gate')) askCode('Du har varit borta i över 10 minuter. Skriv koden igen.'); });
}

// Fusk (kilade lisälenkkin, se CUTZONE i race.js): ut till inloggningen – koden måste skrivas igen, och varningen
// "Sluta fuska!" visas (också om sidan laddas om) tills den har skrivits.
export function lockCheat() {
  try { localStorage.setItem(KEY, '0'); localStorage.setItem(CHEAT, '1'); } catch (e) { }
  return askCode('Skriv åtkomstkoden för att spela.');
}
