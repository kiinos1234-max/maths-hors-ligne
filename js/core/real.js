// Réels exacts : sommes de termes  q·√m  (q fraction, m entier sans facteur carré).
// Exemples : 3, 1/2, 2√3, (√6+√2)/4.
// Si un calcul sort de ce cadre (cos 1 rad…), on bascule en « valeur approchée »
// (approx = nombre décimal) et l'appli le signale.

import { Q, ZERO, ONE, splitSquare, isqrt, gcd } from './rational.js';

function smallestPrime(n) {
  for (let p = 2n; p * p <= n; p++) if (n % p === 0n) return p;
  return n;
}

export class R {
  // terms : Map<string(m), Q>
  constructor(terms, approx = null) {
    this.approx = approx;
    this.terms = new Map();
    if (approx === null) for (const [m, q] of terms) if (!q.isZero()) this.terms.set(m, q);
  }
  static rat(x) { return new R([['1', Q.of(x)]]); }
  static int(n) { return R.rat(BigInt(n)); }
  static approxOf(x) { return new R([], x); }
  // √q exact pour q rationnel ≥ 0
  static sqrtQ(q) {
    q = Q.of(q);
    if (q.sign() < 0) throw new Error('Racine carrée d\'un nombre négatif');
    // √(n/d) = √(n·d)/d
    const [k, m] = splitSquare(q.n * q.d);
    return new R([[String(m), new Q(k, q.d)]]);
  }
  get isApprox() { return this.approx !== null; }
  static zero() { return R.int(0); }
  static one() { return R.int(1); }

