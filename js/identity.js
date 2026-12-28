// Förarens signatur: varje webbläsare har ett eget nyckelpar (ECDSA P-256). Allt som läggs på topplistorna signeras med den hemliga
// nyckeln, och spelar-id:t är en kontrollsumma av den öppna nyckeln. Därför kan ingen annan skicka in ett resultat i
// ditt id. Nyckeln ligger i localStorage (rokkikraft-key) och stannar på enheten: på en ny enhet får du en ny rad på topplistorna.
import { sha256 } from './lock.js';
const STORE = 'rokkikraft-key', ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' }, enc = new TextEncoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let ME = null;
export const idOf = pub => 'k' + sha256('rk-id|' + pub).slice(0, 20);
export const kid = () => ME?.id || '';
export async function initIdentity() {
  const C = globalThis.crypto?.subtle; if (!C || ME) return;
  try {
    let j = null; try { j = JSON.parse(localStorage.getItem(STORE)); } catch (e) { }
    if (!j?.priv || !j?.pub) { const k = await C.generateKey(ALG, true, ['sign', 'verify']); j = { priv: await C.exportKey('jwk', k.privateKey), pub: b64(await C.exportKey('raw', k.publicKey)) }; localStorage.setItem(STORE, JSON.stringify(j)); }
    ME = { id: idOf(j.pub), pub: j.pub, key: await C.importKey('jwk', j.priv, ALG, false, ['sign']) };
  } catch (e) { ME = null; }
}
// { d: innehållet som text, k: öppen nyckel, s: signatur över ämnet + innehållet }
export async function signMsg(topic, obj) { if (!ME) return null; const d = JSON.stringify(obj); return { d, k: ME.pub, s: b64(await crypto.subtle.sign(SIGN, ME.key, enc.encode(topic + '\n' + d))) }; }
// → innehållet om signaturen stämmer och id:t i ämnet hör till nyckeln, annars null
export async function openMsg(topic, m) {
  try {
    if (typeof m?.d !== 'string' || typeof m.k !== 'string' || typeof m.s !== 'string' || m.k.length > 120 || m.s.length > 120) return null;
    const id = idOf(m.k), last = topic.split('/').pop(); if (last !== id && !last.startsWith(id + '-')) return null;
    const key = await crypto.subtle.importKey('raw', un64(m.k), ALG, false, ['verify']);
    if (!await crypto.subtle.verify(SIGN, key, un64(m.s), enc.encode(topic + '\n' + m.d))) return null;
    const o = JSON.parse(m.d); return o?.id === id ? o : null;
  } catch (e) { return null; }
}
