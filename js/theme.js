// Eventtemat i menyerna och på laddningsskärmen: färger (CSS-variabler), affischer och partiklar (snö, konfetti, fyrverkeri …).
// ?event=<id> i adressen provkör ett event när som helst (poängen sparas inte då). Slås av/på med S.settings.evTheme.
import { S } from './state.js';
import { byEv, occAt, upcoming, finDay } from './events.js';

const param = (() => { try { return byEv(new URLSearchParams(location.search).get('event')); } catch (e) { return null; } })();
let peek = null; // eventsidan: visar ett kommande events tema medan man tittar på det
export const setPeek = id => { peek = byEv(id); applyTheme(); };
// eventet som gäller just nu: { ev, from, to, key, test } eller null
export function activeEvent() { if (param) { const o = [occAt(), ...upcoming(finDay(), 20)].find(x => x?.ev === param); if (o) return { ...o, test: true }; } return occAt(); }
export const themeOn = () => S.settings.evTheme !== false;
const shown = () => peek || (themeOn() ? activeEvent()?.ev : null) || null;
const url = u => new URL('../' + u, import.meta.url).href;
export const poster = (id, k = 'w') => url(`assets/loading/ev/${id}-${k}.jpg`);
export const loadEvent = () => (themeOn() ? activeEvent()?.ev : null) || null;

export function applyTheme() {
  const ev = shown(), b = document.body, st = document.documentElement.style; if ((b.dataset.ev || '') !== (ev?.id || '')) { if (ev) b.dataset.ev = ev.id; else delete b.dataset.ev; FX.set(ev?.fx || null, ev?.c); }
  for (const [k, v] of [['--hi', ev?.c.hi], ['--ev-hi', ev?.c.hi], ['--ev-a', ev?.c.a], ['--ev-b', ev?.c.b]]) if (v) st.setProperty(k, v); else st.removeProperty(k);
  FX.wake();
}