  add(o) {
    if (this.isApprox || o.isApprox) return R.approxOf(this.toNumber() + o.toNumber());
    const t = new Map(this.terms);
    for (const [m, q] of o.terms) t.set(m, (t.get(m) || ZERO).add(q));
    return new R(t);
  }
  neg() {
    if (this.isApprox) return R.approxOf(-this.approx);
    return new R([...this.terms].map(([m, q]) => [m, q.neg()]));
  }
  sub(o) { return this.add(o.neg()); }
  mul(o) {
    if (this.isApprox || o.isApprox) return R.approxOf(this.toNumber() * o.toNumber());
    let t = new Map();
    for (const [m1, q1] of this.terms) for (const [m2, q2] of o.terms) {
      const a = BigInt(m1), b = BigInt(m2), g = gcd(a, b);
      // √a·√b = g·√(a/g · b/g)
      const m = (a / g) * (b / g);
      const key = String(m);
      t.set(key, (t.get(key) || ZERO).add(q1.mul(q2).mul(g)));
    }
    return new R(t);
  }
  scale(q) { return this.mul(R.rat(q)); }
  pow(n) {
    let r = R.one();
    const k = Math.abs(n);
    for (let i = 0; i < k; i++) r = r.mul(this);
    return n < 0 ? r.inv() : r;
  }
  inv() {
    if (this.isApprox) return R.approxOf(1 / this.approx);
    if (this.isZero()) throw new Error('Division par zéro');
    const ms = [...this.terms.keys()].map(BigInt).filter((m) => m > 1n);
    if (ms.length === 0) return R.rat(this.terms.get('1').inv());
    if (this.terms.size === 1) {
      const [m, q] = [...this.terms][0];
      // 1/(q√m) = √m/(q·m)
      return new R([[m, q.mul(BigInt(m)).inv()]]);
    }
    const p = smallestPrime(ms[0]);
    let A = new Map(), B = new Map();
    for (const [m, q] of this.terms) {
      const mb = BigInt(m);
      if (mb % p === 0n) B.set(String(mb / p), q); else A.set(m, q);
    }
    const a = new R(A), b = new R(B), sp = new R([[String(p), ONE]]);
    const num = a.sub(b.mul(sp));
    const den = a.mul(a).sub(b.mul(b).scale(p));
    return num.mul(den.inv());
  }
  div(o) { return this.mul(o.inv()); }
  isZero() { return this.isApprox ? Math.abs(this.approx) < 1e-12 : this.terms.size === 0; }
  isRational() { return !this.isApprox && [...this.terms.keys()].every((m) => m === '1'); }
  asQ() { return this.isRational() ? (this.terms.get('1') || ZERO) : null; }
  isInt() { const q = this.asQ(); return q !== null && q.isInt(); }
  toNumber() {
    if (this.isApprox) return this.approx;
    let s = 0;
    for (const [m, q] of this.terms) s += q.toNumber() * Math.sqrt(Number(m));
    return s;
  }
  sign() {
    if (this.isZero()) return 0;
    return this.toNumber() > 0 ? 1 : -1;
  }
  eq(o) { return this.sub(o).isZero(); }
  abs() { return this.sign() < 0 ? this.neg() : this; }
  // Racine carrée exacte si possible (rationnel, ou dénichage √(A+B√c) = √x+√y)
  sqrt() {
    if (this.isApprox) return R.approxOf(Math.sqrt(this.approx));
    if (this.sign() < 0) return null;
    if (this.isRational()) return R.sqrtQ(this.asQ());
    if (this.terms.size === 2 && this.terms.has('1')) {
      const A = this.terms.get('1');
      const [cm, Bq] = [...this.terms].find(([m]) => m !== '1');
      // A + B√c : on cherche x+y = A, 2√(xy) = B√c  ->  x,y = (A ± √(A² − B²c))/2
      const disc = A.mul(A).sub(Bq.mul(Bq).mul(BigInt(cm)));
      if (disc.sign() >= 0) {
        const dn = isqrt(disc.n * disc.d);
        if (dn !== null) {
          const s = new Q(dn, disc.d);
          const x = A.add(s).div(2), y = A.sub(s).div(2);
          if (y.sign() >= 0) {
            const r = R.sqrtQ(x).add(Bq.sign() > 0 ? R.sqrtQ(y) : R.sqrtQ(y).neg());
            if (Math.abs(r.toNumber() ** 2 - this.toNumber()) < 1e-9) return r;
          }
        }
      }
    }
    return null; // pas de forme simple
  }
  // ---------- affichage ----------
  latex() {
    if (this.isApprox) return fmtDec(this.approx, 4);
    if (this.isZero()) return '0';
    const entries = [...this.terms].sort((x, y) => (x[0] === '1' ? -1 : y[0] === '1' ? 1 : Number(BigInt(x[0]) - BigInt(y[0]))));
    // dénominateur commun
    let L = 1n;
    for (const [, q] of entries) L = (L * q.d) / gcd(L, q.d);
    // si un seul terme : on écrit (a√m)/d
    const parts = entries.map(([m, q]) => {
      const c = q.mul(L).n; // entier
      return { m, c };
    });
    let num = '';
    parts.forEach(({ m, c }, i) => {
      const neg = c < 0n, ac = neg ? -c : c;
      let body;
      if (m === '1') body = `${ac}`;
      else body = (ac === 1n ? '' : `${ac}`) + `\\sqrt{${m}}`;
      num += (i === 0 ? (neg ? '-' : '') : (neg ? '-' : '+')) + body;
    });
    if (L === 1n) return num;
    if (parts.length === 1) {
      const neg = num.startsWith('-');
      return (neg ? '-' : '') + `\\frac{${neg ? num.slice(1) : num}}{${L}}`;
    }
    return `\\frac{${num}}{${L}}`;
  }
  // Vrai si l'écriture LaTeX est une somme (besoin de parenthèses devant j ou dans un produit)
  isSum() { return !this.isApprox && this.terms.size > 1 && !this.latex().startsWith('\\frac'); }
  approxStr(dec = 2) { return fmtDec(this.toNumber(), dec); }
  toString() { return this.latex(); }
}

// Nombre décimal à la française : 2,21 ; −0,33
export function fmtDec(x, dec = 2) {
  if (Math.abs(x) < 0.5 * 10 ** -dec) x = 0;
  let s = x.toFixed(dec);
  if (s === '-0.' + '0'.repeat(dec)) s = s.slice(1);
  s = s.replace('.', '{,}');
  return s.replace('-', '-');
}
