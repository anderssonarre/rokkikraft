# Skriver listan över upphovspersoner (CREDITS.md och js/credits.js) ur 3D-modellerna själva: varje GLB-fil har titel,
# upphovsperson, licens och källa i asset.extras (från Sketchfab), och manifestet säger vilken fil som används till vad.
# Bearbetningen läses ur filens generator (vilket av våra skript som har gjort om den).
# Modellerna ligger krypterade i assets/pak – packa upp dem först:
#   node tools/pack/pak.mjs unpack /tmp/modeller && python3 -B tools/modeller/credits.py /tmp/modeller
import json, os, re, struct, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAN = json.load(open(os.path.join(ROOT, 'assets/models/manifest.json')))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'assets')  # uppackade modeller (models/…)

CHANGES = {
    'opt.py': 'Optimerad för spelet (färre trianglar och mindre texturer); hjulen ersatta av spelets egna och lacken byts mot spelarens färg.',
    'decim.py': 'Förenklad (färre trianglar).',
    'carsplit.py': 'Bilen utbruten ur paketet och förenklad; hjulen ersatta av spelets egna och lacken byts mot spelarens färg.',
    'crowd.py': 'Personerna frysta i olika poser och förenklade.',
    'trees.py': 'Sex träd utvalda och förenklade.',
    'rim.py': 'Bara fälgen, förenklad.',
    'Sketchfab': 'Skalad och placerad i spelet; hjulen ersatta av spelets egna och lacken byts mot spelarens färg.',
    'tripo_bil.py': 'Förenklad från 5 miljoner till 55 000 trianglar med ny texturbild; hjulen ersatta av spelets egna och lacken byts mot spelarens färg.',
}
USE = {'driver': 'Föraren i bilarna', 'driverStand': 'Föraren i huvudmenyn', 'rim': 'Fälgarna på alla bilar',
       'crowd': 'Publiken runt banorna', 'trees': 'Träden runt banorna', 'cabin': 'Kupén (förarvyn)'}

def extras(path):
    b = open(path, 'rb').read(); L = struct.unpack('<I', b[12:16])[0]; a = json.loads(b[20:20 + L]).get('asset', {})
    return a.get('extras', {}) or {}, a.get('generator', '')

def split_author(s):
    m = re.match(r'^(.*?)\s*\((https?://[^)]+)\)\s*$', s or ''); return (m.group(1), m.group(2)) if m else ((s or '').strip(), '')

