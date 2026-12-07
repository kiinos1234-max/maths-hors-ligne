// Les « tâches » du chapitre : chaque fonction reçoit l'expression (arbre) et renvoie
// { phrase, etapes } — la phrase est la réponse en clair, les étapes le détail.

import { Q } from '../../core/rational.js';
import { R } from '../../core/real.js';
import { C } from '../../core/complex.js';
import { Angle, piLatex } from '../../core/angle.js';
import { toLatex, hasExp } from '../../parse/parser.js';
import {
  evalAlg, evalExp, moduleOf, argumentOf, principal, expLatex, expToAlg, approx, isLiteral, isExpNode, isRealNode, realValue, sumL,
} from './calcul.js';

const M = (s) => `\\(${s}\\)`;
const par = (s) => `\\left(${s}\\right)`;
// « ≈ 2,21 » seulement si la valeur exacte n'est pas déjà un décimal simple
function ap(x) {
  const ex = x.latex(), a = approx(x);
  if (x.isApprox) return a;
  if (/^-?\d+$/.test(ex)) return null;
  return a;
}
const withAp = (x) => { const a = ap(x); return a ? `${x.latex()}\\approx ${a}` : x.latex(); };
const plain = (s) => s; // les phrases contiennent du LaTeX entre \( \)

// faut-il calculer en forme exponentielle ? (produits / quotients / puissances avec des e^{jθ})
export function preferExp(n) {
  if (!hasExp(n)) return false;
  const ok = (x) => {
    if (isExpNode(x) || (x.t === 'fn' && x.name === 'exp')) return true;
    if (x.t === 'neg') return ok(x.a);
    if (x.t === 'mul' || x.t === 'div') return ok(x.a) && ok(x.b);
    if (x.t === 'pow') return ok(x.a);
    return isLiteral(x) || isRealNode(x);
  };
  return ok(n);
}

export function nameOf(n) {
  if (n.t === 'var') return toLatex(n);
  return 'z';
}

// ---- forme algébrique (valeur exacte a + bj) avec étapes
export function algebraique(n, S) {
  if (preferExp(n) && !isExpLeafOnly(n)) {
    const v = evalExp(n, S);
    const th = principal(v.th, S);
    return expToAlg(v.r, th, S);
  }
  return evalAlg(n, S);
}
const isExpLeafOnly = (n) => isExpNode(n) || (n.t === 'mul' && ((isRealNode(n.a) && isExpNode(n.b)) || (isExpNode(n.a) && isRealNode(n.b))));

// ---- module + argument, renvoie { r, th, z? }
export function moduleArgument(n, S, nm, methode = 'auto') {
  if (preferExp(n)) {
    S.push({ texte: 'Il y a des exponentielles : on reste en forme exponentielle (c\'est fait pour les produits et les quotients).' });
    const v = evalExp(n, S);
    const th = principal(v.th, S);
    S.push({ texte: `Forme exponentielle \\(re^{j\\theta}\\) : on lit directement le module \\(r\\) et l'argument \\(\\theta\\).`, math: `${nm}=${expLatex(v.r, th)}` });
    return { r: v.r, th };
  }
  if (methode === 'regle' && (n.t === 'div' || n.t === 'mul')) return regleQuotient(n, S, nm);
  const z = evalAlg(n, S);
  if (!isLiteral(n)) S.push({ texte: `Donc \\(${nm}=${z.latex()}\\).` });
  const r = moduleOf(z, S, nm);
  const th = argumentOf(z, S, nm, r);
  return { r, th, z };
}

