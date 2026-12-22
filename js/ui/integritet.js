// Inställningar → Integritet: vad spelet sparar på enheten och vad som skickas till andra spelare via de publika servrarna (js/net.js).
// Ändra texten här (och i js/lang/) när spelet börjar spara eller skicka något nytt.
import { ddPanel } from './core.js';

const MAIL = 'anderssonarre@gmail.com'; // kontaktadressen, synlig för alla

export function privacyPanel() {
  return ddPanel('s-integ', 'Integritet', `<h3>Sparas på din enhet</h3>
    <p class="dim">Bilar, pengar, resultat, inställningar, namn, team och eventuell ålder och kön sparas i webbläsaren på den här enheten. Ålder och kön används bara för att visa vilka klasser du får köra och skickas inte vidare. Rokkiralli Garage sparar också allt på enheten, även bilder och mätvideor.</p>
    <h3>Skickas till andra spelare</h3>
    <p class="dim">När spelet är öppet skickas ditt namn i spelet, ett slumpat spelar-id och om du kör just nu, så att andra kan se och bjuda in dig.</p>
    <p class="dim">Topplistor och säsongen visar namn, team, klass, körtid, antal lopp, vinster, varvtider och poäng. Klassen kan visa ungefär hur gammal du är, till exempel Senior Rock, eller att du är kvinna i Lady Rock. Annonser på Marketplace visar bilen, priset och din text.</p>
    <p class="dim">I online-rum skickas bilens läge och det du skriver i chatten. Dina lopp sänds också live. Det kan stängas av under Inställningar → Race just nu.</p>
    <h3>Servrarna</h3>
    <p class="dim">Rokkikraft har ingen egen server. Det som skickas går via två publika servrar, HiveMQ och EMQX. Sajten ligger på GitHub Pages. De företagen kan se din IP-adress. Meddelandena är inte privata och kan läsas av andra, så skriv inget hemligt i chatten.</p>
    <h3>Dina val</h3>
    <p class="dim">Använd gärna ett smeknamn i stället för ditt riktiga namn. Spelet har ingen reklam, inga spårningskakor och ingen besöksstatistik.</p>
    <p class="dim">Det som finns på enheten tar du bort med Återställ sparning eller genom att rensa webbplatsdatan. Vill du få bort ditt namn från topplistorna, eller fråga något, kontakta Arvid Andersson: <a href="mailto:${MAIL}" data-noi18n>${MAIL}</a></p>`, { ico: '🔒', sub: 'Vad som sparas på enheten och vad andra kan se' });
}
