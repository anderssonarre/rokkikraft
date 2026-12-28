// Onlinespel med rumskod – utan egen server.
// Spelet är en statisk sajt, så rummen går via publika MQTT-mäklare över WebSocket (TLS). Varje rum är ett
// ämne (topic) som alla i rummet prenumererar på. Värden (den som skapade rummet) äger rumsinställningar,
// startsignal, AI-bilar och slutresultat; varje spelare simulerar sin egen bil och skickar dess läge ~12 ggr/s.
// Flera mäklare används parallellt: allt skickas till alla anslutna och dubbletter filtreras bort.

import { openMsg, signMsg, kid } from './identity.js';
export const PROTO = 1;
const DEFAULT_BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // inga 0/O/1/I som går att förväxla
export const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const rid = () => Math.random().toString(36).slice(2, 10);

// ?broker=… får bara välja bland de kända mäklarna (en länk ska inte kunna koppla spelet till en främmande server)
function brokers() {
  try { const q = new URLSearchParams(location.search).get('broker'); if (q) { const L = q.split(',').filter(u => DEFAULT_BROKERS.includes(u)); if (L.length) return L; } } catch (e) { }
  return DEFAULT_BROKERS;
}

// ---------- skydd mot elak data från nätet ----------
// Allt som kommer in via mäklarna kan vara skickat av vem som helst. Därför tvättas varje meddelande innan spelet ser det:
// tecken som kan bli HTML/kod i sidan (< > " ' `) byts mot ofarliga lika-tecken, styrtecken tas bort, nycklar som
// __proto__ släpps, och djup, längd och storlek begränsas. Då kan ett namn eller en chattrad aldrig köra kod hos någon annan.
const SAFE = { '<': '‹', '>': '›', '"': '”', "'": '’', '`': '´' };
export const clean = (v, n = 400) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, '').replace(/[<>"'`]/g, c => SAFE[c]).slice(0, n);
const BADKEY = new Set(['__proto__', 'constructor', 'prototype']);
export function scrub(v, d = 0) {
  if (typeof v === 'string') return clean(v, 2000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || typeof v === 'boolean') return v;
  if (d > 10) return null;
  if (Array.isArray(v)) return v.slice(0, 5000).map(x => scrub(x, d + 1));
  if (typeof v === 'object') { const o = {}; let n = 0; for (const k of Object.keys(v)) { if (BADKEY.has(k) || ++n > 400) continue; o[clean(k, 60)] = scrub(v[k], d + 1); } return o; }
  return null;
}
const MAX_MSG = 256 * 1024, MAX_LIST = 3000; // största meddelande (byte) och största topplista/närvarolista
const okId = v => typeof v === 'string' && /^[a-z0-9]{3,24}$/i.test(v);
const num = (v, lo, hi) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo; };

// ---------- minimal MQTT 3.1.1-klient (CONNECT, SUBSCRIBE, PUBLISH QoS 0, PING) ----------
const str = s => { const b = enc.encode(s), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
function packet(type, ...parts) {
  let len = 0; for (const p of parts) len += p.length;
  const head = [type]; let l = len; do { let d = l % 128; l = Math.floor(l / 128); if (l > 0) d |= 128; head.push(d); } while (l > 0);
  const o = new Uint8Array(head.length + len); o.set(head, 0); let at = head.length; for (const p of parts) { o.set(p, at); at += p.length; }
  return o;
}

class Mqtt {
  // watch = rummets länkar: en tyst länk (inga meddelanden på 9 s, inte ens våra egna) räknas som död och kopplas upp på nytt
  constructor(url, topic, onMsg, onState, watch = false, signed = false) {
    this.signed = !!signed; // signerade tavlor: bara meddelanden med rätt signatur släpps in (js/identity.js)
    if (signed) { this.good = signed.good; this.peers = signed.peers; this.peers.push(this); this.bad = new Set(); this.healT = new Map(); }
    this.url = url; this.topic = topic; this.onMsg = onMsg; this.onState = onState; this.open = false; this.dead = false; this.buf = new Uint8Array(0); this.retry = 0; this.rx = Date.now();
    this.connect();
    // nätet tillbaka (t.ex. mobilen bytte från wifi till 4G): försök direkt i stället för att vänta på nästa backoff
    this.onl = () => { if (!this.dead && !this.open) { clearTimeout(this.rt); this.retry = 0; this.connect(); } };
    this.offl = () => { try { this.ws?.close(); } catch (e) { } };
    try { window.addEventListener('online', this.onl); window.addEventListener('offline', this.offl); } catch (e) { }
    if (watch) this.wd = setInterval(() => { if (this.open && Date.now() - this.rx > 9000) { this.rx = Date.now(); try { this.ws.close(); } catch (e) { } } }, 2000);
  }
  connect() {
    if (this.dead) return;
    let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { this.again(); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.buf = new Uint8Array(0);
    ws.onopen = () => ws.send(packet(0x10, str('MQTT'), new Uint8Array([4, 2, 0, 30]), str('rk' + rid() + rid())));
    ws.onmessage = e => { this.rx = Date.now(); this.feed(new Uint8Array(e.data)); };
    ws.onclose = () => { if (this.ws !== ws) return; const was = this.open; this.open = false; clearInterval(this.ping); if (was) this.onState(); this.again(); };
    ws.onerror = () => { try { ws.close(); } catch (e) { } };
  }
  again() { if (this.dead) return; clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), Math.min(8000, 800 * 2 ** this.retry++)); }
  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf, 0); b.set(chunk, this.buf.length); let at = 0;
    for (;;) {
      if (b.length - at < 2) break;
      let len = 0, mul = 1, p = at + 1, ok = false;
      while (p < b.length) { const d = b[p++]; len += (d & 127) * mul; mul *= 128; if (!(d & 128)) { ok = true; break; } }
      if (!ok || b.length - p < len) break;
      this.handle(b[at] >> 4, b.subarray(p, p + len)); at = p + len;
    }
    this.buf = b.slice(at);
  }
  handle(type, body) {
    if (type === 2) { // CONNACK
      if (body[1] !== 0) { try { this.ws.close(); } catch (e) { } return; }
      this.ws.send(packet(0x82, new Uint8Array([0, 1]), str(this.topic), new Uint8Array([0])));
      clearInterval(this.ping); const ws = this.ws; this.ping = setInterval(() => { if (ws.readyState === 1) ws.send(new Uint8Array([0xC0, 0])); }, 20000);
    } else if (type === 9) { this.open = true; this.retry = 0; this.onState(); } // SUBACK
    else if (type === 3) { if (body.length > MAX_MSG) return; const tl = (body[0] << 8) | body[1];
      if (this.signed) { const top = dec.decode(body.subarray(2, 2 + tl)), raw = body.slice(2 + tl); let m = null; try { m = JSON.parse(dec.decode(raw)); } catch (e) { }
        openMsg(top, m).then(o => { if (!o) { this.bad.add(top); this.heal(top); return; } this.good.set(top, raw); for (const l of this.peers) if (l.bad.has(top)) l.heal(top); const tr = typeof o.tr === 'string' && o.tr.length <= 60000 && /^[A-Za-z0-9+/=]*$/.test(o.tr) ? o.tr : null; delete o.tr; const c = scrub(o); if (tr) c.tr = tr; this.onMsg(c); }).catch(() => { }); return; }
      try { this.onMsg(scrub(JSON.parse(dec.decode(body.subarray(2 + tl))))); } catch (e) { } } // tvättas innan spelet ser det
  }
  // Mäklarna är öppna: någon kan skriva skräp över en annan förares resultat. Alla som har det signerade originalet lägger tillbaka det.
  heal(top) { const raw = this.good.get(top), h = this.healT.get(top) || { n: 0, t: 0 }; if (!raw || h.t > Date.now() || h.n >= 12) return; h.n++; const w = 400 + Math.random() * 1600; h.t = Date.now() + w + 4000; this.healT.set(top, h);
    setTimeout(() => { if (this.dead) return; this.bad.delete(top); this.send(packet(0x31, str(top), this.good.get(top))); }, w); }
  send(bytes) { if (this.open && this.ws.readyState === 1 && this.ws.bufferedAmount < 60000) this.ws.send(bytes); }
  close() { this.dead = true; clearInterval(this.ping); clearInterval(this.wd); try { window.removeEventListener('online', this.onl); window.removeEventListener('offline', this.offl); } catch (e) { } clearTimeout(this.rt); try { this.ws.close(); } catch (e) { } }
}