// |z1/z2| = |z1|/|z2| et arg(z1/z2) = arg z1 − arg z2  (idem pour un produit)
function regleQuotient(n, S, nm) {
  const isDiv = n.t === 'div';
  const na = n.a.label || toLatex(n.a), nb = n.b.label || toLatex(n.b);
  S.push({
    texte: isDiv ? 'Méthode du cours : le module d\'un quotient est le quotient des modules, l\'argument est l\'argument du haut moins l\'argument du bas.'
      : 'Méthode du cours : le module d\'un produit est le produit des modules, l\'argument est la somme des arguments.',
  });
  const SA = [], SB = [];
  const A = moduleArgument(n.a, SA, na), B = moduleArgument(n.b, SB, nb);
  S.push({ texte: `On calcule module et argument de \\(${na}\\) :`, sub: SA });
  S.push({ texte: `On calcule module et argument de \\(${nb}\\) :`, sub: SB });
  const r = isDiv ? A.r.div(B.r) : A.r.mul(B.r);
  const th = isDiv ? A.th.sub(B.th) : A.th.add(B.th);
  S.push({
    texte: 'On assemble :',
    math: isDiv
      ? `|${nm}|=\\dfrac{|${na}|}{|${nb}|}=\\dfrac{${A.r.latex()}}{${B.r.latex()}}=${r.latex()}\\\\\\arg ${par(nm)}=\\arg ${par(na)}-\\arg ${par(nb)}=${par(A.th.latex())}-${par(B.th.latex())}=${th.latex()}\\approx ${approx(th)}`
      : `|${nm}|=|${na}|\\times|${nb}|=${r.latex()}\\\\\\arg ${par(nm)}=${th.latex()}\\approx ${approx(th)}`,
  });
  const p = principal(th, S);
  return { r, th: p, brut: th };
}

// ================== réponses complètes ==================
export function tReIm(n, nm) {
  const S = [];
  const z = algebraique(n, S);
  return {
    phrase: `La partie réelle de ${M(nm)} est ${M(withAp(z.re))} et sa partie imaginaire est ${M(withAp(z.im))}.`,
    complement: `Donc ${M(`${nm}=${z.latex()}`)}${z.isApprox ? '' : (ap(z.re) || ap(z.im) ? ` ${M(`\\approx ${z.approxLatex()}`)}` : '')}. (La partie imaginaire est le nombre devant \\(j\\), sans le \\(j\\).)`,
    etapes: S, valeur: z,
  };
}

export function tAlg(n, nm, viaExp = false) {
  const S = [];
  let z, e = '';
  // « en passant par la forme exponentielle » : re^{jθ} d'abord (puissances…), puis cos et sin
  if (viaExp && !isExpLeafOnly(n)) {
    try {
      const T = [];
      const v = evalExp(n, T), th = principal(v.th, T), w = expToAlg(v.r, th, T);
      if (!w.isApprox) { S.push(...T); e = expLatex(v.r, th); z = w; }
    } catch { /* on calcule en algébrique */ }
    // angle non remarquable (cos et sin seulement approchés) ou nombre nul : le calcul algébrique reste exact
    if (!z) S.push({ texte: 'Ici la forme exponentielle ne donne pas de valeur exacte (l\'angle n\'est pas remarquable) : on calcule directement sous forme algébrique.' });
  }
  if (!z) z = algebraique(n, S);
  if (e === z.latex()) e = '';
  const a = z.isApprox ? '' : (ap(z.re) || ap(z.im) ? ` ${M(`\\approx ${z.approxLatex()}`)}` : '');
  return { phrase: `Sous forme algébrique : ${M(`${nm}=${e ? `${e}=` : ''}${z.latex()}`)}${a}.`, etapes: S, valeur: z };
}

export function tConj(n, nm) {
  const S = [];
  const z = algebraique(n, S);
  const c = z.conj();
  S.push({ texte: 'Conjugué : on garde la partie réelle et on change le signe de la partie imaginaire.', math: `\\overline{${nm}}=${c.latex()}` });
  return { phrase: `Le conjugué de ${M(nm)} est ${M(`\\overline{${nm}}=${c.latex()}`)}.`, etapes: S, valeur: c };
}

export function tModArg(n, nm, quoi = 'modarg', methode = 'auto') {
  const S = [];
  const { r, th, brut } = moduleArgument(n, S, nm, methode);
  const ms = `${M(`|${nm}|=${withAp(r)}`)}`;
  const as = `${M(`\\arg ${/[+\-]|frac|\}./.test(nm) ? par(nm) : nm}=${th.latex()}`)} ${M(`\\approx ${approx(th)}`)} rad`;
  let phrase;
  if (quoi === 'module') phrase = `Le module de ${M(nm)} est ${ms}.`;
  else if (quoi === 'argument') phrase = `L'argument de ${M(nm)} (dans \\(]-\\pi\\,;\\pi]\\)) est ${as}.`;
  else phrase = `Le module de ${M(nm)} est ${ms} et son argument est ${as}.`;
  return { phrase, etapes: S, r, th, brut };
}

