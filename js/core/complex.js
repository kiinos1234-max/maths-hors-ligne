// Nombres complexes exacts  a + bj  (a, b réels exacts).
import { R, fmtDec } from './real.js';

export class C {
  constructor(re, im) { this.re = re; this.im = im; }
  static of(a, b = 0) {
    const f = (x) => (x instanceof R ? x : R.rat(x));
    return new C(f(a), f(b));
  }
  static J() { return C.of(0, 1); }
  add(o) { return new C(this.re.add(o.re), this.im.add(o.im)); }
  sub(o) { return new C(this.re.sub(o.re), this.im.sub(o.im)); }
  neg() { return new C(this.re.neg(), this.im.neg()); }
  mul(o) {
    return new C(this.re.mul(o.re).sub(this.im.mul(o.im)), this.re.mul(o.im).add(this.im.mul(o.re)));
  }
  conj() { return new C(this.re, this.im.neg()); }
  norm2() { return this.re.mul(this.re).add(this.im.mul(this.im)); }
  div(o) {
    const d = o.norm2();
    if (d.isZero()) throw new Error('Division par zéro');
    const n = this.mul(o.conj());
    return new C(n.re.div(d), n.im.div(d));
  }
  scale(r) { return new C(this.re.mul(r), this.im.mul(r)); }
  pow(n) {
    let r = C.of(1);
    for (let i = 0; i < Math.abs(n); i++) r = r.mul(this);
    return n < 0 ? C.of(1).div(r) : r;
  }
  isZero() { return this.re.isZero() && this.im.isZero(); }
  isReal() { return this.im.isZero(); }
  isImag() { return this.re.isZero() && !this.im.isZero(); }
  eq(o) { return this.sub(o).isZero(); }
  get isApprox() { return this.re.isApprox || this.im.isApprox; }
  latex() { return algLatex(this.re, this.im); }
  approxLatex() { return algLatexNum(this.re.toNumber(), this.im.toNumber()); }
}

// coefficient devant j : 1 -> "", -1 -> "-", 2√3 -> "2\sqrt{3}", somme -> "\left(…\right)"
export function jCoef(b) {
  const s = b.latex();
  if (s === '1') return '';
  if (s === '-1') return '-';
  if (b.isSum()) return `\\left(${s}\\right)`;
  return s;
}

export function algLatex(a, b) {
  const az = a.isZero(), bz = b.isZero();
  if (az && bz) return '0';
  if (bz) return a.latex();
  const bj = jCoef(b) + 'j';
  if (az) return bj;
  const sa = a.latex();
  if (bj.startsWith('-')) return sa + bj;
  return sa + '+' + bj;
}

export function algLatexNum(a, b) {
  const sa = fmtDec(a, 2), sb = fmtDec(Math.abs(b), 2);
  if (Math.abs(b) < 0.005) return sa;
  if (Math.abs(a) < 0.005) return (b < 0 ? '-' : '') + sb + 'j';
  return `${sa}${b < 0 ? '-' : '+'}${sb}j`;
}
