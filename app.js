// =====================================================================
//  Kjøreapp – app.js
//  Det som allerede virker: startknapp, klokke, kart og GPS-posisjon.
//  Det du skal kode: let etter "TODO" (nummerert 1–6, i anbefalt rekkefølge).
// =====================================================================

const $ = (id) => document.getElementById(id);

let map;               // Leaflet-kartet
let meMarker;          // markøren som viser deg
let follow = true;     // skal kartet følge deg? (slås av når du drar i kartet)
let lastPos = null;    // forrige GPS-posisjon (nyttig for TODO 1 og 5)

// ---------------------------------------------------------------------
//  Start: kjøres når du trykker Start-knappen
// ---------------------------------------------------------------------
$("startBtn").addEventListener("click", () => {
  $("start").hidden = true;
  $("app").hidden = false;

  startClock();
  startMap();
  startGps();
  keepScreenOn();      // TODO 4
  startWeather();      // TODO 2 og 3 ligger i weather.js
});

// ---------------------------------------------------------------------
//  Klokke (ferdig – bruk den som eksempel på hvordan man oppdaterer skjermen)
// ---------------------------------------------------------------------
function startClock() {
  const tick = () => {
    const now = new Date();
    $("clock").textContent = now.toLocaleTimeString("no-NO", { hour: "2-digit", minute: "2-digit" });
  };
  tick();
  setInterval(tick, 1000);
}

// ---------------------------------------------------------------------
//  Kart (ferdig)
// ---------------------------------------------------------------------
function startMap() {
  sizeRotatingMap(); // rotate.js: gjør kartet stort nok til å kunne snus
  // attributionControl: false fordi kreditten står i #credits (den skal ikke snus med kartet)
  map = L.map("map", { zoomControl: false, attributionControl: false }).setView([59.91, 10.75], 16); // Oslo til GPS svarer
  sizeRotatingMap();

  // Kart fra OpenStreetMap (gratis, ingen nøkkel). Gjøres mørkt med et CSS-filter i style.css
  // (.leaflet-tile-pane). Fjern den regelen der hvis du vil ha lyst kart.
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bidragsytere',
  }).addTo(map);

  // Markør: en pil laget med SVG
  const arrow = `<div><svg viewBox="0 0 24 24"><path d="M12 2 L20 21 L12 16 L4 21 Z"
      fill="#3ddc97" stroke="#000" stroke-width="1.5"/></svg></div>`;
  meMarker = L.marker([59.91, 10.75], {
    icon: L.divIcon({ className: "me", html: arrow, iconSize: [48, 48] }),
  }).addTo(map);

  // Drar du i kartet, slutter det å følge deg. Trykk ◎ for å følge igjen.
  map.on("dragstart", () => { follow = false; applyRotation(); }); // tilbake til nord opp
  $("recenter").addEventListener("click", () => {
    follow = true;
    if (lastPos) map.setView([lastPos.coords.latitude, lastPos.coords.longitude]);
  });
}

// ---------------------------------------------------------------------
//  GPS (ferdig – men den kaller showSpeed, som du skal skrive)
// ---------------------------------------------------------------------
function startGps() {
  if (!("geolocation" in navigator)) {
    $("status").textContent = "Telefonen har ikke GPS i nettleseren";
    return;
  }
  $("status").textContent = "Venter på GPS …";

  navigator.geolocation.watchPosition(onPosition, (err) => {
    $("status").textContent = "GPS-feil: " + err.message;
  }, {
    enableHighAccuracy: true, // bruk ekte GPS, ikke bare mobilnett
    maximumAge: 1000,
    timeout: 15000,
  });
}

function onPosition(pos) {
  $("status").textContent = "";
  const { latitude, longitude, heading } = pos.coords;

  meMarker.setLatLng([latitude, longitude]);
  if (follow) map.setView([latitude, longitude], map.getZoom(), { animate: true });

  showSpeed(pos, lastPos);
  rotateArrow(heading);          // TODO 5 (bonus)
  onWeatherPosition(latitude, longitude); // gir weather.js beskjed om hvor du er

  lastPos = pos;
}

