// Lecture de formules imprimées, 100 % hors ligne.
// Modèle : Pix2Text-MFR 1.5 (licence MIT, architecture TrOCR), compressé en int8 (~31 Mo),
// découpé en « encodeur » + « pas de décodage avec cache » pour aller environ 3 fois plus vite,
// exécuté par ONNX Runtime Web (WebAssembly) dans un fil de calcul séparé. Rien n'est envoyé sur internet.

const BASE = new URL('../../', import.meta.url).href;
let pret = null;

// table « octets » du tokenizer ByteLevel (GPT-2)
function tableOctets() {
  const bs = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) if (!bs.includes(b)) { bs.push(b); cs.push(256 + n++); }
  const m = new Map();
  bs.forEach((b, i) => m.set(String.fromCharCode(cs[i]), b));
  return m;
}

// un fil de calcul et ses demandes en attente
function creerFil(fils) {
  const w = new Worker(new URL('./lecteur.worker.js', import.meta.url));
  const attente = new Map();
  let n = 0;
  w.onmessage = ({ data }) => {
    const p = attente.get(data.id);
    attente.delete(data.id);
    if (data.erreur) p.ko(new Error(data.erreur)); else p.ok(data);
  };
  w.onerror = (e) => { for (const p of attente.values()) p.ko(new Error(e.message || 'fil de calcul arrêté')); attente.clear(); };
  const demander = (msg, transfert = []) => new Promise((ok, ko) => {
    const id = ++n;
    attente.set(id, { ok, ko });
    w.postMessage({ id, base: BASE, fils, ...msg }, transfert);
  });
  return { w, demander, occupe: () => attente.size };
}

// démarre un fil de calcul ; s'il échoue, on l'arrête (sinon chaque essai en garde un de plus en mémoire)
async function demarrer(fils) {
  const f = creerFil(fils);
  try {
    await f.demander({ type: 'charger' });
    return f;
  } catch (e) {
    f.w.terminate();
    // pas de WebAssembly SIMD : navigateur trop ancien (ex. iPhone avant iOS 16.4)
    throw /SIMD/i.test(e.message) ? new Error("La lecture de photo demande un navigateur plus récent (iPhone : iOS 16.4 ou plus). Tape l'exercice au clavier.") : e;
  }
}

export function charger() {
  if (pret) return pret;
  pret = (async () => {
    // avant les fils de calcul : un échec ici ne laisse aucun fil ouvert
    const vocab = await fetch(BASE + 'vendor/mfr/vocab.json').then((r) => r.json());
    const coeurs = navigator.hardwareConcurrency || 2;
    let fils = self.crossOriginIsolated ? Math.min(4, coeurs) : 1;
    let f;
    try { f = await demarrer(fils); } catch (e) {
      // pas de calcul sur plusieurs cœurs possible ici : on recommence avec un seul
      if (fils === 1) throw e;
      fils = 1; f = await demarrer(1);
    }
    return { f, vocab, octets: tableOctets(), fils };
  })();
  pret.catch(() => { pret = null; });
  return pret;
}

function pixels(canvas) {
  const c = document.createElement('canvas');
  c.width = 384; c.height = 384;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, 384, 384);
  const d = ctx.getImageData(0, 0, 384, 384).data;
  const N = 384 * 384, x = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) {
    x[i] = d[4 * i] / 127.5 - 1;
    x[N + i] = d[4 * i + 1] / 127.5 - 1;
    x[2 * N + i] = d[4 * i + 2] / 127.5 - 1;
  }
  return x;
}

function texte(ids, M) {
  let s = '';
  for (const i of ids) if (i > 4) s += M.vocab[i] || '';
  const bytes = [...s].map((ch) => M.octets.get(ch) ?? 32);
  return new TextDecoder().decode(new Uint8Array(bytes));
}

// canvas (une ligne ou une formule) -> LaTeX
export async function lire(canvas, maxJetons = 220) {
  const M = await charger();
  const px = pixels(canvas);
  const { ids } = await M.f.demander({ type: 'lire', px, maxJetons }, [px.buffer]);
  return texte(ids, M);
}
