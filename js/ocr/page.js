// Préparation d'une photo d'énoncé imprimé : on repère la feuille (même prise de biais, de loin
// ou mal cadrée) et on la remet à plat, on enlève les ombres, on règle le contraste (photo floue
// ou sombre), on redresse, puis on découpe en lignes / morceaux de ligne.

export async function chargerImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    // « load » plutôt que img.decode() : decode() peut attendre indéfiniment si l'onglet n'est pas affiché
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko(new Error('Image illisible.')); img.src = url; });
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

const LARGEUR = 1800; // largeur de la feuille remise à plat, en pixels

// gris (0 = noir, 1 = blanc) d'un rectangle de l'image, mis à la taille w × h
function lireGris(img, sx, sy, sw, sh, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / 255;
  return g;
}

// ---------- filtres séparables (lignes puis colonnes), rayon r ----------
// une passe traite nb suites de n valeurs ; la valeur k de la suite l est à l * saut + k * pas
function passeMax(src, dst, n, nb, pas, saut, r) {
  const q = new Int32Array(n); // file des candidats au maximum de la fenêtre
  for (let l = 0; l < nb; l++) {
    const o = l * saut;
    let qa = 0, qb = 0;
    for (let k = 0; k < n + r; k++) {
      if (k < n) {
        const v = src[o + k * pas];
        while (qb > qa && src[o + q[qb - 1] * pas] <= v) qb--;
        q[qb++] = k;
      }
      const c = k - r;
      if (c < 0) continue;
      while (q[qa] < c - r) qa++;
      dst[o + c * pas] = src[o + q[qa] * pas];
    }
  }
}
function passeMoy(src, dst, n, nb, pas, saut, r) {
  for (let l = 0; l < nb; l++) {
    const o = l * saut;
    let s = 0, cpt = 0;
    for (let k = 0; k < Math.min(r, n); k++) { s += src[o + k * pas]; cpt++; }
    for (let c = 0; c < n; c++) {
      if (c + r < n) { s += src[o + (c + r) * pas]; cpt++; }
      if (c - r - 1 >= 0) { s -= src[o + (c - r - 1) * pas]; cpt--; }
      dst[o + c * pas] = s / cpt;
    }
  }
}
function separable(g, w, h, r, passe) {
  const t = new Float32Array(w * h), out = new Float32Array(w * h);
  passe(g, t, w, h, 1, w, r);
  passe(t, out, h, w, w, 1, r);
  return out;
}
const maxFiltre = (g, w, h, r) => separable(g, w, h, r, passeMax);
const moyenne = (g, w, h, r) => separable(g, w, h, r, passeMoy);

// ---------- où est la feuille ? ----------
const croix = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function enveloppe(P) {
  P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const bas = [], haut = [];
  for (const p of P) { while (bas.length >= 2 && croix(bas[bas.length - 2], bas[bas.length - 1], p) <= 0) bas.pop(); bas.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (haut.length >= 2 && croix(haut[haut.length - 2], haut[haut.length - 1], p) <= 0) haut.pop(); haut.push(p); }
  return bas.slice(0, -1).concat(haut.slice(0, -1));
}

// Douglas-Peucker sur une ligne brisée ouverte : indices des sommets gardés
function simplifier(P, eps) {
  const garde = [0, P.length - 1];
  const rec = (i, j) => {
    const [ax, ay] = P[i], [bx, by] = P[j], L = Math.hypot(bx - ax, by - ay) || 1;
    let k = -1, dm = eps;
    for (let m = i + 1; m < j; m++) {
      const d = Math.abs((bx - ax) * (ay - P[m][1]) - (ax - P[m][0]) * (by - ay)) / L;
      if (d > dm) { dm = d; k = m; }
    }
    if (k >= 0) { garde.push(k); rec(i, k); rec(k, j); }
  };
  rec(0, P.length - 1);
  return garde.sort((a, b) => a - b);
}

