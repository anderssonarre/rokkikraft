// Språk: svenska (källspråket i koden), finska och engelska.
// Spelets texter skrivs på svenska i koden. När ett annat språk är valt översätts all synlig text i sidan
// (textnoder + placeholder/title/aria-label) med en ordlista ur js/lang/<språk>.js. En MutationObserver
// översätter också text som ändras under spelets gång (HUD, toastar, menyer som ritas om).
// Ordlistan har exakta fraser och mallar där {} står för ett insatt värde (tal, namn …).
const KEY = 'rk_lang';
export const LANGS = [['sv', 'Svenska'], ['fi', 'Suomi'], ['en', 'English']];
let lang = 'sv';
try { lang = localStorage.getItem(KEY) || 'sv'; } catch (e) { }
if (!LANGS.some(l => l[0] === lang)) lang = 'sv';
export const getLang = () => lang;
export function setLang(l) { try { localStorage.setItem(KEY, l); } catch (e) { } location.reload(); }

let exact = null, lower = new Map(), tpls = [];
const cache = new Map(), miss = new Set();
const esc = s => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const norm = s => s.replace(/\s+/g, ' ').trim();

function compile(dict) {
  exact = new Map(Object.entries(dict.exact));
  for (const [k, v] of exact) lower.set(k.toLowerCase(), v);
  tpls = dict.tpl.map(([sv, out]) => {
    const parts = sv.split('{}'), lits = parts.filter(p => /[A-Za-zÅÄÖåäö]{2,}/.test(p));
    if (!lits.length) return null; // bara tal/tecken – för riskabelt att gissa
    const anchor = lits.reduce((a, b) => (b.length > a.length ? b : a));
    return { re: new RegExp('^' + parts.map(esc).join('(.+?)') + '$', 's'), out, anchor };
  }).filter(Boolean).sort((a, b) => b.anchor.length - a.anchor.length);
}

