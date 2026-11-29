import { initUI } from './ui.js';
import { initI18n } from './i18n.js';
import { initGate } from './gate.js';
await initI18n(); // språk (sv/fi/en) – laddar ordlistan innan första vyn ritas
await initGate(); // åtkomstkod (och avstängning via status.json)
initUI();
// Håll spelet uppdaterat: service workern hämtar alltid nyaste filerna (se sw.js).
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => { });
