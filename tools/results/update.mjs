// Hämtar Rokkiralli-resultaten från rokkiralli.info (startsidan, resultatsidan, forumets KISAINFOT-trådar och de publicerade
// Google-tulostaulun) och sparar dem i garage/result-cache/ i samma form som den gamla resultatservern gav. Rokkiralli Garage
// (garage/results.js) läser dem därifrån, så resultaten är aktuella utan egen server. Tolkningen görs av samma kod som appen
// använder (garage/results-core.js).
// Körs av GitHub Actions (.github/workflows/resultat.yml), eller för hand:
//   node tools/results/update.mjs --snabb  – var 5:e minut: startsidan, årsarkiven för i år och i fjol, tävlingarna från en
//                                            vecka sedan till en månad framåt och deras tulostaulu (ca 10–30 hämtningar)
//   node tools/results/update.mjs          – en gång per natt: alla årsarkiv, tävlingarna i år och i fjol, tulostaulun för senaste tiden
//   node tools/results/update.mjs --all    – dessutom alla äldre tävlingar
// En fil skrivs bara om när innehållet har ändrats (annars blir det en ny commit varje gång); manifestets checkedAt säger när
// källorna senast lästes.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), DIR = path.join(ROOT, 'garage/result-cache');
const P = createRequire(import.meta.url)(path.join(ROOT, 'garage/results-core.js')), HOME = P.HOME;
const ALL = process.argv.includes('--all'), SNABB = process.argv.includes('--snabb'), NOW = new Date(), now = NOW.toISOString(), YEAR = NOW.getUTCFullYear();
const day = (ms = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(NOW.getTime() + ms));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const keyOf = o => new URLSearchParams(Object.entries(o).sort(([a], [b]) => a.localeCompare(b))).toString();   // samma nyckel som results.js

// ---------- hämtning (teckenkodning ur svaret, forumet är ofta ISO-8859-1) ----------
let calls = 0;
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      if (calls++) await sleep(350);
      const r = await fetch(url, { headers: { 'User-Agent': 'Rokkikraft-resultat/1.0 (+https://rokkikraft.fi/garage/)', 'Accept-Language': 'fi,sv;q=0.8' }, signal: AbortSignal.timeout(30000), redirect: 'follow' });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer()), head = buf.subarray(0, 4096).toString('latin1');
      let cs = /charset=([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] || 'utf-8';
      if (/^(iso-8859-1|latin1|us-ascii)$/i.test(cs)) cs = 'windows-1252';
      try { return new TextDecoder(cs).decode(buf); } catch (e) { return new TextDecoder('utf-8').decode(buf); }
    } catch (e) { if (i === tries - 1) throw Error(url + ': ' + e.message); await sleep(2000 * (i + 1)); }
  }
}

