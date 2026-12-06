// Calculs pas à pas sur les complexes (méthodes du cours BUT GEII, on écrit j).
// Chaque fonction ajoute ses étapes dans le tableau S : { texte, math }.

import { Q } from '../../core/rational.js';
import { R } from '../../core/real.js';
import { C, jCoef } from '../../core/complex.js';
import { Angle, cosSin, angleFromCosSin, piLatex } from '../../core/angle.js';
import { toLatex, setExpRenderer } from '../../parse/parser.js';

// affichage des énoncés : e^{j\frac{\pi}{6}} plutôt que e^{\frac{j\pi}{6}}
setExpRenderer((x) => { try { const t = jAngle(x); return t.isApprox ? null : jTheta(t); } catch { return null; } });

// ---------- petits outils d'affichage ----------
export const L = (x) => (typeof x === 'string' ? x : x.latex());
const par = (s) => `\\left(${s}\\right)`;
// parenthèses autour d'un nombre si c'est une somme ou s'il est négatif
const P = (z) => {
  const s = z.latex();
  if (z instanceof C) return (z.re.isZero() || z.im.isZero()) && !s.startsWith('-') ? s : par(s);
  return z.isSum() || s.startsWith('-') ? par(s) : s;
};
// devant un ² : tout ce qui n'est pas un entier positif va entre parenthèses
const PS = (x) => (/^\d+$/.test(x.latex()) ? x.latex() : par(x.latex()));
// somme de termes [coef R, suffixe] -> "a+bj-cj^2"
export function sumL(terms) {
  let out = '';
  for (const [c, suf] of terms) {
    if (c.isZero()) continue;
    let s;
    if (!suf) s = c.latex();
    else s = jCoef(c) + suf;
    if (out && !s.startsWith('-')) out += '+';
    out += s;
  }
  return out || '0';
}
export function expLatex(r, th) {
  const rs = r.latex ? (r.latex() === '1' ? '' : P(r)) : r;
  if (th.isZero()) return r.latex ? r.latex() : r;
  return `${rs}e^{${jTheta(th)}}`;
}
export function jTheta(th) {
  if (th.isPiMultiple) {
    const s = piLatex(th.pi);
    return s.startsWith('-') ? `-j${s.slice(1)}` : `j${s}`;
  }
  return `j${par(th.latex())}`;
}
export const approx = (x, d = 2) => (typeof x === 'number' ? fmt(x, d) : x.approxStr(d));
function fmt(x, d) { return (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d).replace('.', '{,}').replace(/^-0\{,\}0+$/, '0{,}' + '0'.repeat(d)); }

// ---------- reconnaissance des nombres « déjà écrits » a + bj ----------
// monôme : produit de réels et d'au plus un j (2√3j, -7j, j/2…)
function isRealLit(n) {
  switch (n.t) {
    case 'num': return true;
    case 'neg': return isRealLit(n.a);
    case 'fn': return n.name === 'sqrt' && isRealLit(n.a);
    case 'mul': return isRealLit(n.a) && isRealLit(n.b);
    case 'div': return isRealLit(n.a) && isRealLit(n.b);
    default: return false;
  }
}
function isMono(n) {
  if (isRealLit(n) || n.t === 'j') return true;
  if (n.t === 'neg') return isMono(n.a);
  if (n.t === 'mul') return (isRealLit(n.a) && isMono(n.b)) || (isMono(n.a) && isRealLit(n.b));
  if (n.t === 'div') return isMono(n.a) && isRealLit(n.b);
  return false;
}
export function isLiteral(n) {
  if (isMono(n)) return true;
  if (n.t === 'add' || n.t === 'sub') return isLiteral(n.a) && isMono(n.b);
  if (n.t === 'neg') return isLiteral(n.a) && n.a.t !== 'add' && n.a.t !== 'sub';
  return false;
}
export const isExpNode = (n) => n.t === 'pow' && n.a.t === 'e';

