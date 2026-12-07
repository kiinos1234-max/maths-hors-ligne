// Service worker : met toute l'appli en cache pour qu'elle marche SANS INTERNET.
// La liste et les versions sont mises à jour par « node outils/maj-sw.js ».
// Deux caches : le code (petit, change souvent) et le modèle de lecture des photos (.onnx et .wasm, ~42 Mo,
// change rarement), pour qu'une modification du code ne fasse pas retélécharger le modèle.
const VERSION = '2dbb4dc85f';
const VERSION_GROS = 'dee53a6ad0';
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
  './js/ocr/mots.js',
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
const CODE = 'maths-hors-ligne-' + VERSION;
const GROS = 'maths-hors-ligne-modele-' + VERSION_GROS;
const estGros = (u) => /\.(onnx|wasm)$/.test(u);
// « no-cache » : jamais une vieille copie gardée par le navigateur (GitHub Pages la laisse 10 min)
const frais = (u) => new Request(u, { cache: 'no-cache' });
// en local (développement) : les fichiers du disque d'abord, pour voir tout de suite les modifications
const DEV = ['localhost', '127.0.0.1'].includes(location.hostname);

// télécharge ce qui manque, fichier par fichier (une coupure ne fait pas tout perdre) ; vrai si tout est là
let enCours = null;
function completer() {
  return enCours || (enCours = (async () => {
    const [c, g] = await Promise.all([caches.open(CODE), caches.open(GROS)]);
    const r = await Promise.allSettled(['./', ...FICHIERS].map(async (u) => {
      const k = estGros(u) ? g : c;
      if (!(await k.match(u))) await k.add(frais(u));
    }));
    return r.every((x) => x.status === 'fulfilled');
  })().finally(() => { enCours = null; }));
}

// une nouvelle version s'installe en arrière-plan et sert à l'ouverture suivante (pas de skipWaiting)
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // le code d'un seul bloc : tout ou rien
    await (await caches.open(CODE)).addAll(['./', ...FICHIERS.filter((u) => !estGros(u))].map(frais));
    // mise à jour : il faut aussi tout le modèle, sinon l'ancienne version (complète) reste en place ;
    // 1re installation : le modèle se télécharge juste après, à la demande de la page (message « etat »)
    if (self.registration.active && !(await completer())) throw new Error('modèle incomplet');
  })());
});
self.addEventListener('activate', (e) => {
  // une version plus récente est déjà en train de s'installer : on ne touche à rien (sinon on effacerait ses caches),
  // c'est elle qui fera le ménage en s'activant
  const menage = self.registration.installing ? Promise.resolve()
    : caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('maths-hors-ligne-') && k !== CODE && k !== GROS).map((k) => caches.delete(k))));
  e.waitUntil(menage.then(() => self.clients.claim()));
});
// la page demande l'état : on complète ce qui manque, puis on lui dit si tout est prêt pour le hors ligne
self.addEventListener('message', (e) => {
  if (e.data === 'etat') e.waitUntil(completer().then((complet) => e.source.postMessage({ complet })));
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
  const gros = estGros(url.pathname);
  e.respondWith((async () => {
    // tout est versionné : le cache d'abord, le réseau seulement si le fichier manque ;
    // seulement les caches de CETTE version (ceux d'une autre version peuvent exister en même temps)
    const hit = await (await caches.open(gros ? GROS : CODE)).match(url.href);
    if (hit && !DEV) return isoler(hit);
    try {
      const rep = await fetch(gros ? frais(url.href) : req);
      // morceau du modèle absent du cache : on le range pour la prochaine fois
      if (gros && !hit && rep.ok) { const copie = rep.clone(); e.waitUntil(caches.open(GROS).then((g) => g.put(url.href, copie))); }
      return isoler(rep);
    } catch {
      // hors ligne : page inconnue -> l'appli
      const secours = hit || (req.mode === 'navigate' && (await (await caches.open(CODE)).match('./')));
      return secours ? isoler(secours) : new Response('Hors ligne et fichier absent du cache.', { status: 503 });
    }
  })());
});
