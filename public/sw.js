/*
 * Course Finder offline support. Same-origin GET requests only; nothing is ever sent anywhere.
 * Pages and data: network first, falling back to the saved copy when offline.
 * Hashed build files, fonts and icons: saved copy first (they never change under the same name).
 */
const CACHE = "course-finder-v1";
const scope = self.registration.scope;
const CORE = ["./", "manifest.webmanifest", "icon-192.png", "data/catalog.json", "data/grades.json", "data/prereg.json", "data/minors.json", "data/changes.json", "data/nptel.json", "forms/nptel-enrolment-form.pdf"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(CORE.map((p) => c.add(new Request(new URL(p, scope).href, { cache: "no-cache" })).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("course-finder-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const immutable = (url) => /\/_next\/static\/|\.(woff2?|png|svg|ico)$/.test(url.pathname);

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  if (immutable(url)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  // the page and data files are checked with the server each time: the browser may otherwise reuse an older copy for a while
  e.respondWith(
    fetch(req, req.mode === "navigate" || url.pathname.includes("/data/") ? { cache: "no-cache" } : undefined)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? new URL("./", scope).href : req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === "navigate" ? new URL("./", scope).href : req).then((hit) => hit || Response.error())),
  );
});
