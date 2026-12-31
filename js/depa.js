// Depåplatser: samma plats hela tävlingsdagen (och hela helgen när lördag och söndag körs på samma bana).
// Planen räknas ut ur tävlingens nyckel och deltagarlistan, inte ur startrutan, så att den blir likadan i varje heat och hos alla spelare online.
// Många banor har bara 8 platser men en tävling kan ha över 24 förare: spelarna (hum) får var sin egen plats som ingen annan använder,
// datorförarna delar på resten. Hamnar två som delar plats i samma heat tar den ena närmaste lediga plats det heatet.
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
const NARA = 8; // spelarna får en av platserna närmast infarten, så att körningen till start inte blir längre än förut

// ids: alla deltagare i en fast ordning, hum: de som ska ha en egen plats (i den ordning de kom med), n: antal platser → Map id → plats
export function depaPlan(ids, hum, n, key) {
  const plan = new Map(), tagna = new Set(); if (!(n > 0)) return plan;
  const ta = (id, m) => { const s = hash(key + '|' + id) % m; for (let k = 0; k < m; k++) { const q = (s + k) % m; if (!tagna.has(q)) { tagna.add(q); plan.set(id, q); return true; } } return false; };
  for (const id of hum) if (!plan.has(id) && !ta(id, Math.min(n, NARA)) && !ta(id, n)) plan.set(id, hash(key + '|' + id) % n);
  const egna = new Set(hum.map(id => plan.get(id))), fria = Array.from({ length: n }, (_, i) => i).filter(i => !egna.has(i)); let k = 0;
  const start = fria.length ? hash(key) % fria.length : 0; for (const id of ids) if (!plan.has(id)) plan.set(id, fria.length ? fria[(start + k++) % fria.length] : hash(key + '|' + id) % n);
  return plan; }

// platserna i ett heat: spelarna på sin egen, sedan datorförarna på sin eller närmaste lediga (helst inte en spelares tomma plats) → [plats eller null]
// (räknas i bokstavsordning, så att alla i ett onlineheat och alla åskådare får samma svar)
export function depaHeat(heat, plan, hum, n) {
  const H = new Set(hum), ut = new Map(), tagna = new Set(), egna = new Set(hum.map(id => plan.get(id)));
  for (const id of [...heat].sort((a, b) => H.has(b) - H.has(a) || (a < b ? -1 : a > b ? 1 : 0))) { const p = plan.get(id) ?? hash(String(id)) % Math.max(1, n); let q = tagna.has(p) ? null : p;
    for (const snall of [true, false]) for (let d = 1; q == null && d < n; d++) for (const c of [p - d, p + d]) if (q == null && c >= 0 && c < n && !tagna.has(c) && !(snall && egna.has(c))) q = c;
    if (q != null) tagna.add(q); ut.set(id, q); }
  return heat.map(id => ut.get(id) ?? null); }