// ---------- rum ----------
export class Room {
  // me = { name, car } · car = { spec, paint, bw, num, model, hp, cls }
  constructor({ code, host, me, onChange }) {
    this.code = code; this.isHost = !!host; this.id = rid(); this.me = me; this.onChange = onChange || (() => { });
    this.status = 'connecting'; // connecting | lobby | race | notfound | closed
    this.members = host ? [{ id: this.id, name: me.name, car: me.car, host: 1 }] : [];
    this.cfg = { track: 'tammisaari', laps: 3, ai: 2, joker: 0, diff: 75, weather: 'sol', perStart: 6 };
    this.live = {}; // pågående heat: { grid, cfg, lead, goAt, ready, done, order }
    this.offset = 0; this.rtt = Infinity; this.seen = new Map(); this.last = new Map(); this.n = 0; this.hostSeen = Date.now(); this.race = null; this.lastResult = null; this.hostId = host ? this.id : null;
    this.topicBytes = str(`rokkikraft/p${PROTO}/${code}`);
    this.links = brokers().map(u => new Mqtt(u, `rokkikraft/p${PROTO}/${code}`, m => this.recv(m), () => this.linkState(), true));
    this.t0 = Date.now();
    this.tick = setInterval(() => this.beat(), 1000);
    this.unload = () => this.leave(); window.addEventListener('pagehide', this.unload);
  }
  get connected() { return this.links.filter(l => l.open).length; }
  now() { return Date.now() + this.offset; } // värdens klocka
  send(o) { o.f = this.id; o.n = ++this.n; const bytes = packet(0x30, this.topicBytes, enc.encode(JSON.stringify(o))); for (const l of this.links) l.send(bytes); }
  linkState() {
    const up = this.connected > 0;
    if (up && this.wasDown && !this.isHost) { this.hostSeen = Date.now(); this.hello(); this.send({ k: 'pg', t0: Date.now() }); } // tillbaka efter avbrott: hälsa direkt
    if (up && this.wasDown && this.race) this.race.netBack?.();
    if (!up && !this.wasDown && this.race) this.race.netDown?.();
    this.wasDown = !up;
    if (this.status === 'connecting' && this.connected) {
      if (this.isHost) { this.status = 'lobby'; this.sendRoom(); }
      else { this.hello(); this.joinT = Date.now(); }
    }
    this.onChange();
  }
  hello() { this.send({ k: 'hi', name: this.me.name, car: this.me.car, again: this.me.again || 0 }); }
  sendRoom() {
    // avslutade heat skickas med, så att den som tappat nätet under målgången ändå får resultatet när den är tillbaka
    const ends = {}; for (const [h, L] of Object.entries(this.live)) if (L.done && L.order) ends[h] = L.order;
    this.send({ k: 'room', cfg: this.cfg, m: this.members, st: this.status, ht: Date.now(), ends });
  }
  setCfg(p) { if (!this.isHost) return; Object.assign(this.cfg, p); this.sendRoom(); this.onChange(); }
  setMe(me) { this.me = me; if (this.isHost) { const m = this.members.find(x => x.id === this.id); if (m) { m.name = me.name; m.car = me.car; } this.sendRoom(); } else this.hello(); }
  beat() {
    const now = Date.now(); this.bn = (this.bn || 0) + 1;
    if (!this.connected) { if (this.status === 'connecting' && now - this.t0 > 12000) { this.status = 'offline'; this.onChange(); } return; }
    if (this.status === 'offline') { this.status = 'connecting'; this.linkState(); }
    if (this.isHost) {
      let ch = false;
      this.members = this.members.filter(m => { const ok = m.id === this.id || now - (this.last.get(m.id) || 0) < (this.status === 'race' ? 120000 : 7000); /* under racet hålls platsen i 2 min för den som tappat nätet */ if (!ok) ch = true; return ok; });
      if (ch || this.bn % 3 === 0) this.sendRoom();
      if (ch) this.onChange();
    } else {
      if (this.status === 'connecting' && this.joinT && now - this.joinT > 6000) { this.status = 'notfound'; this.onChange(); return; }
      if (this.status === 'lobby' || this.status === 'race' || this.status === 'connecting') {
        if (this.bn % 2 === 0) this.hello();
        if ((this.rtt > 60 && this.bn < 20) || this.bn % 10 === 0) this.send({ k: 'pg', t0: now });
        if (this.status !== 'connecting' && now - this.hostSeen > (this.status === 'race' ? 60000 : 15000)) { /* under ett race väntar vi längre – värden kan ha tappat nätet en stund */ this.status = 'closed'; this.onChange(); if (this.race) this.race.netHostLost(); }
      }
    }
  }
  recv(m) {
    if (!m || m.f === this.id || !m.k) return;
    let s = this.seen.get(m.f); if (!s) this.seen.set(m.f, s = new Set()); if (s.has(m.n)) return; s.add(m.n); if (s.size > 600) { s.clear(); s.add(m.n); }
    this.last.set(m.f, Date.now());
    if (m.f === this.hostId) this.hostSeen = Date.now();
    switch (m.k) {
      case 'hi': if (this.isHost) {
        let e = this.members.find(x => x.id === m.f); const isNew = !e;
        if (isNew) { if (this.members.length >= 8) return; e = { id: m.f }; this.members.push(e); }
        const ch = isNew || e.name !== m.name || (e.again || 0) !== (+m.again || 0) || JSON.stringify(e.car) !== JSON.stringify(m.car); e.name = clean(m.name || 'Förare', 24); e.car = m.car && typeof m.car === 'object' ? m.car : {}; e.again = +m.again || 0;
        if (ch) { this.sendRoom(); this.onChange(); }
      } break;
      case 'room': if (!this.isHost) {
        if (this.hostId && this.hostId !== m.f) return; // två värdar med samma kod: håll fast vid den första
        this.hostId = m.f; this.hostSeen = Date.now(); if (m.cfg && typeof m.cfg === 'object') this.cfg = m.cfg; this.members = (Array.isArray(m.m) ? m.m : []).filter(x => x && typeof x === 'object').slice(0, 8).map(x => ({ ...x, name: clean(x.name || 'Förare', 24) }));
        if (this.status === 'connecting' || this.status === 'notfound') { this.status = 'lobby'; this.send({ k: 'pg', t0: Date.now() }); }
        if (m.st === 'lobby' && this.status === 'race' && !this.race) this.status = 'lobby';
        if (m.ends) for (const [h, order] of Object.entries(m.ends)) { const L = this.live[h]; if (L && !L.done) { L.done = true; L.order = order; if (this.race && this.race.heatId === h) this.race.netEnd(order); if (this.onHeatEnd) this.onHeatEnd(h, order); } }
        this.roomSt = m.st; this.onChange();
      } break;
      case 'pg': if (this.isHost) this.send({ k: 'po', to: m.f, t0: m.t0, ht: Date.now() }); break;
      case 'po': if (m.to === this.id) { const now = Date.now(), rtt = now - m.t0; if (rtt < this.rtt) { this.rtt = rtt; this.offset = m.ht - (m.t0 + now) / 2; } } break;
      case 'start': if ((m.f === this.hostId || this.isHost) && Array.isArray(m.grid)) {
        this.live[m.h] = { grid: m.grid, cfg: m.cfg, lead: m.lead, goAt: 0, ready: new Set(), done: false, t0: Date.now() };
        if (!this.isHost) this.status = 'race';
        if (m.grid.some(g => g.id === this.id) && this.onStart) this.onStart(m.h, m.grid, m.cfg, m.lead);
        this.onChange();
      } break;
      case 'rdy': { const L = this.live[m.h]; if (L && L.lead === this.id) { L.ready.add(m.f); this.checkGo(m.h); } } break;
      case 'go': { const L = this.live[m.h]; if (L) L.goAt = m.at; } break;
      case 's': if (this.race) this.race.netState(m); break;
      case 'end': { const L = this.live[m.h]; if (L && !L.done) { L.done = true; L.order = m.order; if (this.race && this.race.heatId === m.h) this.race.netEnd(m.order); if (this.onHeatEnd) this.onHeatEnd(m.h, m.order); this.onChange(); } } break;
      case 'cs': if (m.f === this.hostId) { this.champ = m.cs; this.onChange(); } break;
      case 'chat': if (typeof m.t === 'string') { this.addChat(m.f, clean(m.nm || 'Förare', 20), clean(m.t, 80)); } break;
      case 'skip': if (this.isHost && this.onSkip) this.onSkip(m.f); break;
      case 'lobby': if (m.f === this.hostId) { this.status = 'lobby'; this.onChange(); } break;
      case 'bye':
        if (m.f === this.hostId && !this.isHost) { this.status = 'closed'; this.onChange(); if (this.race) this.race.netHostLost(); }
        else if (this.isHost) { this.members = this.members.filter(x => x.id !== m.f); this.sendRoom(); this.onChange(); }
        if (this.race) this.race.netGone(m.f);
        break;
    }
  }
  // Värden startar ett heat. grid = startordning ({ id, name, car } för människor, { id, ai:1, name, paint, bw, diff, spec, powScale } för AI).
  // lead = den förare vars dator kör AI-bilarna, ger startsignal och skickar resultatet för just det heatet.
  startHeat(h, grid, cfg, lead) {
    if (!this.isHost) return; this.status = 'race';
    const msg = { k: 'start', h, grid, cfg, lead }; this.send(msg); this.recvLocal(msg);
  }
  recvLocal(m) { m.f = this.id; this.live[m.h] = { grid: m.grid, cfg: m.cfg, lead: m.lead, goAt: 0, ready: new Set(), done: false, t0: Date.now() }; if (m.grid.some(g => g.id === this.id) && this.onStart) this.onStart(m.h, m.grid, m.cfg, m.lead); this.onChange(); }
  goAtFor(h) { return this.live[h]?.goAt || 0; }
  humansIn(h) { return (this.live[h]?.grid || []).filter(g => !g.ai).map(g => g.id); }
  checkGo(h) { const L = this.live[h]; if (!L || L.goAt) return; if (this.humansIn(h).every(id => L.ready.has(id) || !this.members.some(m => m.id === id))) this.fireGo(h); }
  fireGo(h) { const L = this.live[h]; if (!L || L.goAt) return; clearTimeout(L.goT); L.goAt = this.now() + 7000; /* släckt en stund, sedan 3–5 s tända startljus */ const go = () => this.send({ k: 'go', h, at: L.goAt }); go(); setTimeout(go, 500); setTimeout(go, 1500); }
  imReady(h) {
    const L = this.live[h]; if (!L) return;
    if (L.lead === this.id) { L.ready.add(this.id); clearTimeout(L.goT); L.goT = setTimeout(() => this.fireGo(h), 10000); this.checkGo(h); }
    else { const r = () => { if (!L.goAt && !L.done) { this.send({ k: 'rdy', h }); setTimeout(r, 1500); } }; r(); }
  }
  end(h, order) { const L = this.live[h]; const m = { k: 'end', h, order }; this.send(m); setTimeout(() => this.send({ k: 'end', h, order }), 600); if (L && !L.done) { L.done = true; L.order = order; if (this.onHeatEnd) this.onHeatEnd(h, order); } }
  toLobby() { if (!this.isHost) return; this.status = 'lobby'; this.live = {}; this.send({ k: 'lobby' }); this.sendRoom(); this.onChange(); }
  // chatt / snabbmeddelanden i rummet (senaste 30 sparas)
  say(name, text) { text = String(text || '').trim().slice(0, 80); if (!text) return; this.send({ k: 'chat', nm: name, t: text }); this.addChat(this.id, name, text); }
  addChat(id, name, text) { (this.chat ||= []).push({ id, name, text, at: Date.now() }); if (this.chat.length > 30) this.chat.shift(); if (this.onChat) this.onChat(this.chat.at(-1)); this.onChange(); }
  sendChamp(cs) { if (!this.isHost) return; this.champ = cs; this.send({ k: 'cs', cs }); this.onChange(); }
  backToLobby() { this.race = null; }
  leave() {
    if (this.gone) return; this.gone = true; try { this.send({ k: 'bye' }); } catch (e) { }
    clearInterval(this.tick); clearTimeout(this.goT); window.removeEventListener('pagehide', this.unload);
    setTimeout(() => this.links.forEach(l => l.close()), 150);
  }
}

