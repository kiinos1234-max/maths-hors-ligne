// Préparation d'une photo d'énoncé imprimé : niveaux de gris, correction de l'éclairage,
// redressement (photo un peu penchée), puis découpage en lignes / morceaux de ligne.

export async function chargerImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    // « load » plutôt que img.decode() : decode() peut attendre indéfiniment si l'onglet n'est pas affiché
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('Image illisible.')); img.src = url; });
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function integrale(g, w, h) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += g[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
  }
  return I;
}

// gris corrigé : fond ≈ 1 (blanc), encre proche de 0
function corrigerEclairage(g, w, h) {
  const r = Math.max(8, Math.round(Math.min(w, h) / 25));
  const I = integrale(g, w, h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      const m = s / ((y1 - y0) * (x1 - x0));
      let v = g[y * w + x] / (m * 0.97 + 1e-3);
      v = Math.min(1, v);
      // on renforce le contraste
      v = v > 0.85 ? 1 : v < 0.45 ? 0 : (v - 0.45) / 0.4;
      out[y * w + x] = v;
    }
  }
  return out;
}

function versGris(canvas) {
  const { width: w, height: h } = canvas;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / 255;
  return g;
}

// angle (en degrés) qui rend les lignes le plus horizontales possible
export function angleRedressement(enc, w, h) {
  // tous les points d'encre (au plus ~150 000) : un échantillonnage en grille fausserait le résultat
  let n = 0;
  for (let i = 0; i < w * h; i++) if (enc[i] < 0.5) n++;
  const saut = Math.max(1, Math.ceil(n / 150000));
  const pts = [];
  let k = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (enc[y * w + x] < 0.5 && k++ % saut === 0) pts.push(x, y);
  if (pts.length < 50) return 0;
  let best = 0, bestScore = -1;
  for (let a = -6; a <= 6.001; a += 0.25) {
    const t = (a * Math.PI) / 180, s = Math.sin(t), c = Math.cos(t);
    const H = new Float32Array(h * 2 + w);
    for (let i = 0; i < pts.length; i += 2) {
      const yy = Math.round(pts[i + 1] * c - pts[i] * s + w);
      H[yy]++;
    }
    let sc = 0;
    for (const v of H) sc += v * v;
    if (sc > bestScore) { bestScore = sc; best = a; }
  }
  return best;
}

// Renvoie { canvas (image propre, redressée), gris (Float32Array), w, h }
export function preparer(img, maxW = 1800) {
  const k = Math.min(1, maxW / img.naturalWidth);
  let w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
  let c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const brut = versGris(c);
  let g = corrigerEclairage(brut, w, h);
  blanchirHorsFeuille(brut, g, w, h);
  const a = angleRedressement(g, w, h);
  let out = versCanvas(g, w, h);
  if (Math.abs(a) >= 0.25) {
    const c2 = document.createElement('canvas');
    c2.width = w; c2.height = h;
    const x2 = c2.getContext('2d', { willReadFrequently: true });
    x2.fillStyle = '#fff'; x2.fillRect(0, 0, w, h);
    x2.translate(w / 2, h / 2);
    x2.rotate((-a * Math.PI) / 180);
    x2.drawImage(out, -w / 2, -h / 2);
    out = c2;
    g = versGris(out);
  }
  return { canvas: out, gris: g, w, h, angle: a };
}

function versCanvas(g, w, h) {
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const o = out.getContext('2d', { willReadFrequently: true });
  const im = o.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = Math.round(g[i] * 255);
    im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = v; im.data[4 * i + 3] = 255;
  }
  o.putImageData(im, 0, 0);
  return out;
}

// Seuil d'Otsu (sépare deux groupes de gris : table sombre / feuille claire)
function otsu(g) {
  const H = new Float64Array(256);
  for (const v of g) H[Math.min(255, Math.max(0, Math.round(v * 255)))]++;
  const N = g.length;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * H[i];
  let sB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += H[i]; if (!wB) continue;
    const wF = N - wB; if (!wF) break;
    sB += i * H[i];
    const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; t = i; }
  }
  return t / 255;
}

// La photo montre souvent la table autour de la feuille : on repère la feuille
// (zone claire) et on met en blanc tout ce qui est autour, bords ombrés compris.
function blanchirHorsFeuille(brut, g, w, h) {
  const T = otsu(brut);
  const clair = (x, y) => brut[y * w + x] > T;
  const lig = [], col = [];
  let nb = 0;
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (clair(x, y)) { if (a < 0) a = x; b = x; }
    lig.push([a, b]);
    if (a >= 0) nb += b - a + 1;
  }
  if (nb > 0.93 * w * h || nb < 0.15 * w * h) return; // pas de table visible (ou image bizarre)
  for (let x = 0; x < w; x++) {
    let a = -1, b = -1;
    for (let y = 0; y < h; y++) if (clair(x, y)) { if (a < 0) a = y; b = y; }
    col.push([a, b]);
  }
  const m = Math.round(Math.min(w, h) * 0.015);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [la, lb] = lig[y], [ca, cb] = col[x];
      const dedans = la >= 0 && ca >= 0 && x >= la + m && x <= lb - m && y >= ca + m && y <= cb - m;
      if (!dedans) g[y * w + x] = 1;
    }
  }
}