// ---------- valeur réelle exacte d'un nœud sans j ----------
export function realValue(n) {
  switch (n.t) {
    case 'num': return R.rat(n.q);
    case 'neg': return realValue(n.a).neg();
    case 'add': return realValue(n.a).add(realValue(n.b));
    case 'sub': return realValue(n.a).sub(realValue(n.b));
    case 'mul': return realValue(n.a).mul(realValue(n.b));
    case 'div': return realValue(n.a).div(realValue(n.b));
    case 'pi': return R.approxOf(Math.PI);
    case 'pow': {
      const e = realValue(n.b);
      if (e.isInt()) return realValue(n.a).pow(Number(e.asQ().n));
      return R.approxOf(Math.pow(realValue(n.a).toNumber(), e.toNumber()));
    }
    case 'fn': {
      const a = realValue(n.a);
      if (n.name === 'sqrt') return a.sqrt() || R.approxOf(Math.sqrt(a.toNumber()));
      const f = { arctan: Math.atan, cos: Math.cos, sin: Math.sin, tan: Math.tan, exp: Math.exp, abs: Math.abs }[n.name];
      if (f) return R.approxOf(f(a.toNumber()));
    }
  }
  throw new Error('NOT_REAL');
}
export function isRealNode(n) {
  try { realValue(n); return true; } catch { return false; }
}

// ---------- angles écrits dans les exposants (jπ/6, -j5π/6, j(π/2 - π/4)) ----------
export function angleValue(n) {
  switch (n.t) {
    case 'pi': return Angle.pi(1);
    case 'num': return n.q.isZero() ? Angle.pi(0) : Angle.approxOf(n.q.toNumber());
    case 'neg': return angleValue(n.a).neg();
    case 'add': return angleValue(n.a).add(angleValue(n.b));
    case 'sub': return angleValue(n.a).sub(angleValue(n.b));
    case 'fn':
      if (n.name === 'arctan') return Angle.atan(realValue(n.a));
      return Angle.approxOf(realValue(n).toNumber());
    case 'mul': case 'div': {
      // coefficient rationnel × (π ou arctan)
      const fac = [];
      const walk = (x, inv) => {
        if (x.t === 'mul') { walk(x.a, inv); walk(x.b, inv); }
        else if (x.t === 'div') { walk(x.a, inv); walk(x.b, !inv); }
        else fac.push({ x, inv });
      };
      walk(n, false);
      let q = new Q(1n), base = null;
      for (const { x, inv } of fac) {
        if (isRealLit(x) && realValue(x).isRational()) {
          const v = realValue(x).asQ();
          q = inv ? q.div(v) : q.mul(v);
        } else if (!inv && !base) base = angleValue(x);
        else return Angle.approxOf(realValue(n).toNumber());
      }
      if (!base) return Angle.approxOf(q.toNumber());
      if (base.isApprox) return Angle.approxOf(base.value() * q.toNumber());
      if (q.isInt()) return base.times(Number(q.n));
      if (base.isPiMultiple) return Angle.pi(base.pi.mul(q));
      return Angle.approxOf(base.value() * q.toNumber());
    }
  }
  return Angle.approxOf(realValue(n).toNumber());
}
// exposant X = j·θ  ->  θ
export function jAngle(n) {
  switch (n.t) {
    case 'j': return Angle.approxOf(1);
    case 'neg': return jAngle(n.a).neg();
    case 'add': return jAngle(n.a).add(jAngle(n.b));
    case 'sub': return jAngle(n.a).sub(jAngle(n.b));
    case 'mul': case 'div': {
      // on retire le j du produit
      const strip = (x) => {
        if (x.t === 'j') return { t: 'num', q: new Q(1n) };
        if (x.t === 'mul') {
          if (hasJ(x.a)) return { ...x, a: strip(x.a) };
          return { ...x, b: strip(x.b) };
        }
        if (x.t === 'div') return { ...x, a: strip(x.a) };
        if (x.t === 'neg') return { t: 'neg', a: strip(x.a) };
        throw new Error('EXPOSANT');
      };
      return angleValue(strip(n));
    }
  }
  throw new Error('EXPOSANT');
}
const hasJ = (n) => n && (n.t === 'j' || hasJ(n.a) || hasJ(n.b));

