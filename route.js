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

  let url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=no&q="
    + encodeURIComponent(q);
  if (lastPos) {
    // Foretrekk treff i nærheten av deg (ca. 2 grader i hver retning), men tillat andre
    const { latitude: la, longitude: lo } = lastPos.coords;
    url += "&viewbox=" + [lo - 2, la + 2, lo + 2, la - 2].map((n) => n.toFixed(4)).join(",");
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Søk svarte " + res.status);
    const places = await res.json();

    box.textContent = "";
    if (places.length === 0) {
      box.textContent = "Fant ingenting. Prøv et annet navn.";
      return;
    }
    for (const p of places) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = p.display_name; // textContent: trygt, tolkes aldri som HTML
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
