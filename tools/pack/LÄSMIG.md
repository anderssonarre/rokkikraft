# Skyddade 3D-modeller (assets/pak)

Alla 3D-modeller (GLB) ligger krypterade (AES-256-CTR) i `assets/pak/`. Filnamnen är en hash av sökvägen, så de avslöjar inte
vilken modell det är, och det finns inga .glb-filer att ladda ner från sajten. Spelet dekrypterar en modell i webbläsaren när den
behövs (`graphics/assets/pack.js`, `protect(loader)` på GLTFLoader).

Skyddet hindrar enkel nedladdning. Det går inte att göra en modell helt omöjlig att få ut i en webbläsare: den måste till slut
finnas hos spelaren för att kunna ritas. Gamla versioner av repot (git-historiken) innehåller dessutom de okrypterade filerna.

## Ändra eller lägga till en modell

    node tools/pack/pak.mjs unpack /tmp/m          # alla modeller som manifestet använder → /tmp/m/models/…, /tmp/m/city/…
    # ändra eller lägg till filer i /tmp/m (samma struktur som assets/), skriv in nya i assets/models/manifest.json
    node tools/pack/pak.mjs pack /tmp/m            # krypterar allt under /tmp/m till assets/pak/
    node tools/pack/pak.mjs list                   # kontroll: ✓ för varje modell som finns packad
    python3 -B tools/modeller/credits.py /tmp/m    # uppdaterar listan över upphovspersoner (CREDITS.md, js/credits.js)

Kupén är Arvids `kupen.glb` från Tripo, oförändrad (full detalj, meshopt-komprimerad); hur den passas in står i manifestets `cabin.fit`.

Märken och sponsorlogotyper tas bort ur modellerna med `python3 -B tools/modeller/logos.py /tmp/m` (vad som görs per modell står
längst ned i filen) – kör den på en uppackad mapp och packa sedan som ovan.
