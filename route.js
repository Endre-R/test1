// =====================================================================
//  Kjøreapp – route.js
//  Velg mål og vis veien dit på kartet.
//  Søk:  Nominatim (OpenStreetMap)  https://operations.osmfoundation.org/policies/nominatim/
//  Rute: OSRM demo-server           https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server
//  Begge er gratis og uten nøkkel, men regelen er: maks ett spørsmål i sekundet og
//  ingen søk mens du skriver. Derfor søker vi bare når du trykker "Søk".
// =====================================================================

let routeLine = null;    // streken som viser veien
let routeTarget = null;  // flagget ved målet
let lastSearch = 0;      // når vi sist søkte (ms), for å ikke mase

$("routeBtn").addEventListener("click", () => {
  $("routePanel").hidden = false;
  $("routeQuery").focus();
});
// "Start tur" (eller "Lukk" når det ikke er noen rute): lukk panelet, zoom inn på deg og følg
$("routeClose").addEventListener("click", () => {
  $("routePanel").hidden = true;
  if (routeLine && lastPos) {
    follow = true;
    map.setView([lastPos.coords.latitude, lastPos.coords.longitude], 17);
  }
});
$("routeClear").addEventListener("click", clearRoute);

$("routeForm").addEventListener("submit", async (e) => {
  e.preventDefault(); // ikke last siden på nytt
  const q = $("routeQuery").value.trim();
  if (!q) return;
  if (Date.now() - lastSearch < 1500) return; // vent litt mellom søkene
  lastSearch = Date.now();
  await searchPlace(q);
});

// Søk etter et sted og vis treffene som knapper
async function searchPlace(q) {
  const box = $("routeResults");
  box.textContent = "Søker …";

  // Bare Norge, og 10 treff. Vi ber ikke om "nær meg": det dyttet småting som
  // "Fagernesveien" nær deg foran selve tettstedet Fagernes.
  const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10"
    + "&countrycodes=no&accept-language=no&addressdetails=1&q=" + encodeURIComponent(q);

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Søk svarte " + res.status);
    const places = await res.json();

    // Byer, tettsteder og bygder først, så adresser, butikker osv.
    const towns = ["city", "town", "village", "hamlet", "municipality", "suburb"];
    const rank = (p) => (towns.includes(p.addresstype) ? 0 : 1);
    places.sort((a, b) => rank(a) - rank(b));

    box.textContent = "";
    if (places.length === 0) {
      box.textContent = "Fant ingenting. Prøv et annet navn.";
      return;
    }
    for (const p of places) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = placeLabel(p); // textContent: trygt, tolkes aldri som HTML
      btn.addEventListener("click", () => {
        box.textContent = "";
        showRoute(Number(p.lat), Number(p.lon), p.name || p.display_name);
      });
      box.append(btn);
    }
  } catch (err) {
    console.log(err);
    box.textContent = "Fikk ikke søkt. Sjekk dekningen og prøv igjen.";
  }
}

// Kort navn som er lett å kjenne igjen: "Fagernes – Nord-Aurdal, Innlandet · 180 km"
function placeLabel(p) {
  const a = p.address || {};
  const name = p.name || p.display_name.split(",")[0];
  const where = [a.municipality || a.city || a.town || a.village, a.county]
    .filter((x) => x && x !== name).join(", ");
  let label = where ? name + " – " + where : p.display_name;
  if (lastPos) {
    const km = distanceMeters(lastPos.coords.latitude, lastPos.coords.longitude,
      Number(p.lat), Number(p.lon)) / 1000;
    label += " · " + Math.round(km) + " km";
  }
  return label;
}

