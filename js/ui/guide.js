// Instruktioner för hela spelet (Inställningar → Instruktioner) – skrivet för en ny spelare som inte kan Rokkikraft eller rokkiralli.
// Texten är lång och full av fetstil och listor, så den skrivs färdig på alla tre språken här i stället för att gå genom ordlistorna
// i js/lang (de översätter textnod för textnod, vilket ger hackig grammatik i långa stycken). Hela panelen har data-noi18n.
// Ändrar du spelet: uppdatera kapitlet på alla tre språken.
import { dd } from './core.js';
import { getLang } from '../i18n.js';

const K = s => `<kbd>${s}</kbd>`;

const SV = {
  title: 'Instruktioner – så spelar du Rokkikraft',
  sub: 'Allt om spelet för nya spelare, kapitel för kapitel',
  intro: 'Rokkikraft är ett spel om <b>rokkiralli</b> – finsk folkrace där man bygger billiga bilar enligt regelboken (Rokkiralli ry Sääntökirja 2026) och kör korta heat på grus-, asfalt- och isbanor, flera bilar samtidigt. Öppna ett kapitel i taget.',
  btnIntro: '🪪 Kör introduktionen', btnGarage: '🔧 Till garaget',
  ch: [
    ['start', '🚀', 'Kom igång', 'Från noll till första heatet', `
      <p>Du börjar med <b>10 000 𝗋</b> och en slumpad bil ur <b>850 𝗋-klassen</b> (en vanlig bruksbil, till exempel en Matsula Kuusikko eller en Volga 240) i gatskick. Den måste byggas om och besiktas innan den får tävla.</p>
      <ol>
        <li><b>Inställningar:</b> skriv ditt förarnamn. Fyll gärna i ålder och kön – de styr vilka klasser du får köra (lämnar du dem tomma är alla klasser öppna).</li>
        <li><b>Kör introduktionen</b> (knapp i huvudmenyn och här nedanför): ett guidat övningsvarv om gas, broms, styrning, handbroms, kameror, lisälenkki och vad som händer utanför vägen. Den ger prestationen Körkort.</li>
        <li><b>Garage → Fixa allt:</b> ett tryck köper störtbur, stol, bälten, nät och besiktning (865 𝗋 för en ny bil). Sedan står det <b>✓ Redo</b> vid bilen på startsidan.</li>
        <li><b>Tävla → Snabbstart:</b> välj bana och tryck <b>Starta heat</b>. När du känner dig säker: <b>Karriär</b> för en hel tävlingsdag med kval och finaler. Kortet <b>Nästa steg</b> på startsidan visar alltid vad du kan göra härnäst.</li>
      </ol>
      <p>Går en knapp inte att trycka på står orsaken i den gula rutan ovanför – oftast att bilen inte är besiktad.</p>`],
    ['meny', '🧭', 'Huvudmenyn', 'Vad som finns var', `
      <ul>
        <li><b>Tävla:</b> här väljer du läge. <b>Karriär</b> – klättra genom fyra serier och få bildelar och pengar. <b>Event</b> – samla föremål och lås upp däckrök, neonljus, lack och titlar som bara finns där. <b>Säsong</b> – tävla mot andra spelare om pokaler och stora prispengar. Här finns också Snabbstart, Dagens utmaning och Titta live.</li>
        <li><b>Säsong:</b> en veckolång säsong mot alla som spelar – poäng, pokaler och prispengar.</li>
        <li><b>Online:</b> kör mot kompisar i ett eget rum med rumskod.</li>
        <li><b>Garage:</b> dina bilar, uppgraderingar, reparationer, butiken och finjustering.</li>
        <li><b>Topplista</b> (under Online): speltid, lopp, segrar och bästa varv för alla spelare.</li>
        <li><b>Prestationer:</b> mål som ger pengar, till exempel att vinna rent eller köra alla banor.</li>
        <li><b>Inställningar:</b> namn, språk, kontroller, ljud, grafik, sparning – och de här instruktionerna.</li>
      </ul>
      <p>Raden längst ner tar dig till Hem, Tävla, Garage, Online och Inställningar. Knappen Tillbaka går ett steg upp.</p>`],
    ['kontroll', '🎮', 'Kontroller', 'Tangentbord, handkontroll, ratt och pekskärm', `
      <table class="gk"><tr><th>Funktion</th><th>Tangentbord</th><th>PS4-kontroll</th></tr>
        <tr><td>Gas</td><td>${K('↑')} / ${K('W')}</td><td>R2</td></tr>
        <tr><td>Broms / back</td><td>${K('↓')} / ${K('S')}</td><td>L2</td></tr>
        <tr><td>Styra</td><td>${K('←')} ${K('→')} / ${K('A')} ${K('D')}</td><td>Vänster spak</td></tr>
        <tr><td>Handbroms</td><td>${K('Mellanslag')}</td><td>✕</td></tr>
        <tr><td>Koppling</td><td>${K('F')}</td><td>○</td></tr>
        <tr><td>Växla upp / ner</td><td>${K('E')} / ${K('Q')}</td><td>R1 / L1</td></tr>
        <tr><td>Byt kamera</td><td>${K('C')}</td><td>△</td></tr>
        <tr><td>Ställ tillbaka bilen</td><td>${K('R')}</td><td>□</td></tr>
        <tr><td>Paus</td><td>${K('P')} / ${K('Esc')}</td><td>Options</td></tr>
        <tr><td>Telemetri</td><td>${K('T')}</td><td>Share</td></tr>
        <tr><td>Vindrutetorkare</td><td>${K('V')}</td><td>L3</td></tr></table>
      <ul>
        <li>Håll höger musknapp och dra för att se dig runt bilen.</li>
        <li>Vill du växla själv: stäng av <b>Automatväxling</b> under Förarhjälpmedel (Spela eller Karriär).</li>
        <li>Ratt med pedaler fungerar också. Alla knappar kan bytas under <b>Inställningar → Kontroller</b>.</li>
        <li>Menyerna går att styra med handkontrollen: styrkorset eller vänster spak flyttar markeringen, ✕ väljer, ○ går tillbaka och höger spak scrollar.</li>
        <li>På mobil och surfplatta finns knappar på skärmen (Inställningar → Pekskärmskontroller).</li>
      </ul>`],
    ['garage', '🔧', 'Garaget och bilen', 'Bygga, köpa, trimma och laga', `
      <ul>
        <li><b>Alkukatsastus</b> (Garage): de fem obligatoriska punkterna som måste vara gjorda innan en bil får tävla. Alla nya bilar levereras i gatskick utan störtbur och måste byggas på samma sätt.</li>
        <li><b>Tävlingsklass:</b> varje bil har en klass (se kapitlet Klasserna). Besiktningen visar direkt om bilen uppfyller klassens regler och vad som saknas.</li>
        <li><b>Uppgradera:</b> alla delar med vanliga ord och vad de ger. Den del som ger mest för pengarna är märkt. <b>Butik:</b> bilar, motorer, växellådor och delar med alla detaljer – nya bilar från 850 𝗋 och begagnade på Romutori. Byt aktiv bil under Mina bilar.</li>
        <li><b>Ställ in bilen för</b> grus, asfalt eller is med ett tryck. Under <b>Finjustera</b> finns alla reglage: däck, chassi och motor (lambda, tändläge och bränsle).</li>
        <li><b>Laga:</b> mekaniska fel kostar pengar, plåten riktas gratis.</li>
        <li><b>Marketplace:</b> sälj dina bilar till andra spelare – med pris och egen text, och med allt som är gjort på bilen – och köp deras. När någon köper din bil försvinner den ur garaget och pengarna kommer in.</li>
        <li><b>Lack och startnummer:</b> fler färger låses upp med erfarenhet. Du kan också ladda upp en egen 3D-modell (.glb) av bilen.</li>
        <li>Grafen visar motorns effekt och vridmoment; förhandsvisa en del innan du köper den.</li>
      </ul>`],
    ['klass', '🏷️', 'Klasserna', 'Vetari, Kardaani, Super och de andra', `
      <ul>
        <li><b>Vetari Rock</b> (18+): framhjulsdrivna bilar utan turbo. Start från två led, minst 2 varv, ingen lisälenkki. Bilar som når semifinal eller final kan säljas för 850 𝗋 (myyntivelvoite).</li>
        <li><b>Kardaani Rock</b> (18+): samma regler för bakhjulsdrivna bilar. Svetsad diff är tillåten.</li>
        <li><b>Super Rock</b> (18+): de starkaste bilarna – turbo och fyrhjulsdrift tillåtna, ingen viktgräns, kräver Super-bur, 6-punktsbälte och sidospeglar. Start från ett led, minst 3 varv plus lisälenkki, sidokontakt förbjuden, ingen myyntivelvoite.</li>
        <li><b>Junior Rock</b> (15–18), <b>Lady Rock</b> (kvinnor 18+), <b>Senior Rock</b> och <b>Super Senior Rock</b> (50+): ett led, minst 3 varv plus lisälenkki.</li>
      </ul>
      <p>Anmälningsavgiften är 0–60 𝗋 per tävlingsdag beroende på klass.</p>`],
    ['heat', '🏁', 'Så går ett heat till', 'Start, varv, lisälenkki och målgång', `
      <ol>
        <li><b>Formation:</b> bilarna kör från depån fram till startrutorna. Tryck valfri knapp för att hoppa direkt till starten.</li>
        <li><b>Start:</b> stå still tills startljusen ger klartecken och det står <b>KÖR!</b> Rör sig bilen före det är det tjuvstart (Vi).</li>
        <li><b>Varv:</b> kör det antal varv som gäller. Varv, placering och tid syns uppe på skärmen.</li>
        <li><b>Lisälenkki (jokern):</b> i klasser med lisälenkki ska den längre slingan köras <b>exakt en gång</b> per heat. Kör in mellan konerna vid infarten och ut mellan konerna vid utfarten. Missar du den, välter en kon eller kör in eller ut någon annanstans blir det Li.</li>
        <li><b>Utanför vägen:</b> en klocka räknar ner från 3 och bilen ställs tillbaka på vägen. ${K('R')} gör det direkt. Genar du utanför vägen stoppas bilen (GENVÄG). Mellan delar av banan som går nära varandra finns en osynlig gräns i diket.</li>
        <li><b>Målgång:</b> efter målflaggan kör bilen själv av banan till STOP-skylten och depån. ${K('Enter')} (eller ett tryck på skärmen) hoppar direkt till resultatet.</li>
      </ol>
      <p><b>Skador:</b> smällar ger bucklor och kan skada kylare, motor, fjädring, styrning, växellåda och avgasrör – meddelandet på skärmen säger vad som hänt. Vit ånga ur motorrummet = kylaren läcker eller motorn kokar. Tjock vit rök ur avgasröret = topplockspackningen har gått; det händer om du pressar en varm motor för länge. Rullar bilen (takrännan i marken) är heatet slut (KA). <b>Paus</b> ger Fortsätt eller Bryt heatet. Efter heatet kan du se en repris och spara bilder.</p>`],
    ['regler', '⚖️', 'Regler och straff', 'Li, Vi, varningar och gul flagg', `
      <ul>
        <li><b>Ordningen i resultatet:</b> felfria förare först, sedan <b>Li</b> (lisälenkki missad eller felkörd), <b>Vi</b> (tjuvstart), brutna (<b>K</b>) och rullade (<b>KA</b>), sedan förare med varning och sist de som inte startade (<b>P</b>).</li>
        <li><b>Varningar A1–A8</b> gäller kontakt: knuff i bakhörnet, påkörning, sidokontakt där det är förbjudet, att kila sig in eller pressa, knuffa bakifrån, filbyte i starten och att köra ut från lisälenkki framför någon. <b>B1–B9</b> gäller gul flagg, STOP-skylten, körning efter målflaggan, flaggade hinder, vårdslös körning och säkerhet.</li>
        <li><b>Gul flagg:</b> när en bil står stilla på banan – sänk farten med minst 20 km/h innan du når den och kör inte om inom 30 m.</li>
        <li><b>Tre varningar</b> ger Hylky (dagens poäng nollas) och <b>lippumiespesti</b>: du måste göra en dag som flaggvakt (knappen Nästa steg på startsidan) innan du får tävla igen. Varningarna försvinner när du kör en hel tävling rent.</li>
        <li><b>Fusk:</b> genar du lisälenkkin över udden mellan in- och utfartsbenet på Tammisaari bryts heatet (K) och du skickas ut till inloggningen – åtkomstkoden måste skrivas igen.</li>
        <li><b>Rokkivakten</b> är spelets anticheat. Den för bok över alla pengar och betalar bara för lopp som verkligen har körts. Tre stoppade fuskförsök på ett dygn stänger online, topplistor och Marketplace i ett dygn. Boken ser du under Inställningar.</li>
      </ul>`],
    ['karriar', '🏆', 'Tävlingsdagen och karriären', 'Kval, heat, finaler, service och försäljning', `
      <ul>
        <li><b>Karriären</b> har fyra nivåer – Kevätkausi, Kesäpörssi, Talvipörssi och Mestaruussarja – med tävlingsdagar på riktiga banor. Poäng låser upp nästa nivå.</li>
        <li><b>En tävlingsdag:</b> anmälan → Alkuerä → Keräilyerä → Last Call → Semifinal → finaler från F till A. De två bästa i varje alkuerä- och keräilyerä-heat och vinnaren av Last Call går till semifinalen. Semifinalen avgör vilken final du kör, och de tre bästa i varje final går upp till nästa (nousu). <b>KESKÖIDÄ</b> hoppar över Alkuerä eller Keräilyerä. Heat där du inte kör räknas ut automatiskt.</li>
        <li><b>Servicepaus</b> mellan heaten: 30 serviceminuter (ungefär två minuter i verkligheten) att laga skador, byta däck och fästa avgasröret – välj det viktigaste först.</li>
        <li><b>Pris och poäng</b> efter slutplaceringen; mest för A-finalens vinnare. Under Mästerskapsinställningar väljer du förare per start, antal heat och AI-svårighet.</li>
        <li><b>Myyntivelvoite (850 𝗋):</b> i myyntiluokat kan bilar som kommit långt i finalerna köpas av andra genom lottdragning. Köp egna lotter (20 𝗋) för att skydda bilen – annars kan den säljas för 850 𝗋 och försvinna ur garaget.</li>
        <li><b>Sponsorer</b> betalar för varje karriärtävling och ger bonus när du klarar deras mål (kontrakt på 3 tävlingar).</li>
        <li><b>Bilar:</b> kör med din egen bil eller en spec-bil (alla kör samma Matsula Kuusikko Spec 1–5).</li>
      </ul>`],
    ['sasong', '📆', 'Säsongen', 'En vecka = ett år, mot alla spelare', `
      <ul>
        <li>En vecka i verkligheten är ett år i spelet (måndag 00:00 – söndag 23:59, finsk tid). Varje dag är en tävlingshelg: lördagstävlingen körs 12–18 och söndagstävlingen 18–24.</li>
        <li>Måndag–fredag körs på sommarbanor, lördag–söndag på is. Klasserna lottas per dag – Super kör både lördag och söndag.</li>
        <li>Varje tävling är en hel tävlingsdag och kan köras en gång per klass. Datorförarna kör alltid på 100 %.</li>
        <li>Poängen jämförs med alla spelare i klassen. Topp 3 får prispengar (Super 10 000 / 5 000 / 1 000 𝗋, övriga klasser 10 % av det) och topp 10 får en pokal.</li>
      </ul>`],
    ['online', '🌐', 'Online', 'Kör mot kompisar', `
      <ul>
        <li><b>Skapa rum</b> och skicka rumskoden eller länken till kompisarna – eller skriv in en kod och tryck <b>Gå med i rum</b>. Du kan också bjuda in spelare som har spelet öppet.</li>
        <li>Värden väljer bana, väder, varv, antal datorförare, AI-svårighet och förare per start och trycker Starta. Alla kör sin egen aktiva bil (eller alla samma bil om värden väljer det).</li>
        <li>I rummet finns chatt, en säsong med gemensam poängtabell och <b>Starta nytt race</b> med samma gäng.</li>
        <li>När du inte kör själv kan du titta: ◀ ▶ eller ${K('E')} / ${K('Q')} byter bil och ${K('C')} byter kamera.</li>
      </ul>`],
    ['mer', '🎯', 'Fler sätt att köra', 'Snabbstart, dagens utmaning och live', `
      <ul>
        <li><b>Snabbstart:</b> välj bana, varv, antal motståndare, lisälenkki på eller av, väder, tid på dygnet och AI-svårighet. <b>Tidskörning</b> är ensam körning mot klockan.</li>
        <li><b>Dagens utmaning:</b> samma bana, bil, väder och tid på dygnet för alla spelare under ett dygn – tidskörning i spec-bil med egen topplista per dag.</li>
        <li><b>Race just nu:</b> titta live på andra som kör, eller flyg fritt runt banan.</li>
      </ul>`],
    ['pengar', '💰', 'Pengar och erfarenhet', 'Hur du tjänar och vad som kostar', `
      <ul>
        <li><b>Valutan</b> heter rokkiraha och skrivs 𝗋.</li>
        <li><b>Inkomster:</b> prispengar i heat och mästerskap, säsongens priser, sponsorer, prestationer och Räknebänken (räkneuppgifter) – och 850 𝗋 om bilen säljs på myyntitilaisuus.</li>
        <li><b>Utgifter:</b> anmälningsavgifter, bygget, delar, reparationer och lotter.</li>
        <li><b>Erfarenhet (XP)</b> får du efter varje heat – mer för bra placering, vinst, målgång och rent lopp. Nivåerna låser upp nya lackfärger och 3–15 % mer prispengar; nivå 11 ger titeln Veteraani.</li>
        <li>Har bilen sålts och du saknar bil: köp en ny i garagets marknad.</li>
      </ul>`],
    ['tips', '🛞', 'Körtips', 'Drift, grepp, väder och däck', `
      <ul>
        <li><b>Förarhjälpmedel</b> (under Snabbstart och Karriär): ABS, Antispinn och Automatväxling.</li>
        <li><b>Antispinn PÅ fungerar som driftläge:</b> motorn stryps inte när bilen glider, och antispinnen hindrar att den snurrar. Styr in i kurvan för större vinkel (upp mot 70–80°), rakt eller motstyrning för mindre. Släpper du gasen greppar bilen igen. <b>Antispinn AV:</b> du doserar gasen själv.</li>
        <li><b>Handbromsen</b> kastar ut bakvagnen i snäva kurvor – ge sedan gas och motstyr för att hålla driften.</li>
        <li>Framhjulsdrift drar bilen genom kurvorna, bakhjulsdrift är snabbast på raka och fyrhjulsdrift (bara Super) ligger mittemellan.</li>
        <li>Grus, asfalt och is greppar olika, och regn och snö minskar greppet. Däcken slits mest av sladd, hjulspinn och låsning – byt dem i servicepausen.</li>
        <li>Efter en smäll i fronten kan kylaren läcka – håll koll på temperaturen.</li>
      </ul>`],
    ['instal', '⚙️', 'Inställningar, sparning och app', 'Grafik, realism, sparning och installation', `
      <ul>
        <li>Här i Inställningar ställer du in språk, förarnamn och team, ljud, kamera, grafik (Auto–Ultra), upplösning, pekskärm, kontroller och om dina lopp sänds live.</li>
        <li><b>Realism:</b> mekaniska skador, krockläge (karossen deformeras), extrem bilfysik, formation före start, bestående hjulspår och en avancerad däckmodell.</li>
        <li><b>Sparning:</b> allt sparas i webbläsaren på den här enheten. Med Exportera och Importera flyttar du sparningen till en annan dator eller mobil.</li>
        <li><b>Installera som app:</b> Rokkikraft som app → Installera Rokkikraft (Chrome eller Edge på datorn, Android). På iPhone: Dela → Lägg till på hemskärmen.</li>
      </ul>`],
  ],
};

