// Service worker for the installed staff app. It never stores bookings, customers or any page:
// everything comes fresh from the server. Its only job is a clear "no internet" screen
// instead of the browser's error page when the phone is offline.
const OFFLINE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No internet</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f7fb;color:#10203a;font:16px system-ui,sans-serif;text-align:center;padding:24px}
h1{font-size:22px;margin:0 0 8px}p{color:#4a5a78;margin:0 0 20px}a{display:inline-block;background:#1660f0;color:#fff;border-radius:999px;padding:14px 26px;font-weight:700;text-decoration:none}</style></head>
<body><div><h1>No internet connection</h1><p>Bookings need the internet. Check Wi-Fi or mobile data, then try again.</p><a href="">Try again</a></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return; // let the browser handle everything else normally
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});
