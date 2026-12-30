// Garage → Marketplace: spelarna säljer bilar till varandra. Två hopfällbara delar: "Egna annonser" (lägg ut en bil med pris och
// egen text, se och ta bort dina annonser) och "Köp" (alla andra spelares annonser). Bilen följer med med allt som är gjort på den.
// Nätet: MarketBoard i js/net.js. Kontrollen av bilar från nätet: js/market.js.
import { CLASSES } from '../data.js';
import { buildSpec, curve, carById, fmt } from '../engine.js';
import { S, save, nyckel, bilnyckel, sparrad, hogstaPris } from '../state.js';
import { MarketBoard } from '../net.js';
import { adCar, sanitizeCar, doneList, isModel } from '../market.js';
import { U, dd, ddPanel, esc, eur, hex, paintOf, toast, netName, SPARRTXT } from './core.js';
import { pid } from './top.js';
import { partsTable } from './garage.js';
import { render } from '../ui.js';
const PAY = nyckel('marknad', 1000000), BIL = bilnyckel('marknad');

const MKS = { board: null, pending: null, confirm: null, draft: { car: '', price: '', text: '' }, view: new Map() };
const mk = () => (S.mk ||= { ads: {}, sold: [], bought: [] });
const BUY_WAIT = 2800; // så länge köparen väntar på att ett samtidigt köp ska synas innan affären avgörs
const shown = () => U.view === 'garage' && U.gTab === 'mplace';
const carName = (model, cs) => esc(cs?.nick || carById(model).name);
const when = t => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Marknaden kopplas upp när man öppnar Marketplace – och direkt när spelet startar om man har annonser ute,
// så att en såld bil försvinner ur garaget och pengarna kommer in även när man är någon annanstans i spelet.
export function mkBoard() {
  if (!MKS.board) { try { MKS.board = new MarketBoard(() => { mkSync(); if (shown()) render(); }); } catch (e) { } }
  return MKS.board;
}
export function initMarket() {
  document.addEventListener('input', e => { const id = e.target?.id; if (id === 'mkPrice') MKS.draft.price = e.target.value; else if (id === 'mkText') MKS.draft.text = e.target.value; });
  if (Object.keys(mk().ads).length) mkBoard();
  setInterval(() => { if (MKS.board) mkSync(); }, 5000);
}

// ---------- säljarens sida: sålda bilar ut ur garaget, borttagna annonser, annonser som försvunnit från mäklarna läggs ut igen ----------
function mkSync() {
  const B = MKS.board; if (!B) return; const M = mk(), me = pid(); let ch = false;
  for (const [id, a] of Object.entries(M.ads)) {
    const ad = B.ads.get(id), w = B.winner(id);
    // köpt: före en borttagning räknas köpet (samma avgörande som hos köparen, se MarketBoard)
    if (w && w.buyer !== me && (!a.closing || w.bt < a.closing)) { sold(id, a, w); ch = true; continue; }
    if (a.closing) { if (Date.now() > a.closing + 3500) { delete M.ads[id]; if (S.cars[a.model]?.mkAd === id) { delete S.cars[a.model].mkAd; if (!S.cars[S.active]) S.active = a.model; } ch = true; } continue; } // tillbaka i garaget (och vald om man inte har någon annan bil)
    // annonsen saknas eller har ändrats av någon annan: lägg ut vår igen (bara när de sparade meddelandena hunnit komma in)
    if (B.settled && (!ad || (ad.st === 'open' && (ad.seller !== me || ad.price !== a.price))) && Date.now() - (a.rp || 0) > 30000 && S.cars[a.model]) {
      a.rp = Date.now(); B.post({ id, v: 1, seller: me, sname: netName(), price: a.price, text: a.text, model: a.model, car: adCar(S.cars[a.model]), t: a.t }); ch = true;
    }
  }
  if (ch) save();
}
function sold(id, a, w) {
  const fick = PAY(a.price, id, a.model); // högst bilens värde, och högst tre sålda bilar per dygn
  const M = mk(), cs = S.cars[a.model], name = carName(a.model, cs);
  if (cs && cs.mkAd === id) { delete S.cars[a.model]; if (S.active === a.model) S.active = Object.keys(S.cars).find(k => !S.cars[k].mkAd) || Object.keys(S.cars)[0] || null; }
  delete M.ads[id];
  M.sold = [{ model: a.model, name: cs?.nick || carById(a.model).name, price: fick, buyer: w.bname, t: Date.now() }, ...(M.sold || [])].slice(0, 10);
  save(); MKS.board?.clear(id);
  toast(`💰 ${name} är såld till ${esc(w.bname)} för ${eur(fick)} – pengarna har kommit in.`);
  if (!shown()) render();
}

