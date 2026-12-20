// Rokkiralli Garage inne i Rokkikraft: samma åtkomstkod (och avstängning via status.json) som spelet.
import { initGate } from '../js/gate.js';
initGate();
// "Tillbaka till Rokkikraft" syns även när en dialog (t.ex. inloggningen) ligger överst: en kopia högst upp i varje dialog
const back = document.querySelector('body > .rk-back');
if (back) for (const d of document.querySelectorAll('dialog')) if (!d.querySelector('.rk-back')) { const a = back.cloneNode(true); a.classList.add('in-dlg'); d.prepend(a); }
