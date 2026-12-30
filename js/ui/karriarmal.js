// Karriärens mål och belöningar: varje serie har ett poängmål. När målet är nått hämtar man ett delpaket (trimdelar som monteras på
// den valda bilen) och en slant. Delar bilen redan har, eller som inte är tillåtna i dess klass, betalas ut i pengar i stället.
import { CAREER, UPG } from '../data.js';
import { checkInspection, carById, fmt } from '../engine.js';
import { S, save, nyckel, bilnyckel, activeCar } from '../state.js';
import { U, eur, levelOpen, levelPts, toast, topLevel } from './core.js';
const PAY = nyckel('karriärmål', 12000), BIL = bilnyckel('karriärmål');

export const GIFTS = [
  { ico: '🧰', name: 'Startpaketet', txt: 'sportfilter, avgasrör och större kylare', parts: { insug: 1, avgas: 1, kyl: 1 }, money: 500 },
  { ico: '🛞', name: 'Greppaketet', txt: 'nya däck, styvare fjädring och bättre bromsar', parts: { dack: 1, fjad: 1, broms: 1 }, money: 1000 },
  { ico: '🔥', name: 'Motorpaketet', txt: 'motorprogram, sportkam och portat insug', parts: { chip: 1, kam: 1, insug: 2 }, money: 2000 },
  { ico: '👑', name: 'Mästarpaketet', txt: 'racekam, extraktorgrenrör, bästa däcken och titeln Rokkimästare', parts: { kam: 2, avgas: 2, dack: 2 }, money: 5000 },
];
export const goalOf = li => CAREER[li + 1]?.need ?? 60; // poängen som behövs för att klara serien (= låsa upp nästa)
export const lvlDone = li => levelOpen(li) && levelPts(li) >= goalOf(li);
const got = li => !!S.career.gift?.[CAREER[li].id];
export const giftReady = () => { const i = CAREER.findIndex((_, li) => lvlDone(li) && !got(li)); return i < 0 ? null : i; };
export const giftState = li => got(li) ? 'got' : lvlDone(li) ? 'ready' : 'wait';
export const isMaster = () => got(3);
// nästa tävling: den första okörda i högsta öppna serien, annars den man fick minst poäng i (så att målet går att nå)
export function nextRace() { const li = topLevel(), E = CAREER[li].events, e = E.find(e => !S.career.res[e.id]) || [...E].sort((a, b) => S.career.res[a.id].pts - S.career.res[b.id].pts)[0]; return { li, L: CAREER[li], e, again: !!S.career.res[e.id] }; }

export const ACT_KARRIARMAL = {
  'karr-gava'(a) {
    const li = +a, g = GIFTS[li], cs = activeCar(); if (!g || !cs || !lvlDone(li) || got(li)) return;
    let money = g.money; const on = [], upg0 = { ...cs.upg };
    for (const [id, n] of Object.entries(g.parts)) { const u = UPG.find(x => x.id === id), have = cs.upg[id] || 0, val = u.levels.slice(0, n).reduce((s, l) => s + l.price, 0) - u.levels.slice(0, Math.min(have, n)).reduce((s, l) => s + l.price, 0);
      if (have >= n) { money += u.levels[n - 1].price; continue; }
      const was = checkInspection(S.active, cs, S.driverCls).issues.length; cs.upg[id] = n; if (checkInspection(S.active, cs, S.driverCls).issues.length > was) { if (have) cs.upg[id] = have; else delete cs.upg[id]; money += val; } else on.push(u.levels[n - 1].name); }
    if (!PAY(money, CAREER[li].id)) { cs.upg = upg0; toast('Belöningen går inte att hämta just nu.'); return; } // redan hämtad, eller inga körda lopp (Rokkivakten)
    (S.career.gift ||= {})[CAREER[li].id] = 1; BIL(S.active); save(); U.toastMs = 5200;
    toast(`${g.ico} ${g.name}: ${on.length ? `${on.length} delar monterade på ${carById(S.active).name} och ` : ''}+${eur(money)}`);
  },
};
export const giftLine = li => { const g = GIFTS[li]; return `${g.ico} <span>${g.name}</span> + ${fmt(g.money)} 𝗋`; };
