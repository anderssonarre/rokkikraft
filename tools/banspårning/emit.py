import json
G = json.load(open('/tmp/trk/geo.json'))
lines = ['// Bangeometri spårad ur flygbilder (Apple Kartor) av de riktiga banorna: mittlinje, bredd, underlag och lisälenkkins egen väg.',
         '// Genererad av verktyget i tools/ (spårning längs vägen i bilden). Koordinater i meter: x österut, z söderut.',
         'export const GEO = {']
for tid, g in G.items():
    e = {'waypoints': g['waypoints'], 'customJoker': g['customJoker']}
    if g.get('elev'): e['elev'] = g['elev']
    for k in ('posts', 'buildings', 'paddock'):
        if k in g: e[k] = g[k]
    lines.append(f"  {tid}: {json.dumps(e, separators=(',', ':'))},")
lines.append('};')
open('/home/claude/rokkikraft/js/trackgeo.js', 'w').write('\n'.join(lines) + '\n')