// Översätter en (normaliserad) text; null om inget passar.
// Ordning: exakt fras → (versaler) → delar runt " · " → mall med {} → delar runt " – " → utan inledande/avslutande skiljetecken eller citattecken.
export function tr(s, depth = 0) {
  if (!exact || !s) return null;
  const hit = exact.get(s); if (hit !== undefined) return hit;
  if (cache.has(s)) return cache.get(s);
  const shape = s.replace(/\d+/g, '#'); if (miss.has(shape)) return null;
  let res = null;
  if (/[A-ZÅÄÖ]{3}/.test(s) && s === s.toUpperCase()) { const l = lower.get(s.toLowerCase()); if (l !== undefined) res = l.toUpperCase(); }
  if (res === null && depth < 4) res = splitTr(s, ' · ', depth);
  if (res === null) for (const t of tpls) {
    if (!s.includes(t.anchor)) continue;
    const m = s.match(t.re); if (!m) continue;
    const caps = m.slice(1); if (caps.some(c => c.includes(' · '))) continue;
    const tc = caps.map(c => { const c2 = c.trim(); if (!/[A-Za-zÅÄÖåäö]{2}/.test(c2) || depth >= 4) return c; const x = tr(c2, depth + 1); return x != null ? c.replace(c2, x) : c; });
    let i = 0; res = t.out.replace(/\{(\d*)\}/g, (_, n) => tc[n === '' ? i++ : +n] ?? '');
    break;
  }
  if (res === null && depth < 4) res = splitTr(s, ' – ', depth);
  if (res === null && depth < 4) { const q = s.match(/^(.*\()([^()]+)(\).*)$/s); if (q && /[A-Za-zÅÄÖåäö]{2}/.test(q[2])) { const x = tr(q[2].trim(), depth + 1), h = q[1].slice(0, -1).trim() ? tr(q[1].slice(0, -1).trim(), depth + 1) : null;
    if (x != null || h != null) res = (h != null ? q[1].replace(q[1].slice(0, -1).trim(), h) : q[1]) + (x != null ? q[2].replace(q[2].trim(), x) : q[2]) + q[3]; } }
  if (res === null && depth < 4) { const q = s.match(/^([”“"‹›«»]+)(.*?)([”“"‹›«»]+)$/s); if (q && q[2]) { const x = tr(q[2], depth + 1); if (x != null) res = q[1] + x + q[3]; } }
  if (res === null && depth < 4) {
    const m = s.match(/^([\s:.,;!?(\[•”“"‹›«»¡¿–-]*)(.*?)([\s:.,;!?)\]”“"…]*)$/s);
    if (m && (m[1] || m[3]) && m[2]) for (const [a, core, b] of [[m[1], m[2] + m[3], ''], [m[1], m[2], m[3]], ['', m[1] + m[2], m[3]]]) {
      if (!core || core === s) continue; const x = exact.get(core) ?? tr(core, depth + 1); if (x != null) { res = a + x + b; break; } }
  }
  if (cache.size > 4000) cache.clear();
  cache.set(s, res); if (res === null) { if (miss.size > 4000) miss.clear(); miss.add(shape); }
  return res;
}
function splitTr(s, sep, depth) {
  if (!s.includes(sep)) return null;
  const i = s.indexOf(sep), head = s.slice(0, i), tail = s.slice(i + sep.length);
  const th = exact.get(head.trim()) ?? (depth < 3 ? tr(head.trim(), depth + 1) : null), tt = exact.get(tail.trim()) ?? (depth < 3 ? tr(tail.trim(), depth + 1) : null);
  if (tt != null || th != null) return (th != null ? head.replace(head.trim(), th) : head) + sep + (tt != null ? tail.replace(tail.trim(), tt) : tail);
  const parts = s.split(sep); let any = false;
  const out = parts.map(p => { const t = p.trim() ? tr(p.trim(), depth + 1) : null; if (t != null) { any = true; return p.replace(p.trim(), t); } return p; });
  return any ? out.join(sep) : null;
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);
const ATTRS = ['placeholder', 'title', 'aria-label', 'label']; // label: <optgroup>
const done = new WeakMap(); // textnod → texten vi själva skrev dit (så att observern inte översätter om den)
function trText(node) {
  const v = node.nodeValue; if (!v || done.get(node) === v || !/[A-Za-zÅÄÖåäö]/.test(v)) return;
  const p = node.parentNode; if (p && (SKIP.has(p.nodeName) || p.closest?.('[data-noi18n]'))) return;
  const s = norm(v); if (!s) return; const t = tr(s); if (t == null) return;
  const lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0], out = (lead + t + trail).replace(/ 𝗋/gu, '\u00a0𝗋'); // valutatecknet på samma rad som beloppet
  done.set(node, out); node.nodeValue = out;
}
function trEl(el) {
  for (const a of ATTRS) { const v = el.getAttribute?.(a); if (v && !el.dataset['i18n' + a.replace('-', '')]) { const t = tr(norm(v)); if (t != null) { el.setAttribute(a, t); el.dataset['i18n' + a.replace('-', '')] = 1; } } }
}
export function translateTree(root) {
  if (lang === 'sv' || !root) return;
  if (root.nodeType === 3) return trText(root);
  if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
  trEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? trText(n) : trEl(n);
}

// Laddar ordlistan och börjar översätta. Anropas tidigt i main.js.
export async function initI18n() {
  document.documentElement.lang = lang;
  if (lang === 'sv') return;
  try { compile((await import(`./lang/${lang}.js`)).default); } catch (e) { console.warn('Språkfilen kunde inte laddas', e); return; }
  translateTree(document.body); if (document.title) { const t = tr(norm(document.title)); if (t) document.title = t; }
  new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') trText(m.target);
      else if (m.type === 'attributes') trEl(m.target);
      else for (const n of m.addedNodes) translateTree(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
