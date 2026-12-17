# Modellstandard för bilar (GLB / glTF 2.0)

**Snabbast:** Garage → *3D-modell (GLB)* → välj en .glb-fil. Spelet passar in modellen automatiskt (längsta axeln längs bilen,
skala efter bilens riktiga längd, på marken, centrerad), hittar hjulen på namn (wheel/tire/tyre/rim/hjul …) och lacken
(material som heter paint/body/lack/carpaint, annars det största färgade materialet). Vrid 90° / vänd fram–bak med knapparna.
Modellen sparas i webbläsaren (IndexedDB) och används både i garaget och på banan. Vill du att modellen ska följa med spelet
för alla: skriv in den i manifestet enligt nedan och packa den till `assets/pak/` (se `tools/pack/LÄSMIG.md`) – modellerna
ligger krypterade, det finns inga lösa .glb-filer på sajten. Fyll i titel, upphovsperson, licens och länk i filen och kör
`tools/modeller/credits.py` så att listan över upphovspersoner (Inställningar) blir rätt.

1. **Format**: en `.glb` per bil, packad till `assets/pak/` med `node tools/pack/pak.mjs pack` (sökvägen `models/<fil>.glb`). Helst under 3 MB och under ~60 000 trianglar (6 bilar per heat).
2. **Licens**: bara modeller som får användas i projektet (egna, CC0, CC-BY med namngivning). Skriv licens och upphovsperson i manifestet.
3. **Enheter och riktning**: meter, +X framåt, +Y uppåt, bilens mitt i origo, marken vid y = 0. Annars justera med `scale`, `rotY` och `offset` i manifestet.
4. **Namn på noder**:
   - `wheel_fl`, `wheel_fr`, `wheel_rl`, `wheel_rr`: hjulen, med pivot i navets mitt. Spelet snurrar dem runt Z och styr framhjulen runt Y.
   - Allt annat är kaross. Dörrar, huv, lampor och interiör får gärna vara egna noder (`door_fl`, `hood`, `light_front` …) för framtida skadesystem.
5. **Material** (PBR metallic/roughness; texturer i sRGB för färg, linjära för normal/roughness/metalness/AO):
   - material vars namn innehåller `paint`, `lack` eller `body` byts mot spelarens lackfärg (klarlack),
   - glas: låg roughness, gärna `alphaMode: BLEND`,
   - övrigt (plast, gummi, krom, lampor med emissive) används som det är.
6. **Manifest** (`assets/models/manifest.json`), nyckel = spelets bil-id (se `CARS` i `js/data.js`):

```json
{
  "cars": {
    "passat_rx": { "file": "vw_passat_b5.glb", "scale": 1, "rotY": 0, "offset": [0, 0, 0],
                   "license": "CC-BY 4.0", "author": "Namn", "source": "länk" }
  }
}
```

Fler fält i manifestet: `flip: true` vänder fram/bak, `paint: false` behåller modellens textur men byter karossfärgen i texturen mot spelarens färg (dekaler och detaljer blir kvar),
`livery: true` låter bilen behålla sin egen dekor helt (lack, dekaler och rutor i texturen och inredningen i modellen – spelarens färg används inte; för lagets egna bilar som K265 och J22), `paintMat: "namn"` väljer vilket material som är lacken, `wheels: "regex"` anger hjulnoderna (eller `false` = hitta hjulen på formen, där karossen når marken).
Modellens egna hjul tas alltid bort och spelets hjul flyttas till deras plats och får deras storlek (`keepWheels: true` stänger av det), `lift` höjer modellen (m). Kontrollera alla bilar i `tests/modeller.html`
(fronten ska peka åt höger).

Saknas manifestet eller en post används den inbyggda bilen. Fysiken använder alltid spelets egna mått – modellen är bara utseende.

**AI-modeller från Tripo (en enda tät mesh på flera miljoner trianglar):** `tools/modeller/tripo_bil.py` lägger modellen rätt, lyfter ut
hjulen till `wheel_fl` …, förenklar karossen till ca 50 000 trianglar (`qem.c`) och gör en ny texturbild. Märken och sponsortexter
målas över med lådor i bilens koordinater i en jobbfil (se `tools/modeller/tripo_passat_265.json`).