const board = () => ({ good: new Map(), peers: [] }); // delas av tavlans länkar (en per mäklare)
// signera och skicka (retained) till alla mäklare; försöker igen tills någon är uppkopplad
function sendSigned(links, topic, e) {
  signMsg(topic, e).then(m => { if (!m) return; const bytes = packet(0x31, str(topic), enc.encode(JSON.stringify(m))), go = () => { let n = 0; for (const l of links) if (l.open) { l.send(bytes); n++; } return n; };
    if (!go()) { let n = 0; const iv = setInterval(() => { if (go() || ++n > 20) clearInterval(iv); }, 500); } }).catch(() => { });
}

// ---------- global topplista ----------
// Varje spelare lägger sin statistik som ett "retained" meddelande på rokkikraft/lb2/<spelar-id> hos mäklarna.
// Den som öppnar topplistan prenumererar på rokkikraft/lb2/+ och får allas senaste värden direkt.
export class Board {
  constructor(onUpdate) {
    this.list = new Map(); this.onUpdate = onUpdate || (() => { }); this.topic = 'rokkikraft/lb2/+';
    const B = board(); this.links = brokers().map(u => new Mqtt(u, this.topic, m => this.recv(m), () => this.onUpdate(), false, B));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || !okId(m.id) || typeof m.name !== 'string') return;
    const old = this.list.get(m.id); if (old && old.t >= m.t) return; if (!old && this.list.size >= MAX_LIST) return;
    if (+m.t > Date.now() + 864e5) return; // tidsstämpel i framtiden = påhittad
    // rimliga värden: speltid högst 10 år, vinster högst antalet lopp, banrekord 5 s – 1 h (orimligt snabba varv sorteras bort per bana i js/ui/top.js)
    const best = {}; if (m.best && typeof m.best === 'object') for (const [k, t] of Object.entries(m.best).slice(0, 40)) if (/^[a-z0-9-]{2,30}$/.test(k) && +t > 5 && +t < 3600) best[k] = +t;
    const races = Math.round(num(m.races, 0, 1e6));
    this.list.set(m.id, { id: m.id, name: clean(m.name, 24), sec: num(m.sec, 0, 3.2e8), races, wins: Math.round(num(m.wins, 0, races)), best, t: +m.t || 0 });
    clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 150);
  }
  publish(e) {
    if (!e.id || e.id !== kid()) return; this.list.set(e.id, e); sendSigned(this.links, 'rokkikraft/lb2/' + e.id, e);
  }
  close() { this.links.forEach(l => l.close()); }
}

