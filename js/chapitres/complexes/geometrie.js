// Géométrie avec les complexes : vecteurs, distances, milieux, angles, rotations,
// nature d'un triangle, parallélogramme, rectangle, carré.

import { R } from '../../core/real.js';
import { C } from '../../core/complex.js';
import { Angle } from '../../core/angle.js';
import { product, quotient, moduleOf, argumentOf, approx, expToAlg, angleValue, evalAlg } from './calcul.js';
import { parse } from '../../parse/parser.js';

const sansAcc = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const M = (s) => `\\(${s}\\)`;
const par = (s) => `\\left(${s}\\right)`;
const zz = (P) => `z_{${P}}`;
const vec = (P, Q) => `z_{\\overrightarrow{${P}${Q}}}`;
const P_ = (z) => (z.re.isZero() || z.im.isZero()) && !z.latex().startsWith('-') ? z.latex() : par(z.latex());
const withAp = (x) => (/^-?\d+$/.test(x.latex()) || x.isApprox ? x.latex() : `${x.latex()}\\approx ${approx(x)}`);

function vecteur(pts, P, Q, S) {
  const v = pts[Q].sub(pts[P]);
  S.push({ texte: `Vecteur \\(\\overrightarrow{${P}${Q}}\\) : arrivée moins départ.`, math: `${vec(P, Q)}=${zz(Q)}-${zz(P)}=${P_(pts[Q])}-${P_(pts[P])}=${v.latex()}` });
  return v;
}
function distance(pts, P, Q, S) {
  const v = vecteur(pts, P, Q, S);
  const T = [];
  const d = moduleOf(v, T, vec(P, Q));
  S.push({ texte: `Longueur \\(${P}${Q}\\) = module du vecteur :`, sub: T, math: `${P}${Q}=|${vec(P, Q)}|=${withAp(d)}` });
  return d;
}

