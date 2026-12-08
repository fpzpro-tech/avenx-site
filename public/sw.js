/* AVENX service worker v3 : installation PWA, ressources statiques en cache, page hors ligne.
   La page de séance est gardée en cache pour pouvoir la rouvrir sans réseau ; le journal de séance
   et les séances à envoyer vivent dans le localStorage (voir lib/training/live.ts). */
const VERSION = "avenx-v3";

/* Préchargement de navigation : au lancement de l'app (et à chaque page), la requête réseau part
   en même temps que le réveil du service worker au lieu d'attendre qu'il ait démarré. */
const network = (event) =>
  Promise.resolve(event.preloadResponse)
    .catch(() => undefined)
    .then((pre) => pre || fetch(event.request));
const STATIC_CACHE = `${VERSION}-static`;
const PRECACHE = ["/hors-ligne", "/icons/icon-192.png", "/icons/icon-512.png", "/brand/logo.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.registration.navigationPreload && self.registration.navigationPreload.enable())
      .catch(() => undefined)
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/api/")) return;

  // Pages : toujours le réseau (données de compte à jour), page hors ligne en secours.
  // La séance en cours : réseau d'abord, dernière version en cache si la salle n'a pas de réseau.
  if (req.mode === "navigate" && url.pathname === "/app/seance") {
    event.respondWith(
      network(event)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(`${VERSION}-pages`).then((c) => c.put("/app/seance", copy));
          }
          return res;
        })
        .catch(() => caches.match("/app/seance").then((r) => r || caches.match("/hors-ligne"))),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(network(event).catch(() => caches.match("/hors-ligne")));
    return;
  }

  // Fichiers statiques versionnés : cache d'abord.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/brand/")
  ) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
