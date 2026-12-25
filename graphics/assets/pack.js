// Skyddade 3D-modeller: varje GLB ligger krypterad (AES-256-CTR) i assets/pak/<namn>.rkp, där namnet är en hash av sökvägen.
// Filerna går alltså inte att ladda ner som .glb från sajten, och namnen avslöjar inte vilken modell det är. Spelet dekrypterar
// dem i webbläsaren (crypto.subtle) när de behövs. OBS: i en webbläsare måste modellerna till slut finnas hos spelaren, så den som
// verkligen vill kan få ut dem – skyddet hindrar enkel nedladdning, inte en bestämd person.
// Packa/packa upp: node tools/pack/pak.mjs (se tools/pack/LÄSMIG.md). GLTFLoader-instanser görs skyddade med protect(loader).
const BASE = new URL('../../', import.meta.url).href;
const A = '5a83d9ce9b3f749a681e972434214a919c998f1b29f917ee71066e1489db51bf', B = 'c9b9fced1827797f751f549d4111fa6107c8c9d544384db22ba0e127d61d92af', SALT = 'd11b1c1b9d3fcf30ace77a07';
const hex = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
export const packKey = () => { const a = hex(A), b = hex(B); return a.map((x, i) => x ^ b[i]); };
const sub = () => globalThis.crypto?.subtle;
// filnamnet i assets/pak för en sökväg relativt assets/ (t.ex. 'models/bmw_116.glb')
export async function packName(path) {
  const d = new Uint8Array(await sub().digest('SHA-256', new TextEncoder().encode(SALT + '|' + path)));
  return Array.from(d.slice(0, 12), x => x.toString(16).padStart(2, '0')).join('');
}
let keyP = null;
// hämtar och dekrypterar en skyddad fil: [16 byte IV][krypterat innehåll]
export async function packed(path) {
  const r = await fetch(BASE + 'assets/pak/' + await packName(path) + '.rkp'); if (!r.ok) throw new Error('Modellen saknas: ' + path);
  const b = await r.arrayBuffer(), k = await (keyP ??= sub().importKey('raw', packKey(), { name: 'AES-CTR' }, false, ['decrypt']));
  return sub().decrypt({ name: 'AES-CTR', counter: new Uint8Array(b, 0, 16), length: 64 }, k, new Uint8Array(b, 16));
}
// Högst tre modeller hämtas och packas upp samtidigt: alla på en gång gav en minnestopp när ett lopp startade (telefoner stängde sidan)
let busy = 0; const queue = [];
const slot = () => busy < 3 ? (busy++, Promise.resolve()) : new Promise(r => queue.push(r));
const leave = () => { const n = queue.shift(); if (n) n(); else busy--; };
// GLTFLoader som läser .glb-filer under assets/ ur de skyddade paketen (allt annat laddas som vanligt)
export function protect(loader) {
  const load = loader.load.bind(loader), root = BASE + 'assets/';
  loader.load = (url, ok, prog, err) => {
    const u = String(url); if (!u.startsWith(root) || !/\.glb$/i.test(u)) return load(url, ok, prog, err);
    slot().then(() => packed(decodeURIComponent(u.slice(root.length)))).then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
      .finally(leave).then(ok).catch(e => err ? err(e) : console.error(e));
  };
  return loader;
}
