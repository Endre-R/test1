// =====================================================================
//  Kjøreapp – motion.js
//  1) Flytende pil: i stedet for å hoppe til hver ny GPS-posisjon glir pilen
//     jevnt dit, omtrent like lenge som det går mellom to GPS-målinger.
//  2) Tunnelmodus: forsvinner GPS-signalet mens du er i fart, fortsetter pilen
//     å gli med siste kjente fart, langs den blå ruten hvis du har en
//     (ellers rett fram), og det står «I tunnel» til signalet er tilbake.
// =====================================================================

const TUNNEL_AFTER_MS = 5000;        // så lenge uten GPS før vi tror du er i tunnel
const TUNNEL_MAX_MS = 20 * 60000;    // slutt å gjette etter 20 min (lengste tunneler)
const TUNNEL_MIN_SPEED = 2;          // m/s (ca. 7 km/t): står du stille, gjetter vi ikke

let shown = null;          // [lat, lon] der pilen vises akkurat nå
let glide = null;          // { from, to, start, dur } pågående gli-animasjon
let lastFix = null;        // { lat, lon, time, speed, heading } siste ekte GPS-måling
let inTunnel = false;
let mapZooming = false;    // ikke flytt kartet mens du zoomer med fingrene

// Kalles fra onPosition i app.js i stedet for å flytte markøren direkte
function moveMarkerSmooth(pos) {
  const { latitude: lat, longitude: lon, speed, heading } = pos.coords;
  const now = Date.now();

  // Fart: bruk telefonens, ellers regn ut fra forrige måling
  let ms = speed;
  if ((ms === null || Number.isNaN(ms)) && lastFix) {
    const sec = (now - lastFix.time) / 1000;
    ms = sec > 0 ? distanceMeters(lastFix.lat, lastFix.lon, lat, lon) / sec : 0;
  }
  const gap = lastFix ? now - lastFix.time : 1000;
  lastFix = { lat, lon, time: now, speed: ms || 0,
    heading: heading === null || Number.isNaN(heading) ? (lastFix ? lastFix.heading : null) : heading };

  if (inTunnel) {
    inTunnel = false;
    if ($("status").dataset.tunnel) { $("status").textContent = ""; delete $("status").dataset.tunnel; }
  }

  // Første gang, eller et stort hopp (over 2 km): ingen animasjon
  if (!shown || distanceMeters(shown[0], shown[1], lat, lon) > 2000) {
    shown = [lat, lon];
    glide = null;
    placeMarker(shown);
    return;
  }
  // Gli fra der pilen er nå til den nye posisjonen, på omtrent like lang tid som mellom målingene
  glide = { from: shown.slice(), to: [lat, lon], start: now, dur: Math.min(Math.max(gap, 300), 1500) };
}

function placeMarker(p) {
  meMarker.setLatLng(p);
  if (follow && !mapZooming) map.setView(p, map.getZoom(), { animate: false });
}

// Punkt et stykke langs den blå ruten (etaRoute fra route.js)
function pointAlongRoute(startLat, startLon, meters) {
  const pts = etaRoute.points;
  // Finn hvor på ruten du var (nærmeste stykke), som "meter fra start"
  let best = Infinity, at = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const s = distToSegment(startLat, startLon, pts[i], pts[i + 1]);
    if (s.dist < best) {
      best = s.dist;
      at = etaRoute.restFrom[0] - etaRoute.restFrom[i + 1] - s.toB;
    }
  }
  let target = at + meters;
  const total = etaRoute.restFrom[0];
  if (target >= total) return pts[pts.length - 1];
  // Gå langs ruten til vi har gått "target" meter
  for (let i = 0; i < pts.length - 1; i++) {
    const a = total - etaRoute.restFrom[i], b = total - etaRoute.restFrom[i + 1];
    if (target <= b) {
      const t = b > a ? (target - a) / (b - a) : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
    }
  }
  return pts[pts.length - 1];
}

// Punkt rett fram i kjøreretningen (når du ikke har rute)
function pointStraightAhead(lat, lon, heading, meters) {
  const h = heading * Math.PI / 180;
  return [lat + meters * Math.cos(h) / 111195,
          lon + meters * Math.sin(h) / (111195 * Math.cos(lat * Math.PI / 180))];
}

function frame() {
  requestAnimationFrame(frame);
  if (!map || !meMarker || !lastFix) return;
  const now = Date.now();

  if (glide) {
    const t = Math.min((now - glide.start) / glide.dur, 1);
    shown = [glide.from[0] + (glide.to[0] - glide.from[0]) * t,
             glide.from[1] + (glide.to[1] - glide.from[1]) * t];
    placeMarker(shown);
    if (t >= 1) glide = null;
    return;
  }

  // Tunnel: lenge siden siste GPS, og du var i fart
  const silent = now - lastFix.time;
  if (silent > TUNNEL_AFTER_MS && silent < TUNNEL_MAX_MS && lastFix.speed > TUNNEL_MIN_SPEED) {
    if (!inTunnel) inTunnel = true;
    if ($("status").textContent !== "I tunnel") {
      $("status").textContent = "I tunnel";
      $("status").dataset.tunnel = "1";
    }
    const meters = lastFix.speed * silent / 1000;
    let p = null;
    if (typeof etaRoute !== "undefined" && etaRoute && etaRoute.points.length > 1) {
      p = pointAlongRoute(lastFix.lat, lastFix.lon, meters);
    } else if (lastFix.heading !== null) {
      p = pointStraightAhead(lastFix.lat, lastFix.lon, lastFix.heading, meters);
    }
    if (p) { shown = p; placeMarker(p); }
  }
}
requestAnimationFrame(frame);

// Kartet lages først når du trykker Start
$("startBtn").addEventListener("click", () => {
  map.on("zoomstart", () => (mapZooming = true));
  map.on("zoomend", () => (mapZooming = false));
});
