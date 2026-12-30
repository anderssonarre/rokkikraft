import { initUI } from './ui.js';
import { initI18n } from './i18n.js';
import { initGate } from './gate.js';
import { initIdentity } from './identity.js';
import './zoom.js'; // ingen zoom av misstag med touchknapparna
// Webbappen: Android/Chrome erbjuder installation – frågan sparas så att knappen under Inställningar kan visa den
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__rkInstall = e; document.dispatchEvent(new Event('rk-install')); });
window.addEventListener('appinstalled', () => { window.__rkInstall = null; window.__rkInstalled = true; document.dispatchEvent(new Event('rk-install')); });
await initI18n(); // språk (sv/fi/en) – laddar ordlistan innan första vyn ritas
await initIdentity(); // nyckeln som signerar dina resultat (js/identity.js)
await initGate(); // åtkomstkod (och avstängning via status.json)
// laddningsskärmen står kvar tills menyn och allt den visar (bilen i 3D, bilder, typsnitt) har laddats till 100 %
const { showLoading } = await import('./loading.js');
const BOOT = showLoading({ title: 'Rokkikraft', state: '🛡 Rokkivakten kontrollerar spelet…', min: 500, auto: true });
initUI();
const imgsLoaded = () => Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })));
await Promise.all([document.fonts?.ready, imgsLoaded()].map(p => Promise.resolve(p).catch(() => { })));
BOOT.done();
setTimeout(() => import('./loading.js').then(m => m.preloadPoster()).catch(() => { }), 2500); // laddningsskärmens affisch i förväg
// Håll spelet uppdaterat: service workern hämtar alltid nyaste filerna (se sw.js).
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => { });
