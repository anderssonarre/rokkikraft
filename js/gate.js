// Nödstopp och fuskvarning. (Åtkomstkoden togs bort 30.12.2026: spelet är öppet för alla.)
// status.json: {"down": true, "msg": "…"} stänger spelet tillfälligt för alla (används av bevakningen vid kritiska hot, se docs/SAKERHET.md).
try { localStorage.removeItem('rk_gate_last'); localStorage.removeItem('rk_gate_cheat'); } catch (e) { } // rester från åtkomstkoden

function overlay(html) {
  let el = document.getElementById('rk-gate');
  if (!el) { el = document.createElement('div'); el.id = 'rk-gate'; document.body.appendChild(el); }
  el.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(circle at 50% 30%,#1d2328,#0b0d0f);color:#eee;font:16px/1.45 system-ui,-apple-system,sans-serif';
  el.innerHTML = `<div style="width:100%;max-width:360px;text-align:center"><div style="font:900 34px/1 system-ui;letter-spacing:.06em">ROKKI<span style="color:#f5c518">KRAFT</span></div>${html}</div>`;
  return el;
}

const CHEAT_BOX = `<div role="alert" style="margin:18px 0 0;padding:16px 14px 14px;border-radius:14px;background:#3b0a0a;border:2px solid #ef4444;box-shadow:0 0 0 5px #ef444426">
  <div style="font-size:34px;line-height:1">⛔</div><div style="font:900 27px/1.15 system-ui;color:#fff;margin-top:8px;letter-spacing:.02em">Sluta fuska!</div>
  <div style="color:#fca5a5;margin-top:6px;font-size:14px">Du genade lisälenkkin över udden. Heatet är avbrutet.</div></div>`;

async function checkDown() {
  try {
    const r = await fetch(new URL('../status.json', import.meta.url).href + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; // samma fil även från garage/
    const s = await r.json(); return s && s.down ? s : null;
  } catch (e) { return null; }
}
function showDown(s) {
  overlay(`<p style="margin:18px 0 6px;font-weight:700">🔧 Tillfälligt stängt</p><p style="color:#9aa">${String(s.msg || 'Spelet är stängt en stund av säkerhetsskäl. Försök igen senare.').replace(/</g, '&lt;')}</p>`);
}

// Anropas innan spelet startar. Är spelet stängt kommer man inte vidare; annars kontrolleras nödstoppet var 20:e sekund.
export async function initGate() {
  const down = await checkDown(); if (down) { showDown(down); await new Promise(() => { }); }
  setInterval(async () => { const d = await checkDown(); if (d) showDown(d); }, 20000);
}

// Fusk (kilade lisälenkkin, se CUTZONE i race.js): heatet är avbrutet och varningen visas tills man trycker bort den.
export function lockCheat() {
  const el = overlay(`${CHEAT_BOX}<button id="rk-gate-ok" style="margin-top:16px;width:100%;font:700 17px system-ui;background:#f5c518;color:#111;border:0;border-radius:12px;padding:13px">Jag kör ärligt</button>`);
  const stang = () => { clearInterval(t); el.remove(); }, t0 = performance.now(), b = el.querySelector('#rk-gate-ok'); b.onclick = stang; setTimeout(() => b.focus(), 50);
  const t = setInterval(() => { if (performance.now() - t0 > 1500 && [...(navigator.getGamepads?.() || [])].some(g => g?.buttons[0]?.pressed)) stang(); }, 100); // handkontroll: A eller ✕
}