// Sur une petite image (côté ≤ 400) : la feuille est la zone d'un seul tenant, sans bord franc,
// qui contient le plus d'écriture (une ombre a un bord doux : elle ne coupe pas la feuille).
// Renvoie ses 4 coins [haut-gauche, haut-droit, bas-droit, bas-gauche], ou null si on ne la voit pas
// (feuille qui remplit toute la photo, fond de la même couleur…).
function trouverFeuille(G, w, h, sombre = false) {
  const n = w * h, r = Math.max(2, Math.round(Math.max(w, h) / 100));
  const B = moyenne(maxFiltre(G, w, h, r), w, h, 1); // le fond, sans l'écriture
  const lisse = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, gx = B[i + 1] - B[i - 1], gy = B[i + w] - B[i - w];
    // pente < 0,04 par pixel ; 2e essai, moins dans le sombre (photo sombre : le bord de la feuille contraste peu)
    lisse[i] = gx * gx + gy * gy < 0.0064 * (sombre ? Math.min(1, (B[i] / 0.7) ** 2) : 1) ? 1 : 0;
  }
  const lab = new Int32Array(n).fill(-1), pile = new Int32Array(n);
  let best = -1, bestEncre = 0, bestAire = 0;
  for (let s = 0, id = 0; s < n; s++) {
    if (!lisse[s] || lab[s] >= 0) continue;
    let top = 0, aire = 0, encre = 0;
    pile[top++] = s; lab[s] = id;
    while (top) {
      const i = pile[--top];
      aire++;
      if (G[i] < 0.78 * B[i]) encre++;
      const x = i % w;
      if (x > 0 && lisse[i - 1] && lab[i - 1] < 0) { lab[i - 1] = id; pile[top++] = i - 1; }
      if (x < w - 1 && lisse[i + 1] && lab[i + 1] < 0) { lab[i + 1] = id; pile[top++] = i + 1; }
      if (i >= w && lisse[i - w] && lab[i - w] < 0) { lab[i - w] = id; pile[top++] = i - w; }
      if (i < n - w && lisse[i + w] && lab[i + w] < 0) { lab[i + w] = id; pile[top++] = i + w; }
    }
    if (encre > bestEncre || (encre === bestEncre && aire > bestAire)) { best = id; bestEncre = encre; bestAire = aire; }
    id++;
  }
  if (best < 0 || bestAire < 0.08 * n || bestEncre < 20) return null;
  // contour convexe de la zone, simplifié en quelques grands côtés
  const pts = [];
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) if (lab[y * w + x] === best) { if (a < 0) a = x; b = x; }
    if (a >= 0) pts.push([a, y], [b, y]);
  }
  const E = enveloppe(pts);
  if (E.length < 4) return null;
  let a = 0;
  for (let i = 1; i < E.length; i++) if ((E[i][0] - E[0][0]) ** 2 + (E[i][1] - E[0][1]) ** 2 > (E[a][0] - E[0][0]) ** 2 + (E[a][1] - E[0][1]) ** 2) a = i;
  const Q = E.slice(a).concat(E.slice(0, a)); // commence au point le plus loin de E[0]
  let b = 0;
  for (let i = 1; i < Q.length; i++) if ((Q[i][0] - Q[0][0]) ** 2 + (Q[i][1] - Q[0][1]) ** 2 > (Q[b][0] - Q[0][0]) ** 2 + (Q[b][1] - Q[0][1]) ** 2) b = i;
  const eps = 0.012 * Math.max(w, h);
  const S = [...simplifier(Q.slice(0, b + 1), eps).slice(0, -1), ...simplifier(Q.slice(b).concat([Q[0]]), eps).slice(0, -1).map((i) => i + b)].map((i) => Q[i]);
  if (S.length < 4) return null;
  // côtés : on écarte ceux posés sur le bord de la photo (feuille coupée), sauf s'il en manque
  const surBord = (p, q) => (p[0] <= 2 && q[0] <= 2) || (p[0] >= w - 3 && q[0] >= w - 3) || (p[1] <= 2 && q[1] <= 2) || (p[1] >= h - 3 && q[1] >= h - 3);
  const cotes = S.map((p, i) => { const q = S[(i + 1) % S.length]; return { i, p, q, l: Math.hypot(q[0] - p[0], q[1] - p[1]), bord: surBord(p, q) }; });
  const vrais = cotes.filter((c) => !c.bord).sort((u, v) => v.l - u.l);
  const choisis = vrais.slice(0, 4);
  if (choisis.length < 4) choisis.push(...cotes.filter((c) => c.bord).sort((u, v) => v.l - u.l).slice(0, 4 - choisis.length));
  if (choisis.length < 4 || choisis.every((c) => c.bord)) return null;
  choisis.sort((u, v) => u.i - v.i);
  // chaque vrai côté est rentré de r + 1 pixels (le fond a un peu débordé sur la table)
  const cx = S.reduce((s, p) => s + p[0], 0) / S.length, cy = S.reduce((s, p) => s + p[1], 0) / S.length;
  const lignesF = choisis.map(({ p, q, l, bord }) => {
    let nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
    if (nx * (cx - p[0]) + ny * (cy - p[1]) < 0) { nx = -nx; ny = -ny; }
    const d = bord ? 0 : r + 1;
    return [[p[0] + nx * d, p[1] + ny * d], [q[0] + nx * d, q[1] + ny * d]];
  });
  const coins = [];
  for (let k = 0; k < 4; k++) {
    const [p1, p2] = lignesF[k], [p3, p4] = lignesF[(k + 1) % 4];
    const d1 = [p2[0] - p1[0], p2[1] - p1[1]], d2 = [p4[0] - p3[0], p4[1] - p3[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-6 * Math.hypot(...d1) * Math.hypot(...d2)) return null;
    const t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / den;
    coins.push([p1[0] + t * d1[0], p1[1] + t * d1[1]]);
  }
  // contrôles : quadrilatère convexe, assez grand, angles pas trop fermés, pas trop loin de la photo
  let signe = 0, aire = 0;
  for (let k = 0; k < 4; k++) {
    const o = coins[k], u = coins[(k + 1) % 4], v = coins[(k + 2) % 4];
    const c = croix(o, u, v);
    if (signe && Math.sign(c) !== signe) return null;
    signe = Math.sign(c);
    aire += o[0] * u[1] - u[0] * o[1];
    const a1 = [o[0] - u[0], o[1] - u[1]], a2 = [v[0] - u[0], v[1] - u[1]];
    const cos = (a1[0] * a2[0] + a1[1] * a2[1]) / (Math.hypot(...a1) * Math.hypot(...a2));
    if (Math.abs(cos) > 0.77) return null; // angle hors de 40°…140°
    if (o[0] < -0.5 * w || o[0] > 1.5 * w || o[1] < -0.5 * h || o[1] > 1.5 * h) return null;
  }
  if (Math.abs(aire) / 2 < 0.08 * n) return null;
  const hg = coins.reduce((m, p) => (p[0] + p[1] < m[0] + m[1] ? p : m));
  const bd = coins.reduce((m, p) => (p[0] + p[1] > m[0] + m[1] ? p : m));
  const hd = coins.reduce((m, p) => (p[0] - p[1] > m[0] - m[1] ? p : m));
  const bg = coins.reduce((m, p) => (p[0] - p[1] < m[0] - m[1] ? p : m));
  return new Set([hg, hd, bd, bg]).size === 4 ? [hg, hd, bd, bg] : null;
}