// texte : consigne + question ; question : la question seule (pour ne pas répondre à la consigne)
export function resoudreGeometrie(texte, pts, low, question = texte) {
  const out = [];
  const names = Object.keys(pts);
  // O sans affixe donnée : c'est l'origine du repère
  if (!pts.O) pts = { ...pts, O: C.of(0) };
  const need = (...ns) => { for (const n of ns) if (!pts[n]) throw new Error(`Il me manque l'affixe du point ${n}.`); };

  // ---- rectangle / carré / parallélogramme ABCD
  const KIND = '([Rr]ectangle|[Cc]arr[ée]|[Pp]arall[ée]logramme|[Ll]osange)';
  const q1 = texte.match(new RegExp(KIND + '\\s+([A-Z])([A-Z])([A-Z])([A-Z])\\b'));
  const q2 = texte.match(new RegExp('\\b([A-Z])([A-Z])([A-Z])([A-Z])\\s+(?:soit|est|forme|devienne)\\s+un\\s+' + KIND));
  const quad = q1 || q2;
  if (quad) {
    const kind = sansAcc((q1 ? q1[1] : q2[5]).toLowerCase());
    const P = q1 ? q1.slice(2, 6) : q2.slice(1, 5);
    out.push(quadrilatere(kind, P, pts, texte));
    return out;
  }
  // ---- rotation
  if (/rotation/.test(low)) { out.push(rotation(texte, low, pts)); return out; }
  // ---- triangle
  // « triangle ABC », « ABC est un triangle… », « ABM soit rectangle isocèle » (pas de drapeau i :
  // « triangle rectangle » n'est pas le triangle REC). D'abord dans la question : « Soit ABC un triangle »
  // dans la consigne ne doit pas répondre à « Calculer les longueurs » ni à « milieu de [AB] ».
  const triDe = (s) => s.match(/[Tt]riangle\s+([A-Z])\s*([A-Z])\s*([A-Z])\b/) || s.match(/\b([A-Z])([A-Z])([A-Z])\b(?=[^.?!]*(?:[Tt]riangle|rectangle|isoc[eè]le|[ée]quilat[ée]ral))/);
  const triQ = triDe(question);
  const tri = triQ || (!/milieu|distance|longueur|vecteur|\bangle|image/.test(sansAcc(question.toLowerCase())) && triDe(texte));
  if (tri) {
    const T3 = tri.slice(1, 4);
    // un seul sommet inconnu (« les points M tels que ABM soit… ») : on le cherche
    out.push(T3.filter((n) => !pts[n]).length === 1 ? pointTriangle(T3, pts, triQ ? `${question} ${texte}` : texte) : triangle(T3, pts, low));
    return out;
  }
  // ---- milieu : « milieu de [AB] », « milieu I du segment [AC] », « I, milieu de [AB] »
  // (pas de drapeau i : sinon « milieu I du » se lit comme le segment [ID])
  const mil = texte.match(/[Mm]ilieu\s+(?:([A-Z])\s+)?(?:du\s+segment\s+|de\s+)?\[?\s*([A-Z])\s*([A-Z])\s*\]?/);
  if (mil) {
    const [P, Q] = [mil[2], mil[3]]; need(P, Q);
    const I = mil[1] || (texte.match(/\b([A-Z])\s*,?\s+(?:est\s+)?(?:le\s+)?milieu/) || [])[1] || 'I';
    const S = [];
    const s = pts[P].add(pts[Q]), m = s.scale(R.rat(1).div(R.int(2)));
    S.push({ texte: 'Milieu : on fait la moyenne des deux affixes.', math: `${zz(I)}=\\dfrac{${zz(P)}+${zz(Q)}}{2}=\\dfrac{${P_(pts[P])}+${P_(pts[Q])}}{2}=\\dfrac{${s.latex()}}{2}=${m.latex()}` });
    out.push({ phrase: `Le milieu ${M(I)} de \\([${P}${Q}]\\) a pour affixe ${M(`${zz(I)}=${m.latex()}`)}.`, etapes: S });
  }
  // ---- angle (AB, AC)
  const ang = texte.match(/\(\s*\\?(?:overrightarrow\{)?\s*([A-Z])([A-Z])\}?\s*[,;]\s*\\?(?:overrightarrow\{)?\s*([A-Z])([A-Z])\}?\s*\)/);
  if (ang && /angle/.test(low)) {
    const [P1, Q1, P2, Q2] = ang.slice(1, 5); need(P1, Q1, P2, Q2);
    const S = [];
    const u = vecteur(pts, P1, Q1, S), v = vecteur(pts, P2, Q2, S);
    S.push({ texte: `L'angle \\((\\overrightarrow{${P1}${Q1}},\\overrightarrow{${P2}${Q2}})\\) est l'argument du quotient \\(\\dfrac{${vec(P2, Q2)}}{${vec(P1, Q1)}}\\) (vecteur d'arrivée sur vecteur de départ).` });
    const q = quotient(v, u, S);
    const T = [];
    const th = argumentOf(q, T, 'q');
    S.push({ texte: 'Argument du quotient :', sub: T });
    out.push({ phrase: `L'angle \\((\\overrightarrow{${P1}${Q1}},\\overrightarrow{${P2}${Q2}})\\) vaut ${M(`${th.latex()}\\approx ${approx(th)}`)} rad.`, etapes: S });
  }
  // ---- distances / longueurs / vecteurs demandés explicitement
  const segs = [...texte.matchAll(/\b([A-Z])([A-Z])\b/g)].map((m) => [m[1], m[2]]).filter(([a, b]) => pts[a] && pts[b]);
  if (/distance|longueur/.test(low)) {
    for (const [P, Q] of uniq(segs)) {
      const S = [];
      const d = distance(pts, P, Q, S);
      out.push({ phrase: `La distance ${M(`${P}${Q}`)} vaut ${M(withAp(d))}.`, etapes: S });
    }
  } else if (/vecteur|overrightarrow/.test(low) && out.length === 0) {
    for (const [P, Q] of uniq(segs)) {
      const S = [];
      const v = vecteur(pts, P, Q, S);
      out.push({ phrase: `Le vecteur ${M(`\\overrightarrow{${P}${Q}}`)} a pour affixe ${M(v.latex())}.`, etapes: S });
    }
  }
  if (!out.length) {
    if (names.length >= 2) {
      // par défaut : vecteur et distance entre les deux premiers points
      const [P, Q] = names;
      const S = [];
      const d = distance(pts, P, Q, S);
      out.push({ phrase: `Je n'ai pas reconnu la question. Voici le vecteur et la distance ${M(`${P}${Q}`)} : ${M(`${vec(P, Q)}=${pts[Q].sub(pts[P]).latex()}`)}, ${M(`${P}${Q}=${withAp(d)}`)}.`, etapes: S });
    } else throw new Error('Question de géométrie non reconnue.');
  }
  return out;
}
const uniq = (l) => l.filter((x, i) => l.findIndex((y) => y[0] === x[0] && y[1] === x[1]) === i);

