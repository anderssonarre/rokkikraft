// Huvudmenyn.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { curve, carById, fmt, formatCarNum } from '../engine.js';
import { S, activeCar } from '../state.js';
import { carNick, currentInsp, ddPanel, esc, eur, hex, paintOf, plate } from './core.js';
import { modeRows, nextCard, tile } from './hub.js';
import { isMaster } from './karriarmal.js';
import { ON } from './online.js';
import { statsPanel, xpLevel, xpPanel } from './tavling.js';
import { introBanner } from './intro.js';
import { ACH, hasAch } from './prestationer.js';
import { LANGS, getLang } from '../i18n.js';

// ---------- meny ----------
// lägesväljaren högst upp (som Battle Royale / Save the World): Rokkikraft och Rokkiralli Garage, två program i samma spel
const modeSwitch = () => `<div class="mode-sw" role="tablist" data-noi18n><button class="on" role="tab" aria-selected="true">🏁 ROKKI<em>KRAFT</em></button><button role="tab" aria-selected="false" data-act="mode" data-arg="garage">🔧 ROKKIRALLI <em>GARAGE</em></button></div>`;
export function menu() {
  if (!activeCar()) return `${modeSwitch()}<section class="hero"><div class="hero-l"><span class="kick">INGEN BIL I GARAGET</span><h1>Rokki<em>kraft</em></h1><p>${Object.keys(S.cars).length ? 'Din bil ligger ute på Marketplace. Köp en till bil eller ta bort annonsen för att fortsätta tävla' : 'Din bil har sålts. Köp en ny bil för att fortsätta tävla'} – du har <b>${eur(S.money)}</b>.</p>
    <div class="row"><button class="btn" data-act="go" data-arg="garage">🚗 Till bilhandeln</button><button class="btn ghost" data-act="go" data-arg="settings">⚙ Inställningar</button></div></div></section>`;
  const insp = currentInsp(), k = curve(insp.spec), car = carById(S.active), cs = activeCar(), numStr = formatCarNum(cs.num, insp.cls), xl = xpLevel();
  const title = isMaster() ? '👑 Rokkimästare' : `Nivå ${xl}`;
  return `${modeSwitch()}${nextCard()}
    <section class="hero hero2"><div class="hero-r"><div id="menuShow" class="menu-show"></div><div class="hero-plate">${plate(numStr, hex(paintOf(cs.paint).rgb), cs.bw)}</div></div>
      <button class="hero-b" data-act="go" data-arg="garage"><span><b>${esc(carNick(S.active) || car.name)}</b><small>#${numStr} · ${insp.rules.name} · ${fmt(k.hp)} hk</small></span><em class="${insp.ok ? 'ok' : 'no'}">${insp.ok ? '✓ Redo' : '⚠ Inte redo'}</em></button></section>
    ${modeRows()}
    <div class="tiles2">${tile('play', '⚡', 'Snabbstart', 'Välj bana och kör direkt')}${tile('online', '🌐', 'Online', ON.room ? `Rum ${ON.room.code}` : 'Rum och topplista')}${tile('dag', '📅', 'Dagens utmaning', 'Samma bil för alla')}${tile('prest', '🏅', 'Prestationer', `${ACH.filter(a => hasAch(a[0])).length} av ${ACH.length} klara`)}</div>
    ${introBanner()}${ddPanel('m-stat', 'Din nivå och statistik', () => xpPanel() + statsPanel(), { ico: '⭐', sub: title, cls: 'mstat' })}
    <div class="row langs" data-noi18n>${LANGS.map(([k, n]) => `<button class="chip s ${getLang() === k ? 'on' : ''}" data-act="lang" data-arg="${k}" title="${n}">${{ sv: '🇸🇪 SV', fi: '🇫🇮 FI', en: '🇬🇧 EN' }[k]}</button>`).join('')}</div>`;
}
