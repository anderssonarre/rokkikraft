Egna motorljud till Rokkikraft
==============================
Lägg sömlösa slingor (ogg, mp3, m4a eller wav, 1-4 sekunder, jämnt varvtal) i den här mappen och skriv in dem i motorer.json:

"profiler": {
  "volvo_b230": {
    "lage": "ersatt",
    "on":  { "tomgang": ["b230/on_900.ogg", 900], "lag": ["b230/on_2200.ogg", 2200], "mellan": ["b230/on_3800.ogg", 3800], "hog": ["b230/on_5600.ogg", 5600] },
    "off": { "lag": ["b230/off_2200.ogg", 2200], "mellan": ["b230/off_3800.ogg", 3800], "hog": ["b230/off_5600.ogg", 5600] }
  }
}

Nyckeln är bilens id (t.ex. "v940"), motorns id (t.ex. "volvo_b230") eller motortypen (gammal4, modern4, turbo4, boxer4, r5, r6, v6, v8, v8flat, diesel, dieselv6).
Talet är varvtalet i inspelningen. "lage": "ersatt" = bara inspelningen, "blanda" = inspelningen ihop med synten.
"on" = med gas, "off" = gassläpp (frivilligt). Minst två fungerande on-slingor krävs, annars används synten.
Använd bara inspelningar du har gjort själv eller har rätt att använda.
