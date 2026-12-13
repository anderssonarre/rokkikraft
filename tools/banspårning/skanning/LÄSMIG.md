# Bana ur en 3D-skanning (Kouvola, 13.12.2026)

Källa: "Tykkimäen Moottorirata - Kouvola" (Sketchfab: Timo Korkalainen, CC-BY-4.0), 207 MB GLB – ligger inte i repot.

1. `ortho.py <glb> 700` – flygfoto (`ortho.png`) och höjdkarta (`hgt.npz`) ovanifrån.
2. `fit3.py` / `fit4.py` – letar skala, vridning och läge där skanningens vägar ligger på flygbildens vägar (grov / fin sökning).
3. `elev.py` – avbildningen skanning → spelets koordinater (`xform.json`, med `px2m` ur fargkod-JSON:en) och höjden under mittlinjen → `ELEV` i `kouvola.py`.
4. `ground.py` – flygfotot i spelets koordinater (`assets/tracks/kouvola_mark.jpg`) och bitmaskar för täckning, träd och gräs (2 m-rutor) → `ground` i trackgeo.

I spelet: `view3.js` lägger fotot på terrängen (inte närmast vägen och inte på vintern), sätter träd där skanningen har träd och grästuvor bara där det är grönt.

# Övriga banor ur flygbilderna (13.12.2026)

`flygbild_mark.py <banor> <ut.json>` gör samma sak ur Arvids flygbilder: Apple Kartor-skärmbilderna (mappning ur
`/tmp/trk/geo.json`: px = (spel + cen) / s) eller de färgkodade kartorna (fargkod-JSON:ens `px2m`). Statusrad, sökfält,
knappar och färgmarkeringar maskas bort (där syns spelets egen mark), skog = mörkt, grönt och strukturerat, gräs = grönt.
Hyvinkää använder en äldre skärmbild utan färgkod som passats in på den färgkodade kartan (`flygbild_inpassning.py`, SIFT).
Höjderna är oförändrade (bara Kouvola har uppmätt höjd).
