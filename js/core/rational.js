// Fractions exactes (numérateur / dénominateur en BigInt).
// Aucune approximation : 1/3 reste 1/3.

const abs = (a) => (a < 0n ? -a : a);
export function gcd(a, b) {
  a = abs(a); b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export class Q {
  constructor(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Error('Division par zéro');
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  static of(x) {
    if (x instanceof Q) return x;
    if (typeof x === 'bigint') return new Q(x);
    if (Number.isInteger(x)) return new Q(BigInt(x));
    if (typeof x === 'string') return Q.parse(x);
    throw new Error('Nombre non exact : ' + x);
  }
  // "2,5" ou "2.5" -> 5/2
  static parse(s) {
    s = String(s).replace(',', '.');
    const [i, f = ''] = s.split('.');
    const d = 10n ** BigInt(f.length);
    return new Q(BigInt((i || '0') + f), d);
  }
  add(o) { o = Q.of(o); return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Q.of(o); return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { o = Q.of(o); return new Q(this.n * o.n, this.d * o.d); }
  div(o) { o = Q.of(o); return new Q(this.n * o.d, this.d * o.n); }
  neg() { return new Q(-this.n, this.d); }
  inv() { return new Q(this.d, this.n); }
  pow(k) {
    let r = new Q(1n), b = this, e = BigInt(k);
    if (e < 0n) { b = b.inv(); e = -e; }
    while (e > 0n) { if (e & 1n) r = r.mul(b); b = b.mul(b); e >>= 1n; }
    return r;
  }
  isZero() { return this.n === 0n; }
  isOne() { return this.n === 1n && this.d === 1n; }
  isInt() { return this.d === 1n; }
  sign() { return this.n > 0n ? 1 : this.n < 0n ? -1 : 0; }
  eq(o) { o = Q.of(o); return this.n === o.n && this.d === o.d; }
  cmp(o) { return this.sub(o).sign(); }
  abs() { return new Q(abs(this.n), this.d); }
  toNumber() { return Number(this.n) / Number(this.d); }
  floor() {
    let q = this.n / this.d;
    if (this.n < 0n && q * this.d !== this.n) q -= 1n;
    return q;
  }
  toString() { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }
}

export const ZERO = new Q(0n), ONE = new Q(1n);

// Plus grand carré parfait qui divise n : n = k² · m (m sans facteur carré)
export function splitSquare(n) {
  n = BigInt(n);
  if (n < 0n) throw new Error('racine de négatif');
  if (n === 0n) return [0n, 1n];
  let k = 1n, m = n;
  for (let p = 2n; p * p <= m; p++) {
    while (m % (p * p) === 0n) { m /= p * p; k *= p; }
  }
  return [k, m];
}

export function isqrt(n) {
  if (n < 0n) return null;
  if (n < 2n) return n;
  let x = BigInt(Math.floor(Math.sqrt(Number(n))));
  while (x * x > n) x--;
  while ((x + 1n) * (x + 1n) <= n) x++;
  return x * x === n ? x : null;
}
