// Huvudmenyn.
// (Del av menysystemet – se js/ui.js för render() och åtgärderna.)
import { curve, carById, fmt, formatCarNum } from '../engine.js';
import { S, activeCar, bodyOf } from '../state.js';
import { LESSONS } from '../motorskola.js';
import { currentInsp, esc, eur, hex, paintOf, plate, topLevel } from './core.js';
import { ON } from './online.js';
import { statsPanel, xpPanel } from './tavling.js';
import { introBanner } from './intro.js';
import { ACH, hasAch } from './prestationer.js';
import { LANGS, getLang } from '../i18n.js';
import { seasonCard } from './sasong.js';
import { eventCard } from './handelse.js';

// ---------- meny ----------
// lägesväljaren högst upp (som Battle Royale / Save the World): Rokkikraft och Rokkiralli Garage, två program i samma spel
const modeSwitch = () => `<div class="mode-sw" role="tablist" data-noi18n><button class="on" role="tab" aria-selected="true">🏁 ROKKI<em>KRAFT</em></button><button role="tab" aria-selected="false" data-act="mode" data-arg="garage">🔧 ROKKIRALLI <em>GARAGE</em></button></div>`;
export function menu() {
  if (!activeCar()) return `${modeSwitch()}<section class="hero"><div class="hero-l"><span class="kick">INGEN BIL I GARAGET</span><h1>Rokki<em>kraft</em></h1><p>${Object.keys(S.cars).length ? 'Din bil ligger ute på Marketplace. Köp en till bil eller ta bort annonsen för att fortsätta tävla' : 'Din bil har sålts. Köp en ny bil för att fortsätta tävla'} – du har <b>${eur(S.money)}</b>.</p>
    <div class="row"><button class="btn" data-act="go" data-arg="garage">🚗 Till bilhandeln</button><button class="btn ghost" data-act="go" data-arg="settings">⚙ Inställningar</button><button class="btn ghost" data-act="go" data-arg="komp">📖 Kompendium</button></div></div></section>`;
  const insp = currentInsp(), s = insp.spec, k = curve(s), car = carById(S.active), cs = activeCar();
  const owned = Object.keys(S.cars).length, parts = Object.values(S.cars).reduce((a, c) => a + Object.values(c.upg).reduce((x, y) => x + y, 0), 0);
  const numStr = formatCarNum(cs.num, insp.cls), sc = seasonCard();
  const btn = (arg, icon, tag, title, sub, cls) => `<button class="mcard ${cls}" data-act="go" data-arg="${arg}"><div class="mc-top"><span class="mc-ico">${icon}</span><span class="mc-tag">${tag}</span></div><strong>${title}</strong><span>${sub}</span></button>`;
  return `${modeSwitch()}${eventCard()}<section class="hero"><div class="hero-l"><span class="kick">ROKKIRALLI RY SÄÄNTÖKIRJA 21.04.2026</span><h1>Rokki<em>kraft</em></h1>
      <p>Bygg enligt officiella reglementet (kaaret med två dörrsträvor, Nascar-verkko, keulan vahvistus innanför rambenen, max 110 dB), välj klass och kör på bl.a. Tammisaari (Grabbskogin Rata) och Rantasalmi (RUA).</p>
      <div class="pills"><div><span>Aktiv bil & klass</span><b>${car.name}</b><small>#${numStr} · ${insp.rules.name} (${insp.ok ? '✓ Katsastettu' : '⚠ Ej godkänd'})</small></div>
        <div><span>Effekt</span><b>${fmt(k.hp)} hk</b><small>${fmt(k.peakP.P, 1)} kW @ ${fmt(k.peakP.rpm)}</small></div>
        <div><span>Moment · Ljud</span><b>${fmt(k.peakT.T)} Nm</b><small>${k.db4500} dB @ 4 500 rpm (max 110)</small></div>
        <div class="${k.kgHp < 5 ? 'good' : k.kgHp > 7 ? 'bad' : ''}"><span>Vikt/effekt</span><b>${fmt(k.kgHp, 1)} kg/hk</b><small>${fmt(s.mass)} kg (reg. ${fmt(s.regMass)} kg)</small></div></div>
      <div class="row langs" data-noi18n style="margin-top:10px;gap:6px">${LANGS.map(([k, n]) => `<button class="chip s ${getLang() === k ? 'on' : ''}" data-act="lang" data-arg="${k}" title="${n}">${{ sv: '🇸🇪 SV', fi: '🇫🇮 FI', en: '🇬🇧 EN' }[k]}</button>`).join('')}</div></div>
    <div class="hero-r"><div id="menuShow" class="menu-show"></div><div class="hero-plate">${plate(numStr, hex(paintOf(cs.paint).rgb), cs.bw)}</div>${bodyOf(cs) ? `<button class="dmg-tag" data-act="go" data-arg="skick">🔨 Karossen ${Math.round(bodyOf(cs).dmg)} % skadad – rikta i garaget</button>` : ''}</div></section>
    <nav class="mgrid">
      ${btn('play', '🏁', `Nivå ${topLevel() + 1}/4`, 'Spela', 'Snabbstart, karriär, dagens utmaning och åskådare live', 'c1')}
      ${btn('sasong', '📆', sc.tag, 'Säsong', sc.sub, 'c4')}
      ${btn('online', '🌐', ON.room ? `Rum ${ON.room.code}` : 'Rumskod', 'Online', 'Skapa eller gå med i rum och kör mot kompisar', 'c5')}
      ${btn('garage', '🔧', `${owned} ${owned === 1 ? 'bil' : 'bilar'} · ${parts} ${parts === 1 ? 'del' : 'delar'}`, 'Garage', 'Bilar och delar, marknad, besiktning, lack och trimning', 'c3')}
      ${btn('top', '🌍', 'Alla spelare', 'Global topplista', 'Speltid, lopp och segrar för alla som spelar', 'c5')}
      ${btn('prest', '🏅', `${ACH.filter(a => hasAch(a[0])).length}/${ACH.length}`, 'Prestationer', 'Mål som ger pengar – vinn rent, jokern, alla banor …', 'c2')}
      ${btn('skola', '🎓', `${LESSONS.filter(l => (S.skola?.[l.id]?.ok || 0) >= 5).length}/${LESSONS.length} klara`, 'Motorskola', 'Motorteknik, kompendium & regler och räknebänken', 'c2')}
      ${btn('settings', '⚙️', esc(S.name || 'Du'), 'Inställningar', 'Namn, kontroller, ljud, grafik och upplösning', 'c6')}
    </nav>
    ${introBanner()}${xpPanel()}${statsPanel()}`;
}