// ---------- remise à plat ----------
// homographie qui envoie le rectangle W × H sur le quadrilatère Q (coins hg, hd, bd, bg)
function homographie(Q, W, H) {
  const R = [[0, 0], [W, 0], [W, H], [0, H]];
  const A = [];
  for (let k = 0; k < 4; k++) {
    const [x, y] = R[k], [u, v] = Q[k];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) { // élimination de Gauss avec pivot partiel
    let p = c;
    for (let l = c + 1; l < 8; l++) if (Math.abs(A[l][c]) > Math.abs(A[p][c])) p = l;
    [A[c], A[p]] = [A[p], A[c]];
    for (let l = 0; l < 8; l++) {
      if (l === c) continue;
      const f = A[l][c] / A[c][c];
      for (let k = c; k < 9; k++) A[l][k] -= f * A[c][k];
    }
  }
  return A.map((l, c) => l[8] / l[c]);
}

// image W × H lue dans src (sw × sh) à travers une transformation (x, y) -> (u, v) ; blanc hors de src
function echantillonner(src, sw, sh, W, H, transfo) {
  const out = new Float32Array(W * H);
  const p = [0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      transfo(x + 0.5, y + 0.5, p);
      const u = p[0] - 0.5, v = p[1] - 0.5;
      const x0 = Math.floor(u), y0 = Math.floor(v);
      if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { out[y * W + x] = 1; continue; }
      const fx = u - x0, fy = v - y0, i = y0 * sw + x0;
      out[y * W + x] = (src[i] * (1 - fx) + src[i + 1] * fx) * (1 - fy) + (src[i + sw] * (1 - fx) + src[i + sw + 1] * fx) * fy;
    }
  }
  return out;
}

