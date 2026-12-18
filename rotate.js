// =====================================================================
//  Kjøreapp – rotate.js
//  Snur kartet så du alltid kjører "rett opp" på skjermen (kun mens kartet følger deg).
//
//  Leaflet kan ikke snu kartet selv. Derfor ligger kartet (#map) inne i en ramme
//  (#mapWrap), og vi gjør kartet så stort som diagonalen av rammen og snur det med CSS.
//  Da blir det aldri tomme hjørner når det roterer.
//
//  Regler for at alt annet skal virke:
//  - Kartet snus bare når det følger deg (follow = true).
//  - Drar du i kartet eller viser hele ruten, går det tilbake til nord opp, så dra,
//    zoom og trykk oppfører seg helt normalt.
// =====================================================================

let mapAngle = 0;       // vinkelen kartet er snudd nå (grader, kan bli større enn 360)
let lastHeading = null; // siste kjøreretning fra GPS-en

// Gjør kartet stort nok til å snu, og midtstill det i rammen
function sizeRotatingMap() {
  const wrap = $("mapWrap");
  const w = wrap.clientWidth, h = wrap.clientHeight;
  const d = Math.ceil(Math.hypot(w, h)); // diagonalen
  const m = $("map");
  m.style.width = m.style.height = d + "px";
  m.style.left = (w - d) / 2 + "px";
  m.style.top = (h - d) / 2 + "px";
  if (map) map.invalidateSize({ pan: false });
}
window.addEventListener("resize", () => setTimeout(sizeRotatingMap, 100));

// Kalles fra rotateArrow i app.js hver gang GPS-en gir retning
function setHeading(heading) {
  if (heading === null || Number.isNaN(heading)) return; // står stille: behold vinkelen
  lastHeading = heading;
  applyRotation();
}

// Snu kartet: -kjøreretning når vi følger, ellers nord opp (0)
function applyRotation() {
  const target = follow && lastHeading !== null ? -lastHeading : 0;
  // Ta korteste vei rundt (fra 350° til 10° er 20°, ikke 340°)
  let diff = ((target - mapAngle) % 360 + 540) % 360 - 180;
  if (Math.abs(diff) < 0.5) return;
  mapAngle += diff;
  $("map").style.transform = `rotate(${mapAngle}deg)`;
}
setInterval(() => { if (map) applyRotation(); }, 300); // fanger opp når follow endres

// Gjør om et punkt på skjermen til et sted på kartet, også når kartet er snudd
// (brukes av "hold inne for å velge mål" i route.js)
function screenToLatLng(x, y) {
  const r = $("mapWrap").getBoundingClientRect();
  const dx = x - (r.left + r.width / 2);
  const dy = y - (r.top + r.height / 2);
  const a = mapAngle * Math.PI / 180;
  const lx = dx * Math.cos(a) + dy * Math.sin(a);
  const ly = -dx * Math.sin(a) + dy * Math.cos(a);
  const size = map.getSize();
  return map.containerPointToLatLng([size.x / 2 + lx, size.y / 2 + ly]);
}