// ---------- banrekord: ett varv per förare och bana, med körlinjen som bevis (retained) på rokkikraft/lap2/<bana>/<id> ----------
// check(e) räknar om varvet ur körlinjen (js/anticheat.js) hos varje spelare – en tid som inte håller visas aldrig.
export class LapBoard {
  constructor(track, onUpdate, check) {
    this.track = String(track).replace(/[^a-z0-9-]/g, ''); this.list = new Map(); this.onUpdate = onUpdate || (() => { }); this.check = check; this.t0 = 0;
    const B = board(); this.links = brokers().map(u => new Mqtt(u, `rokkikraft/lap2/${this.track}/+`, m => this.recv(m), () => { if (!this.t0) this.t0 = Date.now(); this.onUpdate(); }, false, B));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || !okId(m.id) || typeof m.name !== 'string' || m.track !== this.track) return; const t = +m.t, old = this.list.get(m.id);
    if ((old && old.t <= t) || (!old && this.list.size >= 500) || !this.check({ t, tr: m.tr, s: m.s ? 1 : 0 })) return;
    this.list.set(m.id, { id: m.id, name: clean(m.name, 24), t, car: clean(m.car || '', 30) }); clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 150);
  }
  publish(e) { if (!e.id || e.id !== kid()) return; e = { ...e, track: this.track }; this.recv(e); sendSigned(this.links, `rokkikraft/lap2/${this.track}/${e.id}`, e); }
  sorted() { return [...this.list.values()].sort((a, b) => a.t - b.t); }
  close() { this.links.forEach(l => l.close()); }
}

// ---------- dagens utmaning: topplista per dag (retained) på rokkikraft/day2/<datum>/<id> ----------
export class DayBoard {
  constructor(day, onUpdate, check) { this.check = check;
    this.day = String(day).replace(/[^0-9-]/g, ''); this.list = new Map(); this.onUpdate = onUpdate || (() => { });
    const B = board(); this.links = brokers().map(u => new Mqtt(u, `rokkikraft/day2/${this.day}/+`, m => this.recv(m), () => this.onUpdate(), false, B));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || !okId(m.id) || typeof m.name !== 'string' || m.day !== this.day || !(+m.time > 5 && +m.time < 3600) || (this.check && !this.check({ t: +m.time, tr: m.tr }))) return; // check: körlinjen måste hålla (js/anticheat.js)
    const old = this.list.get(m.id); if (old && old.time <= +m.time) return; if (!old && this.list.size >= MAX_LIST) return;
    this.list.set(m.id, { id: m.id, name: clean(m.name, 24), time: +m.time, best: num(m.best, 0, 3600), tries: Math.round(num(m.tries, 1, 1e5)), car: clean(m.car, 30) });
    clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 150);
  }
  publish(e) {
    e = { ...e, day: this.day }; if (!e.id || e.id !== kid()) return;
    this.recv(e); sendSigned(this.links, `rokkikraft/day2/${this.day}/${e.id}`, e);
  }
  sorted() { return [...this.list.values()].sort((a, b) => a.time - b.time); }
  close() { this.links.forEach(l => l.close()); }
}

