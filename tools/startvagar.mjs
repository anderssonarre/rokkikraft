// Räknar fram startvägarna (depåvägen → startsträckan bakom startrutorna) för alla banor och skriver js/startvagar.js.
// Kör: node tools/startvagar.mjs   (när en bana, depåvägen eller exit.js ändrats)
globalThis.window = { location: { search: '' }, addEventListener() { } }; globalThis.document = {}; globalThis.localStorage = { getItem() { return null; }, setItem() { } };
globalThis.EXIT_NOCACHE = true;
const { TRACKS } = await import('../js/data.js'), { getTrack } = await import('../js/track.js'), { ensureTerrain } = await import('../js/terrain.js'), { startAutoOf } = await import('../js/exit.js');
const fs = await import('node:fs'), out = {};
for (const t of TRACKS) { const t0 = Date.now(), trk = ensureTerrain(getTrack(t.id)), s = startAutoOf(trk.exit); if (s) out[t.id] = s;
  console.log(t.id.padEnd(16), s ? `påfart ${s.m} m bak, avtag ${s.kB}, ${s.p.length} punkter` : (trk.exit?.start ? 'ritad startväg' : 'ingen'), `${Date.now() - t0} ms`); }
const txt = '// Genererad av tools/startvagar.mjs – startvägarna från depåvägen in på startsträckan bakom startrutorna (se exit.js autoStart).\n// kB = avtaget (punkt på depåvägen), m = påfarten i meter bakom startlinjen, side = banans sida, p = vägens mittlinje [x, z] var 2:a meter.\nexport const START_AUTO = {\n'
  + Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n') + '\n};\n';
fs.writeFileSync(new URL('../js/startvagar.js', import.meta.url), txt); console.log('skrev js/startvagar.js', txt.length, 'byte');
