// Fil de calcul séparé : lit une image (384×384, déjà en nombres) et renvoie les jetons lus.
// Tout le décodage se fait ici : une seule transmission par morceau d'image, l'écran reste fluide.
// Modèle : encodeur (+ projections croisées calculées une fois) puis un « pas » par symbole, avec cache.
/* global ort */
const L = 6, H = 8, HD = 32;
let pret = null;

function charger(base, fils) {
  if (pret) return pret;
  pret = (async () => {
    importScripts(base + 'vendor/ort/ort.wasm.min.js');
    ort.env.wasm.wasmPaths = base + 'vendor/ort/';
    ort.env.wasm.numThreads = fils;
    // plusieurs fils : si l'un ne démarre pas, on abandonne au bout de 30 s (mfr.js repasse alors à un seul fil)
    if (fils > 1) ort.env.wasm.initTimeout = 30000;
    const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const [enc, pas] = await Promise.all([
      ort.InferenceSession.create(base + 'vendor/mfr/encodeur.onnx', opt),
      ort.InferenceSession.create(base + 'vendor/mfr/pas.onnx', opt),
    ]);
    return { enc, pas };
  })();
  return pret;
}

// le modèle tourne en boucle : même motif de 1 à 8 jetons répété 4 fois de suite à la fin
function enBoucle(ids) {
  for (let p = 1; p <= 8; p++) {
    if (ids.length < 4 * p) break;
    const t = ids.slice(-p).join(',');
    if ([1, 2, 3].every((k) => ids.slice(-(k + 1) * p, -k * p).join(',') === t)) return true;
  }
  return false;
}

async function lire(M, px, maxJetons) {
  const e = await M.enc.run({ pixel_values: new ort.Tensor('float32', px, [1, 3, 384, 384]) });
  const feeds = {};
  for (let l = 0; l < L; l++) {
    feeds['ck' + l] = e['ck' + l];
    feeds['cv' + l] = e['cv' + l];
    feeds['pk' + l] = new ort.Tensor('float32', new Float32Array(0), [1, H, HD, 0]);
    feeds['pv' + l] = new ort.Tensor('float32', new Float32Array(0), [1, H, 0, HD]);
  }
  const ids = [];
  let j = 1; // début de séquence
  for (let k = 0; k < maxJetons; k++) {
    feeds.jeton = new ort.Tensor('int64', BigInt64Array.of(BigInt(j)), [1]);
    const r = await M.pas.run(feeds);
    const lg = r.logits.data;
    let best = 0, bv = -Infinity;
    for (let v = 0; v < lg.length; v++) if (lg[v] > bv) { bv = lg[v]; best = v; }
    if (best === 2) break; // fin de séquence
    ids.push(best);
    j = best;
    for (let l = 0; l < L; l++) { feeds['pk' + l] = r['nk' + l]; feeds['pv' + l] = r['nv' + l]; }
    if (enBoucle(ids)) break;
  }
  return ids;
}

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    const M = await charger(data.base, data.fils);
    if (type === 'charger') return self.postMessage({ id, ok: true });
    const ids = await lire(M, data.px, data.maxJetons || 220);
    self.postMessage({ id, ids });
  } catch (err) {
    pret = null;
    self.postMessage({ id, erreur: String((err && err.message) || err) });
  }
};
