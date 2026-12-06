// Angles exacts : k·π + Σ cᵢ·arctan(xᵢ)   (k fraction, cᵢ entiers, xᵢ réels exacts)
// et valeurs exactes de cos / sin pour les familles π/2, π/3, π/4, π/6 (et π/12).

import { Q } from './rational.js';
import { R, fmtDec } from './real.js';

export class Angle {
  constructor(pi = new Q(0n), atans = [], approx = null) {
    this.pi = Q.of(pi);
    this.atans = atans.filter((t) => t.c !== 0);
    this.approx = approx; // angle connu seulement en décimal
  }
  static pi(q) { return new Angle(Q.of(q)); }
  static frac(n, d) { return new Angle(new Q(BigInt(n), BigInt(d))); }
  static atan(x, c = 1) { return new Angle(new Q(0n), [{ c, x }]); }
  static approxOf(v) { return new Angle(new Q(0n), [], v); }
  get isApprox() { return this.approx !== null; }
  get isPiMultiple() { return !this.isApprox && this.atans.length === 0; }
  add(o) {
    if (this.isApprox || o.isApprox) return Angle.approxOf(this.value() + o.value());
    return new Angle(this.pi.add(o.pi), mergeAtans([...this.atans, ...o.atans]));
  }
  neg() {
    if (this.isApprox) return Angle.approxOf(-this.approx);
    return new Angle(this.pi.neg(), this.atans.map((t) => ({ c: -t.c, x: t.x })));
  }
  sub(o) { return this.add(o.neg()); }
  times(n) {
    if (this.isApprox) return Angle.approxOf(this.approx * n);
    return new Angle(this.pi.mul(n), this.atans.map((t) => ({ c: t.c * n, x: t.x })));
  }
  addPi(q) { return this.add(Angle.pi(q)); }
  value() {
    if (this.isApprox) return this.approx;
    return this.pi.toNumber() * Math.PI + this.atans.reduce((s, t) => s + t.c * Math.atan(t.x.toNumber()), 0);
  }
  isZero() { return Math.abs(this.value()) < 1e-12; }
  // Nombre de tours (2π) à enlever pour tomber dans ]-π ; π]
  turnsToPrincipal() {
    const v = this.value();
    // k tel que v - 2kπ ∈ ]-π, π]
    return Math.ceil((v - Math.PI - 1e-12) / (2 * Math.PI));
  }
  principal() {
    const k = this.turnsToPrincipal();
    return k === 0 ? this : this.addPi(new Q(BigInt(-2 * k)));
  }
  latex() {
    if (this.isApprox) return fmtDec(this.approx, 4);
    let s = '';
    for (const t of this.atans) {
      const a = `\\arctan\\left(${t.x.latex()}\\right)`;
      const c = Math.abs(t.c);
      const term = (c === 1 ? '' : c) + a;
      if (s === '') s = (t.c < 0 ? '-' : '') + term;
      else s += (t.c < 0 ? '-' : '+') + term;
    }
    if (!this.pi.isZero() || s === '') {
      const p = piLatex(this.pi);
      s = s === '' ? p : s + (p.startsWith('-') ? p : '+' + p);
    }
    return s;
  }
  approxStr(dec = 2) { return fmtDec(this.value(), dec); }
}

function mergeAtans(list) {
  const out = [];
  for (const t of list) {
    const f = out.find((u) => u.x.eq(t.x));
    if (f) f.c += t.c; else out.push({ c: t.c, x: t.x });
  }
  return out.filter((t) => t.c !== 0);
}

// k·π en LaTeX : π/6, -5π/6, 2π/3, π, -π, 0
export function piLatex(q) {
  q = Q.of(q);
  if (q.isZero()) return '0';
  const neg = q.sign() < 0, n = neg ? -q.n : q.n, d = q.d;
  const top = (n === 1n ? '' : `${n}`) + '\\pi';
  const body = d === 1n ? top : `\\frac{${top}}{${d}}`;
  return (neg ? '-' : '') + body;
}

// ---------- cos et sin exacts ----------
// Table pour k·π/12, k = 0..6 (premier quadrant)
const S2 = () => R.sqrtQ(2), S3 = () => R.sqrtQ(3), S6 = () => R.sqrtQ(6);
function cosFirst(k) {
  switch (k) {
    case 0: return R.one();
    case 1: return S6().add(S2()).scale(new Q(1n, 4n));
    case 2: return S3().scale(new Q(1n, 2n));
    case 3: return S2().scale(new Q(1n, 2n));
    case 4: return R.rat(new Q(1n, 2n));
    case 5: return S6().sub(S2()).scale(new Q(1n, 4n));
    case 6: return R.zero();
  }
}
// cos(k·π/12) pour tout entier k
function cos12(k) {
  k = ((k % 24) + 24) % 24;
  if (k <= 6) return cosFirst(k);
  if (k <= 12) return cosFirst(12 - k).neg();
  if (k <= 18) return cosFirst(k - 12).neg();
  return cosFirst(24 - k);
}
// Renvoie {cos, sin} exacts (R) si l'angle est un multiple de π/12, sinon valeurs approchées
export function cosSin(angle) {
  if (angle.isPiMultiple) {
    const t = angle.pi.mul(12n);
    if (t.isInt()) {
      const k = Number(t.n);
      return { cos: cos12(k), sin: cos12(k - 6), exact: true };
    }
  }
  const v = angle.value();
  return { cos: R.approxOf(Math.cos(v)), sin: R.approxOf(Math.sin(v)), exact: false };
}

// Cherche un angle exact θ ∈ ]-π ; π] (multiple de π/12) tel que cos θ = c et sin θ = s
export function angleFromCosSin(c, s) {
  if (c.isApprox || s.isApprox) return null;
  for (let k = -11; k <= 12; k++) {
    const cs = cosSin(Angle.frac(k, 12));
    if (cs.cos.eq(c) && cs.sin.eq(s)) return Angle.frac(k, 12);
  }
  return null;
}