// ---------- event: poängtopplista per event (retained) på rokkikraft/evt2/<event-år>/<id> ----------
export class EventBoard {
  constructor(key, onUpdate) {
    this.key = String(key).replace(/[^0-9a-z-]/g, '').slice(0, 24); this.list = new Map(); this.onUpdate = onUpdate || (() => { });
    const B = board(); this.links = brokers().map(u => new Mqtt(u, `rokkikraft/evt2/${this.key}/+`, m => this.recv(m), () => this.onUpdate(), false, B));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || !okId(m.id) || typeof m.name !== 'string' || m.key !== this.key) return; const pts = Math.round(num(m.pts, 0, 60000)); if (!(pts > 0)) return;
    const old = this.list.get(m.id); if (old && old.pts > pts) return; if (!old && this.list.size >= MAX_LIST) return;
    this.list.set(m.id, { id: m.id, name: clean(m.name, 24), team: clean(m.team || '', 30), pts, items: Math.round(num(m.items, 0, 60000)), wins: Math.round(num(m.wins, 0, 9999)) });
    clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 150);
  }
  publish(e) {
    e = { ...e, key: this.key }; if (!e.id || e.id !== kid()) return;
    this.recv(e); sendSigned(this.links, `rokkikraft/evt2/${this.key}/${e.id}`, e);
  }
  sorted() { return [...this.list.values()].sort((a, b) => b.pts - a.pts || b.items - a.items); }
  close() { this.links.forEach(l => l.close()); }
}

// ---------- säsongen: poäng per klass för veckans säsong (retained) på rokkikraft/sea2/<säsong>/<id> ----------
// pts = { klass: poäng }, n = { klass: körda tävlingar }. Högst 14 tävlingar (Super kör både lördag och söndag varje dag) och 30 poäng per tävling räknas.
const SEASON_CLS = ['vetari', 'kardaani', 'super', 'junior', 'lady', 'senior', 'supersenior'];
export class SeasonBoard {
  constructor(season, onUpdate) {
    this.season = String(season).replace(/[^0-9a-zA-Z-]/g, '').slice(0, 20); this.list = new Map(); this.onUpdate = onUpdate || (() => { }); this.t0 = 0;
    const B = board(); this.links = brokers().map(u => new Mqtt(u, `rokkikraft/sea2/${this.season}/+`, m => this.recv(m), () => { if (!this.t0) this.t0 = Date.now(); this.onUpdate(); }, false, B));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || !okId(m.id) || typeof m.name !== 'string' || m.season !== this.season || typeof m.pts !== 'object' || !m.pts) return;
    if (+m.t > Date.now() + 864e5) return;
    const old = this.list.get(m.id); if (old && old.t >= +m.t) return; if (!old && this.list.size >= MAX_LIST) return;
    const pts = {}, n = {}; for (const c of SEASON_CLS) { const k = Math.round(num(m.n?.[c], 0, 14)), p = Math.round(num(m.pts[c], 0, 420)); if (k > 0 && p <= k * 30) { pts[c] = p; n[c] = k; } }
    this.list.set(m.id, { id: m.id, name: clean(m.name, 24), team: clean(m.team || '', 30), pts, n, t: +m.t || 0 });
    clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 150);
  }
  publish(e) {
    e = { ...e, season: this.season }; if (!e.id || e.id !== kid()) return;
    this.recv(e); sendSigned(this.links, `rokkikraft/sea2/${this.season}/${e.id}`, e);
  }
  // ställning i en klass: flest poäng först, vid lika poäng färre körda deltävlingar, sedan den som nådde dit först
  standings(cls) { return [...this.list.values()].filter(e => e.pts[cls] != null && e.n[cls] > 0).sort((a, b) => b.pts[cls] - a.pts[cls] || a.n[cls] - b.n[cls] || a.t - b.t); }
  close() { this.links.forEach(l => l.close()); }
}