function deformer(src, sw, sh, Q, W, H) {
  const [a, b, c, d, e, f, g, h] = homographie(Q, W, H);
  return echantillonner(src, sw, sh, W, H, (x, y, p) => {
    const k = 1 / (g * x + h * y + 1);
    p[0] = (a * x + b * y + c) * k; p[1] = (d * x + e * y + f) * k;
  });
}

function tourner(v, W, H, degres) {
  const t = (degres * Math.PI) / 180, co = Math.cos(t), si = Math.sin(t), cx = W / 2, cy = H / 2;
  return echantillonner(v, W, H, W, H, (x, y, p) => {
    p[0] = cx + (x - cx) * co - (y - cy) * si; p[1] = cy + (x - cx) * si + (y - cy) * co;
  });
}

// ---------- éclairage et contraste ----------
function centiles(v, ps) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < v.length; i++) hist[Math.min(255, Math.max(0, Math.round(v[i] * 255)))]++;
  return ps.map((p) => {
    let s = 0;
    const lim = p * v.length;
    for (let k = 0; k < 256; k++) { s += hist[k]; if (s >= lim) return k / 255; }
    return 1;
  });
}

// On divise par le fond local (le papier, ombres et coins sombres compris) : papier ≈ 1, encre < 1
function eclairage(g, W, H) {
  const r = Math.max(4, Math.round(W / 120));
  const fond = moyenne(maxFiltre(g, W, H, r), W, H, r);
  const v = new Float32Array(W * H);
  for (let i = 0; i < v.length; i++) v[i] = Math.min(1, g[i] / Math.max(fond[i], 0.03));
  return v;
}

// gris pour le découpage : le seuil d'encre (adapté au flou et au bruit de la photo) tombe à 0,5
function pourDecoupage(v) {
  const [encre, p30, papier] = centiles(v, [0.006, 0.3, 0.7]);
  const bruit = Math.max(0.004, (papier - p30) / 1.05);
  // plus près de l'encre que du papier : traits fins, donc les lignes serrées (fractions) ne se collent pas
  const seuil = Math.max(encre + 0.05, Math.min(encre + 0.4 * (papier - encre), papier - 4 * bruit));
  const g = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) g[i] = Math.min(1, Math.max(0, (0.5 * (v[i] - encre)) / (seuil - encre)));
  return { g, encre, papier };
}

