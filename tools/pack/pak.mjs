// Packar 3D-modellerna (GLB) till de skyddade filerna i assets/pak/, eller packar upp dem igen för att ändra en modell.
//   node tools/pack/pak.mjs pack <mapp>     – krypterar alla .glb under <mapp> (samma struktur som assets/: models/…, city/…)
//   node tools/pack/pak.mjs unpack <mapp>   – dekrypterar alla modeller som manifestet (och staden) använder till <mapp>
//   node tools/pack/pak.mjs list            – visar vilka modeller som finns packade
// Nyckeln och namnen kommer från graphics/assets/pack.js (samma som spelet använder).
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), PAK = path.join(ROOT, 'assets/pak');
globalThis.crypto ??= crypto.webcrypto;
const P = await import(path.join(ROOT, 'graphics/assets/pack.js'));
const key = Buffer.from(P.packKey());
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
function used() {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/models/manifest.json'), 'utf8')), L = ['city/city.glb'];
  for (const v of Object.values(m.cars || {})) { L.push('models/' + v.file); if (v.full) L.push('models/' + v.full); } // full: spelarens bil i full detalj
  for (const k of ['driver', 'driverStand', 'rim', 'crowd', 'trees', 'cabin']) if (m[k]?.file) L.push('models/' + m[k].file);
  for (const v of Object.values(m.pitProps || {})) if (v?.file) L.push('models/' + v.file);
  return [...new Set(L)];
}
const [cmd, dir] = process.argv.slice(2);
if (cmd === 'pack') {
  fs.mkdirSync(PAK, { recursive: true }); const src = path.resolve(dir); let n = 0, bytes = 0;
  for (const f of walk(src).filter(f => /\.glb$/i.test(f))) {
    const rel = path.relative(src, f).split(path.sep).join('/'), iv = crypto.randomBytes(16), c = crypto.createCipheriv('aes-256-ctr', key, iv);
    const out = Buffer.concat([iv, c.update(fs.readFileSync(f)), c.final()]); fs.writeFileSync(path.join(PAK, await P.packName(rel) + '.rkp'), out); n++; bytes += out.length;
  }
  console.log(`packade ${n} modeller (${(bytes / 1048576).toFixed(1)} MB) till assets/pak/`);
} else if (cmd === 'unpack') {
  const out = path.resolve(dir); let n = 0;
  for (const rel of used()) {
    const f = path.join(PAK, await P.packName(rel) + '.rkp'); if (!fs.existsSync(f)) { console.log('saknas:', rel); continue; }
    const b = fs.readFileSync(f), d = crypto.createDecipheriv('aes-256-ctr', key, b.subarray(0, 16)), o = path.join(out, rel);
    fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, Buffer.concat([d.update(b.subarray(16)), d.final()])); n++;
  }
  console.log(`packade upp ${n} modeller till ${out}`);
} else if (cmd === 'list') {
  for (const rel of used()) console.log(fs.existsSync(path.join(PAK, await P.packName(rel) + '.rkp')) ? '✓' : '✗', rel);
} else console.log('node tools/pack/pak.mjs pack <mapp> | unpack <mapp> | list');
