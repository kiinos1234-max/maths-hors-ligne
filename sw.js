// Service worker : met toute l'appli en cache pour qu'elle marche SANS INTERNET.
// La liste et la version sont mises à jour par « node outils/maj-sw.js ».
const VERSION = '0fe7ff0498';
const FICHIERS = [/*LISTE*/
  './css/app.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './index.html',
  './js/chapitres/complexes/calcul.js',
  './js/chapitres/complexes/comprendre.js',
  './js/chapitres/complexes/geometrie.js',
  './js/chapitres/complexes/index.js',
  './js/chapitres/complexes/taches.js',
  './js/chapitres/index.js',
  './js/core/angle.js',
  './js/core/complex.js',
  './js/core/rational.js',
  './js/core/real.js',
  './js/ocr/latex2texte.js',
  './js/ocr/lecteur.worker.js',
  './js/ocr/mfr.js',
  './js/ocr/page.js',
  './js/parse/parser.js',
  './js/ui/app.js',
  './js/ui/photo.js',
  './manifest.webmanifest',
  './vendor/katex/auto-render.min.js',
  './vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2',
  './vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2',
  './vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Main-Bold.woff2',
  './vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2',
  './vendor/katex/fonts/KaTeX_Main-Italic.woff2',
  './vendor/katex/fonts/KaTeX_Main-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2',
  './vendor/katex/fonts/KaTeX_Math-Italic.woff2',
  './vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2',
  './vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2',
  './vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Script-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2',
  './vendor/katex/katex.min.css',
  './vendor/katex/katex.min.js',
  './vendor/mfr/encodeur.onnx',
  './vendor/mfr/pas.onnx',
  './vendor/mfr/vocab.json',
  './vendor/ort/ort-wasm-simd-threaded.mjs',
  './vendor/ort/ort-wasm-simd-threaded.wasm',
  './vendor/ort/ort.wasm.min.js',
];
const CACHE = 'maths-hors-ligne-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FICHIERS])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('maths-hors-ligne-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// En-têtes qui permettent au lecteur de formules d'utiliser plusieurs cœurs du téléphone
function isoler(rep) {
  if (!rep || rep.status === 0 || rep.type === 'opaque') return rep;
  const h = new Headers(rep.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(rep.body, { status: rep.status, statusText: rep.statusText, headers: h });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  url.search = '';
  // gros fichiers (modèle, moteur de calcul du modèle, polices) : cache d'abord
  const gros = url.pathname.includes('/vendor/');
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cache = async () => (await c.match(url.href)) || (req.mode === 'navigate' ? await c.match('./') : null);
    if (gros) {
      const hit = await cache();
      if (hit) return isoler(hit);
    }
    // code de l'appli : version en ligne si possible (mises à jour), sinon le cache
    try {
      const rep = await Promise.race([fetch(req, { cache: 'no-cache' }), new Promise((_, ko) => setTimeout(ko, 4000))]);
      if (rep.ok) c.put(url.href, rep.clone());
      return isoler(rep);
    } catch {
      const hit = await cache();
      return hit ? isoler(hit) : new Response('Hors ligne et fichier absent du cache.', { status: 503 });
    }
  })());
});