export function tExp(n, nm, trig = false) {
  const res = tModArg(n, nm, 'modarg');
  const { r, th } = res;
  const e = expLatex(r, th);
  const tL = th.isPiMultiple ? piLatex(th.pi) : th.latex();
  const tp = /^[\\a-z0-9{}]+$/i.test(tL) ? tL : par(tL);
  const tr = `${r.latex() === '1' ? '' : r.latex()}\\left(\\cos ${tp}+j\\sin ${tp}\\right)`;
  res.etapes.push({ texte: trig ? 'Forme trigonométrique \\(r(\\cos\\theta+j\\sin\\theta)\\) :' : 'Forme exponentielle \\(re^{j\\theta}\\) :', math: `${nm}=${trig ? tr : e}` });
  res.phrase = trig
    ? `Forme trigonométrique : ${M(`${nm}=${tr}`)}.`
    : `Forme exponentielle : ${M(`${nm}=${e}`)}${th.isPiMultiple ? '' : ` (argument ${M(`\\approx ${approx(th)}`)} rad)`}.`;
  return res;
}

export function tTout(n, nm) {
  const S = [];
  const z = algebraique(n, S);
  const T = [];
  const r = moduleOf(z, T, nm);
  const th = argumentOf(z, T, nm, r);
  S.push(...T);
  const e = expLatex(r, th);
  S.push({ texte: 'Forme exponentielle :', math: `${nm}=${e}` });
  return {
    phrase: `${M(`${nm}=${z.latex()}`)} : partie réelle ${M(withAp(z.re))}, partie imaginaire ${M(withAp(z.im))}, module ${M(withAp(r))}, argument ${M(`${th.latex()}\\approx ${approx(th)}`)} rad, forme exponentielle ${M(e)}.`,
    etapes: S, valeur: z, r, th,
  };
}

