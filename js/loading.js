// Laddningsskärm: affischen (Andersson Motorsport presenterar Rokkikraft) med tips & tricks som byts var 6:e sekund.
// Visas när ett lopp laddas. Stängs när banan och 3D-bilarna är klara (minst några sekunder så att
// man hinner läsa ett tips) – eller tidigare om man trycker när det står "Tryck för att köra".
import { tr } from './i18n.js';
import { loadEvent, poster } from './theme.js';
import { modelLoads, loadStats } from '../graphics/assets/ModelLoader.js';

// allt som laddas via three.js (texturer och bilder, även de som 3D-modellerna har med sig) räknas också
const TX = { pending: 0, started: 0, done: 0 };
function hookTextures() { const M = window.THREE?.DefaultLoadingManager; if (!M || M.__rk) return; M.__rk = 1;
  const s = M.itemStart.bind(M), e = M.itemEnd.bind(M); M.itemStart = u => { TX.pending++; TX.started++; s(u); }; M.itemEnd = u => { TX.pending = Math.max(0, TX.pending - 1); TX.done++; e(u); }; }
hookTextures();
export const pendingLoads = () => modelLoads() + TX.pending;
const counts = () => { const m = loadStats(); return { s: m.started + TX.started, f: m.finished + TX.done }; };

// breda bilder (16:9) för liggande skärm och dator, kvadratiska för stående telefon – en ny vid varje laddning (tools/event/basbilder.py).
// Under ett event visas eventets egen affisch i stället (assets/loading/ev/, tools/event/affischer.py).
const WIDES = [1, 2, 3, 4, 5].map(n => ({ img: `assets/loading/poster-wide${n}.jpg`, sq: `assets/loading/poster-sq${n}.jpg`, blur: `assets/loading/poster-wide${n}-blur.jpg` }));
const art = () => { const ev = loadEvent(); return ev ? { img: poster(ev.id), sq: poster(ev.id, 'p'), blur: poster(ev.id, 't'), ev } : WIDES[wi]; };
let wi = Math.floor(Math.random() * WIDES.length); // bilden som visas vid nästa laddning

export const TIPS = [
  'Jokern (lisälenkki) ska köras en gång varje heat – ta den på det varv där du tappar minst tid.',
  { k: 'Handbromsen (mellanslag) vrider runt bilen i snäva kurvor. Släpp den innan du ger gas igen.', t: 'Handbromsen (HAND-knappen) vrider runt bilen i snäva kurvor. Släpp den innan du ger gas igen.' },
  'Bakhjulsdrivna bilar sladdar på gasen. Mata på gasen försiktigt ut ur kurvan så kommer du snabbare framåt.',
  'Karosskadorna följer med till nästa lopp och tar grepp, styrning och effekt. Rikta plåtarna gratis under Garage → Bilens skick.',
  'Begagnade bilar kan ha dolda fel. Låt en mekaniker undersöka bilen under Garage → Bilens skick innan du tävlar.',
  'Däcktryck, fälgar och däcksatser ställer du in under Garage → Däck. Prova ändringarna på ett träningsheat.',
  'Fjädring, växellåda och bromsar ställer du in under Garage → Bilinställningar.',
  { k: 'Byt kamera med C. Förarplatsen ger bäst känsla, jaktkameran bäst överblick.', t: 'Byt kamera med kameraknappen uppe på skärmen. Förarplatsen ger bäst känsla, jaktkameran bäst överblick.' },
  { k: 'Fastnat eller vänt åt fel håll? Tryck R så ställs bilen tillbaka på banan.', t: null },
  { k: 'Stäng av automatväxlingen och växla själv med E och Q – då håller du varvtalet uppe genom kurvorna.', t: null },
  'Utan ABS låser hjulen vid full broms och bilen går rakt fram. Bromsa innan kurvan, inte i den.',
  { k: 'Vindrutetorkarna slår du på med V när det regnar eller dammar.', t: 'Vindrutetorkarna slår du på med torkarknappen uppe på skärmen när det regnar eller dammar.' },
  { k: 'Tryck T för telemetri: varvtal, gaspådrag och vad motorn gör just nu.', t: 'Tryck på TELEMETRI uppe på skärmen för att se varvtal, gaspådrag och vad motorn gör just nu.' },
  'Med framhjulsdrift tävlar bilen i Vetari, med bakhjulsdrift i Kardaani. Välj drivning under Marknad → Trimdelar.',
  'Fyrhjulsdrift är bara tillåten i Super. Kitet ligger kvar i förrådet om du byter tillbaka.',
  'I säsongen körs lördagsklasserna kl. 12–18 och söndagsklasserna kl. 18–24 varje dag. Super körs i båda passen.',
  'Bara en ettapokal per klass och dag: vinner flera sina heat avgör den snabbaste totaltiden.',
  { k: 'Under Race just nu kan du titta på dem som kör live. Tryck G för att flyga fritt runt banan.', t: 'Under Race just nu kan du titta på dem som kör live – och flyga fritt runt banan med Flyg fritt.' },
  'Ge bilen ett smeknamn och skriv in ditt team – det syns i resultatlistorna och i Data.',
  'Efter en säsongsdag visar knappen Data alla heat, tider och placeringar.',
  'Lättare bil går snabbare – men förardörren får aldrig lättas enligt reglerna.',
  'Sidokontakt är tillåten i rokkiralli, men hårda smällar ger skador som följer med bilen.',
  'I tidskörningen kör du mot ditt eget bästa varv – kör ikapp spöket för nytt rekord.',
  'Spela online med kompisar – heaten körs live mot riktiga förare.',
  'Välj musik i rullgardinsmenyn högst upp. Låten du väljer går på repeat.',
];