function triangle([A, B, Cc], pts, low) {
  for (const n of [A, B, Cc]) if (!pts[n]) throw new Error(`Il me manque l'affixe du point ${n}.`);
  const S = [];
  const dAB = distance(pts, A, B, S), dAC = distance(pts, A, Cc, S), dBC = distance(pts, B, Cc, S);
  const facts = [];
  const eq = (x, y) => x.sub(y).isZero();
  if (eq(dAB, dAC) && eq(dAB, dBC)) facts.push('équilatéral');
  else {
    if (eq(dAB, dAC)) facts.push(`isocèle en ${A}`);
    if (eq(dAB, dBC)) facts.push(`isocèle en ${B}`);
    if (eq(dAC, dBC)) facts.push(`isocèle en ${Cc}`);
  }
  // angle droit : Pythagore
  const sq = (x) => x.mul(x);
  const tests = [[A, dBC, dAB, dAC], [B, dAC, dAB, dBC], [Cc, dAB, dAC, dBC]];
  for (const [V, h, x, y] of tests) {
    if (eq(sq(h), sq(x).add(sq(y)))) {
      facts.push(`rectangle en ${V}`);
      S.push({ texte: `Réciproque de Pythagore : le plus grand côté au carré est égal à la somme des carrés des deux autres.`, math: `${sq(h).latex()}=${sq(x).latex()}+${sq(y).latex()}` });
    }
  }
  const V = (facts.find((f) => f.startsWith('rectangle')) || '').slice(-1);
  if (!V) {
    // justification : pas d'angle droit (on teste le plus grand côté)
    const [, h, x, y] = tests.reduce((m, t) => (t[1].toNumber() > m[1].toNumber() ? t : m));
    S.push({ texte: 'Pythagore : le plus grand côté au carré n\'est pas égal à la somme des carrés des deux autres, donc pas d\'angle droit.', math: `${sq(h).latex()}\\neq ${sq(x).latex()}+${sq(y).latex()}` });
  }
  const nat = V && facts.includes(`isocèle en ${V}`) ? `rectangle isocèle en ${V}` : facts.length ? facts.join(' et ') : 'quelconque (ni isocèle, ni rectangle)';
  return { phrase: `Le triangle ${M(`${A}${B}${Cc}`)} est ${nat}.`, etapes: S };
}

// triangle PQX rectangle isocèle, X inconnu : X s'obtient par un quart de tour (on multiplie par j ou par -j)
function pointTriangle(T3, pts, texte) {
  const X = T3.find((n) => !pts[n]);
  const [P, Q] = T3.filter((n) => pts[n]);
  const en = (sansAcc(texte).match(/(?:[Rr]ectangle\s+(?:et\s+)?[Ii]socele|[Ii]socele\s+(?:et\s+)?[Rr]ectangle)\s+en\s+([A-Z])/) || [])[1];
  if (!T3.includes(en)) throw new Error(`Il me manque l'affixe du point ${X} (je sais le trouver si le triangle est « rectangle isocèle en … »).`);
  const S = [];
  let O, u; // X = O ± j·u
  if (en === X) {
    S.push({ texte: `Rectangle isocèle en \\(${X}\\) : l'hypoténuse est \\([${P}${Q}]\\). Son milieu \\(I\\) vérifie \\(I${X}=I${P}=I${Q}\\) et \\((I${X})\\perp(${P}${Q})\\). On tourne donc \\(\\overrightarrow{I${Q}}\\) d'un quart de tour autour de \\(I\\) : \\(${zz(X)}=z_I\\pm j\\left(${zz(Q)}-z_I\\right)\\).` });
    const s = pts[P].add(pts[Q]);
    O = s.scale(R.rat(1).div(R.int(2)));
    u = pts[Q].sub(O);
    S.push({ texte: 'Milieu de l\'hypoténuse, puis le vecteur à tourner :', math: `z_I=\\dfrac{${zz(P)}+${zz(Q)}}{2}=\\dfrac{${s.latex()}}{2}=${O.latex()}\\\\${zz(Q)}-z_I=${P_(pts[Q])}-${P_(O)}=${u.latex()}` });
  } else {
    const Y = en === P ? Q : P;
    S.push({ texte: `Rectangle isocèle en \\(${en}\\) : \\(${en}${X}=${en}${Y}\\) et l'angle en \\(${en}\\) est droit. On tourne donc \\(\\overrightarrow{${en}${Y}}\\) d'un quart de tour autour de \\(${en}\\) : \\(${zz(X)}=${zz(en)}\\pm j\\left(${zz(Y)}-${zz(en)}\\right)\\).` });
    O = pts[en];
    u = vecteur(pts, en, Y, S);
  }
  S.push({ texte: 'Quart de tour : on multiplie par \\(j\\).' });
  const w = product(C.J(), u, S);
  const m1 = O.add(w), m2 = O.sub(w);
  S.push({ texte: 'Les deux points (un de chaque côté) :', math: `${zz(X)}=${P_(O)}+${P_(w)}=${m1.latex()}\\quad\\text{ou}\\quad ${zz(X)}=${P_(O)}-${P_(w)}=${m2.latex()}` });
  if (en === X) {
    const a = pts[P].sub(m1), b = pts[Q].sub(m1);
    S.push({ texte: `Vérification avec \\(${zz(X)}=${m1.latex()}\\) : le quotient vaut \\(\\pm j\\) (module 1 : \\(${X}${P}=${X}${Q}\\) ; argument \\(\\pm\\frac{\\pi}{2}\\) : angle droit en \\(${X}\\)).`, math: `\\dfrac{${zz(P)}-${zz(X)}}{${zz(Q)}-${zz(X)}}=\\dfrac{${a.latex()}}{${b.latex()}}=${a.div(b).latex()}` });
  }
  return { phrase: `Deux points conviennent : ${M(`${zz(X)}=${m1.latex()}`)} ou ${M(`${zz(X)}=${m2.latex()}`)}.`, etapes: S };
}