// Photo floue ou bougée : on retire au gris un flou large (≈ le flou de la photo), ce qui rend
// les traits nets. Le petit flou de départ évite de grossir le grain du capteur (photo sombre).
function renforcer(v, W, H, k) {
  const a = moyenne(v, W, H, 1);
  const b = moyenne(moyenne(a, W, H, 2), W, H, 2);
  for (let i = 0; i < v.length; i++) v[i] = Math.min(1, Math.max(0, a[i] + k * (a[i] - b[i])));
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
  const H = new Float32Array(h * 2 + w * 2);
  const score = (a) => {
    const t = (a * Math.PI) / 180, s = Math.sin(t), c = Math.cos(t);
    H.fill(0);
    for (let i = 0; i < pts.length; i += 2) H[Math.round(pts[i + 1] * c - pts[i] * s + w)]++;
    let sc = 0;
    for (const v of H) sc += v * v;
    return sc;
  };
  let best = 0, bestScore = -1;
  for (let a = -15; a <= 15.001; a += 0.5) { const sc = score(a); if (sc > bestScore) { bestScore = sc; best = a; } }
  const grossier = best;
  for (let a = grossier - 0.4; a <= grossier + 0.401; a += 0.1) { const sc = score(a); if (sc > bestScore) { bestScore = sc; best = a; } }
  return Math.round(best * 10) / 10;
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

// Renvoie { canvas (feuille propre, pour l'affichage), v (gris corrigé), gris (pour le découpage),
//           w, h, angle, feuille (true si la feuille a été repérée et remise à plat) }
export function preparer(img) {
  const W0 = img.naturalWidth, H0 = img.naturalHeight;
  const k = Math.min(1, 400 / Math.max(W0, H0));
  const pw = Math.max(8, Math.round(W0 * k)), ph = Math.max(8, Math.round(H0 * k));
  const G0 = lireGris(img, 0, 0, W0, H0, pw, ph);
  const coins = trouverFeuille(G0, pw, ph) || trouverFeuille(G0, pw, ph, true);
  let g, W, H;
  if (coins) {
    const P = coins.map(([x, y]) => [(x * W0) / pw, (y * H0) / ph]);
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const larg = (d(P[0], P[1]) + d(P[3], P[2])) / 2, haut = (d(P[0], P[3]) + d(P[1], P[2])) / 2;
    W = LARGEUR; H = Math.round(W * Math.min(3, Math.max(0.3, haut / larg)));
    // on ne lit dans la photo que le rectangle qui contient la feuille, à peu près à la taille finale
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(W0, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H0, Math.ceil(Math.max(...ys)));
    const s = Math.min(1, (1.2 * W) / larg);
    const sw = Math.max(2, Math.round((x1 - x0) * s)), sh = Math.max(2, Math.round((y1 - y0) * s));
    const src = lireGris(img, x0, y0, x1 - x0, y1 - y0, sw, sh);
    g = deformer(src, sw, sh, P.map(([x, y]) => [((x - x0) * sw) / (x1 - x0), ((y - y0) * sh) / (y1 - y0)]), W, H);
  } else {
    const s = Math.min(1, LARGEUR / W0);
    W = Math.max(1, Math.round(W0 * s)); H = Math.max(1, Math.round(H0 * s));
    g = lireGris(img, 0, 0, W0, H0, W, H);
  }
  let v = eclairage(g, W, H);
  let dec = pourDecoupage(v);
  // sur une photo nette, l'encre la plus noire l'est vraiment (≈ 0,3) ; floue, elle reste grise
  const flou = dec.encre > 0.48;
  if (flou) { renforcer(v, W, H, 2.5); dec = pourDecoupage(v); }
  const angle = angleRedressement(dec.g, W, H);
  if (Math.abs(angle) >= 0.2) {
    v = tourner(v, W, H, angle);
    dec = pourDecoupage(v);
  }
  const vue = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) vue[i] = Math.min(1, Math.max(0, (v[i] - dec.encre) / Math.max(0.1, dec.papier - dec.encre)));
  return { canvas: versCanvas(vue, W, H), v, gris: dec.g, w: W, h: H, angle, feuille: !!coins, flou, encre: dec.encre, papier: dec.papier };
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
  // deux lignes collées (fractions serrées, photo floue) : une bande bien plus haute qu'une ligne
  // est coupée au creux le plus pauvre en encre, si ce qui est au-dessus et en dessous couvre
  // beaucoup de colonnes (le numérateur d'une fraction, le bas des parenthèses en couvrent peu)
  const ref = fus.map(([a, b]) => b - a).sort((a, b) => a - b)[Math.floor(fus.length / 2)];
  const largeur = (y0, y1) => {
    let n = 0;
    for (let x = X0; x < X1; x++) for (let y = y0; y < y1; y++) if (encre(x, y)) { n++; break; }
    return n;
  };
  const couper = ([a, b]) => {
    if (b - a < 1.6 * ref) return [[a, b]];
    let best = -1, bv = Infinity;
    for (let y = a + Math.round(0.6 * ref); y < b - 0.6 * ref; y++) {
      const s = rowInk[y - 1] + rowInk[y] + rowInk[y + 1];
      if (s < bv) { bv = s; best = y; }
    }
    if (best < 0) return [[a, b]];
    const fort = Array.from(rowInk.subarray(a, b)).sort((p, q) => p - q)[Math.floor(0.8 * (b - a))];
    if (bv / 3 > 0.25 * fort) return [[a, b]];
    const L = largeur(a, b);
    if (Math.min(largeur(a, best), largeur(best + 1, b)) < 0.35 * L) return [[a, b]];
    return [...couper([a, best]), ...couper([best + 1, b])];
  };
  fus = fus.flatMap(couper);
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
    // hauteur d'une ligne de texte : une fraction rend la bande plus haute, pas les espaces plus grands
    // (« f) … g) … h) fraction » est alors coupée en morceaux, que le modèle lit mieux)
    // un « − » fin et pâle disparaît au seuil : un espace barré d'un trait pâle n'en est pas un
    for (const t of trous) {
      let run = 0, plus = 0;
      for (let x = t.a; x < t.b; x++) {
        let p = false;
        for (let y = ya; y < yb && !p; y++) p = g[y * w + x] < 0.88;
        run = p ? run + 1 : 0; plus = Math.max(plus, run);
      }
      if (plus >= Math.max(4, 0.3 * med)) t.l = 0;
    }
    const H = med;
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

// Découpe une zone (avec une marge blanche) dans la feuille corrigée. Contraste : le papier de la
// page devient blanc et l'encre la plus foncée du morceau devient noire (photo floue ou pâle),
// sans épaissir les traits fins (exposants). Seul le contenu du cadre est copié.
export function extraire(prep, r) {
  const { v, w } = prep;
  const x0 = Math.max(0, Math.round(r.x0)), y0 = Math.max(0, Math.round(r.y0));
  const x1 = Math.min(prep.w, Math.round(r.x1)), y1 = Math.min(prep.h, Math.round(r.y1));
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  const zone = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) zone[y * bw + x] = v[(y0 + y) * w + x0 + x] ?? 1;
  const papier = prep.papier ?? 1, encre = prep.encre ?? 0;
  const hi = papier - 0.03;
  const lo = Math.min(hi - 0.15, Math.max(encre, centiles(zone, [0.01])[0]));
  const m = Math.round(Math.max(6, bh * 0.25));
  const c = document.createElement('canvas');
  c.width = bw + 2 * m; c.height = bh + 2 * m;
  const ctx = c.getContext('2d');
  const im = ctx.createImageData(c.width, c.height);
  im.data.fill(255);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const q = Math.round(255 * Math.min(1, Math.max(0, (zone[y * bw + x] - lo) / (hi - lo))));
    const k = 4 * ((y + m) * c.width + x + m);
    im.data[k] = im.data[k + 1] = im.data[k + 2] = q;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}