def split_lic(s):
    m = re.match(r'^(.*?)\s*\((https?://[^)]+)\)\s*$', s or ''); name, url = (m.group(1), m.group(2)) if m else ((s or '').strip(), '')
    name = name.replace('CC-BY-4.0', 'CC BY 4.0').replace('SKETCHFAB Standard', 'Sketchfab Standard')
    if not url: url = {'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'Sketchfab Standard': 'https://sketchfab.com/licenses'}.get(name, '')
    return name, url

# Tripo-modellerna: lagets bilar och de andra egna bilarna behåller sin egen dekor (livery), och de nya har dessutom en
# högdetaljversion för spelarens egen bil (manifestets full); bussarna i depån är bara förenklade
LIVERY = 'Förenklad från 5 miljoner till 55 000 trianglar med ny texturbild; hjulen ersatta av spelets egna; märken och sponsorlogotyper borttagna.'
LIVERY_FULL = ('Förenklad från 5 miljoner till 55 000 trianglar med ny texturbild för motståndarna och till 200 000 trianglar med '
               'textur i 4096 px för spelarens egen bil; hjulen ersatta av spelets egna; märken och sponsorlogotyper borttagna.')
PIT_TRIPO = 'Förenklad från 5 miljoner till 25 000 trianglar med ny texturbild; märken och registreringsskyltar borttagna.'

rows, seen = [], set()
MAN_NAME = {'models/' + v['file']: v.get('name', '') for v in list(MAN.get('cars', {}).values()) + [x for x in MAN.get('pitProps', {}).values() if isinstance(x, dict)] if isinstance(v, dict) and v.get('file')}
def add(file, use, kind=None):
    if file in seen or not os.path.exists(os.path.join(SRC, file)): return
    seen.add(file); ex, gen = extras(os.path.join(SRC, file))
    if 'tools/kupe' in gen: return  # vår egen kupé listas för sig
    author, aurl = split_author(ex.get('author', '')); lic, lurl = split_lic(ex.get('license', ''))
    if lic == 'Tripo AI': lic, lurl = 'Rokkikraft', ''   # gjorda med Tripo AI på betald plan: modellerna ägs av Arvid Andersson
    title = re.sub(r'\s*\(.*\)\s*$', '', ex.get('title', '')).strip() or file
    if 'tripo' in gen and MAN_NAME.get(file): title = MAN_NAME[file]   # egna Tripo-modeller: namnet ur manifestet (utan tävlingsnummer och lagnamn)
    base = next((v for k, v in CHANGES.items() if k in gen), 'Används i spelet.'); change = ex.get('changes') or base
    if change.startswith('Märken och sponsorlogotyper borttagna'): change = base.rstrip('. ') + '; märken och sponsorlogotyper borttagna.'  # tools/modeller/logos.py
    change = change.replace('; Märken och sponsorlogotyper borttagna', '; märken och sponsorlogotyper borttagna')
    if 'tripo_bil' in gen and kind: change = {'livery': LIVERY, 'full': LIVERY_FULL, 'pit': PIT_TRIPO}[kind]
    if file == 'models/' + MAN.get('cabin', {}).get('file', ''):   # kupén: Arvids egen Tripo-modell (filen saknar upphovsuppgifter)
        title, author, aurl, lic, lurl = 'Kupén (kupen.glb)', 'Arvid Andersson', '', 'Rokkikraft', ''
        change = 'Gjord med Tripo AI; förenklad från 5 miljoner till 200 000 trianglar med ny texturbild.'
    rows.append({'file': file, 'use': use, 'title': title, 'author': author, 'authorUrl': aurl, 'license': lic, 'licenseUrl': lurl, 'source': ex.get('source', ''), 'changes': change})

for k, v in MAN.get('cars', {}).items(): add('models/' + v['file'], 'Bil: ' + v.get('name', k), 'full' if v.get('full') else 'livery' if v.get('livery') else None)
for k in ('driver', 'driverStand', 'rim', 'crowd', 'trees', 'cabin'):
    if MAN.get(k, {}).get('file'): add('models/' + MAN[k]['file'], USE[k])
for k, v in MAN.get('pitProps', {}).items():
    if isinstance(v, dict) and v.get('file'): add('models/' + v['file'], 'Depån: ' + v.get('name', k), 'pit')
rows.sort(key=lambda r: (r['use'].split(':')[0], r['title'].lower()))

OTHER = [
    {'what': 'Musiken (Rolling Swedish Roads, Turbo Grid, Menu Motif, Lasse o Kaj, Ei riemulla rajaa)', 'by': 'Arvid Andersson', 'license': 'Rokkikraft'},
    {'what': 'Kouvola-banans mark och höjder (3D-skanning av banan)', 'by': 'Timo Korkalainen', 'license': 'CC BY 4.0', 'url': 'https://sketchfab.com/timokorkalainen'},
    {'what': 'Inter (valutatecknets form, assets/font/rokkiraha.woff2)', 'by': 'The Inter Project Authors', 'license': 'SIL Open Font License 1.1', 'url': 'https://github.com/rsms/inter/blob/master/LICENSE.txt'},
    {'what': 'three.js (3D-motorn)', 'by': 'three.js authors', 'license': 'MIT', 'url': 'https://github.com/mrdoob/three.js/blob/dev/LICENSE'},
]

md = ['# Upphovspersoner och licenser', '',
      'Alla 3D-modeller från andra upphovspersoner som används i Rokkikraft, med titel, upphovsperson, licens, länk till originalet och hur modellen har bearbetats för spelet. Originalen finns att ladda ner på länkarna.', '',
      '| Används till | Titel | Upphovsperson | Licens | Original | Bearbetning |', '|---|---|---|---|---|---|']
for r in rows:
    au = f"[{r['author']}]({r['authorUrl']})" if r['authorUrl'] else r['author']; li = f"[{r['license']}]({r['licenseUrl']})" if r['licenseUrl'] else r['license']
    md.append(f"| {r['use']} | {r['title']} | {au} | {li} | {r['source'] or '–'} | {r['changes']} |")
md += ['', '## Övrigt', '']
for o in OTHER: md.append(f"- **{o['what']}**: {o['by']} ({o['license']}{', ' + o['url'] if o.get('url') else ''})")
open(os.path.join(ROOT, 'CREDITS.md'), 'w').write('\n'.join(md) + '\n')
js = '// Skrivs av tools/modeller/credits.py – ändra inte för hand. Visas under Inställningar → Upphovspersoner och licenser.\nexport const CREDITS = ' + json.dumps(rows, ensure_ascii=False) + ';\nexport const CREDITS_OTHER = ' + json.dumps(OTHER, ensure_ascii=False) + ';\n'
open(os.path.join(ROOT, 'js/credits.js'), 'w').write(js)
print(len(rows), 'modeller;', sorted({r['license'] for r in rows}))
for r in rows:
    if (not r['source'] and r['license'] != 'Rokkikraft') or not r['author']: print('  SAKNAS:', r['file'], r['title'], r['author'], r['source'])  # egna AI-modeller finns inte på nätet