// ================== déduire une valeur d'arctan ==================
// E = Σ cᵢ·arctan(xᵢ) + kπ. memoire : [{ brut: Angle (avec arctan), exact: Angle, nom }]
export function tArctan(n, memoire = []) {
  const S = [];
  const { angleValue } = calcAngle;
  const E = angleValue(n);
  if (E.isApprox || E.atans.length === 0) throw new Error('Je ne trouve pas d\'arctan exploitable dans cette expression.');
  // 1) avec un résultat déjà trouvé de deux façons (DS : z2/z1) : E = ±brut + kπ
  // (on compare avec arctan(-x) = -arctan(x) : π - arctan(a) - arctan(b) donne aussi arctan(a) + arctan(b))
  const impair = (A) => Angle.pi(A.pi).add(new Angle(new Q(0n), A.atans.map((t) => (t.x.sign() < 0 ? { c: -t.c, x: t.x.neg() } : t))));
  for (const f of memoire) {
    if (!f.brut || !f.exact || f.brut.isApprox) continue;
    for (const s of [1, -1]) {
      const diff = impair(E).sub(impair(f.brut).times(s));
      if (diff.atans.length || diff.isApprox) continue;
      // E = s·brut + diff·π  et  brut = exact + 2kπ
      const k = Math.round((f.brut.value() - f.exact.value()) / (2 * Math.PI));
      const brutExact = f.exact.addPi(new Q(BigInt(2 * k)));
      const val = brutExact.times(s).add(Angle.pi(diff.pi));
      const dp = diff.pi.isZero() ? '' : (diff.pi.sign() > 0 ? '+' : '') + piLatex(diff.pi);
      const moins = (x) => (s > 0 ? x : `-\\left(${x}\\right)`);
      const impaire = E.sub(f.brut.times(s)).atans.length ? ' (avec \\(\\arctan(-x)=-\\arctan(x)\\))' : '';
      S.push({ texte: `On a trouvé l'argument de \\(${f.nom}\\) de deux façons : avec les arctan, puis avec un angle exact. Deux arguments d'un même nombre sont égaux à \\(2\\pi\\) près.`, math: `${f.brut.latex()}=${f.exact.latex()}${k === 0 ? '' : `${k > 0 ? '+' : '-'}${Math.abs(2 * k)}\\pi`}` });
      S.push({ texte: 'On compare les valeurs approchées pour trouver le bon nombre de tours :', math: `${f.brut.latex()}\\approx ${approx(f.brut)}\\quad\\text{et}\\quad ${brutExact.latex()}\\approx ${approx(brutExact)}` });
      S.push({ texte: `On isole l'expression demandée${impaire} :`, math: `${E.latex()}=${s > 0 ? '' : `${moins(f.brut.latex())}${dp}=`}${moins(brutExact.latex())}${dp}=${val.latex()}` });
      S.push({ texte: 'Vérification à la calculatrice :', math: `${E.latex()}\\approx ${approx(E, 3)}\\quad\\text{et}\\quad ${val.latex()}\\approx ${approx(val, 3)}\\ \\checkmark` });
      return { phrase: `${M(`${E.latex()}=${val.latex()}`)} ${M(`\\approx ${approx(val)}`)}.`, etapes: S };
    }
  }
  // 2) méthode générale : arctan(x) = arg(1 + xj) car la partie réelle 1 est positive
  S.push({ texte: 'Idée : pour un réel \\(x\\), le complexe \\(1+xj\\) a une partie réelle positive, donc \\(\\arg(1+xj)=\\arctan(x)\\). Les arctan deviennent des arguments de complexes.' });
  let W = C.of(1), desc = [];
  for (const t of E.atans) {
    const u = new C(R.one(), t.x);
    desc.push(`${t.c > 0 ? (desc.length ? '+' : '') : '-'}${Math.abs(t.c) === 1 ? '' : Math.abs(t.c)}\\arg\\left(${u.latex()}\\right)`);
    for (let i = 0; i < Math.abs(t.c); i++) W = t.c > 0 ? W.mul(u) : W.div(u);
  }
  const Sw = [];
  // on refait le calcul exact du produit / quotient avec étapes
  let acc = null;
  for (const t of E.atans) {
    const u = new C(R.one(), t.x);
    for (let i = 0; i < Math.abs(t.c); i++) {
      if (!acc) { acc = t.c > 0 ? u : C.of(1).div(u); continue; }
      acc = t.c > 0 ? (Sw.push({ texte: 'Produit :', math: `${par(acc.latex())}${par(u.latex())}=${acc.mul(u).latex()}` }), acc.mul(u))
        : quot(acc, u, Sw);
    }
  }
  S.push({ texte: `Somme d'arguments = argument du produit, différence = argument du quotient. On calcule \\(W\\) :`, math: `${desc.join('')}=\\arg W`, sub: Sw });
  const T = [];
  const r = moduleOf(W, T, 'W');
  const th = argumentOf(W, T, 'W', r);
  S.push({ texte: 'Module et argument de \\(W\\) :', sub: T, math: `W=${W.latex()}` });
  if (!th.isPiMultiple) throw new Error('Le résultat n\'est pas un angle remarquable : pas de valeur exacte simple.');
  const Ep = new Angle(new Q(0n), E.atans);
  const k = Math.round((Ep.value() - th.value()) / (2 * Math.PI));
  const val = th.addPi(new Q(BigInt(2 * k))).addPi(E.pi);
  S.push({ texte: 'Les deux valeurs sont égales à \\(2\\pi\\) près ; on compare les valeurs approchées pour choisir le bon tour.', math: `${E.latex()}\\approx ${approx(E, 3)}\\quad\\text{donc}\\quad ${E.latex()}=${val.latex()}` });
  return { phrase: `${M(`${E.latex()}=${val.latex()}`)} ${M(`\\approx ${approx(val)}`)}.`, etapes: S };
}
function quot(a, b, S) {
  const r = a.div(b);
  S.push({ texte: 'Quotient (on multiplie par le conjugué du bas) :', math: `\\dfrac{${a.latex()}}{${b.latex()}}=\\dfrac{${a.mul(b.conj()).latex()}}{${b.norm2().latex()}}=${r.latex()}` });
  return r;
}
import * as calcAngle from './calcul.js';
