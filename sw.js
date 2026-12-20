// Service worker: lagrer appens egne filer så den åpner raskt og kan installeres.
// Kart og vær hentes alltid fra nettet. Øk versjonsnummeret når du endrer filer.
const CACHE = "kjoreapp-v14";
const FILES = ["./", "index.html", "style.css", "app.js", "weather.js", "route.js", "rotate.js", "motion.js", "manifest.webmanifest"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // kart og vær: rett til nettet
  // Nettet først (så du ser endringene dine), cache hvis du er uten dekning
  // cache: "no-cache" = spør alltid GitHub om filen er endret, så nye filer kommer med en gang
  e.respondWith(fetch(e.request, { cache: "no-cache" }).catch(() => caches.match(e.request)));
});
