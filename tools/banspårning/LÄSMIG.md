# Banspårning ur flygbilder

Banorna i `js/trackgeo.js` är spårade ur flygbilder (Apple Kartor) av de riktiga banorna.

1. `route.py spec_X.json ut.json overlay.png`: följer vägen i bilden mellan grova punkter (billigaste väg i en vägmask). Ger mittlinje och lisälenkki i pixlar.
2. `build.py`: skalar till meter (känd banlängd eller vägbredd) och jämnar ut knyckar. Tar också fram bredd och asfalt/grus ur bildens färger, och returvägen och depåplanen ur de ritade markeringarna (PAD).
3. `emit.py`: skriver `js/trackgeo.js`.
4. `remap.mjs`: flyttar flaggposter och byggnader till de nya banorna.

Bilderna själva ligger inte i repot.

Vessingsboda ring (Åland) spårades ur en skärmbild där spelaren ritat banan själv: `vessingsboda.py bild.png ut.json`
läser de röda markeringarna (streckad = banan, heldragen = lisälenkki, pilar = startväg och utkörning) och skriver
GEO-posten. Banan har en egen startväg från depåns norra ände (`paddock.start`) och en lisälenkki med eget underlag
(`customJoker.surface`).

Somero (Somuran moottorirata) spårades ur en vanlig skärmbild av Apple Kartor: `somero.py bild.jpg ut.json kontroll.png`.
Skalan (0,406 m/px) är uträknad ur kartrutornas förstoring och skarvar, se filens början. Banans kanter söks fram ur bilden,
platsens namnskylt (som täcker en bit av långa rakan) hoppas över. Lisälenkkins läge och höjderna är uppskattade.
