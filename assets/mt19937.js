/*
 * MT19937 (Mersenne Twister) — mismo generador que MATLAB usa por defecto
 * (rng(seed,'twister')). rand() emplea la conversion de 53 bits
 * (genrand_res53), por lo que con la misma semilla los valores de rand()
 * coinciden con los de MATLAB: rng(7); rand(18,2) produce las mismas ciudades.
 */
(function (root) {
  'use strict';

  function MT19937(seed) {
    this.mt = new Uint32Array(624);
    this.mti = 625;
    this.seed(seed === undefined ? 5489 : seed);
  }

  MT19937.prototype.seed = function (s) {
    var mt = this.mt;
    mt[0] = s >>> 0;
    for (var i = 1; i < 624; i++) {
      var prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = (Math.imul(1812433253, prev) + i) >>> 0;
    }
    this.mti = 624;
  };

  MT19937.prototype.int32 = function () {
    var mt = this.mt, y, kk;
    if (this.mti >= 624) {
      for (kk = 0; kk < 227; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
        mt[kk] = mt[kk + 397] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      }
      for (; kk < 623; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
        mt[kk] = mt[kk - 227] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      }
      y = (mt[623] & 0x80000000) | (mt[0] & 0x7fffffff);
      mt[623] = mt[396] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      this.mti = 0;
    }
    y = mt[this.mti++];
    y ^= (y >>> 11);
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= (y >>> 18);
    return y >>> 0;
  };

  /** Uniforme en (0,1) con 53 bits, identico a rand() de MATLAB. */
  MT19937.prototype.rand = function () {
    var a = this.int32() >>> 5, b = this.int32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  };

  /** Entero uniforme en [1, n] (equivalente a randi(n)). */
  MT19937.prototype.randi = function (n) {
    return 1 + Math.floor(this.rand() * n);
  };

  /** Permutacion aleatoria de 1..n (Fisher-Yates). */
  MT19937.prototype.randperm = function (n) {
    var p = new Array(n), i, j, t;
    for (i = 0; i < n; i++) p[i] = i + 1;
    for (i = n - 1; i > 0; i--) {
      j = Math.floor(this.rand() * (i + 1));
      t = p[i]; p[i] = p[j]; p[j] = t;
    }
    return p;
  };

  /** k enteros distintos de 1..n (equivalente a randperm(n,k)). */
  MT19937.prototype.randpermK = function (n, k) {
    var pool = new Array(n), out = new Array(k), i, j, t;
    for (i = 0; i < n; i++) pool[i] = i + 1;
    for (i = 0; i < k; i++) {
      j = i + Math.floor(this.rand() * (n - i));
      t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      out[i] = pool[i];
    }
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MT19937;
  else root.MT19937 = MT19937;
})(typeof self !== 'undefined' ? self : this);
