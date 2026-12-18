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
$("routeClose").addEventListener("click", () => ($("routePanel").hidden = true));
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

// Hent veien fra der du er til målet, og tegn den på kartet
async function showRoute(lat, lon, name) {
  if (!lastPos) {
    $("routeInfo").textContent = "Venter på GPS, prøv igjen om litt.";
    return;
  }
  const from = lastPos.coords;
  $("routeInfo").textContent = "Finner veien …";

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
    clearRoute();
    routeLine = L.geoJSON(route.geometry, {
      style: { color: "#4da3ff", weight: 6, opacity: 0.9 },
    }).addTo(map);
    map.attributionControl.addAttribution("Søk: Nominatim · Rute: OSRM"); // legges bare til én gang
    routeTarget = L.marker([lat, lon], {
      icon: L.divIcon({ className: "", html: '<div style="font-size:28px">🏁</div>', iconSize: [28, 28] }),
    }).addTo(map);

    const km = (route.distance / 1000).toFixed(route.distance < 10000 ? 1 : 0);
    const min = Math.round(route.duration / 60);
    const time = min < 60 ? min + " min" : Math.floor(min / 60) + " t " + (min % 60) + " min";
    $("routeInfo").textContent = name + ": " + km + " km · ca. " + time;
    $("routeClear").hidden = false;

    // Vis hele ruten, og slutt å følge til du trykker ◎
    follow = false;
    map.fitBounds(routeLine.getBounds(), { padding: [30, 30] });
  } catch (err) {
    console.log(err);
    $("routeInfo").textContent = "Fant ikke vei dit. Prøv et annet sted.";
  }
}

function clearRoute() {
  if (routeLine) map.removeLayer(routeLine);
  if (routeTarget) map.removeLayer(routeTarget);
  routeLine = routeTarget = null;
  $("routeInfo").textContent = "";
  $("routeClear").hidden = true;
}

// ---------------------------------------------------------------------
//  Hold fingeren stille på kartet i 3 sekunder for å velge mål der
// ---------------------------------------------------------------------
// Kartet lages først når du trykker Start, så vi kobler oss på etter det.
$("startBtn").addEventListener("click", setupLongPress);

function setupLongPress() {
  const el = map.getContainer();
  const fingers = new Set(); // hvor mange fingre er på skjermen
  let timer = null;
  let startX = 0, startY = 0;

  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };

  el.addEventListener("pointerdown", (e) => {
    fingers.add(e.pointerId);
    cancel();
    if (fingers.size > 1) return; // to fingre = zoom, ikke langt trykk
    startX = e.clientX;
    startY = e.clientY;
    const latlng = map.mouseEventToLatLng(e);
    timer = setTimeout(() => {
      timer = null;
      if (navigator.vibrate) navigator.vibrate(60); // liten dirring som kvittering (Android)
      $("routePanel").hidden = false;
      $("routeResults").textContent = "";
      showRoute(latlng.lat, latlng.lng, "Valgt punkt");
    }, 3000);
  });

  // Flytter du fingeren mer enn litt, er det kartdraging og ikke et langt trykk
  el.addEventListener("pointermove", (e) => {
    if (timer && Math.hypot(e.clientX - startX, e.clientY - startY) > 10) cancel();
  });

  const up = (e) => {
    fingers.delete(e.pointerId);
    cancel();
  };
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);

  // Ikke vis telefonens egen meny når du holder inne
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}