// ---------- découpage en lignes ----------
export function lignes({ gris: g, w, h }, zone = null) {
  const X0 = zone ? Math.max(0, Math.round(zone.x0)) : 0, X1 = zone ? Math.min(w, Math.round(zone.x1)) : w;
  const Y0 = zone ? Math.max(0, Math.round(zone.y0)) : 0, Y1 = zone ? Math.min(h, Math.round(zone.y1)) : h;
  const encre = (x, y) => g[y * w + x] < 0.5;
  const rowInk = new Int32Array(h);
  for (let y = Y0; y < Y1; y++) { let n = 0; for (let x = X0; x < X1; x++) if (encre(x, y)) n++; rowInk[y] = n; }
  const seuil = Math.max(1, Math.round((X1 - X0) * 0.0015));
  let bandes = [];
  let deb = -1;
  for (let y = Y0; y <= Y1; y++) {
    const on = y < Y1 && rowInk[y] >= seuil;
    if (on && deb < 0) deb = y;
    if (!on && deb >= 0) { bandes.push([deb, y]); deb = -1; }
  }
  bandes = bandes.filter(([a, b]) => b - a >= 3);
  if (!bandes.length) return [];
  const hs = bandes.map(([a, b]) => b - a).sort((a, b) => a - b);
  const med = hs[Math.floor(hs.length / 2)];
  // on recolle les petits trous (exposants, traits de fraction, points sur les i)
  // 1) trous très fins
  let fus = [bandes[0].slice()];
  for (let i = 1; i < bandes.length; i++) {
    const last = fus[fus.length - 1];
    if (bandes[i][0] - last[1] < med * 0.22) last[1] = bandes[i][1];
    else fus.push(bandes[i].slice());
  }
  // 2) une petite bande (numérateur, exposant…) va avec sa voisine la plus proche
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < fus.length; i++) {
      const [a, b] = fus[i];
      if (b - a >= med * 0.6 || fus.length < 2) continue;
      const gUp = i > 0 ? a - fus[i - 1][1] : Infinity;
      const gDn = i < fus.length - 1 ? fus[i + 1][0] - b : Infinity;
      const j = gUp <= gDn ? i - 1 : i + 1, g = Math.min(gUp, gDn);
      if (g > med * 0.8) continue;
      fus[j] = [Math.min(fus[j][0], a), Math.max(fus[j][1], b)];
      fus.splice(i, 1);
      changed = true;
      break;
    }
  }
  const morceaux = [];
  for (const [li, [ya, yb]] of fus.entries()) {
    const bh = yb - ya;
    if (bh < 6) continue;
    // colonnes avec de l'encre
    const col = new Int32Array(w);
    for (let x = X0; x < X1; x++) { let n = 0; for (let y = ya; y < yb; y++) if (encre(x, y)) n++; col[x] = n; }
    let xa = X0; while (xa < X1 && !col[xa]) xa++;
    let xb = X1 - 1; while (xb > xa && !col[xb]) xb--;
    if (xb - xa < 4) continue;
    // trous horizontaux (espaces entre mots / formules)
    const trous = [];
    let t0 = -1;
    for (let x = xa; x <= xb; x++) {
      if (!col[x] && t0 < 0) t0 = x;
      if (col[x] && t0 >= 0) { trous.push({ a: t0, b: x, l: x - t0 }); t0 = -1; }
    }
    const H = Math.max(bh, med);
    // le modèle lit bien une ligne entière ; on ne coupe que les lignes très longues
    const maxL = H * 26;
    let start = xa;
    // ligne étirée : on coupe aux grands espaces (entre a) …  b) …), morceaux d'au plus 12 fois la hauteur
    if (xb - xa > H * 12) {
      const grands = trous.filter((t) => t.l >= H * 0.75);
      if (grands.length) {
        const bornes = [xa, ...grands.flatMap((t) => [t.a, t.b]), xb + 1];
        const pieces = [];
        for (let k = 0; k < bornes.length; k += 2) pieces.push([bornes[k], bornes[k + 1]]);
        let cur = pieces[0].slice();
        for (const p of pieces.slice(1)) {
          if (p[1] - cur[0] <= H * 12) cur[1] = p[1];
          else { morceaux.push({ x0: cur[0], x1: cur[1], y0: ya, y1: yb, ligne: li }); cur = p.slice(); }
        }
        start = cur[0];
      }
    }
    while (xb - start > maxL) {
      const cand = trous.filter((t) => t.a > start + H * 4 && t.a < start + maxL);
      if (!cand.length) break;
      const t = cand.reduce((p, q) => (q.l > p.l ? q : p));
      morceaux.push({ x0: start, x1: t.a, y0: ya, y1: yb, ligne: li });
      start = t.b;
    }
    morceaux.push({ x0: start, x1: xb + 1, y0: ya, y1: yb, ligne: li });
  }
  return morceaux;
}

// découpe une zone (avec une marge blanche) dans l'image propre
// (seul le contenu du cadre est copié : rien des lignes voisines ne déborde)
export function extraire(prep, r) {
  const x0 = Math.max(0, Math.round(r.x0)), y0 = Math.max(0, Math.round(r.y0));
  const x1 = Math.min(prep.w, Math.round(r.x1)), y1 = Math.min(prep.h, Math.round(r.y1));
  const bw = x1 - x0, bh = y1 - y0;
  const m = Math.round(Math.max(6, bh * 0.25));
  const c = document.createElement('canvas');
  c.width = bw + 2 * m; c.height = bh + 2 * m;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(prep.canvas, x0, y0, bw, bh, m, m, bw, bh);
  return c;
}