// ================= MODE ALGÉBRIQUE =================
// renvoie un C exact ; écrit les étapes non évidentes
export function evalAlg(n, S) {
  if (isLiteral(n)) return litValue(n);
  switch (n.t) {
    case 'neg': return evalAlg(n.a, S).neg();
    case 'add': case 'sub': {
      const a = evalAlg(n.a, S), b = evalAlg(n.b, S);
      const r = n.t === 'add' ? a.add(b) : a.sub(b);
      S.push({ texte: 'On regroupe les parties réelles et les parties imaginaires :', math: `${P(a)}${n.t === 'add' ? '+' : '-'}${P(b)}=${r.latex()}` });
      return r;
    }
    case 'mul': {
      if (isExpNode(n.b) && isRealNode(n.a)) return expToAlg(realValue(n.a), jAngle(n.b.b), S, toLatex(n));
      if (isExpNode(n.a) && isRealNode(n.b)) return expToAlg(realValue(n.b), jAngle(n.a.b), S, toLatex(n));
      const a = evalAlg(n.a, S), b = evalAlg(n.b, S);
      return product(a, b, S);
    }
    case 'div': {
      const a = evalAlg(n.a, S), b = evalAlg(n.b, S);
      return quotient(a, b, S);
    }
    case 'pow': {
      if (n.a.t === 'e') return expToAlg(R.one(), jAngle(n.b), S, toLatex(n));
      const k = realValue(n.b);
      if (!k.isInt()) throw new Error('Je ne sais calculer que des puissances entières.');
      const z = evalAlg(n.a, S);
      return power(z, Number(k.asQ().n), S);
    }
    case 'fn': {
      if (n.name === 'conj') {
        const z = evalAlg(n.a, S);
        const r = z.conj();
        S.push({ texte: 'Le conjugué : on change le signe de la partie imaginaire.', math: `\\overline{${z.latex()}}=${r.latex()}` });
        return r;
      }
      if (n.name === 'exp') return expToAlg(R.one(), jAngle(n.a), S, toLatex(n));
      if (n.name === 'sqrt' || isRealNode(n)) return new C(realValue(n), R.zero());
      throw new Error(`La fonction ${n.name} n'est pas prise en charge ici.`);
    }
    case 'j': return C.J();
    case 'var': throw new Error(`Je ne connais pas la valeur de ${n.name}.`);
  }
  if (isRealNode(n)) return new C(realValue(n), R.zero());
  throw new Error('Expression non reconnue.');
}

function litValue(n) {
  switch (n.t) {
    case 'j': return C.J();
    case 'neg': return litValue(n.a).neg();
    case 'add': return litValue(n.a).add(litValue(n.b));
    case 'sub': return litValue(n.a).sub(litValue(n.b));
    case 'mul': return litValue(n.a).mul(litValue(n.b));
    case 'div': return litValue(n.a).div(litValue(n.b));
    default: return new C(realValue(n), R.zero());
  }
}

// r·e^{jθ} -> forme algébrique
export function expToAlg(r, th, S, shown) {
  const cs = cosSin(th);
  const z = new C(r.mul(cs.cos), r.mul(cs.sin));
  const rr = r.latex() === '1' ? '' : P(r);
  const thL = th.isPiMultiple ? piLatex(th.pi) : th.latex();
  const tp = /^[\\a-z0-9{}]+$/i.test(thL) && !thL.startsWith('-') ? thL : par(thL);
  const lines = [`${shown || expLatex(r, th)}=${rr}\\left(\\cos ${tp}+j\\sin ${tp}\\right)`];
  lines.push(`=${rr}\\left(${sumL([[cs.cos, ''], [cs.sin, 'j']])}\\right)`);
  if (rr) lines.push(`=${z.latex()}`);
  S.push({
    texte: cs.exact
      ? `Exponentielle → algébrique : \\(re^{j\\theta}=r\\cos\\theta+jr\\sin\\theta\\), avec les valeurs exactes de cos et sin.`
      : `Exponentielle → algébrique : l'angle n'est pas un angle remarquable, on utilise des valeurs approchées.`,
    math: lines.join('\\\\'),
  });
  return z;
}