// ---------------------------------------------------------------------
//  TODO 1: Vis farten i km/t
// ---------------------------------------------------------------------
//  pos.coords.speed er farten i METER PER SEKUND (eller null hvis telefonen ikke vet).
//  - Gjør om til km/t (hint: ganger med 3.6) og rund av til helt tall.
//  - Står du stille hopper GPS-en litt. Vis 0 hvis farten er under ca. 3 km/t.
//  - Hvis speed er null: vis "--" (eller prøv bonusen under).
//  - Skriv svaret inn i $("speed").textContent
//
//  BONUS: Hvis speed er null, regn ut farten selv:
//         avstand mellom lastPos og pos (bruk distanceMeters under) delt på
//         tiden mellom dem (pos.timestamp - lastPos.timestamp, i millisekunder).
function showSpeed(pos, lastPos) {
  let speed = pos.coords.speed;

  // BONUS: telefonen vet ikke farten, så vi regner den ut fra forrige posisjon
  if (speed === null && lastPos) {
    const meters = distanceMeters(
      lastPos.coords.latitude, lastPos.coords.longitude,
      pos.coords.latitude, pos.coords.longitude
    );
    const seconds = (pos.timestamp - lastPos.timestamp) / 1000;
    if (seconds > 0) speed = meters / seconds;
  }

  if (speed === null) {
    $("speed").textContent = "--";
    return;
  }

  let fart = Math.round(speed * 3.6);
  if (fart < 3) {
    fart = 0;
  }

  $("speed").textContent = fart;
}

// Ferdig hjelpefunksjon: avstand i meter mellom to punkter (Haversine-formelen)
function distanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---------------------------------------------------------------------
//  TODO 4: Hold skjermen våken
// ---------------------------------------------------------------------
//  Uten dette slukker telefonen skjermen etter 30 sek mens du kjører.
//  Bruk Screen Wake Lock: const lock = await navigator.wakeLock.request("screen");
//  - Sjekk først at "wakeLock" in navigator (gamle telefoner har det ikke).
//  - Låsen slippes når du bytter app. Lytt på "visibilitychange" og be om den på nytt
//    når document.visibilityState === "visible".
//  - Funksjonen må være async for å kunne bruke await.
async function keepScreenOn() {
  if (!("wakeLock" in navigator)) return; // gammel telefon: ingenting å gjøre

  const requestLock = async () => {
    try {
      await navigator.wakeLock.request("screen");
    } catch (err) {
      console.log("Fikk ikke holde skjermen våken:", err);
    }
  };

  await requestLock();

  // Låsen slippes når du bytter app. Be om den på nytt når appen vises igjen.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") requestLock();
  });
}

// ---------------------------------------------------------------------
//  TODO 5 (bonus): Snu pilen etter kjøreretningen
// ---------------------------------------------------------------------
//  heading er grader fra nord (0 = nord, 90 = øst), eller null når du står stille.
//  Pilen ligger i: meMarker.getElement().querySelector("div")
//  Sett style.transform = `rotate(${heading}deg)` på den, men bare når heading ikke er null.
function rotateArrow(heading) {
  if (heading === null || Number.isNaN(heading)) return; // står stille: la pilen være

  const arrow = meMarker.getElement().querySelector("div");
  arrow.style.transform = `rotate(${heading}deg)`;
  setHeading(heading); // rotate.js: snu kartet så du kjører rett opp
}

// TODO 6 (bonus) står i weather.js.
// Flere ideer: makshastighet, tur-kilometer, fartsgrense-varsel, lys/mørk modus etter klokka.

// Gjør appen installerbar og raskere å åpne (ferdig, trenger ikke røres)
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
