// Lecture d'une expression tapée (ou lue sur une photo) -> arbre de calcul.
// Accepte : j (ou i), π / pi, √ / sqrt, e^(...), ^, ², fractions a/b, \frac{a}{b},
// multiplication implicite (2j, 2√3j, je^{...}), virgule décimale (2,5).

import { Q } from '../core/rational.js';

const FUNCS = ['arctan', 'atan', 'sqrt', 'cos', 'sin', 'tan', 'exp', 'conj', 'Re', 'Im', 'arg', 'abs'];
const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };

// Nettoyage : LaTeX simple et symboles unicode -> syntaxe interne
export function normalize(s) {
  s = String(s);
  // \frac{a}{b} -> ((a)/(b))  (répété pour les fractions imbriquées)
  for (let k = 0; k < 6; k++) {
    const r = s.replace(/\\[dt]?frac\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, '(($1)/($2))');
    if (r === s) break;
    s = r;
  }
  s = s
    .replace(/\\left|\\right|\\!|\\,|\\;|\\quad|\\displaystyle/g, '')
    .replace(/\\mathrm\{([^}]*)\}|\\text\{([^}]*)\}|\\operatorname\{([^}]*)\}/g, '$1$2$3')
    .replace(/\\sqrt/g, 'sqrt').replace(/\\pi/g, 'π').replace(/\\cdot|\\times/g, '*')
    .replace(/\\arctan/g, 'arctan').replace(/\\cos/g, 'cos').replace(/\\sin/g, 'sin')
    .replace(/\\overline/g, 'conj').replace(/\\bar/g, 'conj').replace(/\\exp/g, 'exp')
    .replace(/[−–—]/g, '-').replace(/[×·∙⋅]/g, '*').replace(/÷/g, '/').replace(/[\[{]/g, '(').replace(/[\]}]/g, ')')
    .replace(/√/g, 'sqrt').replace(/\bpi\b/gi, 'π').replace(/ⅈ|𝑖|𝑗/g, 'j')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => '^(' + [...m].map((c) => SUP[c]).join('') + ')')
    .replace(/[₀₁₂₃₄₅₆₇₈₉]+/g, (m) => [...m].map((c) => SUB[c]).join(''))
    .replace(/_\(?(\d+)\)?/g, '$1')
    .replace(/\\/g, '');
  return s.trim();
}

function tokenize(src) {
  const s = normalize(src);
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || ''))) {
      let j = i;
      while (j < s.length && /[0-9]/.test(s[j])) j++;
      if ((s[j] === '.' || s[j] === ',') && /[0-9]/.test(s[j + 1] || '')) {
        j++;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
      }
      out.push({ t: 'num', v: s.slice(i, j) });
      i = j; continue;
    }
    if (c === 'π') { out.push({ t: 'pi' }); i++; continue; }
    if (/[A-Za-zΩω]/.test(c)) {
      const rest = s.slice(i);
      const f = FUNCS.find((n) => rest.startsWith(n) && !/[a-z]/.test(rest[n.length] || ''))
        || FUNCS.find((n) => rest.startsWith(n) && n.length > 3);
      if (f) { out.push({ t: 'fn', v: f === 'atan' ? 'arctan' : f }); i += f.length; continue; }
      if (c === 'j' || c === 'i') { out.push({ t: 'j' }); i++; continue; }
      if (c === 'e' && !/[0-9]/.test(s[i + 1] || '')) { out.push({ t: 'e' }); i++; continue; }
      // variable : une lettre + chiffres éventuels (z1, z_2, A, B…)
      let j = i + 1;
      while (j < s.length && /[0-9]/.test(s[j])) j++;
      out.push({ t: 'var', v: s.slice(i, j) });
      i = j; continue;
    }
    if ('+-*/^()='.includes(c)) { out.push({ t: c }); i++; continue; }
    if (c === '|') { out.push({ t: '|' }); i++; continue; }
    throw new SyntaxError(`Caractère non compris : « ${c} »`);
  }
  return out;
}

const startsAtom = (tk) => tk && ['num', 'pi', 'j', 'e', 'var', 'fn', '('].includes(tk.t);