export function product(a, b, S) {
  const r = a.mul(b);
  if (a.isReal() || b.isReal()) {
    const [k, z] = a.isReal() ? [a.re, b] : [b.re, a];
    if (!z.isReal() && !k.eq(R.one()) && !k.eq(R.one().neg()))
      S.push({ texte: 'On distribue :', math: `${P(a)}\\times ${P(b)}=${r.latex()}` });
    return r;
  }
  const [x, y, u, v] = [a.re, a.im, b.re, b.im];
  const dev = sumL([[x.mul(u), ''], [x.mul(v), 'j'], [y.mul(u), 'j'], [y.mul(v), 'j^2']]);
  const repl = sumL([[x.mul(u), ''], [y.mul(v).neg(), ''], [x.mul(v), 'j'], [y.mul(u), 'j']]);
  S.push({
    texte: 'On développe, puis on remplace \\(j^2\\) par \\(-1\\) :',
    math: [`${P(a)}${P(b)}`, dev, repl, r.latex()].filter((x, i, t) => i === 0 || x !== t[i - 1]).join('='),
  });
  return r;
}

export function power(z, k, S) {
  if (k === 0) return C.of(1);
  if (k < 0) {
    const p = power(z, -k, S);
    return quotient(C.of(1), p, S);
  }
  if (z.isReal() || z.isImag() || k === 1) {
    const r = z.pow(k);
    if (k > 1) S.push({ texte: z.isImag() ? 'On utilise \\(j^2=-1\\) :' : 'Puissance d\'un réel :', math: `${P(z)}^{${k}}=${r.latex()}` });
    return r;
  }
  if (k === 2) {
    const [a, b] = [z.re, z.im];
    const r = z.mul(z);
    S.push({
      texte: 'Identité remarquable \\((a+b)^2=a^2+2ab+b^2\\), puis \\(j^2=-1\\) :',
      math: `${par(z.latex())}^2=${sumL([[a.mul(a), ''], [a.mul(b).scale(2), 'j'], [b.mul(b), 'j^2']])}=${r.latex()}`,
    });
    return r;
  }
  let r = z;
  for (let i = 2; i <= k; i++) {
    const before = r;
    r = r.mul(z);
    const x = before, y = z;
    S.push({
      texte: `\\(z^{${i}}=z^{${i - 1}}\\times z\\) : on développe.`,
      math: `${par(x.latex())}${par(y.latex())}=${r.latex()}`,
    });
  }
  return r;
}

export function quotient(a, b, S) {
  if (b.isZero()) throw new Error('Division par zéro : le dénominateur vaut 0.');
  const r = a.div(b);
  if (b.isReal()) {
    if (!b.re.eq(R.one())) S.push({ texte: 'On divise la partie réelle et la partie imaginaire par le même réel :', math: `\\dfrac{${a.latex()}}{${b.latex()}}=${r.latex()}` });
    return r;
  }
  const bc = b.conj();
  const num = a.mul(bc), den = b.norm2();
  const [x, y, u, v] = [a.re, a.im, bc.re, bc.im];
  const dev = sumL([[x.mul(u), ''], [x.mul(v), 'j'], [y.mul(u), 'j'], [y.mul(v), 'j^2']]);
  const denL = `${PS(b.re)}^2+${PS(b.im)}^2`;
  const lines = [
    `\\dfrac{${a.latex()}}{${b.latex()}}=\\dfrac{${par(a.latex())}${par(bc.latex())}}{${par(b.latex())}${par(bc.latex())}}=\\dfrac{${par(a.latex())}${par(bc.latex())}}{${denL}}`,
    `=\\dfrac{${dev}}{${den.latex()}}=\\dfrac{${num.latex()}}{${den.latex()}}`,
    `=${splitFrac(r)}`,
  ];
  S.push({ texte: 'Quotient : on multiplie en haut et en bas par le conjugué du dénominateur, \\(\\overline{' + b.latex() + '}=' + bc.latex() + '\\). En bas : \\((a+bj)(a-bj)=a^2+b^2\\).', math: lines.join('\\\\') });
  return r;
}
const splitFrac = (z) => z.latex();