// ---------- säsongsdagens Data: varje förares tävlingsdag (retained) på rokkikraft/ses2/<tävling>/<id>-<klass> ----------
// En post = förarens slutplacering, totaltid (sista loppet), bil, team och hela eräkaavion (heat, startordning, resultat och straff).
// Efter att lördags- eller söndagstävlingen stängt jämförs alla poster i klassen: placering först, sedan snabbaste totaltid.
const SES_CLS = new Set(SEASON_CLS), FINL = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'out']), ROUNDS = new Set(['alku', 'kerailu', 'lastcall', 'semi', 'final']);
const nr = v => clean(v, 6);
function sheetClean(sh) {
  if (!sh || typeof sh !== 'object' || !Array.isArray(sh.rounds)) return null;
  const rounds = sh.rounds.slice(0, 14).filter(r => r && ROUNDS.has(r.r) && Array.isArray(r.heats)).map(r => ({ r: r.r, l: r.l && FINL.has(r.l) ? r.l : null, at: +r.at > 0 ? +r.at : 0,
    heats: r.heats.slice(0, 40).filter(h => h && Array.isArray(h.ids)).map(h => ({ no: Math.round(num(h.no, 1, 99)), ids: h.ids.slice(0, 40).map(nr),
      res: (Array.isArray(h.res) ? h.res : []).slice(0, 40).filter(Array.isArray).map(x => [nr(x[0]), clean(x[1] || '', 24), x[2] == null || !(+x[2] > 0) ? null : Math.min(3600, +x[2]), x[3] == null || !(+x[3] > 0) ? null : Math.min(3600, +x[3])]) })) }));
  const who = {}; if (sh.who && typeof sh.who === 'object') for (const [k, v] of Object.entries(sh.who).slice(0, 80)) who[nr(k)] = clean(v, 30);
  return { rounds, who, me: nr(sh.me || ''), t0: +sh.t0 > 0 ? +sh.t0 : 0, track: clean(sh.track || '', 30), title: clean(sh.title || '', 80) };
}
export class SessionBoard {
  constructor(key, onUpdate) {
    this.key = String(key).replace(/[^0-9a-z-]/gi, '').slice(0, 30); this.list = new Map(); this.onUpdate = onUpdate || (() => { }); this.t0 = 0;
    const B = board(); this.links = brokers().map(u => new Mqtt(u, `rokkikraft/ses2/${this.key}/+`, m => this.recv(m), () => { if (!this.t0) this.t0 = Date.now(); this.onUpdate(); }, false, B));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || !okId(m.id) || m.key !== this.key || !SES_CLS.has(m.cls) || typeof m.name !== 'string') return;
    if (+m.t > Date.now() + 864e5) return;
    const k = m.id + ':' + m.cls, old = this.list.get(k); if (old && old.t >= +m.t) return; if (!old && this.list.size >= MAX_LIST) return;
    this.list.set(k, { id: m.id, cls: m.cls, name: clean(m.name, 24), team: clean(m.team || '', 30), car: clean(m.car || '', 30), num: nr(m.num || ''), pos: Math.round(num(m.pos, 1, 999)),
      final: FINL.has(m.final) ? m.final : 'out', time: +m.time > 0 ? Math.min(3600, +m.time) : null, pts: Math.round(num(m.pts, 0, 30)), of: Math.round(num(m.of, 0, 999)), sheet: sheetClean(m.sheet), t: +m.t || 0 });
    clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 150);
  }
  publish(e) {
    e = { ...e, key: this.key }; if (!e.id || e.id !== kid()) return;
    this.recv(scrub(JSON.parse(JSON.stringify(e)))); sendSigned(this.links, `rokkikraft/ses2/${this.key}/${e.id}-${e.cls}`, e);
  }
  // dagens ordning i en klass: bästa placering först, vid samma placering snabbaste totaltid (utan tid sist)
  ranked(cls) { return [...this.list.values()].filter(e => e.cls === cls).sort((a, b) => a.pos - b.pos || (a.time ?? 1e9) - (b.time ?? 1e9) || a.t - b.t); }
  close() { this.links.forEach(l => l.close()); }
}
// Pokalplatser: en etta, en tvåa osv. per dag och klass – ingen får bättre pokal än sin egen placering
export function trophyPlaces(ranked) { let last = 0; return ranked.map(e => (last = Math.max(e.pos, last + 1))); }

// ---------- Marketplace: spelarnas bilannonser (retained) på rokkikraft/mk1/<annons-id> ----------
// Säljaren lägger ut annonsen: bilen med allt som är gjort på den, pris och egen text (st 'open'). En köpare skriver över den
// med sitt köp (st 'sold', köparens id och tid). Kommer två köp nästan samtidigt vinner det med tidigast tid (sedan lägst id) –
// samma avgörande hos alla, och den som förlorar lägger tillbaka vinnarens köp. Säljarens spel ser köpet (direkt, eller nästa gång
// det kopplar upp), tar bort bilen ur garaget, tar emot pengarna och tömmer annonsen ('gone' + tomt retained-meddelande).
// Allt som kommer in tvättas (scrub i Mqtt) och kontrolleras här; själva bilen kontrolleras igen i js/market.js innan den hamnar i garaget.
const MK = 'rokkikraft/mk1';
export class MarketBoard {
  constructor(onUpdate) {
    this.ads = new Map(); this.claims = new Map(); this.goneT = new Map(); this.onUpdate = onUpdate || (() => { }); this.t0 = 0;
    this.links = brokers().map(u => new Mqtt(u, MK + '/+', m => this.recv(m), () => { if (this.connected && !this.t0) this.t0 = Date.now(); this.onUpdate(); }));
  }
  get connected() { return this.links.filter(l => l.open).length; }
  // har varit uppkopplad en stund (de sparade annonserna hinner komma in direkt efter uppkopplingen)
  get settled() { return this.connected > 0 && this.t0 > 0 && Date.now() - this.t0 > 4000; }
  recv(m) {
    if (!m || typeof m !== 'object' || !okId(m.id)) return;
    if (m.k === 'gone') { const t = +m.t || Date.now(); if (!this.goneT.has(m.id) || this.goneT.get(m.id) > t) this.goneT.set(m.id, t); if (this.ads.delete(m.id)) this.bump(); return; }
    if (m.k !== 'ad' || !okId(m.seller) || typeof m.model !== 'string' || !/^[a-z0-9_]{2,40}$/.test(m.model)) return;
    const price = Math.round(+m.price), t = +m.t || 0; if (!(price >= 1 && price <= 1e6) || t > Date.now() + 864e5) return;
    const old = this.ads.get(m.id);
    if (m.st === 'sold') {
      if (!okId(m.buyer) || m.buyer === m.seller) return;
      const bt = +m.bt || 0; if (bt > Date.now() + 864e5) return;
      const C = this.claims.get(m.id) || new Map(); if (!C.has(m.buyer) || C.get(m.buyer).bt > bt) C.set(m.buyer, { buyer: m.buyer, bname: clean(m.bname || 'Förare', 24), bt }); this.claims.set(m.id, C);
      const w = this.winner(m.id); if (this.goneT.has(m.id)) { this.bump(); return; } // borttagen annons: köpet sparas (för avgörandet) men annonsen visas inte
      this.ads.set(m.id, { ...(old || {}), id: m.id, seller: m.seller, sname: clean(old?.sname || m.sname || 'Förare', 24), price: old?.price ?? price, model: old?.model || m.model, t: old?.t || t, text: old?.text || '', car: old?.car || null, st: 'sold', buyer: w.buyer, bname: w.bname, bt: w.bt });
    } else {
      if (this.goneT.has(m.id) || old?.st === 'sold' || (old && old.t > t) || !m.car || typeof m.car !== 'object') return; // ett köp gäller före en äldre annons
      if (!old && this.ads.size >= 500) return;
      this.ads.set(m.id, { id: m.id, seller: m.seller, sname: clean(m.sname || 'Förare', 24), price, model: m.model, t, text: clean(m.text || '', 300), car: m.car, st: 'open' });
    }
    this.bump();
  }
  bump() { clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 120); }
  // vinnande köp: tidigast tid, sedan lägst id
  winner(id) { const C = this.claims.get(id); if (!C?.size) return null; return [...C.values()].sort((a, b) => a.bt - b.bt || (a.buyer < b.buyer ? -1 : 1))[0]; }
  pub(o, retain = true) { const bytes = packet(retain ? 0x31 : 0x30, str(`${MK}/${o.id}`), enc.encode(JSON.stringify(o))); let n = 0; for (const l of this.links) if (l.open) { l.send(bytes); n++; } return n; }
  post(ad) { const o = { k: 'ad', st: 'open', ...ad }; this.goneT.delete(ad.id); this.recv(o); return this.pub(o); }
  claim(ad, buyer, bname, bt = Date.now()) { const o = { k: 'ad', st: 'sold', id: ad.id, seller: ad.seller, sname: ad.sname, price: ad.price, model: ad.model, t: ad.t, buyer, bname, bt }; this.recv(o); return this.pub(o); }
  // annonsen bort: alla som är uppkopplade får 'gone' (med tiden – ett köp före den tiden gäller, ett senare inte), och det sparade
  // (retained) meddelandet töms hos mäklarna
  clear(id) { const t = Date.now(), n = this.pub({ k: 'gone', id, t }, false); const bytes = packet(0x31, str(`${MK}/${id}`), new Uint8Array(0)); for (const l of this.links) if (l.open) l.send(bytes); if (!this.goneT.has(id)) this.goneT.set(id, t); this.ads.delete(id); this.bump(); return n; }
  close() { this.links.forEach(l => l.close()); }
}