const FI = {
  title: 'Ohjeet – näin pelaat Rokkikraftia',
  sub: 'Kaikki pelistä uudelle pelaajalle, luku kerrallaan',
  intro: 'Rokkikraft on peli <b>rokkirallista</b> – suomalaisesta jokamiehenluokan kilpailusta, jossa rakennetaan edullisia autoja sääntökirjan (Rokkiralli ry Sääntökirja 2026) mukaan ja ajetaan lyhyitä eriä sora-, asfaltti- ja jääradoilla monta autoa kerrallaan. Avaa yksi luku kerrallaan.',
  btnIntro: '🪪 Aja johdanto', btnGarage: '🔧 Talliin',
  ch: [
    ['start', '🚀', 'Pääse alkuun', 'Nollasta ensimmäiseen erään', `
      <p>Aloitat <b>10 000 𝗋</b>:lla ja satunnaisella katukuntoisella autolla <b>850 𝗋:n luokasta</b> (tavallinen käyttöauto, esimerkiksi Matsula Kuusikko tai Volga 240). Auto pitää rakentaa ja katsastaa ennen kuin sillä saa kilpailla.</p>
      <ol>
        <li><b>Asetukset:</b> kirjoita kuljettajanimesi. Täytä myös ikä ja sukupuoli – ne ratkaisevat, missä luokissa saat ajaa (tyhjinä kaikki luokat ovat auki).</li>
        <li><b>Aja johdanto</b> (painike päävalikossa ja alla): opastettu harjoituskierros kaasusta, jarrusta, ohjauksesta, käsijarrusta, kameroista, lisälenkistä ja siitä, mitä tapahtuu tieltä ulos ajettaessa. Siitä saa saavutuksen Ajokortti.</li>
        <li><b>Talli → Korjaa kaikki:</b> yksi painallus ostaa turvakaaret, istuimen, vyöt, verkon ja katsastuksen (865 𝗋 uuteen autoon). Sen jälkeen etusivulla auton kohdalla lukee <b>✓ Valmis</b>.</li>
        <li><b>Kilpaile → Pikakisa:</b> valitse rata ja paina <b>Aloita erä</b>. Kun olet valmis: <b>Ura</b> eli kokonainen kilpailupäivä karsintoineen ja finaaleineen. Etusivun kortti <b>Seuraava askel</b> näyttää aina, mitä voit tehdä seuraavaksi.</li>
      </ol>
      <p>Jos painiketta ei voi painaa, syy lukee sen yläpuolella olevassa keltaisessa laatikossa – yleensä auto ei ole katsastettu.</p>`],
    ['meny', '🧭', 'Päävalikko', 'Mitä löytyy mistäkin', `
      <ul>
        <li><b>Kilpaile:</b> täällä valitset pelitavan. <b>Ura</b> – nouse neljän sarjan läpi ja saat auton osia ja rahaa. <b>Tapahtuma</b> – kerää esineitä ja avaa rengassavu, neonvalot, maali ja tittelit, joita saa vain sieltä. <b>Kausi</b> – kilpaile muita pelaajia vastaan pokaaleista ja isoista rahapalkinnoista. Täällä ovat myös Pikakisa, Päivän haaste ja Katso livenä.</li>
        <li><b>Kausi:</b> viikon mittainen kausi kaikkia pelaajia vastaan – pisteitä, pokaaleja ja palkintorahaa.</li>
        <li><b>Online:</b> aja kavereita vastaan omassa huoneessa huonekoodilla.</li>
        <li><b>Talli:</b> autosi, päivitykset, korjaukset, kauppa ja hienosäätö.</li>
        <li><b>Tulostaulu</b> (Online-kohdassa): peliaika, lähdöt, voitot ja parhaat kierrokset kaikilta pelaajilta.</li>
        <li><b>Saavutukset:</b> tavoitteita, joista saa rahaa, esimerkiksi puhdas voitto tai kaikkien ratojen ajaminen.</li>
        <li><b>Asetukset:</b> nimi, kieli, ohjaimet, äänet, grafiikka, tallennus – ja nämä ohjeet.</li>
      </ul>
      <p>Valikon ylälaidassa näkyvät aktiivinen auto, luokka, teho, kiloa per hevosvoima (alle 5 kg/hv on hyvä) ja onko auto katsastettu. Alempana ovat kokemustasosi ja ajotilastosi.</p>`],
    ['kontroll', '🎮', 'Ohjaimet', 'Näppäimistö, peliohjain, ratti ja kosketusnäyttö', `
      <table class="gk"><tr><th>Toiminto</th><th>Näppäimistö</th><th>PS4-ohjain</th></tr>
        <tr><td>Kaasu</td><td>${K('↑')} / ${K('W')}</td><td>R2</td></tr>
        <tr><td>Jarru / peruutus</td><td>${K('↓')} / ${K('S')}</td><td>L2</td></tr>
        <tr><td>Ohjaus</td><td>${K('←')} ${K('→')} / ${K('A')} ${K('D')}</td><td>Vasen tatti</td></tr>
        <tr><td>Käsijarru</td><td>${K('Välilyönti')}</td><td>✕</td></tr>
        <tr><td>Kytkin</td><td>${K('F')}</td><td>○</td></tr>
        <tr><td>Vaihde ylös / alas</td><td>${K('E')} / ${K('Q')}</td><td>R1 / L1</td></tr>
        <tr><td>Vaihda kameraa</td><td>${K('C')}</td><td>△</td></tr>
        <tr><td>Palauta auto tielle</td><td>${K('R')}</td><td>□</td></tr>
        <tr><td>Tauko</td><td>${K('P')} / ${K('Esc')}</td><td>Options</td></tr>
        <tr><td>Telemetria</td><td>${K('T')}</td><td>Share</td></tr>
        <tr><td>Tuulilasinpyyhin</td><td>${K('V')}</td><td>L3</td></tr></table>
      <ul>
        <li>Pidä hiiren oikeaa painiketta pohjassa ja vedä, niin voit katsella auton ympärille.</li>
        <li>Jos haluat vaihtaa itse: kytke <b>Automaattivaihteet</b> pois kohdasta Ajoavut (Pikakisa tai Ura).</li>
        <li>Myös ratti ja polkimet toimivat. Kaikki näppäimet voi vaihtaa kohdassa <b>Asetukset → Ohjaimet</b>.</li>
        <li>Valikoita voi ohjata peliohjaimella: ristiohjain tai vasen tatti siirtää valintaa, ✕ valitsee, ○ palaa takaisin ja oikea tatti vierittää.</li>
        <li>Puhelimessa ja tabletilla on näyttöpainikkeet (Asetukset → Kosketusnäytön ohjaimet).</li>
      </ul>`],
    ['garage', '🔧', 'Talli ja auto', 'Rakenna, osta, viritä ja korjaa', `
      <ul>
        <li><b>Alkukatsastus</b> (Talli): viisi pakollista kohtaa, jotka on tehtävä ennen kuin autolla saa kilpailla. Kaikki uudet autot toimitetaan katukuntoisina ilman turvakaaria, ja ne rakennetaan samalla tavalla.</li>
        <li><b>Kilpailuluokka:</b> jokaisella autolla on luokka (katso luku Luokat). Katsastus näyttää heti, täyttääkö auto luokan säännöt ja mitä puuttuu.</li>
        <li><b>Päivitä:</b> kaikki osat tavallisilla sanoilla ja mitä ne antavat. Parhaan vastineen rahalle antava osa on merkitty. <b>Kauppa:</b> autot, moottorit, vaihteistot ja osat kaikkine tietoineen – uudet autot alkaen 850 𝗋 ja käytetyt Romutorilta. Vaihda aktiivinen auto kohdassa Omat autot.</li>
        <li><b>Säädä auto</b> soralle, asfaltille tai jäälle yhdellä painalluksella. Kohdassa <b>Hienosäätö</b> ovat kaikki säätimet: renkaat, alusta ja moottori (lambda, sytytysennakko ja polttoaine).</li>
        <li><b>Korjaa:</b> mekaaniset viat maksavat, pellit oikaistaan ilmaiseksi.</li>
        <li><b>Marketplace:</b> myy autojasi muille pelaajille – omalla hinnalla ja tekstillä, kaikkine autolle tehtyine töineen – ja osta heidän autojaan. Kun joku ostaa autosi, se katoaa tallista ja rahat tulevat sinulle.</li>
        <li><b>Maali ja kilpailunumero:</b> lisää värejä aukeaa kokemuksen myötä. Voit myös ladata autostasi oman 3D-mallin (.glb).</li>
        <li>Käyrä näyttää moottorin tehon ja vääntömomentin; esikatsele osaa ennen kuin ostat sen.</li>
      </ul>`],
    ['klass', '🏷️', 'Luokat', 'Vetari, Kardaani, Super ja muut', `
      <ul>
        <li><b>Vetari Rock</b> (18+): etuvetoiset autot ilman turboa. Lähtö kahdesta rivistä, vähintään 2 kierrosta, ei lisälenkkiä. Semifinaaliin tai finaaliin päässeet autot voi joutua myymään 850 𝗋:lla (myyntivelvoite).</li>
        <li><b>Kardaani Rock</b> (18+): samat säännöt takavetoisille autoille. Hitsattu tasauspyörästö on sallittu.</li>
        <li><b>Super Rock</b> (18+): vahvimmat autot – turbo ja neliveto sallittu, ei painorajaa, vaatii Super-kaaret, 6-pistevyön ja sivupeilit. Lähtö yhdestä rivistä, vähintään 3 kierrosta ja lisälenkki, kylkikosketus kielletty, ei myyntivelvoitetta.</li>
        <li><b>Junior Rock</b> (15–18), <b>Lady Rock</b> (naiset 18+), <b>Senior Rock</b> ja <b>Super Senior Rock</b> (50+): yksi rivi, vähintään 3 kierrosta ja lisälenkki.</li>
      </ul>
      <p>Osallistumismaksu on luokasta riippuen 0–60 𝗋 kilpailupäivältä.</p>`],
    ['heat', '🏁', 'Näin erä ajetaan', 'Lähtö, kierrokset, lisälenkki ja maali', `
      <ol>
        <li><b>Muodostelma:</b> autot ajavat varikolta lähtöruutuihin. Paina mitä tahansa näppäintä, niin siirryt suoraan lähtöön.</li>
        <li><b>Lähtö:</b> pysy paikallasi, kunnes lähtövalot antavat luvan ja ruudulla lukee <b>AJA!</b> Jos auto liikkuu sitä ennen, se on vilppilähtö (Vi).</li>
        <li><b>Kierrokset:</b> aja vaadittu määrä kierroksia. Kierros, sijoitus ja aika näkyvät ruudun yläreunassa.</li>
        <li><b>Lisälenkki (jokeri):</b> luokissa, joissa on lisälenkki, pidempi silmukka ajetaan <b>tasan kerran</b> erässä. Aja sisään keilojen välistä tuloaukosta ja ulos keilojen välistä lähtöaukosta. Jos se jää ajamatta, keila kaatuu tai ajat sisään tai ulos muualta, tulee Li.</li>
        <li><b>Tieltä ulos:</b> kello laskee kolmesta ja auto palautetaan tielle. ${K('R')} tekee sen heti. Jos oikaiset tien ulkopuolelta, auto pysäytetään (OIKOTIE). Lähekkäin kulkevien rataosuuksien välissä ojassa on näkymätön raja.</li>
        <li><b>Maali:</b> ruutulipun jälkeen auto ajaa itse radalta STOP-merkille ja varikolle. ${K('Enter')} (tai napautus näyttöön) vie suoraan tuloksiin.</li>
      </ol>
      <p><b>Vauriot:</b> törmäykset tekevät lommoja ja voivat vaurioittaa jäähdytintä, moottoria, jousitusta, ohjausta, vaihteistoa ja pakoputkea – ruudun viesti kertoo, mitä tapahtui. Valkoinen höyry konehuoneesta = jäähdytin vuotaa tai moottori kiehuu. Paksu valkoinen savu pakoputkesta = kannentiiviste on pettänyt; niin käy, jos rasitat kuumaa moottoria liian pitkään. Jos auto kaatuu (vesikouru maassa), erä päättyy (KA). <b>Tauko</b> antaa valinnat Jatka tai Keskeytä erä. Erän jälkeen voit katsoa uusinnan ja tallentaa kuvia.</p>`],
    ['regler', '⚖️', 'Säännöt ja rangaistukset', 'Li, Vi, varoitukset ja keltainen lippu', `
      <ul>
        <li><b>Järjestys tuloksissa:</b> virheettömät kuljettajat ensin, sitten <b>Li</b> (lisälenkki ajamatta tai väärin ajettu), <b>Vi</b> (vilppilähtö), keskeyttäneet (<b>K</b>) ja kaatuneet (<b>KA</b>), sitten varoituksen saaneet ja viimeisinä ne, jotka eivät lähteneet (<b>P</b>).</li>
        <li><b>Varoitukset A1–A8</b> koskevat kosketuksia: takakulmatyöntö, päälleajo, kylkikosketus siellä missä se on kielletty, eteenkiilaus tai painaminen, töniminen takaa, kaistanvaihto lähdössä ja lisälenkiltä eteen ajaminen. <b>B1–B9</b> koskevat keltaista lippua, STOP-merkkiä, ajamista ruutulipun jälkeen, liputettuja esteitä, holtitonta ajoa ja turvallisuutta.</li>
        <li><b>Keltainen lippu:</b> kun auto seisoo radalla – hidasta vähintään 20 km/h ennen kuin saavutat sen, äläkä ohita 30 metrin matkalla.</li>
        <li><b>Kolme varoitusta</b> tuo hylkäyksen (päivän pisteet nollataan) ja <b>lippumiespestin</b>: sinun on toimittava lippumiehenä yhden päivän (etusivun painike Seuraava askel) ennen kuin saat kilpailla uudelleen. Varoitukset poistuvat, kun ajat kokonaisen kilpailun puhtaasti.</li>
        <li><b>Huijaus:</b> jos oikaiset lisälenkin niemen yli tulo- ja lähtöhaaran välistä Tammisaaressa, erä keskeytetään (K) ja sinut heitetään kirjautumiseen – pääsykoodi on kirjoitettava uudelleen.</li>
        <li><b>Rokkivahti</b> on pelin huijauksenesto. Se pitää kirjaa kaikista rahoista ja maksaa vain kilpailuista, jotka on oikeasti ajettu. Kolme estettyä huijausyritystä vuorokaudessa sulkee verkkopelin, tulostaulut ja Marketplacen vuorokaudeksi. Kirjanpidon näet Asetuksissa.</li>
      </ul>`],
    ['karriar', '🏆', 'Kilpailupäivä ja ura', 'Karsinnat, erät, finaalit, huolto ja myynti', `
      <ul>
        <li><b>Urassa</b> on neljä tasoa – Kevätkausi, Kesäpörssi, Talvipörssi ja Mestaruussarja – ja niissä kilpailupäiviä oikeilla radoilla. Pisteet avaavat seuraavan tason.</li>
        <li><b>Kilpailupäivä:</b> ilmoittautuminen → Alkuerä → Keräilyerä → Last Call → Semifinaali → finaalit F:stä A:han. Jokaisen alkuerän ja keräilyerän kaksi parasta sekä Last Callin voittaja pääsevät semifinaaliin. Semifinaali ratkaisee finaalisi, ja jokaisen finaalin kolme parasta nousevat seuraavaan (nousu). <b>KESKÖIDÄ</b> ohittaa alkuerän tai keräilyerän. Erät, joissa et aja, lasketaan automaattisesti.</li>
        <li><b>Huoltotauko</b> erien välissä: 30 huoltominuuttia (noin kaksi minuuttia oikeaa aikaa) vaurioiden korjaamiseen, renkaiden vaihtoon ja pakoputken kiinnittämiseen – valitse tärkein ensin.</li>
        <li><b>Palkinnot ja pisteet</b> loppusijoituksen mukaan; eniten A-finaalin voittajalle. Mestaruusasetuksista valitset kuljettajat per lähtö, erien määrän ja tekoälyn vaikeuden.</li>
        <li><b>Myyntivelvoite (850 𝗋):</b> myyntiluokissa pitkälle finaaleissa päässeet autot voi joutua myymään arvonnassa. Osta omia arpoja (20 𝗋) suojataksesi auton – muuten se voidaan myydä 850 𝗋:lla ja se katoaa tallista.</li>
        <li><b>Sponsorit</b> maksavat jokaisesta urakilpailusta ja antavat bonuksen, kun saavutat niiden tavoitteen (3 kilpailun sopimus).</li>
        <li><b>Autot:</b> aja omalla autollasi tai spec-autolla (kaikki ajavat samalla Matsula Kuusikko Spec 1–5:llä).</li>
      </ul>`],
    ['sasong', '📆', 'Kausi', 'Viikko = vuosi, kaikkia pelaajia vastaan', `
      <ul>
        <li>Viikko oikeassa elämässä on pelissä vuosi (maanantai 00:00 – sunnuntai 23:59 Suomen aikaa). Jokainen päivä on kilpailuviikonloppu: lauantain kilpailu ajetaan klo 12–18 ja sunnuntain kilpailu klo 18–24.</li>
        <li>Maanantaista perjantaihin ajetaan kesäradoilla, lauantaina ja sunnuntaina jäällä. Luokat arvotaan päivittäin – Super ajaa sekä lauantaina että sunnuntaina.</li>
        <li>Jokainen kilpailu on kokonainen kilpailupäivä, ja sen voi ajaa kerran kussakin luokassa. Tietokonekuljettajat ajavat aina 100 %:lla.</li>
        <li>Pisteitä verrataan luokan kaikkiin pelaajiin. Kolme parasta saa palkintorahaa (Super 10 000 / 5 000 / 1 000 𝗋, muut luokat 10 % siitä) ja kymmenen parasta pokaalin.</li>
      </ul>`],
    ['online', '🌐', 'Online', 'Aja kavereita vastaan', `
      <ul>
        <li><b>Luo huone</b> ja lähetä huonekoodi tai linkki kavereille – tai kirjoita koodi ja paina <b>Liity huoneeseen</b>. Voit myös kutsua pelaajia, joilla peli on auki.</li>
        <li>Isäntä valitsee radan, sään, kierrokset, tietokonekuljettajien määrän, tekoälyn vaikeuden ja kuljettajat per lähtö ja painaa Aloita. Kaikki ajavat omalla aktiivisella autollaan (tai kaikki samalla autolla, jos isäntä niin valitsee).</li>
        <li>Huoneessa on chat, kausi yhteisellä pistetaulukolla ja <b>Aloita uusi kisa</b> samalla porukalla.</li>
        <li>Kun et itse aja, voit katsoa: ◀ ▶ tai ${K('E')} / ${K('Q')} vaihtaa autoa ja ${K('C')} kameraa.</li>
      </ul>`],
    ['mer', '🎯', 'Muita tapoja ajaa', 'Pikakisa, päivän haaste ja live', `
      <ul>
        <li><b>Pikakisa:</b> valitse rata, kierrokset, vastustajien määrä, lisälenkki päälle tai pois, sää, vuorokaudenaika ja tekoälyn vaikeus. <b>Aika-ajo</b> on yksin ajamista kelloa vastaan.</li>
        <li><b>Päivän haaste:</b> sama rata, auto, sää ja vuorokaudenaika kaikille pelaajille vuorokauden ajan – aika-ajo spec-autolla ja oma tulostaulukko joka päivälle.</li>
        <li><b>Race nyt:</b> katso muiden ajoja livenä tai lennä vapaasti radan ympäri.</li>
      </ul>`],
    ['pengar', '💰', 'Raha ja kokemus', 'Miten ansaitset ja mikä maksaa', `
      <ul>
        <li><b>Valuutta</b> on rokkiraha ja sen merkki on 𝗋.</li>
        <li><b>Tulot:</b> palkintorahat eristä ja mestaruuksista, kauden palkinnot, sponsorit, saavutukset ja laskupenkki (laskutehtävät) – sekä 850 𝗋, jos autosi myydään myyntitilaisuudessa.</li>
        <li><b>Menot:</b> osallistumismaksut, rakentaminen, osat, korjaukset ja arvat.</li>
        <li><b>Kokemusta (XP)</b> saat jokaisesta erästä – enemmän hyvästä sijoituksesta, voitosta, maaliin pääsystä ja puhtaasta ajosta. Tasot avaavat uusia maaliväreja ja 3–15 % enemmän palkintorahaa; taso 11 antaa tittelin Veteraani.</li>
        <li>Jos autosi on myyty eikä sinulla ole autoa: osta uusi tallin kaupasta.</li>
      </ul>`],
    ['tips', '🛞', 'Ajovinkit', 'Drifti, pito, sää ja renkaat', `
      <ul>
        <li><b>Ajoavut</b> (Pikakisa ja Ura): ABS, luistonesto ja automaattivaihteet.</li>
        <li><b>Luistonesto PÄÄLLÄ toimii drift-tilana:</b> moottoria ei kuristeta auton liukuessa, ja luistonesto estää spinnin. Ohjaa mutkaan päin saadaksesi suuremman kulman (jopa 70–80°), suoraan tai vastaohjaten pienemmän. Kun nostat kaasun, auto saa taas pidon. <b>Luistonesto POIS:</b> annostelet kaasun itse.</li>
        <li><b>Käsijarru</b> heittää perän ulos tiukoissa mutkissa – anna sitten kaasua ja ohjaa vastaan pitääksesi driftin.</li>
        <li>Etuveto vetää auton mutkien läpi, takaveto on nopein suorilla ja neliveto (vain Super) on siltä väliltä.</li>
        <li>Sora, asfaltti ja jää pitävät eri tavalla, ja sade ja lumi heikentävät pitoa. Renkaat kuluvat eniten sivuluisussa, sutimisessa ja lukkojarrutuksessa – vaihda ne huoltotauolla.</li>
        <li>Keulaan osuneen kolarin jälkeen jäähdytin voi vuotaa – seuraa lämpötilaa.</li>
      </ul>`],
    ['instal', '⚙️', 'Asetukset, tallennus ja sovellus', 'Grafiikka, realismi, tallennus ja asennus', `
      <ul>
        <li>Täällä asetuksissa valitset kielen, kuljettajanimen ja tiimin, äänet, kameran, grafiikan (Auto–Ultra), resoluution, kosketusohjaimet, ohjaimet ja sen, lähetetäänkö ajosi livenä.</li>
        <li><b>Realismi:</b> mekaaniset vauriot, kolaritila (kori muotoutuu), äärimmäinen autofysiikka, muodostelma ennen lähtöä, pysyvät renkaanjäljet ja edistynyt rengasmalli.</li>
        <li><b>Tallennus:</b> kaikki tallentuu tämän laitteen selaimeen. Vie- ja Tuo-toiminnoilla siirrät tallennuksen toiselle tietokoneelle tai puhelimelle.</li>
        <li><b>Asenna sovellukseksi:</b> Rokkikraft sovelluksena → Asenna Rokkikraft (Chrome tai Edge tietokoneella, Android). iPhonessa: Jaa → Lisää Koti-valikkoon.</li>
      </ul>`],
  ],
};

