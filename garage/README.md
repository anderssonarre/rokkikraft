# Rokkiralli Garage

Privat app för Rokkiralli-bilar: bilregister, setup-databas, reservdelar, kostnader, jämförelser och effektmätning (kamera + GPS). Språk: svenska, suomi, English.

## Så fungerar den

- Ren webbapp, ingen server. Den publiceras med GitHub Pages direkt från grenen `main`.
- Inga konton: allt sparas **på den enhet du använder**, i webbläsarens lagring (IndexedDB). Ett konto från en äldre version flyttas över en gång när man loggar in en sista gång.
- Ingen synkronisering mellan enheter. Flytta data med **Backup → Exportera allt** och **Backup → Importera backup**.
- Appen hämtar inga resultat, startlistor eller namn från andra webbplatser.

## iPhone

Öppna adressen i Safari → Dela → Lägg till på hemskärmen. Rensar du Safaris webbplatsdata försvinner garaget, så exportera en backup ibland.

## Filer

- `index.html` – appen
- `local-backend.js`, `account-sync.js` – läser konton från den äldre versionen när de flyttas över
- `account-store.js`, `accounts.js` – lagring på enheten, backup och flytt från gamla konton
- `translations.js`, `preferences.js` – språk och utseende
- `power.js`, `app.js`, `hud.js` m.fl. – appens vyer