// Hent veien fra der du er til målet, og tegn den på kartet.
// quiet = true betyr ny rute underveis (du kjørte en annen vei): da byttes bare streken,
// uten å lukke/åpne panel, zoome ut eller stoppe rotasjonen.
async function showRoute(lat, lon, name, quiet = false) {
  if (!lastPos) {
    if (!quiet) $("routeInfo").textContent = "Venter på GPS, prøv igjen om litt.";
    return false;
  }
  const from = lastPos.coords;
  if (!quiet) $("routeInfo").textContent = "Finner veien …";

  // OSRM vil ha lengde,bredde (lon,lat) – motsatt av Leaflet
  const url = "https://router.project-osrm.org/route/v1/driving/"
    + from.longitude.toFixed(5) + "," + from.latitude.toFixed(5) + ";"
    + lon.toFixed(5) + "," + lat.toFixed(5)
    + "?overview=full&geometries=geojson";

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Rute svarte " + res.status);
    const data = await res.json();
    if (data.code !== "Ok" || !data.routes.length) throw new Error("Ingen rute");

    const route = data.routes[0];
    clearRoute();       // fjern gammel rute FØRST (den nullstiller også ankomsttiden)
    routeDest = { lat, lon, name };
    prepareEta(route);  // ... og regn ut ankomsttid for den nye
    routeLine = L.geoJSON(route.geometry, {
      style: { color: "#4da3ff", weight: 6, opacity: 0.9 },
    }).addTo(map);
    routeTarget = L.marker([lat, lon], {
      icon: L.divIcon({ className: "", html: '<div style="font-size:28px">🏁</div>', iconSize: [28, 28] }),
    }).addTo(map);

    const km = (route.distance / 1000).toFixed(route.distance < 10000 ? 1 : 0);
    const min = Math.round(route.duration / 60);
    const time = min < 60 ? min + " min" : Math.floor(min / 60) + " t " + (min % 60) + " min";
    $("routeInfo").textContent = name + ": " + km + " km · ca. " + time;
    $("routeClear").hidden = false;
    $("routeClose").textContent = "Start tur";

    if (!quiet) {
      // Vis hele ruten, og slutt å følge til du trykker ◎ / Start tur
      follow = false;
      applyRotation(); // nord opp mens du ser hele ruten
      map.fitBounds(routeLine.getBounds(), { padding: [30, 30] });
    }
    return true;
  } catch (err) {
    console.log(err);
    if (!quiet) $("routeInfo").textContent = "Fant ikke vei dit. Prøv et annet sted.";
    return false;
  }
}

function clearRoute() {
  if (routeLine) map.removeLayer(routeLine);
  if (routeTarget) map.removeLayer(routeTarget);
  routeLine = routeTarget = null;
  routeDest = null;
  etaRoute = null;
  offRouteCount = 0;
  $("eta").hidden = true;
  $("routeInfo").textContent = "";
  $("routeClear").hidden = true;
  $("routeClose").textContent = "Lukk";
}

// ---------------------------------------------------------------------
//  Estimert ankomst ("Fremme ca. 14:35 · 42 km igjen") og ny rute hvis du kjører annen vei
// ---------------------------------------------------------------------
//  Hvert 5. sekund finner vi stedet på den blå streken som er nærmest deg, legger sammen
//  resten av ruten og bruker samme snittfart som OSRM regnet med for hele turen.
//  Er du mer enn 150 m fra streken 3 ganger på rad (ca. 15 sek), hentes en ny rute
//  fra der du er. Maks én ny rute hvert 30. sekund, så vi ikke maser på OSRM.
let etaRoute = null;     // { points: [[lat, lon], ...], restFrom: [meter igjen fra punkt i], secPerMeter }
let routeDest = null;    // { lat, lon, name } – målet, så vi kan regne ny rute dit
let offRouteCount = 0;   // hvor mange målinger på rad du har vært utenfor ruten
let lastReroute = 0;     // når vi sist regnet ny rute (ms)
let rerouting = false;   // true mens vi venter på ny rute

const OFF_ROUTE_M = 150;
const OFF_ROUTE_CHECKS = 3;
const REROUTE_GAP_MS = 30000;

function prepareEta(route) {
  const points = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
  const restFrom = new Array(points.length).fill(0);
  for (let i = points.length - 2; i >= 0; i--) {
    restFrom[i] = restFrom[i + 1] + distanceMeters(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1]);
  }
  etaRoute = { points, restFrom, secPerMeter: route.duration / Math.max(route.distance, 1) };
  offRouteCount = 0;
  $("eta").textContent = "Fremme ca. …"; // plassholder til første utregning
  $("eta").hidden = false;
  updateEta();
}

// Avstand fra deg til ett stykke av streken (fra punkt A til B), og hvor langt fra B du er.
// Vi later som jorda er flat i nærheten av deg (helt greit på noen hundre meter).
function distToSegment(lat, lon, A, B) {
  const ky = 111195, kx = ky * Math.cos(lat * Math.PI / 180); // meter per grad (samme jord som distanceMeters)
  const ax = (A[1] - lon) * kx, ay = (A[0] - lat) * ky;
  const bx = (B[1] - lon) * kx, by = (B[0] - lat) * ky;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? -(ax * dx + ay * dy) / len2 : 0; // 0 = ved A, 1 = ved B
  t = Math.max(0, Math.min(1, t));
  const px = ax + t * dx, py = ay + t * dy;
  return { dist: Math.hypot(px, py), toB: Math.sqrt(len2) * (1 - t) };
}