// ================= MODULE ET ARGUMENT d'un a + bj =================
export function moduleOf(z, S, name = 'z') {
  name = name.replace(/^\\left\((.*)\\right\)$/, '$1');
  const [a, b] = [z.re, z.im];
  const s2 = z.norm2();
  const r = s2.sqrt();
  let math = `|${name}|=\\sqrt{${PS(a)}^2+${PS(b)}^2}=\\sqrt{${sumL([[a.mul(a), '']])}+${sumL([[b.mul(b), '']])}}=\\sqrt{${s2.latex()}}`;
  if (r && r.latex() !== `\\sqrt{${s2.latex()}}`) math += `=${r.latex()}`;
  if (r && !r.isRational()) math += `\\approx ${approx(r)}`;
  if (z.isReal() || z.isImag()) {
    const v = z.isReal() ? a.abs() : b.abs();
    S.push({ texte: z.isReal() ? 'C\'est un réel : son module est sa valeur absolue.' : 'C\'est un imaginaire pur : son module est la valeur absolue du coefficient de \\(j\\).', math: `|${name}|=${v.latex()}` });
    return v;
  }
  S.push({ texte: 'Module : \\(|a+bj|=\\sqrt{a^2+b^2}\\).', math });
  return r || R.approxOf(Math.sqrt(s2.toNumber()));
}

// a/r = valeur (sans répéter si c'est la même écriture)
function fr(a, r, v) {
  if (r.latex() === '1') return v.latex();
  const f = `\\dfrac{${a.latex()}}{${r.latex()}}`;
  return f.replace('\\dfrac', '\\frac') === v.latex() ? f : `${f}=${v.latex()}`;
}
export function argumentOf(z, S, name = 'z', r = null) {
  const [a, b] = [z.re, z.im];
  if (z.isZero()) throw new Error('0 n\'a pas d\'argument.');
  if (b.isZero()) {
    const th = a.sign() > 0 ? Angle.pi(0) : Angle.pi(1);
    S.push({ texte: a.sign() > 0 ? 'Réel positif : il est sur l\'axe des réels, à droite. Argument 0.' : 'Réel négatif : il est sur l\'axe des réels, à gauche. Argument \\(\\pi\\).', math: `\\arg ${name}=${th.latex()}` });
    return th;
  }
  if (a.isZero()) {
    const th = Angle.frac(b.sign() > 0 ? 1 : -1, 2);
    S.push({ texte: b.sign() > 0 ? 'Imaginaire pur avec un coefficient positif : il est sur l\'axe vertical, en haut. Argument \\(\\frac{\\pi}{2}\\).' : 'Imaginaire pur avec un coefficient négatif : il est sur l\'axe vertical, en bas. Argument \\(-\\frac{\\pi}{2}\\).', math: `\\arg ${name}=${th.latex()}` });
    return th;
  }
  r = r || moduleOf(z, [], name);
  // famille connue ? (π/2, π/3, π/4, π/6 et π/12)
  if (!r.isApprox) {
    const c = a.div(r), s = b.div(r);
    const th = angleFromCosSin(c, s);
    if (th) {
      S.push({
        texte: `Angle remarquable : on calcule \\(\\cos\\theta=\\frac{a}{|${name}|}\\) et \\(\\sin\\theta=\\frac{b}{|${name}|}\\), puis on lit l'angle dans le tableau des familles.`,
        math: `\\cos\\theta=${fr(a, r, c)}\\quad\\text{et}\\quad\\sin\\theta=${fr(b, r, s)}\\\\\\text{donc }\\arg ${name}=${th.latex()}\\approx ${approx(th)}`,
      });
      return th;
    }
  }
  const t = b.div(a);
  const at = Angle.atan(t);
  if (a.sign() > 0) {
    S.push({ texte: 'Partie réelle positive : \\(\\arg z=\\arctan\\left(\\frac{b}{a}\\right)\\).', math: `\\arg ${name}=\\arctan\\left(\\dfrac{${b.latex()}}{${a.latex()}}\\right)=${at.latex()}\\approx ${approx(at)}` });
    return at;
  }
  if (b.sign() > 0) {
    const th = at.addPi(1);
    S.push({ texte: 'Partie réelle négative : on ajoute \\(\\pi\\) à l\'arctan (le point est à gauche).', math: `\\arg ${name}=\\arctan\\left(\\dfrac{${b.latex()}}{${a.latex()}}\\right)+\\pi=${th.latex()}\\approx ${approx(th)}` });
    return th;
  }
  const th = at.addPi(-1);
  S.push({ texte: 'Partie réelle négative : on ajoute \\(\\pi\\) à l\'arctan, puis on enlève \\(2\\pi\\) pour rester dans \\(]-\\pi\\,;\\pi]\\) (le point est en bas à gauche).', math: `\\arg ${name}=\\arctan\\left(\\dfrac{${b.latex()}}{${a.latex()}}\\right)+\\pi-2\\pi=${th.latex()}\\approx ${approx(th)}` });
  return th;
}

