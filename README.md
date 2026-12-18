# Kjøreapp

Mobilapp for motorsykkel og bil: kart med posisjonen din, fart, klokke og vær der du er.
Det er en web-app (PWA): den kjører i nettleseren på telefonen og kan legges på hjemskjermen som en vanlig app. Virker på både iPhone og Android.

## Hva som er ferdig og hva du skal kode

| Del | Status | Fil |
|---|---|---|
| Startskjerm, layout, mørkt tema, stående og liggende | Ferdig | `index.html`, `style.css` |
| Klokke | Ferdig (bruk som eksempel) | `app.js` |
| Kart som følger deg, ◎-knapp | Ferdig | `app.js` |
| GPS-posisjon | Ferdig | `app.js` |
| **TODO 1** Vis fart i km/t | Din tur | `app.js` |
| **TODO 2** Hent vær fra MET/yr | Din tur | `weather.js` |
| **TODO 3** Velg riktig værikon | Din tur (3 av ~10 gjort) | `weather.js` |
| **TODO 4** Hold skjermen våken | Din tur | `app.js` |
| TODO 5 Snu pilen etter kjøreretning | Bonus | `app.js` |
| TODO 6 Vær neste 3 timer | Bonus | `weather.js` |

Hver TODO har hint i koden. Står du fast, spør Claude om et hint eller fasit for én TODO om gangen.

## Kjøre den på PC-en

Nettleseren slipper bare GPS til fra `https://` eller `localhost`, så ikke dobbeltklikk på `index.html`. Start en liten server i mappa:

```
python -m http.server 8000
```

Åpne `http://localhost:8000`. (Eller bruk «Live Server» i VS Code.)

**Fake GPS og fart på PC:** I Chrome: F12 → de tre prikkene → More tools → Sensors → Location. Velg en by eller skriv inn koordinater. Bytt koordinater for å «kjøre». `coords.speed` blir ofte `null` på PC, så der hjelper bonusen i TODO 1.

## Få den på telefonen

Telefonen trenger en `https://`-adresse. Enkleste gratis måter:

1. **GitHub Pages:** lag et offentlig repo, last opp filene, Settings → Pages → Deploy from branch `main`. Du får `https://<brukernavn>.github.io/<repo>/`.
2. **Netlify Drop:** dra hele mappa inn på app.netlify.com/drop.

Åpne adressen på telefonen og velg «Legg til på Hjem-skjerm» (iPhone: Del-knappen i Safari, Android: menyen i Chrome).

## Data og regler

- Kart: CARTO dark basemap, bygget på OpenStreetMap. Gratis for lett, personlig bruk.
- Vær: api.met.no Locationforecast 2.0 (samme som yr). Maks 4 desimaler på koordinater og ikke spør for ofte; `weather.js` henter allerede bare hvert 10. min eller etter 5 km.
- Værikoner: enkle SVG-er i `icons/`, laget for denne appen. Lag gjerne dine egne.

## Sikkerhet

Fest telefonen i en ordentlig holder før du kjører, og ikke trykk på skjermen underveis. Appen er laget for å leses med et kjapt blikk. GPS-fart kan avvike fra speedometeret, så stol på det på sykkelen.