// ---------- vyn ----------
export function marketplace() {
  const B = mkBoard(), on = B?.connected, M = mk(), me = pid();
  const others = B ? [...B.ads.values()].filter(a => a.st === 'open' && a.seller !== me && isModel(a.model)).sort((a, b) => b.t - a.t) : [];
  const nOwn = Object.keys(M.ads).length;
  return `<section class="panel mk-top"><span class="kick">MARKETPLACE</span><h1>Köp och sälj bilar</h1>
    <p class="dim">Sälj dina bilar till andra spelare – med alla delar, inställningar, däck, lack och skador – och köp deras. När någon köper din bil försvinner den ur ditt garage och pengarna kommer in direkt (eller nästa gång du startar spelet).</p>
    <p class="mk-net ${on ? 'ok' : ''}">${on ? `● Ansluten till marknaden · ${others.length} ${others.length === 1 ? 'annons' : 'annonser'} från andra spelare` : '○ Ansluter till marknaden…'}</p></section>
  ${ddPanel('mk-own', `Egna annonser (${nOwn})`, ownBody, { ico: '🏷️', open: true, sub: 'Lägg ut en bil, se och ta bort dina annonser', cls: 'mk-own' })}
  ${ddPanel('mk-buy', `Köp (${others.length})`, () => buyBody(others, on), { ico: '🛒', open: true, sub: 'Alla annonser från andra spelare', cls: 'mk-buy' })}`;
}