// tips med tangenter har en egen text för pekskärmar (t = null: visas inte på pekskärm, det finns ingen knapp för det)
const touch = () => matchMedia('(pointer: coarse)').matches;
const tipText = x => typeof x === 'string' ? x : touch() ? x.t : x.k;
let order = [], at = 0;
const evTips = ev => [`${ev.gold} dyker upp en gång per lopp i ${ev.name} – håll utkik längs bankanten.`, 'Dagens första eventlopp ger dubbla poäng.', 'Föremålen kommer tillbaka varje varv. Missade du ett? Ta det nästa gång.', `Kör ${ev.name} och lås upp en lack som bara finns i eventet.`];
let evTurn = 0;
function nextTip() { const ev = loadEvent(); if (ev && evTurn++ % 2 === 0) { const L = evTips(ev); return L[(evTurn >> 1) % L.length]; } for (let n = 0; n < TIPS.length * 2; n++) { if (at >= order.length) { order = TIPS.map((_, i) => i).sort(() => Math.random() - 0.5); at = 0; } const t = tipText(TIPS[order[at++]]); if (t) return t; } return ''; }
const T = s => tr(s) ?? s;
// full adress: en url() i en CSS-variabel räknas annars från stilmappen (css/) där variabeln används
const abs = u => new URL(u, document.baseURI).href;

// laddar affischen i förväg så att den syns direkt när loppet startar (bara den bild som visas nästa gång, inte alla)
const landscape = () => matchMedia('(orientation: landscape)').matches;
export function preloadPoster() { const w = art(); for (const s of [landscape() ? w.img : w.sq, w.blur]) { const i = new Image(); i.src = s; } }

