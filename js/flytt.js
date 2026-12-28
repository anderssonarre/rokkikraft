// Flytta sparningen mellan webbläsare/adresser: hela sparningen (localStorage-nycklarna rokkikraft-* och rk_*) som en textkod.
// Används av Inställningar → Sparning och av den fristående sidan flytta.html. Beror bara på lock.js (sigillet).
import { KEY, SIG, BAK, sealed } from './lock.js';
const PREFIX = 'RK1:';
const ours = k => /^(rokkikraft|rk_)/.test(k);

export function exportCode() {
  const data = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (ours(k)) data[k] = localStorage.getItem(k); } } catch (e) { }
  if (!Object.keys(data).length) return '';
  const bytes = new TextEncoder().encode(JSON.stringify(data)); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return PREFIX + btoa(bin);
}

// Läser en kod och skriver in den. Returnerar en sammanfattning eller kastar ett fel med en begriplig text.
export function importCode(code) {
  code = String(code || '').replace(/\s+/g, '');
  if (!code.startsWith(PREFIX)) throw new Error('Det här ser inte ut som en Rokkikraft-sparkod (den ska börja med RK1:).');
  let data;
  try { const bin = atob(code.slice(PREFIX.length)); data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))); }
  catch (e) { throw new Error('Koden är trasig eller ofullständig – kopiera hela koden igen.'); }
  const keys = Object.keys(data || {}).filter(ours);
  if (!keys.some(k => k.startsWith('rokkikraft-'))) throw new Error('Koden innehåller ingen sparning.');
  const s = JSON.parse(data[KEY] || data['rokkikraft-v1'] || 'null'); if (!s) throw new Error('Koden innehåller ingen sparning.'); // själva sparningen måste vara giltig JSON
  if ((data[SIG] || s.sealed) && !sealed(s, data[SIG])) throw new Error('Den här sparkoden har ändrats och kan inte användas.');
  delete data[BAK]; localStorage.removeItem(SIG); localStorage.removeItem(BAK);
  for (const k of keys) if (data[k] != null) localStorage.setItem(k, data[k]);
  return keys.length;
}

export function summary(code) {
  try { const bin = atob(String(code).replace(/\s+/g, '').slice(PREFIX.length)); const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
    const s = JSON.parse(d['rokkikraft-v2'] || d['rokkikraft-v1'] || '{}'); return { money: s.money, cars: Object.keys(s.cars || {}).length, name: s.name };
  } catch (e) { return null; }
}