function carHead(model, cs, extra = '') {
  const c = carById(model), s = buildSpec(model, cs, cs.tune), k = curve(s);
  return `<div class="oc-h"><span class="oc-sw" style="--c:${hex(paintOf(cs.paint).rgb)}"></span><span class="oc-n"><b>${carName(model, cs)}</b><small>${cs.nick ? esc(c.name) + ' · ' : ''}${CLASSES[s.cls] || CLASSES[c.cls] || ''} · ${fmt(k.hp)} hk · ${fmt(s.mass - 75)} kg · ${fmt(k.kgHp, 1)} kg/hk · #${cs.num}</small></span>${extra}</div>`;
}
const chips = (model, cs) => `<div class="mk-done">${doneList(model, cs).map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
const parts = (key, model, cs) => dd(key, 'Vad som är gjort på bilen', () => partsTable(model, buildSpec(model, cs, cs.tune), cs, false), { ico: '🔩', sub: 'Motor, låda, drivning, däck, trimdelar, besiktning och skick' });

function ownBody() {
  const M = mk(), d = MKS.draft, free = Object.keys(S.cars).filter(id => !S.cars[id].mkAd);
  if (d.car && (!S.cars[d.car] || S.cars[d.car].mkAd)) d.car = '';
  const cs = d.car ? S.cars[d.car] : null;
  let h = `<h3>Ny annons</h3>`;
  if (!free.length) h += `<p class="dim">Alla dina bilar ligger redan ute.</p>`;
  else {
    h += `<div class="row wrap"><span class="lbl">Bil</span>${free.map(id => `<button class="chip ${d.car === id ? 'on' : ''}" data-act="mk-car" data-arg="${id}">${carName(id, S.cars[id])}</button>`).join('')}</div>`;
    if (cs) h += `<div class="ocar mk-ad">${carHead(d.car, cs)}${chips(d.car, cs)}${parts('mk-np:' + d.car, d.car, cs)}</div>`;
    h += `<div class="mk-form"><label><span class="lbl">Pris (𝗋)</span><input id="mkPrice" class="on-in" type="number" inputmode="numeric" min="1" max="1000000" step="10" placeholder="t.ex. 1500" value="${esc(d.price)}"></label>
      <label><span class="lbl">Försäljningstext</span><textarea id="mkText" class="on-in" maxlength="300" rows="3" placeholder="Berätta om bilen: hur den går, vad du har gjort, varför du säljer …">${esc(d.text)}</textarea></label>
      <button class="btn" data-act="mk-post" ${cs ? '' : 'disabled'}>📣 Lägg ut annonsen</button></div>
      <p class="dim small">Bilen säljs med alla delar, inställningar, däck, lack, skador och kända fel. En egen 3D-modell (GLB) följer inte med. Medan annonsen ligger ute kan du inte köra med bilen – ta bort annonsen så får du tillbaka den.</p>`;
  }
  const ads = Object.entries(M.ads).sort((a, b) => b[1].t - a[1].t);
  h += `<h3>Dina annonser</h3>` + (ads.length ? ads.map(([id, a]) => { const c2 = S.cars[a.model];
    return `<div class="ocar mk-ad mine">${c2 ? carHead(a.model, c2, `<b class="mk-price">${eur(a.price)}</b>`) : `<b>${esc(carById(a.model).name)}</b>`}
      ${a.text ? `<p class="mk-text">”${esc(a.text)}”</p>` : ''}<p class="dim small">${a.closing ? 'Annonsen tas bort…' : `Till salu sedan ${when(a.t)}`}</p>
      ${a.closing ? '' : `<button class="btn small ghost danger" data-act="mk-del" data-arg="${id}">Ta bort annonsen</button>`}</div>`; }).join('') : `<p class="dim">Du har inga annonser ute.</p>`);
  if (M.sold?.length) h += `<h3>Sålda bilar</h3><table class="stats">${M.sold.map(x => `<tr><td>${esc(x.name)}</td><td>${eur(x.price)} · ${esc(x.buyer)} · ${when(x.t)}</td></tr>`).join('')}</table>`;
  return h;
}

function buyBody(list, on) {
  const M = mk(), me = pid();
  let h = '';
  if (!list.length) h += `<p class="dim">${on ? 'Inga annonser från andra spelare just nu. Titta in senare – eller lägg ut en egen bil under Egna annonser.' : 'Ansluter till marknaden…'}</p>`;
  for (const a of list) {
    const cs = view(a); if (!cs) continue;
    const own = !!S.cars[a.model], poor = S.money < a.price, pend = MKS.pending?.id === a.id, conf = MKS.confirm === a.id;
    const btn = pend ? `<button class="btn" disabled>⏳ Köper…</button>`
      : own ? `<button class="btn ghost" disabled>Du har redan en ${esc(carById(a.model).name)}</button>`
      : poor ? `<button class="btn ghost" disabled>För lite pengar (du har ${eur(S.money)})</button>`
      : conf ? `<button class="btn" data-act="mk-buy-ok" data-arg="${a.id}">✓ Bekräfta köp för ${eur(a.price)}</button><button class="btn ghost" data-act="mk-cancel">Avbryt</button>`
      : `<button class="btn" data-act="mk-buy" data-arg="${a.id}">Köp för ${eur(a.price)}</button>`;
    h += `<div class="ocar mk-ad">${carHead(a.model, cs, `<b class="mk-price">${eur(a.price)}</b>`)}
      <p class="dim small"><span>Säljare: <b>${esc(a.sname)}</b></span> · <span>Lades ut ${when(a.t)}</span></p>
      ${a.text ? `<p class="mk-text">”${esc(a.text)}”</p>` : ''}${chips(a.model, cs)}${parts('mk-p:' + a.id, a.model, cs)}
      <div class="row wrap">${btn}</div></div>`;
  }
  if (M.bought?.length) h += `<h3>Köpta bilar</h3><table class="stats">${M.bought.map(x => `<tr><td>${esc(x.name)}</td><td>${eur(x.price)} · ${esc(x.seller)} · ${when(x.t)}</td></tr>`).join('')}</table>`;
  return h;
}
// bilen i en annons, kontrollerad (samma kontroll som när den köps) – sparas per annons så att den bara görs en gång
function view(a) { const k = a.id + ':' + a.t; if (!MKS.view.has(k)) MKS.view.set(k, sanitizeCar(a.model, a.car)); return MKS.view.get(k); }

// ---------- köparens sida ----------
function resolve(p) {
  const B = MKS.board, me = pid(), w = B?.winner(p.ad.id), gone = B?.goneT?.get(p.ad.id);
  MKS.pending = null;
  if (!w || w.buyer !== me) { toast('Någon annan hann köpa bilen före dig.'); render(); return; }
  if (gone != null && gone <= w.bt) { B.clear(p.ad.id); toast('Säljaren tog bort annonsen innan ditt köp hann fram.'); render(); return; }
  if (S.cars[p.ad.model] || S.money < p.ad.price) { toast('Köpet gick inte igenom.'); render(); return; } // kan inte hända (kontrollerat innan), men aldrig minus
  S.money -= p.ad.price; S.cars[p.ad.model] = p.car; BIL(p.ad.model); S.active = p.ad.model; U.preview = null;
  const M = mk(); M.bought = [{ model: p.ad.model, name: p.car.nick || carById(p.ad.model).name, price: p.ad.price, seller: p.ad.sname, t: Date.now() }, ...(M.bought || [])].slice(0, 10);
  save(); toast(`🔑 Du köpte ${carName(p.ad.model, p.car)} av ${esc(p.ad.sname)} för ${eur(p.ad.price)}. Den står i garaget som vald bil.`); render();
}

export const ACT_MARKET = {
  'mk-car'(a) { MKS.draft.car = MKS.draft.car === a ? '' : a; },
  'mk-post'() {
    const B = mkBoard(), d = MKS.draft, cs = S.cars[d.car], price = Math.round(+String(document.getElementById('mkPrice')?.value ?? d.price).replace(/\s/g, '').replace(',', '.'));
    const text = String(document.getElementById('mkText')?.value ?? d.text).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300);
    if (!cs || cs.mkAd) { toast('Välj en bil att sälja.'); return; }
    if (!(price >= 1 && price <= 1e6)) { toast('Skriv ett pris mellan 1 och 1 000 000 𝗋.'); return; }
    if (sparrad()) { toast(SPARRTXT); return; }
    const mest = hogstaPris(d.car); if (price > mest) { toast(`Högsta pris för den här bilen är ${eur(mest)} (nypris med alla delar).`); return; }
    if (!B?.connected) { toast('Ingen anslutning till marknaden just nu – försök igen om en stund.'); return; }
    const id = 'a' + Math.random().toString(36).slice(2, 12).padEnd(10, '0'), t = Date.now(), model = d.car;
    if (!B.post({ id, v: 1, seller: pid(), sname: netName(), price, text, model, car: adCar(cs), t })) { toast('Ingen anslutning till marknaden just nu – försök igen om en stund.'); return; }
    mk().ads[id] = { model, price, text, t }; cs.mkAd = id;
    if (S.active === model) S.active = Object.keys(S.cars).find(k => !S.cars[k].mkAd) || null;
    MKS.draft = { car: '', price: '', text: '' }; save();
    toast(`📣 ${carName(model, cs)} ligger ute på Marketplace för ${eur(price)}.`);
  },
  'mk-del'(id) { const a = mk().ads[id]; if (!a || a.closing) return; const B = mkBoard(); a.closing = Date.now(); B?.clear(id); save(); setTimeout(() => { mkSync(); if (shown()) render(); }, 3700); },
  'mk-buy'(id) { MKS.confirm = id; },
  'mk-cancel'() { MKS.confirm = null; },
  'mk-buy-ok'(id) {
    MKS.confirm = null; const B = MKS.board, ad = B?.ads.get(id), me = pid(); if (sparrad()) { toast(SPARRTXT); return; }
    if (MKS.pending || !ad || ad.st !== 'open' || ad.seller === me) { toast('Annonsen finns inte längre.'); return; }
    if (S.cars[ad.model]) { toast(`Du har redan en ${carById(ad.model).name}.`); return; }
    if (S.money < ad.price) { toast('Du har inte tillräckligt med pengar.'); return; }
    const car = sanitizeCar(ad.model, ad.car); if (!car) { toast('Den här annonsen går inte att köpa.'); return; }
    if (!B.connected) { toast('Ingen anslutning till marknaden just nu – försök igen om en stund.'); return; }
    const p = MKS.pending = { id, ad: { ...ad }, car };
    if (!B.claim(ad, me, netName())) { MKS.pending = null; toast('Ingen anslutning till marknaden just nu – försök igen om en stund.'); return; }
    setTimeout(() => resolve(p), BUY_WAIT);
  },
};