export function parse(src) {
  const tk = tokenize(src);
  let p = 0;
  const peek = () => tk[p], next = () => tk[p++];
  const expect = (t) => {
    if (!tk[p] || tk[p].t !== t) throw new SyntaxError(t === ')' ? 'Il manque une parenthèse fermante' : `« ${t} » attendu`);
    p++;
  };
  function expr() {
    let a = term();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = next().t;
      const b = term();
      a = { t: op === '+' ? 'add' : 'sub', a, b };
    }
    return a;
  }
  function term() {
    let a = unary();
    for (;;) {
      const k = peek();
      if (k && (k.t === '*' || k.t === '/')) { next(); const b = unary(); a = { t: k.t === '*' ? 'mul' : 'div', a, b }; }
      else if (startsAtom(k)) { const b = power(); a = { t: 'mul', a, b, implicit: true }; }
      else break;
    }
    return a;
  }
  function unary() {
    const k = peek();
    // le moins devant porte sur tout le produit : -2e^{jπ/6} = -(2e^{jπ/6})
    if (k && k.t === '-') { next(); return { t: 'neg', a: term() }; }
    if (k && k.t === '+') { next(); return term(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek() && peek().t === '^') {
      next();
      let ex;
      if (base.t === 'e' && peek() && peek().t !== '(') ex = eExponent();
      else ex = unaryPow();
      return { t: 'pow', a: base, b: ex };
    }
    return base;
  }
  // exposant sans parenthèses : un nombre, -2…
  function unaryPow() {
    const k = peek();
    if (k && k.t === '-') { next(); return { t: 'neg', a: unaryPow() }; }
    return atom();
  }
  // e^jπ/6 : l'exposant va jusqu'au prochain + / - de niveau zéro
  function eExponent() {
    let neg = false;
    if (peek() && peek().t === '-') { next(); neg = true; }
    let a = atom();
    for (;;) {
      const k = peek();
      if (k && (k.t === '*' || k.t === '/')) { next(); const b = atom(); a = { t: k.t === '*' ? 'mul' : 'div', a, b }; }
      else if (k && ['num', 'pi', 'j'].includes(k.t)) { a = { t: 'mul', a, b: atom(), implicit: true }; }
      else break;
    }
    return neg ? { t: 'neg', a } : a;
  }
  function atom() {
    const k = next();
    if (!k) throw new SyntaxError('Expression incomplète');
    switch (k.t) {
      case 'num': return { t: 'num', q: Q.parse(k.v) };
      case 'pi': return { t: 'pi' };
      case 'j': return { t: 'j' };
      case 'e': return { t: 'e' };
      case 'var': return { t: 'var', name: k.v };
      case '(': { const a = expr(); expect(')'); return { t: 'paren', a }; }
      case '|': { const a = expr(); expect('|'); return { t: 'fn', name: 'abs', a }; }
      case 'fn': {
        // sqrt3 : la racine ne prend que le nombre qui suit (√3j = √3 · j)
        if (k.v === 'sqrt' && peek() && peek().t !== '(') return { t: 'fn', name: 'sqrt', a: atom() };
        expect('(');
        const a = expr();
        expect(')');
        return { t: 'fn', name: k.v, a };
      }
      default: throw new SyntaxError(`« ${k.t} » mal placé`);
    }
  }
  const tree = expr();
  if (p < tk.length) throw new SyntaxError(`Je ne comprends pas la fin : « ${tk.slice(p).map((x) => x.v || x.t).join('')} »`);
  return strip(tree);
}

// on enlève les nœuds « parenthèse » (inutiles une fois l'arbre construit)
function strip(n) {
  if (!n || typeof n !== 'object') return n;
  if (n.t === 'paren') return strip(n.a);
  const o = { ...n };
  if (o.a) o.a = strip(o.a);
  if (o.b) o.b = strip(o.b);
  return o;
}

// ---------------- Affichage LaTeX de l'arbre ----------------
let expHook = null;
// permet d'afficher e^{jrac{\pi}{6}} au lieu de e^{rac{j\pi}{6}}
export function setExpRenderer(f) { expHook = f; }
const PREC = { add: 1, sub: 1, neg: 2, mul: 3, div: 4, pow: 5 };
export function toLatex(n, parent = 0) {
  const wrap = (s, p) => (p < parent ? `\\left(${s}\\right)` : s);
  switch (n.t) {
    case 'num': return n.q.isInt() ? `${n.q.n}` : String(n.q.toNumber()).replace('.', '{,}');
    case 'pi': return '\\pi';
    case 'j': return 'j';
    case 'e': return 'e';
    case 'var': return n.name.replace(/^([A-Za-z])(\d+)$/, '$1_{$2}');
    case 'add': return wrap(`${toLatex(n.a, 1)}+${toLatex(n.b, 1)}`, 1);
    case 'sub': return wrap(`${toLatex(n.a, 1)}-${toLatex(n.b, 2)}`, 1);
    case 'neg':
      if (n.a.t === 'div') return wrap(`\\dfrac{-${toLatex(n.a.a, 2)}}{${toLatex(n.a.b)}}`, 4);
      return wrap(`-${toLatex(n.a, 3)}`, 2);
    case 'mul': {
      const L = toLatex(n.a, 3), Rr = toLatex(n.b, 3);
      const needTimes = /[0-9}]$/.test(L) && /^[0-9\-]/.test(Rr);
      return wrap(L + (needTimes ? '\\times ' : '') + Rr, 3);
    }
    case 'div': return wrap(`\\dfrac{${toLatex(n.a)}}{${toLatex(n.b)}}`, 4);
    case 'pow': {
      const ex = toLatex(n.b);
      if (n.a.t === 'e') return `e^{${expHook ? expHook(n.b) || ex : ex}}`;
      return `${toLatex(n.a, 6)}^{${ex}}`;
    }
    case 'fn': {
      if (n.name === 'sqrt') return `\\sqrt{${toLatex(n.a)}}`;
      if (n.name === 'conj') return `\\overline{${toLatex(n.a)}}`;
      if (n.name === 'abs') return `\\left|${toLatex(n.a)}\\right|`;
      const nm = { arctan: '\\arctan', cos: '\\cos', sin: '\\sin', tan: '\\tan', exp: '\\exp', Re: '\\mathrm{Re}', Im: '\\mathrm{Im}', arg: '\\arg' }[n.name];
      return `${nm}\\left(${toLatex(n.a)}\\right)`;
    }
  }
  return '?';
}

// Remplace les variables (z1, z2…) par leurs arbres
export function substitute(n, env) {
  if (!n || typeof n !== 'object') return n;
  if (n.t === 'var' && env[n.name]) return env[n.name];
  const o = { ...n };
  if (o.a) o.a = substitute(o.a, env);
  if (o.b) o.b = substitute(o.b, env);
  return o;
}

export function contains(n, pred) {
  if (!n || typeof n !== 'object') return false;
  if (pred(n)) return true;
  return contains(n.a, pred) || contains(n.b, pred);
}
export const hasExp = (n) => contains(n, (x) => (x.t === 'pow' && x.a.t === 'e') || (x.t === 'fn' && x.name === 'exp'));
export const freeVars = (n, acc = new Set()) => {
  if (!n || typeof n !== 'object') return acc;
  if (n.t === 'var') acc.add(n.name);
  freeVars(n.a, acc); freeVars(n.b, acc);
  return acc;
};
