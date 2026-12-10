import { initUI } from './ui.js';
import { initI18n } from './i18n.js';
import { initGate } from './gate.js';
// Webbappen: Android/Chrome erbjuder installation – frågan sparas så att knappen under Inställningar kan visa den
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__rkInstall = e; document.dispatchEvent(new Event('rk-install')); });
window.addEventListener('appinstalled', () => { window.__rkInstall = null; window.__rkInstalled = true; document.dispatchEvent(new Event('rk-install')); });
await initI18n(); // språk (sv/fi/en) – laddar ordlistan innan första vyn ritas
await initGate(); // åtkomstkod (och avstängning via status.json)
initUI();
setTimeout(() => import('./loading.js').then(m => m.preloadPoster()).catch(() => { }), 2500); // laddningsskärmens affisch i förväg
// Håll spelet uppdaterat: service workern hämtar alltid nyaste filerna (se sw.js).
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => { });
