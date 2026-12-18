// =====================================================================
//  Kjøreapp – weather.js
//  Vær fra Meteorologisk institutt (samme data som yr.no). Gratis, ingen nøkkel.
//  Dokumentasjon: https://api.met.no/weatherapi/locationforecast/2.0/documentation
// =====================================================================

let wxLat = null, wxLon = null;   // der vi sist hentet vær
let wxFetchedAt = 0;              // når vi sist hentet (ms)

// Kalles fra app.js hver gang GPS-en gir ny posisjon (ferdig)
function onWeatherPosition(lat, lon) {
  const tenMin = 10 * 60 * 1000;
  const movedFar = wxLat === null || distanceMeters(wxLat, wxLon, lat, lon) > 5000; // 5 km
  const old = Date.now() - wxFetchedAt > tenMin;

  // Ikke mas på API-et: hent bare på nytt hvert 10. minutt eller etter 5 km
  if (movedFar || old) {
    wxLat = lat; wxLon = lon; wxFetchedAt = Date.now();
    fetchWeather(lat, lon);
  }
}

function startWeather() {
  // Ingenting å gjøre før GPS-en svarer – onWeatherPosition tar seg av resten.
}

// ---------------------------------------------------------------------
//  TODO 2: Hent været
// ---------------------------------------------------------------------
//  URL: https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=..&lon=..
//  - MET krever maks 4 desimaler: bruk lat.toFixed(4) og lon.toFixed(4).
//  - Bruk:  const res = await fetch(url);  const data = await res.json();
//  - Været NÅ ligger i data.properties.timeseries[0].data:
//        .instant.details.air_temperature   -> temperatur (°C)
//        .instant.details.wind_speed        -> vind (m/s)
//        .next_1_hours.summary.symbol_code  -> f.eks. "rain", "clearsky_day"
//        .next_1_hours.details.precipitation_amount -> nedbør neste time (mm)
//  - Vis temperatur i $("wxTemp") (rund av, legg til "°")
//  - Vis vind og nedbør i $("wxMore"), f.eks. "Vind 4 m/s · 0.5 mm"
//  - Sett ikonet: $("wxIcon").src = iconFor(symbolCode)   (se TODO 3)
//  - Pakk alt i try/catch og skriv "Fikk ikke hentet vær" i $("wxMore") hvis det feiler
//    (f.eks. i tunneler uten dekning).
//  Tips: console.log(data) og se på strukturen i nettleserens utviklerverktøy (F12).
async function fetchWeather(lat, lon) {
  const url = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
    + "?lat=" + lat.toFixed(4) + "&lon=" + lon.toFixed(4);

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("MET svarte " + res.status);
    const data = await res.json();

    const now = data.properties.timeseries[0].data;
    const temp = now.instant.details.air_temperature;
    const wind = now.instant.details.wind_speed;
    const symbolCode = now.next_1_hours?.summary.symbol_code;
    const rain = now.next_1_hours?.details.precipitation_amount ?? 0;

    $("wxTemp").textContent = Math.round(temp) + "°";
    $("wxMore").textContent = "Vind " + Math.round(wind) + " m/s · " + rain + " mm";
    $("wxIcon").src = iconFor(symbolCode);

    showNextHours(data.properties.timeseries); // TODO 6
  } catch (err) {
    console.log(err);
    $("wxMore").textContent = "Fikk ikke hentet vær";
  }
}

// ---------------------------------------------------------------------
//  TODO 3: Velg riktig ikon
// ---------------------------------------------------------------------
//  MET sender koder som "clearsky_day", "lightrainshowers_night", "heavysnow", "fog" …
//  Full liste: https://api.met.no/weatherapi/weathericon/2.0/documentation
//
//  Ikonene du har i icons/:
//    sun.svg  moon.svg  partly.svg  partly-night.svg  cloud.svg
//    rain.svg  sleet.svg  snow.svg  thunder.svg  fog.svg
//
//  Tre er gjort for deg. Legg til resten.
//  Tips: koden kan inneholde flere ord, så "lightrainshowers_day" inneholder "rain".
//  Sjekk "thunder" først (fordi "rainandthunder" også inneholder "rain"),
//  og "sleet" før "snow" og "rain".
function iconFor(code) {
  if (!code) return "icons/cloud.svg";
  if (code.includes("thunder")) return "icons/thunder.svg";
  if (code.startsWith("clearsky_day")) return "icons/sun.svg";
  if (code === "cloudy") return "icons/cloud.svg";

  if (code.includes("sleet")) return "icons/sleet.svg";
  if (code.includes("snow")) return "icons/snow.svg";
  if (code.includes("rain")) return "icons/rain.svg";
  if (code === "fog") return "icons/fog.svg";

  const night = code.endsWith("_night");
  if (code.startsWith("clearsky")) return night ? "icons/moon.svg" : "icons/sun.svg";
  if (code.startsWith("fair") || code.startsWith("partlycloudy")) {
    return night ? "icons/partly-night.svg" : "icons/partly.svg";
  }

  return "icons/cloud.svg"; // reserve hvis ingenting passer
}

// ---------------------------------------------------------------------
//  TODO 6 (bonus): Vis været de neste 3 timene i $("wxNext")
// ---------------------------------------------------------------------
//  timeseries[1], [2], [3] er de neste timene. Hver har .time (ISO-tid) og samme felter som over.
//  Lag f.eks. små <img> + klokkeslett + temperatur. Nyttig: "kommer det regn om en time?"
function showNextHours(timeseries) {
  const box = $("wxNext");
  box.textContent = ""; // tøm det som stod der fra forrige gang

  for (const hour of timeseries.slice(1, 4)) {
    const time = new Date(hour.time).toLocaleTimeString("no-NO", { hour: "2-digit" });
    const temp = Math.round(hour.data.instant.details.air_temperature);
    const code = hour.data.next_1_hours?.summary.symbol_code;

    const item = document.createElement("div");
    item.className = "wxHour";

    const label = document.createElement("span");
    label.textContent = time;

    const img = document.createElement("img");
    img.src = iconFor(code);
    img.alt = "";

    const deg = document.createElement("span");
    deg.textContent = temp + "°";

    item.append(label, img, deg);
    box.append(item);
  }
}