// ---------- partiklar: en genomskinlig duk ovanpå menyn (tar inte emot tryck). Ritas ca 30 gånger/s och aldrig under ett lopp ----------
const TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a), calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const SPEC = { // n = antal per 100 000 px², ny partikel (y < 0 = uppifrån), rita
  sno: { n: 5.5, mk: () => ({ r: R(1, 3.4), vy: R(18, 46), vx: R(-9, 9), a: R(0.35, 0.9) }), dr: (g, p) => { g.globalAlpha = p.a; g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x + Math.sin(p.t * 1.3 + p.s) * 7, p.y, p.r, 0, TAU); g.fill(); } },
  konfetti: { n: 4, mk: () => ({ r: R(3, 6), vy: R(34, 78), vx: R(-14, 14), c: ['#ff3d9a', '#ffd400', '#28b7f0', '#5fd45a', '#ff7a1f', '#9b59e8'][Math.floor(R(0, 6))] }), dr: (g, p) => { g.globalAlpha = 0.9; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.s + p.t * 1.7); g.scale(1, Math.cos(p.t * 4 + p.s)); g.fillRect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1); g.restore(); } },
  fjadrar: { n: 1.8, mk: () => ({ r: R(7, 12), vy: R(14, 28), vx: R(-10, 10), c: ['#ffe14a', '#ffffff', '#c79af0', '#ffb0cf'][Math.floor(R(0, 4))] }), dr: (g, p) => { g.globalAlpha = 0.85; g.save(); g.translate(p.x + Math.sin(p.t * 1.1 + p.s) * 22, p.y); g.rotate(Math.sin(p.t * 1.1 + p.s) * 0.9 + 0.6); g.fillStyle = p.c; g.beginPath(); g.ellipse(0, 0, p.r, p.r * 0.32, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-p.r * 1.35, 0); g.lineTo(p.r, 0); g.stroke(); g.restore(); } },
  blommor: { n: 2, mk: () => ({ r: R(3.5, 6), vy: R(16, 34), vx: R(-10, 14), c: ['#ffffff', '#ff9cc4', '#8ea6ff', '#ffe27a'][Math.floor(R(0, 4))] }), dr: (g, p) => { g.globalAlpha = 0.9; g.save(); g.translate(p.x + Math.sin(p.t + p.s) * 14, p.y); g.rotate(p.s + p.t * 0.7); g.fillStyle = p.c; for (let k = 0; k < 5; k++) { g.rotate(TAU / 5); g.beginPath(); g.ellipse(p.r * 0.8, 0, p.r * 0.8, p.r * 0.45, 0, 0, TAU); g.fill(); } g.fillStyle = '#e09a10'; g.beginPath(); g.arc(0, 0, p.r * 0.42, 0, TAU); g.fill(); g.restore(); } },
  sol: { n: 1.5, up: 1, mk: () => ({ r: R(6, 26), vy: R(-14, -5), vx: R(-6, 6), a: R(0.05, 0.16) }), dr: (g, p) => { g.globalAlpha = p.a * (0.7 + 0.3 * Math.sin(p.t + p.s)); g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); } },
  glod: { n: 4, up: 1, mk: () => ({ r: R(0.9, 2.4), vy: R(-62, -24), vx: R(-10, 10), a: R(0.5, 1) }), dr: (g, p) => { const y = Math.max(0, Math.min(1, p.y / p.H)); g.globalAlpha = p.a * y * (0.7 + 0.3 * Math.sin(p.t * 9 + p.s)); g.fillStyle = '#ff9a3a'; g.beginPath(); g.arc(p.x + Math.sin(p.t * 1.7 + p.s) * 10, p.y, p.r, 0, TAU); g.fill(); } },
  fladder: { n: 0.7, side: 1, mk: () => ({ r: R(9, 19), vy: R(-7, 7), vx: R(46, 96) * (Math.random() < 0.5 ? 1 : -1) }), dr: (g, p) => { const f = Math.sin(p.t * 11 + p.s) * 0.45, r = p.r; g.globalAlpha = 0.75; g.fillStyle = '#0a0410'; g.save(); g.translate(p.x, p.y + Math.sin(p.t * 1.6 + p.s) * 22); g.beginPath(); g.moveTo(0, r * 0.25); for (const s of [1, -1]) { g.moveTo(0, r * 0.25); g.quadraticCurveTo(s * r * 0.35, r * 0.05, s * r * 0.5, r * 0.18 - f * r * 0.4); g.quadraticCurveTo(s * r * 0.8, -r * 0.05 - f * r * 0.7, s * r * 1.1, -r * 0.12 - f * r); g.quadraticCurveTo(s * r * 0.5, -r * 0.5 - f * r * 0.6, 0, -r * 0.18); } g.fill(); g.strokeStyle = 'rgba(190,130,255,.35)'; g.lineWidth = 0.8; g.stroke(); g.restore(); } },
  fyrverkeri: { n: 0 },
};
const FX = { kind: null, c: null, P: [], F: [], cv: null, on: false, last: 0, next: 0,
  set(kind, c) { this.kind = kind; this.c = c; this.P = []; this.F = []; if (!kind && this.cv) this.cv.hidden = true; },
  wake() { if (!this.kind || this.on || calm()) return; if (!this.cv) { this.cv = document.createElement('canvas'); this.cv.className = 'ev-fx'; this.cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(this.cv); } this.on = true; this.last = performance.now(); requestAnimationFrame(t => this.tick(t)); },
  spawn(sp, W, H, any) { const p = sp.mk(); p.s = R(0, TAU); p.t = R(0, 9); p.H = H; p.x = R(0, W); p.y = any ? R(0, H) : sp.up ? H + 20 : -20; if (sp.side) { p.y = R(H * 0.05, H * 0.6); if (!any) p.x = p.vx > 0 ? -30 : W + 30; } return p; },
  tick(now) {
    const race = document.body.classList.contains('racing') && !document.getElementById('rkLoad'); if (!this.kind || race) { this.on = false; if (this.cv) this.cv.hidden = true; return; }
    requestAnimationFrame(t => this.tick(t)); if (now - this.last < 30 || document.hidden) return; const dt = Math.min(0.08, (now - this.last) / 1000), cv = this.cv, W = innerWidth, H = innerHeight, k = Math.min(1.5, devicePixelRatio || 1); this.last = now; cv.hidden = false;
    if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); this.P = []; }
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H); if (this.kind === 'fyrverkeri') return this.fire(g, W, H, dt);
    const sp = SPEC[this.kind]; if (!sp) return; const n = Math.max(3, Math.min(70, Math.round(W * H / 1e5 * sp.n))), first = !this.P.length; while (this.P.length < n) this.P.push(this.spawn(sp, W, H, first));
    this.P.forEach((p, i) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > H + 30 || p.y < -40 || p.x < -60 || p.x > W + 60) this.P[i] = this.spawn(sp, W, H, false); else sp.dr(g, p); }); g.globalAlpha = 1; },
  fire(g, W, H, dt) { this.next -= dt; const C = ['#ffd76a', '#ff6fb0', '#7fe3ff', '#9dff9a', '#b79bff', '#ff9a5a'];
    if (this.next <= 0) { this.next = R(0.7, 1.7); const x = R(W * 0.08, W * 0.92), y = R(H * 0.06, H * 0.42), c = C[Math.floor(R(0, 6))], s = Math.min(W, H) * R(0.24, 0.42); this.F.push({ x, y, c, t: 0, n: Array.from({ length: 34 }, (_, i) => [Math.cos(i / 34 * TAU) * s * R(0.72, 1), Math.sin(i / 34 * TAU) * s * R(0.72, 1)]) }); }
    g.lineCap = 'round'; this.F = this.F.filter(f => (f.t += dt) < 1.7); for (const f of this.F) { const e = 1 - Math.exp(-3.2 * f.t), e0 = 1 - Math.exp(-3.2 * Math.max(0, f.t - 0.16)), a = Math.max(0, 1 - f.t / 1.7), dy = 34 * f.t * f.t; g.globalAlpha = a * 0.85; g.strokeStyle = f.c; g.lineWidth = 1.7; g.beginPath(); for (const [dx, dz] of f.n) { g.moveTo(f.x + dx * e0, f.y + dz * e0 + dy); g.lineTo(f.x + dx * e, f.y + dz * e + dy); } g.stroke(); } g.globalAlpha = 1; } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) FX.wake(); });