// ---------- cachen ----------
fs.mkdirSync(DIR, { recursive: true });
const manFile = path.join(DIR, 'manifest.json'), man = fs.existsSync(manFile) ? JSON.parse(fs.readFileSync(manFile, 'utf8')) : { entries: {} };
const entries = { ...man.entries }; let changed = 0, same = 0, failed = 0;
const volatile = d => JSON.stringify({ ...d, fetchedAt: undefined, html: d.html ? sheetCore(d.html) : undefined });
// Google-tabellernas HTML har engångsnycklar (nonce, WS-taggen) som ändras vid varje hämtning – bara tabellen jämförs
function sheetCore(html) { const a = html.search(/<table\b/i), b = html.lastIndexOf('</table>'); return a >= 0 && b > a ? html.slice(a, b) : html.replace(/nonce="[^"]*"|<meta name="WS"[^>]*>/g, ''); }
function readEntry(key) { const f = entries[key]; if (!f) return null; try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { return null; } }
function save(o, data) {
  const key = keyOf(o), prev = readEntry(key), d = { ...data, fetchedAt: now };
  if (prev && volatile(prev) === volatile(d)) { same++; return prev; }
  const file = entries[key] || crypto.createHash('sha1').update(key).digest('hex').slice(0, 20) + '.json';
  fs.writeFileSync(path.join(DIR, file), JSON.stringify(d)); entries[key] = file; changed++; return d;
}
const tryIt = async (what, fn) => { try { return await fn(); } catch (e) { failed++; console.warn('  ✗', what, '–', e.message); return null; } };

// ---------- 1. index: startsidan, resultatsidan, forumet och arkivet ----------
const SRC = [HOME, HOME + 'tulokset.htm', HOME + 'forum/index.php', HOME + 'forum/index.php?board=46.0'], pages = [], sources = [];
for (const u of SRC) { const h = await tryIt(u, () => get(u)); pages.push(h || ''); sources.push({ url: u, ok: !!h }); }
if (!pages[0] && !pages[2]) { console.log('::warning::rokkiralli.info svarar inte – inget uppdaterat'); process.exit(0); }   // ingen röd körning var 5:e minut när forumet ligger nere
const idx = P.parseIndex(...pages), complete = sources.every(s => s.ok), prevIndex = readEntry(keyOf({ op: 'index' }));
// en enstaka sida som inte svarar gör inte förteckningen sämre: den förra, kompletta behålls
const index = !complete && prevIndex?.complete ? prevIndex : save({ op: 'index' }, { ...idx, homeTitle: '', complete, sources });
console.log('index:', index.boards.length, 'årsarkiv,', index.points.length, 'pistepörssi,', index.currentSheets.length, 'aktuella tulostaulu');

// ---------- 2. årsarkiven (forumets KISAINFOT-tavlor, alla sidor) ----------
const events = [];
for (const b of index.boards.filter(b => !SNABB || b.year >= YEAR - 1)) {
  const queue = [0];
  for (let i = 0; i < queue.length; i++) {
    const url = HOME + 'forum/index.php?board=' + b.id + '.' + queue[i];
    const d = await tryIt(url, async () => save({ op: 'board', id: b.id, year: String(b.year), offset: String(queue[i]) }, { ...P.parseBoard(await get(url), b.id, b.year), source: url, year: b.year }));
    if (!d) continue; events.push(...d.events); for (const off of d.pages) if (!queue.includes(off)) queue.push(off);
  }
}
console.log('arkiven:', events.length, 'tävlingar');

// ---------- 3. tävlingarna (trådarna: länkar till tulostaulun och filer) ----------
const from = day(-7 * 864e5), to = day(31 * 864e5);
const want = events.filter(e => SNABB ? (e.end || e.start || '') >= from && (e.start || e.end || '9') <= to
  : ALL || (e.year || 0) >= YEAR - 1 || !entries[keyOf({ op: 'event', id: e.id, offset: '0' })]);
const recent = [], cutoff = new Date(NOW.getTime() - 45 * 864e5).toISOString().slice(0, 10);
for (const e of want) {
  const queue = [0];
  for (let i = 0; i < queue.length; i++) {
    const url = HOME + 'forum/index.php?topic=' + e.id + '.' + queue[i];
    const d = await tryIt(url, async () => save({ op: 'event', id: e.id, offset: String(queue[i]) }, { ...P.parseEvent(await get(url), e.id), source: url }));
    if (!d) continue; for (const off of d.pages) if (!queue.includes(off)) queue.push(off);
    if ((e.end || e.start || '') >= cutoff) recent.push(...d.sheets.map(s => s.url));
  }
}
console.log('tävlingar lästa:', want.length, '· tulostaulu från senaste tiden:', recent.length);

// ---------- 4. tulostaulun (Google-arbetsböckerna och deras flikar) för senaste tiden och startsidans aktuella ----------
const books = [...new Set([...recent, ...index.currentSheets.map(s => P.sheetUrl(s.url)).filter(Boolean)])];
for (const url of books) {
  const wb = await tryIt(url, async () => save({ op: 'workbook', url }, { ...P.parseWorkbook(await get(url), url), source: url }));
  if (!wb) continue;
  for (const tab of wb.sheets) await tryIt(tab.url, async () => save({ op: 'sheet', url: tab.url }, { html: await get(tab.url), source: tab.url }));
}

// ---------- manifestet ----------
const old = man.checkedAt ? Date.parse(man.checkedAt) : 0;
if (changed || NOW - old > 12 * 3600e3) {
  fs.writeFileSync(manFile, JSON.stringify({ generatedAt: changed ? now : man.generatedAt || now, checkedAt: now, entries }));
}
console.log(`klart: ${changed} ändrade, ${same} oförändrade, ${failed} fel, ${calls} hämtningar`);