// ================= MODE EXPONENTIEL =================
// renvoie { r: R, th: Angle } ; θ non ramené dans ]-π;π] (on le fait à la fin)
export function evalExp(n, S) {
  if (isExpNode(n)) return { r: R.one(), th: jAngle(n.b) };
  // -(a/b) : on met le moins en haut, comme dans le cours
  if (n.t === 'neg' && n.a.t === 'div') return evalExp({ t: 'div', a: { t: 'neg', a: n.a.a }, b: n.a.b }, S);
  if (isLiteral(n) && !isRealNode(n)) {
    const z = litValue(n);
    if (z.isImag()) {
      const th = Angle.frac(z.im.sign() > 0 ? 1 : -1, 2);
      S.push({
        texte: z.im.sign() > 0 ? 'Imaginaire pur, coefficient positif : \\(j=e^{j\\frac{\\pi}{2}}\\).' : 'Imaginaire pur, coefficient négatif : \\(-j=e^{-j\\frac{\\pi}{2}}\\).',
        math: `${z.latex()}=${expLatex(z.im.abs(), th)}`,
      });
      return { r: z.im.abs(), th };
    }
  }
  if (n.t === 'fn' && n.name === 'exp') return { r: R.one(), th: jAngle(n.a) };
  if (n.t === 'j') {
    S.push({ texte: '\\(j\\) est sur l\'axe vertical en haut : \\(j=e^{j\\frac{\\pi}{2}}\\).', math: `j=e^{j\\frac{\\pi}{2}}` });
    return { r: R.one(), th: Angle.frac(1, 2) };
  }
  if (n.t === 'neg' && isRealNode(n)) return evalExp({ t: 'num-real', v: realValue(n) }, S);
  if (n.t === 'num-real') {
    const x = n.v;
    if (x.sign() >= 0) return { r: x, th: Angle.pi(0) };
    S.push({ texte: 'Réel négatif : module = sa valeur absolue, argument \\(\\pi\\).', math: `${x.latex()}=${expLatex(x.neg(), Angle.pi(1))}` });
    return { r: x.neg(), th: Angle.pi(1) };
  }
  if (n.t === 'neg') {
    const v = evalExp(n.a, S);
    const plus = v.th.add(Angle.pi(1));
    const useMinus = plus.value() > Math.PI + 1e-12;
    const th = useMinus ? v.th.sub(Angle.pi(1)) : plus;
    S.push({
      texte: `Un moins devant, c'est \\(-1=e^{\\pm j\\pi}\\) : on ${useMinus ? 'enlève' : 'ajoute'} \\(\\pi\\) à l'argument (on choisit le signe qui reste dans \\(]-\\pi\\,;\\pi]\\)).`,
      math: `-${expLatexP(v.r, v.th)}=${expLatexNum(v.r)}e^{j\\left(${v.th.latex()}${useMinus ? '-' : '+'}\\pi\\right)}=${expLatex(v.r, th)}`,
    });
    return { r: v.r, th };
  }
  if (n.t === 'mul' || n.t === 'div') {
    const A = evalExp(n.a, S), B = evalExp(n.b, S);
    const op = n.t === 'mul';
    const r = op ? A.r.mul(B.r) : A.r.div(B.r);
    const th = op ? A.th.add(B.th) : A.th.sub(B.th);
    // un réel positif en facteur : c'est juste le module, rien à expliquer
    if ((A.th.isZero() && (op || B.th.isZero())) || (op && B.th.isZero())) return { r, th };
    const Bn = B.th.latex().startsWith('-');
    const thExpr = A.th.isZero() ? (op ? B.th.latex() : `-${par(B.th.latex())}`) : B.th.isZero() ? A.th.latex()
      : `${A.th.latex()}${op !== Bn ? '+' : '-'}${Bn ? B.th.neg().latex() : B.th.latex()}`;
    const one = (x) => x.latex() === '1';
    const rExpr = op ? [A.r, B.r].filter((x) => !one(x)).map(P).join('\\times ')
      : one(B.r) ? (one(A.r) ? '' : P(A.r)) : `\\dfrac{${A.r.latex()}}{${B.r.latex()}}`;
    S.push({
      texte: op ? 'Produit : on multiplie les modules et on ajoute les arguments.' : 'Quotient : on divise les modules et on soustrait les arguments (argument du haut − argument du bas).',
      math: (op ? `${expLatex(A.r, A.th)}\\times ${expLatex(B.r, B.th)}` : `\\dfrac{${expLatex(A.r, A.th)}}{${expLatex(B.r, B.th)}}`)
        + `=${rExpr}e^{j\\left(${thExpr}\\right)}=${expLatex(r, th)}`,
    });
    return { r, th };
  }
  if (n.t === 'pow' && n.a.t !== 'e') {
    const k = realValue(n.b);
    if (!k.isInt()) throw new Error('Puissance non entière.');
    const m = Number(k.asQ().n);
    const v = evalExp(n.a, S);
    const r = v.r.pow(m), th = v.th.times(m);
    S.push({ texte: `Puissance : \\(\\left(re^{j\\theta}\\right)^{${m}}=r^{${m}}e^{j${m}\\theta}\\).`, math: `\\left(${expLatex(v.r, v.th)}\\right)^{${m}}=${P(v.r)}^{${m}}e^{j\\times ${m}\\times ${par(v.th.latex())}}=${expLatex(r, th)}` });
    return { r, th };
  }
  if (isRealNode(n)) {
    const x = realValue(n);
    if (x.sign() >= 0) return { r: x, th: Angle.pi(0) };
    S.push({ texte: 'Réel négatif : module = sa valeur absolue, argument \\(\\pi\\).', math: `${x.latex()}=${expLatex(x.neg(), Angle.pi(1))}` });
    return { r: x.neg(), th: Angle.pi(1) };
  }
  // nombre algébrique : on passe par module et argument
  const z = evalAlg(n, S);
  if (z.isImag() && n.t !== 'add' && n.t !== 'sub' && isLiteral(n)) {
    const th = Angle.frac(z.im.sign() > 0 ? 1 : -1, 2);
    S.push({ texte: 'Imaginaire pur : \\(j=e^{j\\frac{\\pi}{2}}\\) et \\(-j=e^{-j\\frac{\\pi}{2}}\\).', math: `${z.latex()}=${expLatex(z.im.abs(), th)}` });
    return { r: z.im.abs(), th };
  }
  const T = [];
  const nm = z.latex();
  const r = moduleOf(z, T, par(nm));
  const th = argumentOf(z, T, par(nm), r);
  S.push({ texte: `On met \\(${nm}\\) sous forme exponentielle (module et argument) :`, sub: T, math: `${nm}=${expLatex(r, th)}` });
  return { r, th };
}
const expLatexP = (r, th) => expLatex(r, th);
const expLatexNum = (r) => (r.latex() === '1' ? '' : P(r));

// Ramène θ dans ]-π ; π]
export function principal(th, S, name = '\\theta') {
  const k = th.turnsToPrincipal();
  if (k === 0) return th;
  const p = th.principal();
  const piS = `${Math.abs(2 * k)}\\pi`;
  S.push({
    texte: `L'argument doit être dans \\(]-\\pi\\,;\\pi]\\) : on ${k < 0 ? 'ajoute' : 'enlève'} \\(${piS}\\) (un tour complet ne change pas le point).`,
    math: `${th.latex()}${k < 0 ? '+' : '-'}${piS}=${p.latex()}`,
  });
  return p;
}
