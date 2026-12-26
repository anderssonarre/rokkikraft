// Ingen zoom medan man kör. Safari på iPhone och iPad läser två fingrar (gas + styrning) som nypzoom och två snabba
// tryck som dubbeltryckszoom, och bryr sig inte alltid om touch-action. I menyerna går det fortfarande att nypa in sig.
const inRace = t => !!document.querySelector('.race') && !t?.closest?.('input, select, textarea');
const stop = e => { if (e.cancelable) e.preventDefault(); };
const opt = { passive: false, capture: true };
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => { if (document.querySelector('.race')) stop(e); }, opt);
// körknapparna och flygplattan lyssnar på pointerdown, så själva pekningen kan stoppas helt (pointer-händelserna kommer ändå)
document.addEventListener('touchstart', e => { if (inRace(e.target) && (e.target.closest('.touch, .fly-pad') || (e.touches.length > 1 && !e.target.closest('button')))) stop(e); }, opt);
document.addEventListener('touchmove', e => { if (inRace(e.target)) stop(e); }, opt);
let last = 0;
document.addEventListener('touchend', e => { if (!inRace(e.target)) return; const now = e.timeStamp, dbl = now - last < 400; last = now; if (dbl && !e.target.closest('button, a')) stop(e); }, opt);
document.addEventListener('dblclick', e => { if (inRace(e.target)) stop(e); }, opt);
// var sidan redan inzoomad när loppet startar? Ett kort tak på zoomen får Safari att gå tillbaka till normal storlek
export function resetZoom() {
  const m = document.querySelector('meta[name=viewport]'), vv = window.visualViewport; if (!m || !vv || vv.scale <= 1.01) return;
  const org = m.dataset.org ||= m.content; m.content = org + ', maximum-scale=1'; setTimeout(() => { m.content = org; }, 600);
}
let was = false;
new MutationObserver(() => { const r = !!document.querySelector('.race'); if (r && !was) resetZoom(); was = r; }).observe(document.body, { childList: true, subtree: true });
window.visualViewport?.addEventListener('resize', () => { if (document.querySelector('.race')) resetZoom(); });
