/*
 * Nucleo del algoritmo genetico para el TSP 2D.
 * Traduccion directa de ag_tsp.m: ruleta (1/D), cruza por orden (OX),
 * mutacion por inversion, elitismo. Opcionalmente seleccion por torneo.
 * Se usa igual en el navegador (GitHub Pages) y en Node (experimentos).
 */
(function (root) {
  'use strict';
  var MT19937 = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('../assets/mt19937.js') : root.MT19937;

  var DEFAULTS = {
    nCiudades: 18, tamArea: 100, tamPob: 80, maxGen: 150,
    pc: 0.85, pm: 0.25, nElite: 2, seed: 7,
    seleccion: 'ruleta', kTorneo: 4
  };

  function distanceMatrix(cities) {
    var n = cities.length, D = [], i, j;
    for (i = 0; i < n; i++) {
      D.push(new Float64Array(n));
      for (j = 0; j < n; j++) {
        D[i][j] = Math.hypot(cities[i][0] - cities[j][0], cities[i][1] - cities[j][1]);
      }
    }
    return D;
  }

  /** Ecuacion (1): distancia del recorrido cerrado. Rutas en base 1. */
  function tourDistance(route, D) {
    var n = route.length, total = 0;
    if (n < 2) return 0;
    for (var k = 0; k < n - 1; k++) total += D[route[k] - 1][route[k + 1] - 1];
    return total + D[route[n - 1] - 1][route[0] - 1];
  }

  /** Cruza por orden (OX): tramo de p1, resto en el orden de p2. */
  function orderCrossover(p1, p2, rng) {
    var n = p1.length, cut = rng.randpermK(n, 2).sort(function (a, b) { return a - b; });
    var c1 = cut[0] - 1, c2 = cut[1] - 1, child = new Array(n), used = {}, i;
    for (i = c1; i <= c2; i++) { child[i] = p1[i]; used[p1[i]] = true; }
    var filtered = p2.filter(function (g) { return !used[g]; }), pos = 0;
    for (i = 0; i < n; i++) if (i < c1 || i > c2) child[i] = filtered[pos++];
    return child;
  }

  /** Mutacion por inversion de sub-ruta (fliplr del tramo a..b). */
  function inversionMutation(route, rng) {
    var idx = rng.randpermK(route.length, 2).sort(function (a, b) { return a - b; });
    var a = idx[0] - 1, b = idx[1] - 1;
    while (a < b) { var t = route[a]; route[a] = route[b]; route[b] = t; a++; b--; }
  }

  function segmentsIntersect(p, q, r, s) {
    function orient(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
    var d1 = orient(r, s, p), d2 = orient(r, s, q), d3 = orient(p, q, r), d4 = orient(p, q, s);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
  }

  /** Numero de cruces entre aristas no adyacentes del recorrido. */
  function countCrossings(route, cities) {
    var n = route.length, count = 0;
    for (var i = 0; i < n; i++) {
      for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // aristas adyacentes por el cierre
        var a = cities[route[i] - 1], b = cities[route[(i + 1) % n] - 1];
        var c = cities[route[j] - 1], d = cities[route[(j + 1) % n] - 1];
        if (segmentsIntersect(a, b, c, d)) count++;
      }
    }
    return count;
  }

  function TSPGA(options) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    for (k in options || {}) if (options[k] !== undefined) o[k] = options[k];
    this.p = o;
    this.rng = new MT19937(o.seed);

    // cities = tamArea * rand(nCiudades, 2)  (MATLAB llena por columnas)
    if (o.cities) {
      this.cities = o.cities.map(function (c) { return c.slice(); });
    } else {
      var xs = [], ys = [], i;
      for (i = 0; i < o.nCiudades; i++) xs.push(o.tamArea * this.rng.rand());
      for (i = 0; i < o.nCiudades; i++) ys.push(o.tamArea * this.rng.rand());
      this.cities = xs.map(function (x, j) { return [x, ys[j]]; });
    }
    this.n = this.cities.length;
    this.D = distanceMatrix(this.cities);

    this.pop = []; this.fitness = [];
    for (var m = 0; m < o.tamPob; m++) {
      var r = this.rng.randperm(this.n);
      this.pop.push(r);
      this.fitness.push(tourDistance(r, this.D));
    }
    this.gen = 0;              // generaciones completadas
    this.bestHistory = [];
    this.meanHistory = [];
    this.done = false;
    this._updateBest();
  }

  TSPGA.prototype._updateBest = function () {
    var bi = 0, sum = 0;
    for (var i = 0; i < this.fitness.length; i++) {
      sum += this.fitness[i];
      if (this.fitness[i] < this.fitness[bi]) bi = i;
    }
    this.bestIdx = bi;
    this.bestDist = this.fitness[bi];
    this.bestRoute = this.pop[bi].slice();
    this.meanDist = sum / this.fitness.length;
  };

  TSPGA.prototype._select = function (count) {
    var o = this.p, rng = this.rng, pool = [], i, j;
    if (o.seleccion === 'torneo') {
      for (i = 0; i < count; i++) {
        var win = -1;
        for (j = 0; j < o.kTorneo; j++) {
          var c = rng.randi(o.tamPob) - 1;
          if (win < 0 || this.fitness[c] < this.fitness[win]) win = c;
        }
        pool.push(this.pop[win].slice());
      }
      return pool;
    }
    // Ruleta con aptitud 1/D (ecuacion 2) o, en la variante "escalada",
    // f = Dmax - D + 0.05 (Dmax - Dmin): aumenta la presion de seleccion.
    var apt;
    if (o.seleccion === 'escalada') {
      var dmax = Math.max.apply(null, this.fitness), dmin = Math.min.apply(null, this.fitness);
      var eps = 0.05 * (dmax - dmin) + 1e-9;
      apt = this.fitness.map(function (d) { return dmax - d + eps; });
    } else {
      apt = this.fitness.map(function (d) { return 1 / d; });
    }
    var total = apt.reduce(function (a, b) { return a + b; }, 0), acc = 0;
    var cum = apt.map(function (a) { acc += a; return acc / total; });
    for (i = 0; i < count; i++) {
      var r = rng.rand(), sel = cum.length - 1;
      for (j = 0; j < cum.length; j++) if (cum[j] >= r) { sel = j; break; }
      pool.push(this.pop[sel].slice());
    }
    return pool;
  };

  /** Una iteracion del ciclo evolutivo (identica al cuerpo del for de ag_tsp.m). */
  TSPGA.prototype.step = function () {
    if (this.done) return false;
    var o = this.p, rng = this.rng, self = this, i;
    this.bestHistory.push(this.bestDist);
    this.meanHistory.push(this.meanDist);

    // Elitismo
    var order = this.fitness.map(function (f, idx) { return idx; })
      .sort(function (a, b) { return self.fitness[a] - self.fitness[b]; });
    var elite = order.slice(0, o.nElite).map(function (idx) { return self.pop[idx].slice(); });

    // Seleccion
    var pool = this._select(o.tamPob - o.nElite);

    // Cruza OX
    var off = new Array(pool.length);
    for (i = 0; i + 1 < pool.length; i += 2) {
      if (rng.rand() < o.pc) {
        off[i] = orderCrossover(pool[i], pool[i + 1], rng);
        off[i + 1] = orderCrossover(pool[i + 1], pool[i], rng);
      } else {
        off[i] = pool[i]; off[i + 1] = pool[i + 1];
      }
    }
    if (pool.length % 2 === 1) off[pool.length - 1] = pool[pool.length - 1];

    // Mutacion por inversion
    for (i = 0; i < off.length; i++) if (rng.rand() < o.pm) inversionMutation(off[i], rng);

    this.pop = elite.concat(off);
    this.fitness = this.pop.map(function (r) { return tourDistance(r, self.D); });
    this.gen++;
    this._updateBest();
    if (this.gen >= o.maxGen) this.done = true;
    return true;
  };

  TSPGA.prototype.run = function () { while (this.step()) {} return this.summary(); };

  /** Indicadores del Cuadro 1. */
  TSPGA.prototype.summary = function () {
    var series = this.bestHistory.concat([this.bestDist]);
    var last = series.indexOf(this.bestDist) + 1;          // 1-based como en MATLAB
    return {
      firstBest: this.bestHistory.length ? this.bestHistory[0] : this.bestDist,
      finalBest: this.bestDist,
      finalMean: this.meanDist,
      lastImprovement: Math.min(last, this.p.maxGen),
      crossings: countCrossings(this.bestRoute, this.cities),
      route: this.bestRoute.slice()
    };
  };

  var api = {
    TSPGA: TSPGA, DEFAULTS: DEFAULTS, tourDistance: tourDistance,
    orderCrossover: orderCrossover, countCrossings: countCrossings
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GATSP = api;
})(typeof self !== 'undefined' ? self : this);