// title = vad som laddas (t.ex. "Träningsheat"), sub = banan. Returnerar { done(), close(), onClose }.
// Skärmen står kvar tills allt har laddats till 100 % (inga filer kvar att ladda och den som öppnade den har sagt done()).
// stall = sekunder utan något framsteg alls innan den ändå stängs (t.ex. om nätet har dött), så att man inte fastnar för evigt.
export function showLoading({ title = '', sub = '', state = 'Laddar banan och bilarna…', min = 2600, stall = 120, auto = false } = {}) {
  hookTextures();
  document.getElementById('rkLoad')?.remove();
  const W = art(); wi = (wi + 1) % WIDES.length;
  const el = document.createElement('div'); el.id = 'rkLoad'; el.className = 'rk-load';
  el.innerHTML = `<div class="rl-bg" style="--bg:url(${abs(W.blur)});--bgw:url(${abs(W.blur)})"></div>
    <div class="rl-art"><picture><source media="(orientation: landscape)" srcset="${W.img}"><img class="rl-poster" src="${W.sq}" alt="Rokkikraft – Folkrace & Gravel Racing by Andersson Motorsport"></picture></div>
    <div class="rl-panel">${W.ev ? '<div class="rl-ev"></div>' : ''}<div class="rl-what"><b></b><span></span></div>
      <div class="rl-tip"><span class="rl-kick"></span><p></p></div>
      <div class="rl-bar"><i></i></div><div class="rl-state"></div></div>`;
  const q = s => el.querySelector(s);
  q('.rl-what b').textContent = T(title || 'Laddar'); q('.rl-what span').textContent = sub ? T(sub) : '';
  if (W.ev) q('.rl-ev').textContent = `${W.ev.ico} ${T(W.ev.name)}`;
  q('.rl-kick').textContent = T('💡 Tips & tricks'); q('.rl-state').textContent = T(state);
  document.body.appendChild(el);
  // följ den synliga delen av skärmen (om sidan är inzoomad eller lite bredare än telefonen hamnar inget utanför)
  const vv = window.visualViewport, fit = () => { if (vv) Object.assign(el.style, { left: vv.offsetLeft + 'px', top: vv.offsetTop + 'px', width: vv.width + 'px', height: vv.height + 'px', right: 'auto', bottom: 'auto' }); };
  fit(); vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
  const tipEl = q('.rl-tip p'), showTip = () => { tipEl.classList.remove('in'); void tipEl.offsetWidth; tipEl.textContent = T(nextTip()); tipEl.classList.add('in'); };
  showTip();
  setTimeout(preloadPoster, 4000); // nästa bild i förväg medan den här visas
  const t0 = performance.now(), base = counts(); let quiet = 0, closed = false, lastF = base.f, lastT = t0, shown = 0;
  const bar = q('.rl-bar i'), st = q('.rl-state');
  const api = {
    ready: false, onClose: null,
    done() { api.ready = true; },
    close() { if (closed) return; closed = true; clearInterval(iv); clearInterval(tipIv); vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); el.classList.add('out'); setTimeout(() => el.remove(), 450); const f = api.onClose; api.onClose = null; f?.(); },
  };
  const tipIv = setInterval(showTip, 6500);
  const iv = setInterval(() => {
    const now = performance.now(), age = now - t0, pend = pendingLoads(), idle = api.ready && pend === 0; quiet = idle ? quiet + 1 : 0;
    const c = counts(), tot = c.s - base.s, dn = Math.min(tot, c.f - base.f); if (c.f !== lastF) { lastF = c.f; lastT = now; }
    // procent: färdiga filer av alla som har börjat laddas sedan skärmen öppnades (100 % först när allt är klart)
    const pct = idle ? 100 : Math.min(99, tot ? Math.floor(dn / tot * 100) : 0); shown = Math.max(shown, pct);
    if (bar) { bar.style.width = shown + '%'; bar.style.animation = 'none'; }
    if (!el.classList.contains('ready')) st.textContent = `${T(state)} ${shown} %`;
    if (quiet >= 3 && !el.classList.contains('ready')) { el.classList.add('ready'); st.textContent = auto ? T('Klart') : T('Klart – tryck för att köra'); }
    if ((quiet >= 3 && age >= min) || (api.ready && now - lastT > stall * 1000)) api.close();
  }, 150);
  el.addEventListener('pointerdown', () => { if (el.classList.contains('ready')) api.close(); });
  return api;
}