function quadrilatere(kind, [A, B, Cc, D], pts, texte) {
  const S = [];
  if (!pts[A] || !pts[B]) throw new Error(`Il me faut au moins les affixes de ${A} et ${B}.`);
  const sol = [];
  if (kind.startsWith('parall') || kind === 'losange') {
    if (!pts[Cc]) throw new Error(`Il me faut aussi l'affixe de ${Cc}.`);
    const ab = vecteur(pts, A, B, S);
    S.push({ texte: `Parallélogramme \\(${A}${B}${Cc}${D}\\) : \\(\\overrightarrow{${A}${D}}=\\overrightarrow{${B}${Cc}}\\), donc \\(${zz(D)}=${zz(A)}+${zz(Cc)}-${zz(B)}\\).` });
    const d = pts[A].add(pts[Cc]).sub(pts[B]);
    S.push({ math: `${zz(D)}=${P_(pts[A])}+${P_(pts[Cc])}-${P_(pts[B])}=${d.latex()}` });
    return { phrase: `Pour que ${M(`${A}${B}${Cc}${D}`)} soit un parallélogramme : ${M(`${zz(D)}=${d.latex()}`)}.`, etapes: S };
  }
  // rectangle / carré : AD ⊥ AB, AD = k·AB
  let k = R.one();
  const rk = texte.match(new RegExp(`${A}\\s*${D}\\s*=\\s*([0-9.,/]+)\\s*\\*?\\s*(?:×|x)?\\s*${A}\\s*${B}`, 'i'));
  const rk2 = texte.match(new RegExp(`${A}\\s*${B}\\s*=\\s*([0-9.,/]+)\\s*\\*?\\s*(?:×|x)?\\s*${A}\\s*${D}`, 'i'));
  if (rk) k = parseR(rk[1]);
  else if (rk2) k = R.one().div(parseR(rk2[1]));
  const carre = kind.startsWith('carr');
  if (!carre && !rk && !rk2 && pts[Cc] && !pts[D]) {
    // rectangle avec 3 points : on vérifie l'angle droit en B et on complète
    const ba = vecteur(pts, B, A, S), bc = vecteur(pts, B, Cc, S);
    const q = quotient(bc, ba, S);
    const droit = q.re.isZero();
    S.push({ texte: droit ? `Le quotient est un imaginaire pur : angle droit en ${B}.` : `Le quotient n'est pas un imaginaire pur : pas d'angle droit en ${B}.` });
    const d = pts[A].add(pts[Cc]).sub(pts[B]);
    S.push({ texte: `On complète comme un parallélogramme : \\(${zz(D)}=${zz(A)}+${zz(Cc)}-${zz(B)}\\).`, math: `${zz(D)}=${d.latex()}` });
    return { phrase: droit ? `${M(`${A}${B}${Cc}${D}`)} est un rectangle si ${M(`${zz(D)}=${d.latex()}`)}.` : `Impossible : l'angle en ${M(B)} n'est pas droit, donc ${M(`${A}${B}${Cc}${D}`)} ne peut pas être un rectangle.`, etapes: S };
  }
  const ab = vecteur(pts, A, B, S);
  const T = [];
  const lab = moduleOf(ab, T, vec(A, B));
  S.push({ texte: `Longueur ${A}${B} :`, sub: T, math: `${A}${B}=${withAp(lab)}` });
  const kL = k.latex();
  S.push({
    texte: `\\(\\overrightarrow{${A}${D}}\\) est perpendiculaire à \\(\\overrightarrow{${A}${B}}\\)${kL === '1' ? ' et de même longueur' : ` et ${kL === '2' ? 'deux' : kL} fois plus long`} : on tourne de 90° (on multiplie par \\(j\\))${kL === '1' ? '' : ` et on multiplie par ${kL}`}.`,
  });
  const kj = new C(R.zero(), k);
  const ad = product(kj, ab, S);
  const d = pts[A].add(ad);
  S.push({ texte: `On place ${D} à partir de ${A} :`, math: `${zz(D)}=${zz(A)}+${vec(A, D)}=${P_(pts[A])}+${P_(ad)}=${d.latex()}` });
  const c = pts[B].add(ad);
  S.push({ texte: `Dans un rectangle \\(\\overrightarrow{${B}${Cc}}=\\overrightarrow{${A}${D}}\\) :`, math: `${zz(Cc)}=${zz(B)}+${vec(A, D)}=${P_(pts[B])}+${P_(ad)}=${c.latex()}` });
  const T2 = [];
  const lad = moduleOf(ad, T2, vec(A, D));
  S.push({ texte: 'Vérification de la longueur :', sub: T2, math: `${A}${D}=${withAp(lad)}` });
  // autre solution (de l'autre côté)
  const ad2 = ad.neg(), d2 = pts[A].add(ad2), c2 = pts[B].add(ad2);
  S.push({ texte: `Autre solution, de l'autre côté de \\((${A}${B})\\) (on multiplie par \\(-j\\) au lieu de \\(j\\)) :`, math: `${zz(D)}=${d2.latex()}\\quad\\text{et}\\quad ${zz(Cc)}=${c2.latex()}` });
  return {
    phrase: `${M(`${zz(Cc)}=${c.latex()}`)} et ${M(`${zz(D)}=${d.latex()}`)} (autre solution possible : ${M(`${zz(Cc)}=${c2.latex()}`)} et ${M(`${zz(D)}=${d2.latex()}`)}).`,
    etapes: S,
  };
}