const EN = {
  title: 'Instructions – how to play Rokkikraft',
  sub: 'Everything about the game for new players, chapter by chapter',
  intro: 'Rokkikraft is a game about <b>rokkiralli</b> – Finnish grassroots folkrace where you build cheap cars to the rulebook (Rokkiralli ry Sääntökirja 2026) and race short heats on gravel, tarmac and ice tracks, several cars at a time. Open one chapter at a time.',
  btnIntro: '🪪 Drive the introduction', btnGarage: '🔧 To the garage',
  ch: [
    ['start', '🚀', 'Getting started', 'From zero to your first heat', `
      <p>You start with <b>10,000 𝗋</b> and a random road-going car from the <b>850 𝗋 class</b> (an ordinary everyday car, for example a Matsula Kuusikko or a Volga 240). It has to be built and inspected before it may race.</p>
      <ol>
        <li><b>Settings:</b> enter your driver name. You can also fill in age and gender – they decide which classes you may drive (left empty, all classes are open).</li>
        <li><b>Drive the introduction</b> (button in the main menu and below): a guided practice lap covering throttle, brakes, steering, handbrake, cameras, the joker lap and what happens off the road. It earns the Driving licence achievement.</li>
        <li><b>Garage → Fix everything:</b> one tap buys the roll cage, seat, belts, net and inspection (865 𝗋 for a new car). The start page then shows <b>✓ Ready</b> next to your car.</li>
        <li><b>Race → Quick race:</b> pick a track and press <b>Start heat</b>. When you feel ready: <b>Career</b> for a full race day with qualifying and finals. The <b>Next step</b> card on the start page always shows what you can do next.</li>
      </ol>
      <p>If a button can't be pressed, the reason is shown in the yellow box above it – usually that the car isn't inspected.</p>`],
    ['meny', '🧭', 'The main menu', 'What is where', `
      <ul>
        <li><b>Race:</b> choose a mode here. <b>Career</b> – climb through four series and earn car parts and money. <b>Event</b> – collect items and unlock tyre smoke, neon lights, paint and titles found nowhere else. <b>Season</b> – race other players for trophies and big prize money. Quick race, Daily challenge and Watch live are here too.</li>
        <li><b>Season:</b> a week-long season against everyone who plays – points, trophies and prize money.</li>
        <li><b>Online:</b> race your friends in your own room with a room code.</li>
        <li><b>Garage:</b> your cars, the market, tuning, car setup, tyres and car condition.</li>
        <li><b>Leaderboard</b> (under Online): playtime, races, wins and best laps for all players.</li>
        <li><b>Achievements:</b> goals that pay money, such as winning clean or driving every track.</li>
        <li><b>Settings:</b> name, language, controls, sound, graphics, saving – and these instructions.</li>
      </ul>
      <p>The top of the menu shows your active car, class, power, kilograms per horsepower (under 5 kg/hp is good) and whether the car is inspected. Further down are your experience level and driving statistics.</p>`],
    ['kontroll', '🎮', 'Controls', 'Keyboard, controller, wheel and touch', `
      <table class="gk"><tr><th>Action</th><th>Keyboard</th><th>PS4 controller</th></tr>
        <tr><td>Throttle</td><td>${K('↑')} / ${K('W')}</td><td>R2</td></tr>
        <tr><td>Brake / reverse</td><td>${K('↓')} / ${K('S')}</td><td>L2</td></tr>
        <tr><td>Steer</td><td>${K('←')} ${K('→')} / ${K('A')} ${K('D')}</td><td>Left stick</td></tr>
        <tr><td>Handbrake</td><td>${K('Space')}</td><td>✕</td></tr>
        <tr><td>Clutch</td><td>${K('F')}</td><td>○</td></tr>
        <tr><td>Shift up / down</td><td>${K('E')} / ${K('Q')}</td><td>R1 / L1</td></tr>
        <tr><td>Change camera</td><td>${K('C')}</td><td>△</td></tr>
        <tr><td>Put the car back</td><td>${K('R')}</td><td>□</td></tr>
        <tr><td>Pause</td><td>${K('P')} / ${K('Esc')}</td><td>Options</td></tr>
        <tr><td>Telemetry</td><td>${K('T')}</td><td>Share</td></tr>
        <tr><td>Windscreen wiper</td><td>${K('V')}</td><td>L3</td></tr></table>
      <ul>
        <li>Hold the right mouse button and drag to look around the car.</li>
        <li>To shift yourself: turn off <b>Automatic shifting</b> under Driver aids (Play or Career).</li>
        <li>A wheel with pedals works too. Every button can be changed under <b>Settings → Controls</b>.</li>
        <li>The menus can be used with a controller: the D-pad or left stick moves the highlight, ✕ selects, ○ goes back and the right stick scrolls.</li>
        <li>On phones and tablets there are on-screen buttons (Settings → Touchscreen controls).</li>
      </ul>`],
    ['garage', '🔧', 'The garage and your car', 'Build, buy, tune and repair', `
      <ul>
        <li><b>Alkukatsastus</b> (Garage): the five mandatory items that must be done before a car may race. All new cars are delivered road-going without a roll cage and must be built the same way.</li>
        <li><b>Racing class:</b> every car has a class (see the Classes chapter). The inspection shows at once whether the car meets the class rules and what is missing.</li>
        <li><b>Upgrade:</b> every part in plain words and what it gives. The part that gives most for the money is marked. <b>Shop:</b> cars, engines, gearboxes and parts with all details – new cars from 850 𝗋 and used ones on Romutori. Switch active car under My cars.</li>
        <li><b>Set up the car</b> for gravel, asphalt or ice with one tap. Under <b>Fine-tune</b> you find every slider: tyres, chassis and engine (lambda, ignition timing and fuel).</li>
        <li><b>Repair:</b> mechanical faults cost money, body panels are straightened for free.</li>
        <li><b>Marketplace:</b> sell your cars to other players – with your own price and text, and with everything done to the car – and buy theirs. When someone buys your car it leaves your garage and the money comes in.</li>
        <li><b>Paint and racing number:</b> more colours unlock with experience. You can also upload your own 3D model (.glb) of the car.</li>
        <li>The graph shows engine power and torque; preview a part before you buy it.</li>
      </ul>`],
    ['klass', '🏷️', 'The classes', 'Vetari, Kardaani, Super and the rest', `
      <ul>
        <li><b>Vetari Rock</b> (18+): front-wheel-drive cars without a turbo. Two-row start, at least 2 laps, no joker lap. Cars that reach a semi-final or final may have to be sold for 850 𝗋 (sales obligation).</li>
        <li><b>Kardaani Rock</b> (18+): the same rules for rear-wheel-drive cars. A welded differential is allowed.</li>
        <li><b>Super Rock</b> (18+): the strongest cars – turbo and four-wheel drive allowed, no weight limit, requires a Super roll cage, 6-point harness and side mirrors. One-row start, at least 3 laps plus the joker lap, side contact forbidden, no sales obligation.</li>
        <li><b>Junior Rock</b> (15–18), <b>Lady Rock</b> (women 18+), <b>Senior Rock</b> and <b>Super Senior Rock</b> (50+): one row, at least 3 laps plus the joker lap.</li>
      </ul>
      <p>The entry fee is 0–60 𝗋 per race day depending on the class.</p>`],
    ['heat', '🏁', 'How a heat works', 'Start, laps, joker lap and finish', `
      <ol>
        <li><b>Formation:</b> the cars drive from the paddock to the grid. Press any key to skip straight to the start.</li>
        <li><b>Start:</b> stay still until the start lights give the go and the screen says <b>GO!</b> If the car moves before that, it's a jump start (Vi).</li>
        <li><b>Laps:</b> drive the required number of laps. Lap, position and time are shown at the top of the screen.</li>
        <li><b>Joker lap (lisälenkki):</b> in classes with a joker lap, the longer loop must be driven <b>exactly once</b> per heat. Enter between the cones at the entry and leave between the cones at the exit. Missing it, knocking over a cone, or entering or leaving anywhere else gives Li.</li>
        <li><b>Off the road:</b> a clock counts down from 3 and the car is put back on the road. ${K('R')} does it at once. Cutting the track off the road stops the car (SHORTCUT). Between parts of the track that run close together there is an invisible boundary in the ditch.</li>
        <li><b>Finish:</b> after the chequered flag the car drives itself off the track to the STOP sign and the paddock. ${K('Enter')} (or a tap on the screen) jumps straight to the results.</li>
      </ol>
      <p><b>Damage:</b> impacts dent the car and can damage the radiator, engine, suspension, steering, gearbox and exhaust – the on-screen message tells you what happened. White steam from the engine bay = the radiator is leaking or the engine is boiling. Thick white smoke from the exhaust = the head gasket has blown, which happens if you push a hot engine for too long. If the car rolls over (gutter in the ground), the heat is over (KA). <b>Pause</b> offers Continue or Retire from the heat. After the heat you can watch a replay and save pictures.</p>`],
    ['regler', '⚖️', 'Rules and penalties', 'Li, Vi, warnings and yellow flag', `
      <ul>
        <li><b>Order in the results:</b> drivers without faults first, then <b>Li</b> (joker lap missed or driven wrongly), <b>Vi</b> (jump start), retired (<b>K</b>) and rolled (<b>KA</b>), then drivers with a warning, and last those who didn't start (<b>P</b>).</li>
        <li><b>Warnings A1–A8</b> are about contact: pushing the rear corner, ramming, side contact where it's forbidden, wedging in or squeezing, pushing from behind, changing lanes at the start and leaving the joker lap in front of someone. <b>B1–B9</b> cover the yellow flag, the STOP sign, driving after the chequered flag, flagged obstacles, reckless driving and safety.</li>
        <li><b>Yellow flag:</b> when a car stands still on the track – slow down by at least 20 km/h before you reach it and don't overtake within 30 m.</li>
        <li><b>Three warnings</b> mean disqualification (the day's points are wiped) and <b>flag marshal duty</b>: you must serve one day as a flag marshal (button under Play) before you may race again. The warnings disappear when you drive a whole competition clean.</li>
        <li><b>Cheating:</b> if you cut the joker lap across the island between its entry and exit legs at Tammisaari, the heat is stopped (K) and you are sent back to the login – the access code must be entered again.</li>
        <li><b>Rokki Guard</b> is the game's anti-cheat. It keeps a ledger of all money and only pays for races that were really driven. Three blocked cheating attempts within 24 hours close online play, leaderboards and the Marketplace for 24 hours. You can see the ledger in Settings.</li>
      </ul>`],
    ['karriar', '🏆', 'Race day and career', 'Qualifying, heats, finals, service and sale', `
      <ul>
        <li><b>The career</b> has four levels – Kevätkausi, Kesäpörssi, Talvipörssi and Mestaruussarja – with race days on real tracks. Points unlock the next level.</li>
        <li><b>A race day:</b> entry → Alkuerä → Keräilyerä → Last Call → Semi-final → finals from F to A. The top two of each alkuerä and keräilyerä heat and the Last Call winner go to the semi-final. The semi-final decides which final you drive, and the top three of each final move up to the next one (nousu). <b>KESKÖIDÄ</b> skips the Alkuerä or the Keräilyerä. Heats you don't drive are worked out automatically.</li>
        <li><b>Service break</b> between heats: 30 service minutes (about two real minutes) to repair damage, change tyres and refit the exhaust – do the most important thing first.</li>
        <li><b>Prize money and points</b> by final position; most for the A-final winner. Under Championship settings you choose drivers per start, number of heats and AI difficulty.</li>
        <li><b>Sales obligation (850 𝗋):</b> in the sales classes, cars that get far in the finals can be bought by others in a lottery. Buy your own lottery tickets (20 𝗋) to protect the car – otherwise it may be sold for 850 𝗋 and disappear from your garage.</li>
        <li><b>Sponsors</b> pay for every career event and give a bonus when you meet their goal (3-event contract).</li>
        <li><b>Cars:</b> race your own car or a spec car (everyone drives the same Matsula Kuusikko Spec 1–5).</li>
      </ul>`],
    ['sasong', '📆', 'The season', 'One week = one year, against all players', `
      <ul>
        <li>One real week is one year in the game (Monday 00:00 – Sunday 23:59, Finnish time). Every day is a race weekend: the Saturday race runs 12–18 and the Sunday race 18–24.</li>
        <li>Monday–Friday are summer tracks, Saturday–Sunday ice. The classes are drawn per day – Super races both Saturday and Sunday.</li>
        <li>Every race is a full race day and can be driven once per class. The computer drivers always drive at 100 %.</li>
        <li>Your points are compared with every player in the class. The top 3 get prize money (Super 10,000 𝗋 / 5,000 𝗋 / 1,000, 𝗋 other classes 10 % of that) and the top 10 get a trophy.</li>
      </ul>`],
    ['online', '🌐', 'Online', 'Race your friends', `
      <ul>
        <li><b>Create a room</b> and send the room code or link to your friends – or type a code and press <b>Join room</b>. You can also invite players who have the game open.</li>
        <li>The host picks the track, weather, laps, number of computer drivers, AI difficulty and drivers per start, then presses Start. Everyone drives their own active car (or all the same car if the host chooses so).</li>
        <li>The room has a chat, a season with a shared points table and <b>Start a new race</b> with the same group.</li>
        <li>When you're not driving you can watch: ◀ ▶ or ${K('E')} / ${K('Q')} switch car and ${K('C')} switches camera.</li>
      </ul>`],
    ['mer', '🎯', 'More ways to drive', 'Quick race, daily challenge and live', `
      <ul>
        <li><b>Quick race:</b> choose track, laps, number of opponents, joker lap on or off, weather, time of day and AI difficulty. <b>Time trial</b> is driving alone against the clock.</li>
        <li><b>Daily challenge:</b> the same track, car, weather and time of day for every player for one day – a time trial in a spec car with its own leaderboard each day.</li>
        <li><b>Racing now:</b> watch other players live, or fly freely around the track.</li>
      </ul>`],
    ['pengar', '💰', 'Money and experience', 'How you earn and what costs money', `
      <ul>
        <li><b>The currency</b> is called rokkiraha, written 𝗋.</li>
        <li><b>Income:</b> prize money from heats and championships, season prizes, sponsors, achievements and the maths bench (calculation tasks) – and 850 𝗋 if your car is sold at the sale.</li>
        <li><b>Costs:</b> entry fees, the build, parts, repairs and lottery tickets.</li>
        <li><b>Experience (XP)</b> comes after every heat – more for a good position, a win, finishing and a clean race. Levels unlock new paint colours and 3–15 % more prize money; level 11 gives the title Veteraani.</li>
        <li>If your car has been sold and you have none: buy a new one in the garage market.</li>
      </ul>`],
    ['tips', '🛞', 'Driving tips', 'Drifting, grip, weather and tyres', `
      <ul>
        <li><b>Driver aids</b> (under Play and Career): ABS, Traction control and Automatic shifting.</li>
        <li><b>Traction control ON works as a drift mode:</b> the engine isn't choked when the car slides, and traction control stops it from spinning. Steer into the corner for a bigger angle (up to 70–80°), straight or countersteer for a smaller one. Lift off and the car grips again. <b>Traction control OFF:</b> you control the throttle yourself.</li>
        <li><b>The handbrake</b> swings the rear out in tight corners – then give throttle and countersteer to hold the drift.</li>
        <li>Front-wheel drive pulls the car through corners, rear-wheel drive is fastest on straights and four-wheel drive (Super only) is in between.</li>
        <li>Gravel, tarmac and ice grip differently, and rain and snow reduce grip. Tyres wear most from sliding, wheelspin and locking – change them in the service break.</li>
        <li>After a frontal crash the radiator may leak – keep an eye on the temperature.</li>
      </ul>`],
    ['instal', '⚙️', 'Settings, saving and app', 'Graphics, realism, saving and installing', `
      <ul>
        <li>Here in Settings you set language, driver name and team, sound, camera, graphics (Auto–Ultra), resolution, touch controls, controls and whether your races are broadcast live.</li>
        <li><b>Realism:</b> mechanical damage, crash mode (the body deforms), extreme car physics, formation before the start, lasting tyre ruts and an advanced tyre model.</li>
        <li><b>Saving:</b> everything is saved in the browser on this device. Use Export and Import to move your save to another computer or phone.</li>
        <li><b>Install as an app:</b> Rokkikraft as an app → Install Rokkikraft (Chrome or Edge on a computer, Android). On iPhone: Share → Add to Home Screen.</li>
      </ul>`],
  ],
};

const TXT = { sv: SV, fi: FI, en: EN };

export function guidePanel() {
  const T = TXT[getLang()] || SV;
  const body = () => `<p>${T.intro}</p>
    <div class="row"><button class="btn small" data-act="intro-run">${T.btnIntro}</button><button class="btn small ghost" data-act="go" data-arg="garage">${T.btnGarage}</button></div>
    ${T.ch.map(([id, ico, t, s, h]) => dd('g-' + id, t, h, { ico, sub: s })).join('')}`;
  return `<section class="panel ddp guide" data-noi18n>${dd('s-guide', T.title, body, { ico: '📖', sub: T.sub })}</section>`;
}