function updateEta() {
  if (!etaRoute || !lastPos || !$("eta")) return;
  const { latitude, longitude } = lastPos.coords;
  const pts = etaRoute.points;

  // Nærmeste sted på streken
  let meters = etaRoute.restFrom[0], bestDist = Infinity;
  if (pts.length === 1) {
    bestDist = distanceMeters(latitude, longitude, pts[0][0], pts[0][1]);
    meters = bestDist;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const s = distToSegment(latitude, longitude, pts[i], pts[i + 1]);
    if (s.dist < bestDist) {
      bestDist = s.dist;
      meters = s.toB + etaRoute.restFrom[i + 1];
    }
  }

  // Utenfor ruten? Hent ny rute fra der du er.
  offRouteCount = bestDist > OFF_ROUTE_M ? offRouteCount + 1 : 0;
  if (offRouteCount >= OFF_ROUTE_CHECKS && routeDest && !rerouting
      && Date.now() - lastReroute > REROUTE_GAP_MS) {
    reroute();
    return;
  }

  // Er du nær målet i luftlinje, er du fremme
  const toGoal = routeDest ? distanceMeters(latitude, longitude, routeDest.lat, routeDest.lon) : meters;
  if (toGoal < 100) {
    $("eta").textContent = "🏁 Du er fremme!";
  } else {
    const arrive = new Date(Date.now() + meters * etaRoute.secPerMeter * 1000);
    const clock = arrive.toLocaleTimeString("no-NO", { hour: "2-digit", minute: "2-digit" });
    const km = meters < 10000 ? (meters / 1000).toFixed(1) : Math.round(meters / 1000);
    $("eta").textContent = "Fremme ca. " + clock + " · " + km + " km igjen";
  }
  $("eta").hidden = false;
}
setInterval(updateEta, 5000); // oppdater hvert 5. sekund

async function reroute() {
  rerouting = true;
  lastReroute = Date.now();
  $("eta").textContent = "Finner ny rute …";
  const d = routeDest;
  const ok = await showRoute(d.lat, d.lon, d.name, true);
  if (!ok) {
    // Ingen dekning e.l.: behold den gamle streken og prøv igjen om 30 sek
    routeDest = d;
    offRouteCount = 0;
  }
  rerouting = false;
}

// ---------------------------------------------------------------------
//  Hold fingeren stille på kartet i 3 sekunder for å velge mål der
// ---------------------------------------------------------------------
//  Vi bruker touch-hendelser (telefon) og mus (PC). Pointer-hendelser ble avbrutt
//  av telefonen selv når den oppdaget et langt trykk, så de er droppet for fingre.
const HOLD_MS = 3000;
const ROUTE_VERSION = "v14"; // vises nederst på startskjermen, så du ser at ny fil er lastet
if ($("ver")) $("ver").textContent = "Versjon " + ROUTE_VERSION;

// Kartet lages først når du trykker Start, så vi kobler oss på etter det.
$("startBtn").addEventListener("click", setupLongPress);

function setupLongPress() {
  const el = map.getContainer();
  let timer = null, tick = null;
  let startX = 0, startY = 0, startPoint = null;

  const cancel = () => {
    clearTimeout(timer);
    clearInterval(tick);
    timer = tick = null;
    if ($("status").dataset.hold) {
      $("status").textContent = "";
      delete $("status").dataset.hold;
    }
  };

  const begin = (x, y) => {
    cancel();
    startX = x;
    startY = y;
    // Husk punktet under fingeren nå (kartet kan flytte seg litt når GPS-en oppdaterer)
    startPoint = screenToLatLng(x, y); // rotate.js: tar hensyn til at kartet kan være snudd

    // Nedtelling i hjørnet, så du ser at den har skjønt at du holder inne
    let left = HOLD_MS / 1000;
    tick = setInterval(() => {
      left--;
      if (left > 0) {
        $("status").dataset.hold = "1";
        $("status").textContent = "Hold for å velge mål … " + left;
      }
    }, 1000);

    timer = setTimeout(() => {
      const target = startPoint;
      cancel();
      if (navigator.vibrate) navigator.vibrate(60); // liten dirring som kvittering
      follow = false; // ikke la kartet hoppe vekk mens ruten tegnes
      $("routePanel").hidden = false;
      $("routeResults").textContent = "";
      showRoute(target.lat, target.lng, "Valgt punkt");
    }, HOLD_MS);
  };

  const move = (x, y) => {
    // Litt slingring i fingeren er greit, men drar du kartet, avbrytes det
    if (timer && Math.hypot(x - startX, y - startY) > 25) cancel();
  };

  // Telefon
  el.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return cancel(); // to fingre = zoom
    begin(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  el.addEventListener("touchmove", (e) => move(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
  el.addEventListener("touchend", cancel);
  // NB: ikke "touchcancel" eller "pointercancel" her. Android sender dem når den
  // oppdager et langt trykk, og det var det som stoppet forrige versjon.

  // PC med mus
  el.addEventListener("mousedown", (e) => { if (e.button === 0 && !e.sourceCapabilities?.firesTouchEvents) begin(e.clientX, e.clientY); });
  el.addEventListener("mousemove", (e) => move(e.clientX, e.clientY));
  el.addEventListener("mouseup", cancel);

  // Ikke vis telefonens egen meny når du holder inne
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