// ---------- närvaro & inbjudningar ----------
// Alla som har spelet öppet skickar ett livstecken var 15:e s på rokkikraft/pres1/<id> och prenumererar på rokkikraft/pres1/+.
// Inbjudningar går på rokkikraft/pres1/inv: { to: [id…], code, from, name } – mottagarna får en "Gå med"-ruta.
export class Presence {
  constructor({ getMe, onList, onInvite }) {
    this.id = rid(); this.getMe = getMe; this.onList = onList || (() => { }); this.onInvite = onInvite || (() => { });
    this.list = new Map(); this.topic = `rokkikraft/pres${PROTO}/+`;
    this.links = brokers().map(u => new Mqtt(u, this.topic, m => this.recv(m), () => { this.beat(); this.pub(this.id, { k: 'who', id: this.id }); this.onList(); })); // 'who' = be alla andra svara direkt
    this.iv = setInterval(() => this.beat(), 15000);
    this.unload = () => this.pub(this.id, { k: 'bye', id: this.id }); window.addEventListener('pagehide', this.unload);
  }
  get connected() { return this.links.filter(l => l.open).length; }
  pub(sub, o) { const bytes = packet(0x30, str(`rokkikraft/pres${PROTO}/${sub}`), enc.encode(JSON.stringify(o))); for (const l of this.links) if (l.open) l.send(bytes); }
  beat() { const me = this.getMe(); this.pub(this.id, { k: 'here', id: this.id, name: me.name, room: me.room || '', racing: !!me.racing, t: Date.now() }); this.prune(); }
  prune() { const now = Date.now(); let ch = false; for (const [k, v] of this.list) if (now - v.seen > 40000) { this.list.delete(k); ch = true; } if (ch) this.onList(); }
  others() { this.prune(); return [...this.list.values()].filter(p => p.id !== this.id).sort((a, b) => a.name.localeCompare(b.name)); }
  invite(ids, code, name) { if (!ids.length) return 0; this.pub('inv', { k: 'inv', to: ids.slice(0, 60), code, from: this.id, name, t: Date.now() }); return ids.length; }
  recv(m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'here' && okId(m.id) && m.id !== this.id) {
      if (!this.list.has(m.id) && this.list.size >= MAX_LIST) return;
      const had = this.list.get(m.id), p = { id: m.id.slice(0, 16), name: clean(m.name || 'Förare', 20), room: cleanCode(m.room), racing: !!m.racing, seen: Date.now() };
      this.list.set(m.id, p); if (!had || had.name !== p.name || had.room !== p.room || had.racing !== p.racing) this.onList();
    } else if (m.k === 'who' && m.id !== this.id) { clearTimeout(this.wt); this.wt = setTimeout(() => this.beat(), 200 + Math.random() * 800);
    } else if (m.k === 'bye' && this.list.delete(m.id)) this.onList();
    else if (m.k === 'inv' && Array.isArray(m.to) && m.to.includes(this.id) && m.from !== this.id && typeof m.code === 'string') {
      if (this.lastInv === m.from + m.code + m.t) return; this.lastInv = m.from + m.code + m.t; // samma inbjudan kan komma via flera mäklare
      const code = cleanCode(m.code); if (code.length !== 4) return;
      this.onInvite({ code, name: clean(m.name || 'Någon', 20) });
    }
  }
}

