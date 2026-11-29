# Säkerhet & bevakning

## Åtkomstkod
`js/gate.js` visar en kodruta innan spelet startar och igen efter mer än 10 minuter utan aktivitet. Koden lagras bara som
saltad SHA-256 (`HASH` i gate.js). Byta kod: räkna ut `sha256('rokkikraft-gate:' + nyKod)` och byt `HASH`.
OBS: allt körs i webbläsaren, så koden håller obehöriga borta från spelet men skyddar inga hemligheter.

## Nödstopp (status.json)
`status.json` i repots rot: `{ "down": true, "msg": "…" }` stänger spelet för alla inom ca 20 s (öppna flikar kollar var 20:e s).
Öppna igen: sätt `"down": false` och pusha.

## Bevakning (schemalagd uppgift, varje timme)
Kontrollerar nya commits (okända författare, misstänkt kod: externa skript, eval/obfuskering, gruvprogram, omdirigeringar,
formulär som samlar lösenord/kort, borttagen åtkomstkod eller nödstopp, ändrad CNAME), att rokkikraft.fi visar spelet från
repot, och att status.json är i ordning. Konstigt → meddelande. Kritiskt → nödstopp (down: true) + meddelande.
Kända författare: Arvid Andersson / anderssonarre (GitHub-adresserna) och Claude <noreply@anthropic.com>.