function parseR(s) {
  s = s.replace(',', '.');
  if (s.includes('/')) { const [a, b] = s.split('/'); return R.rat(a).div(R.rat(b)); }
  return R.rat(s);
}

function rotation(texte, low, pts) {
  const S = [];
  const cen = texte.match(/centre\s+([A-ZΩO])/i);
  const angM = texte.match(/angle\s+([^,;.]*?)(?=[,;.]|\s+(?:et|de|du|le|la)\b|$)/i);
  const img = texte.match(/image\s+(?:du point\s+|de\s+)?([A-Z])/i);
  const O = cen ? cen[1] : 'O';
  const center = pts[O] || (O === 'O' ? C.of(0) : null);
  if (!center) throw new Error(`Il me manque l'affixe du centre ${O}.`);
  if (!angM) throw new Error('Il me manque l\'angle de la rotation.');
  const th = angleValue(parse(angM[1].replace(/rad(ians)?/, '')));
  const P = img ? img[1] : Object.keys(pts).find((k) => k !== O);
  if (!pts[P]) throw new Error(`Il me manque l'affixe du point ${P}.`);
  // « le point E, image de A » / « E l'image de A » ; sinon A'
  const E = (texte.match(/\b([A-Z]'?)\s*,?\s+(?:est\s+)?(?:l['’]\s*)?image\s+d/) || [])[1] || `${P}'`;
  S.push({ texte: `Rotation de centre \\(${O}\\) et d'angle \\(\\theta\\) : \\(z'-z_{${O}}=e^{j\\theta}(z-z_{${O}})\\).` });
  const ej = expToAlg(R.one(), th, S);
  const u = pts[P].sub(center);
  S.push({ math: `z_{${P}}-z_{${O}}=${u.latex()}` });
  const w = product(ej, u, S);
  const res = center.add(w);
  S.push({ texte: 'On ajoute l\'affixe du centre :', math: `z_{${E}}=${P_(center)}+${P_(w)}=${res.latex()}` });
  return { phrase: `L'image de ${M(P)} a pour affixe ${M(`z_{${E}}=${res.latex()}`)}.`, etapes: S };
}