// ---------- Race just nu: allas lopp sänds live ----------
// Den som kör sänder ett kort katalogkort (retained) på rokkikraft/live1/d/<id> var 5:e s och bilarna (retained) på rokkikraft/live1/m/<id>.
// Bilarnas lägen (~8 ggr/s) går på rokkikraft/live1/s/<id> – men bara när någon tittar: tittarna pingar rokkikraft/live1/w/<id> var 3:e s.
// När loppet är slut skickas slutordningen och katalogkortet tas bort (tomt retained-meddelande).
const LIVE = 'rokkikraft/live1', MAX_CARS = 40;
export class LiveCast {
  // meta = { name, title, track, cls, laps, mode, useJoker, gridRows, sideContact, weather, tod, cars: [{ nid, name, paint, bw, num, spec }] }
  constructor(id, meta) {
    this.id = id; this.meta = { ...meta, cars: meta.cars.slice(0, MAX_CARS) }; this.watch = new Map(); this.go = 0; this.lap = 0; this.n = 0;
    this.links = brokers().map(u => new Mqtt(u, `${LIVE}/w/${id}`, m => this.recv(m), () => { if (this.links?.some(l => l.open)) this.pubMeta(); }));
    this.iv = setInterval(() => { if (++this.n % 6 === 0) this.pubMeta(); else this.pubDir(); }, 5000);
  }
  get watchers() { const now = Date.now(); for (const [k, t] of this.watch) if (now - t > 8000) this.watch.delete(k); return this.watch.size; }
  pub(sub, o, retain) { if (this.ended && sub !== 's') return; const bytes = packet(retain ? 0x31 : 0x30, str(`${LIVE}/${sub}/${this.id}`), enc.encode(JSON.stringify(o))); for (const l of this.links) if (l.open) l.send(bytes); }
  pubMeta() { this.pub('m', { k: 'm', id: this.id, ...this.meta }, true); this.pubDir(); }
  pubDir() { const M = this.meta; this.pub('d', { k: 'd', id: this.id, t: Date.now(), name: M.name, team: M.team || '', title: M.title, track: M.track, cls: M.cls, mode: M.mode, n: M.cars.length, laps: M.laps, lap: this.lap, go: this.go, w: this.watchers }, true); }
  recv(m) { if (m?.k !== 'w' || typeof m.v !== 'string' || this.ended) return; const v = m.v.slice(0, 16), isNew = !this.watch.has(v); if (!isNew || this.watch.size < 500) this.watch.set(v, Date.now()); if (isNew) this.pubDir(); }
  // go = startögonblicket i sändarens klocka (ms), cars = netPack-rader för alla bilar
  state(cars, lap, go) { this.lap = lap; if (go && !this.go) { this.go = go; this.pubDir(); } this.go = go || this.go; if (!this.ended && this.watchers) this.pub('s', { k: 's', id: this.id, t: Date.now(), go: this.go, c: cars }); }
  end(order) {
    if (this.ended) return; const o = { k: 'e', id: this.id, order: Array.isArray(order) ? order.slice(0, MAX_CARS) : null };
    this.pub('s', o); this.pub('d', { k: 'd', id: this.id, end: 1 }); this.ended = true; setTimeout(() => this.pub('s', o), 600);
    for (const sub of ['d', 'm']) { const bytes = packet(0x31, str(`${LIVE}/${sub}/${this.id}`), new Uint8Array(0)); for (const l of this.links) if (l.open) l.send(bytes); } // tomt retained = bort från mäklaren
  }
  close() { clearInterval(this.iv); this.end(null); setTimeout(() => this.links.forEach(l => l.close()), 1500); }
}
// Listan i "Race just nu": alla som sänder just nu (katalogkort som inte uppdaterats på 16 s räknas som borta)
export class LiveDir {
  constructor(onUpdate) {
    this.list = new Map(); this.onUpdate = onUpdate || (() => { }); this.t0 = 0;
    this.links = brokers().map(u => new Mqtt(u, `${LIVE}/d/+`, m => this.recv(m), () => { if (!this.t0) this.t0 = Date.now(); this.onUpdate(); }));
    this.iv = setInterval(() => this.prune(), 3000);
  }
  get connected() { return this.links.filter(l => l.open).length; }
  recv(m) {
    if (!m || m.k !== 'd' || !okId(m.id)) return;
    if (m.end) { if (this.list.delete(m.id)) this.bump(); return; }
    const t = +m.t, now = Date.now(); if (!(t > now - 45000 && t < now + 60000)) return; // gammalt kort som blivit kvar hos mäklaren
    if (!this.list.has(m.id) && this.list.size >= 300) return;
    this.list.set(m.id, { id: m.id, name: clean(m.name || 'Förare', 24), team: clean(m.team || '', 30), title: clean(m.title || '', 60), track: clean(m.track || '', 30), cls: clean(m.cls || '', 20), mode: clean(m.mode || '', 10),
      n: Math.round(num(m.n, 0, MAX_CARS)), laps: Math.round(num(m.laps, 0, 99)), lap: Math.round(num(m.lap, 0, 99)), go: +m.go > 0 ? 1 : 0, w: Math.round(num(m.w, 0, 999)), seen: now });
    this.bump();
  }
  bump() { clearTimeout(this.ut); this.ut = setTimeout(() => this.onUpdate(), 200); }
  prune() { const now = Date.now(); let ch = false; for (const [k, v] of this.list) if (now - v.seen > 16000) { this.list.delete(k); ch = true; } if (ch) this.onUpdate(); }
  sorted() { this.prune(); return [...this.list.values()].sort((a, b) => b.go - a.go || b.w - a.w || a.name.localeCompare(b.name)); }
  close() { clearInterval(this.iv); this.links.forEach(l => l.close()); }
}
// Tittaren: ser ut som ett onlinerum för racet (now, goAtFor, race.netState/netEnd), men alla bilar körs hos sändaren
export class LiveFeed {
  constructor(cast, { onMeta, onEnd } = {}) {
    this.cast = cast; this.v = rid(); this.offs = []; this.off = 0; this.goWall = 0; this.race = null; this.meta = null; this.onMeta = onMeta; this.onEnd = onEnd; this.id = '';
    this.links = brokers().map(u => new Mqtt(u, `${LIVE}/+/${cast}`, m => this.recv(m), () => this.ping()));
    this.iv = setInterval(() => { this.ping(); if (this.race && !this.ended && Date.now() - (this.lastS || this.t0) > 20000) { this.ended = true; this.race.netEnd(null); } }, 3000); // sändaren tystnade: avsluta
    this.t0 = Date.now();
  }
  get connected() { return this.links.filter(l => l.open).length; }
  ping() { if (this.ended) return; const bytes = packet(0x30, str(`${LIVE}/w/${this.cast}`), enc.encode(JSON.stringify({ k: 'w', v: this.v }))); for (const l of this.links) if (l.open) l.send(bytes); }
  now() { return Date.now() + this.off; } // sändarens klocka
  goAtFor() { return this.goWall; }
  send() { } imReady() { } // tittaren skickar inga bilar
  recv(m) {
    if (!m || m.id !== this.cast || this.ended) return;
    if (m.k === 'm') { if (this.meta || !Array.isArray(m.cars) || !m.cars.length) return; this.meta = { ...m, cars: m.cars.slice(0, MAX_CARS).filter(c => c && typeof c === 'object' && c.spec && typeof c.spec === 'object') }; if (!this.meta.cars.length) { this.meta = null; return; } this.id = String(this.meta.cars[0].nid || ''); this.onMeta?.(this.meta); }
    else if (m.k === 's') {
      const t = +m.t; if (!(t > 0)) return;
      this.offs.push(t - Date.now()); if (this.offs.length > 40) this.offs.shift(); this.off = Math.max(...this.offs); // minsta fördröjningen = bästa gissningen av sändarens klocka
      if (+m.go > 0) this.goWall = +m.go; this.lastS = Date.now();
      if (this.race && Array.isArray(m.c)) this.race.netState({ h: 'live', t, c: m.c });
    } else if (m.k === 'e' || (m.k === 'd' && m.end)) { this.ended = true; const order = Array.isArray(m.order) ? m.order : null; if (this.race) this.race.netEnd(order); else this.onEnd?.(order); }
    else if (m.k === 'd' && +m.go > 0 && !this.goWall) this.goWall = +m.go;
  }
  close() { this.ended = true; clearInterval(this.iv); this.links.forEach(l => l.close()); }
}
