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

## Skydd mot elak data från nätet (js/net.js)
Online-rum, topplistan, dagens utmaning och närvaron går via publika MQTT-mäklare utan inloggning, så vem som helst kan
skicka meddelanden dit. Därför tvättas allt som kommer in innan spelet ser det (`scrub`/`clean` i js/net.js):
- tecknen `< > " ' \`` byts mot ofarliga lika-tecken och styrtecken tas bort – ett namn eller en chattrad kan aldrig bli kod i sidan
- nycklar som `__proto__` släpps, och djup, längd och storlek (256 kB) begränsas; listor högst 3000 spelare
- id:n, siffror och rumskoder kontrolleras (rimliga intervall, inga tidsstämplar i framtiden)
- `?broker=` i adressen får bara välja bland de kända mäklarna
- lägesrapporter under online-race släpper bara in siffror, och namn i HUD:en skrivs ut som text (`escH` i js/race.js)

## Rimlighetskontroll av rekord (js/ui/top.js, js/ui/dag.js)
Banrekord och dagens utmaning visar inte tider som är snabbare än ett snitt på 300 km/h runt banan (`minLap`).
Spelets snabbaste AI ligger runt 3–4 gånger långsammare än gränsen, så riktiga tider påverkas inte.
Begränsning: utan egen server går det inte att bevisa att en *rimlig* tid är äkta – den som ändrar sitt eget spel kan
fortfarande skicka en påhittad men trovärdig tid, och i online-race simulerar var och en sin egen bil.

## Säkerhetsregel i webbläsaren (Content-Security-Policy i index.html)
Webbläsaren kör bara skript från spelets egen domän (inga inbäddade skript, inga `onclick=`), och spelet får bara prata
med sina egna filer och de två mäklarna (wss://broker.hivemq.com:8884, wss://broker.emqx.io:8084). Ny mäklare eller ny
extern tjänst → lägg till den i `connect-src`. `node tests/selftest.mjs` larmar om regeln saknas eller om någon skriver
`onclick=` o.d. i HTML-strängar (det stoppas av regeln och fungerar då inte).

## GitHub-kontot
Den största risken för en statisk sajt är att någon kommer åt kontot och ändrar filerna. Ha tvåstegsverifiering på
och skydda grenarna `main` och `gh-pages` (Settings → Branches/Rules: ingen force-push, ingen borttagning).
