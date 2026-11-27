/*
 * Nucleo de la practica de planeacion de rutas de un robot con AG y
 * distancia Manhattan. Mapa N x N: mapa[y][x], 0 libre / 1 obstaculo,
 * coordenadas 1-based con (1,1) en la esquina inferior izquierda.
 * Genes: 1 = arriba, 2 = abajo, 3 = izquierda, 4 = derecha.
 */
(function (root) {
  'use strict';
  var MT19937 = (typeof require === 'function' && typeof module !== 'undefined')
    ? require('../assets/mt19937.js') : root.MT19937;

  var MOVES = { 1: [0, 1], 2: [0, -1], 3: [-1, 0], 4: [1, 0] };
  var MOVE_NAMES = { 1: 'Arriba', 2: 'Abajo', 3: 'Izq', 4: 'Der' };
  var MOVE_ARROWS = { 1: '↑', 2: '↓', 3: '←', 4: '→' };

  function manhattan(p, q) { return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]); }

  function emptyMap(N) {
    var m = [];
    for (var y = 0; y <= N; y++) m.push(new Uint8Array(N + 1));
    return m;
  }
  function cloneMap(map) { return map.map(function (row) { return new Uint8Array(row); }); }
  function sizeOf(map) { return map.length - 1; }
  function isFree(map, x, y) {
    var N = sizeOf(map);
    return x >= 1 && y >= 1 && x <= N && y <= N && map[y][x] === 0;
  }
  function countObstacles(map) {
    var N = sizeOf(map), c = 0;
    for (var y = 1; y <= N; y++) for (var x = 1; x <= N; x++) c += map[y][x];
    return c;
  }

  /** Busqueda en anchura: longitud y celdas de la ruta minima (o null). */
  function bfs(map, start, goal) {
    var N = sizeOf(map), prev = {}, key = function (x, y) { return y * (N + 1) + x; };
    var queue = [start], head = 0, seen = {};
    seen[key(start[0], start[1])] = true;
    while (head < queue.length) {
      var cur = queue[head++];
      if (cur[0] === goal[0] && cur[1] === goal[1]) {
        var path = [cur], k = key(cur[0], cur[1]);
        while (prev[k]) { path.unshift(prev[k]); k = key(prev[k][0], prev[k][1]); }
        return { length: path.length - 1, path: path };
      }
      for (var g = 1; g <= 4; g++) {
        var nx = cur[0] + MOVES[g][0], ny = cur[1] + MOVES[g][1];
        if (isFree(map, nx, ny) && !seen[key(nx, ny)]) {
          seen[key(nx, ny)] = true; prev[key(nx, ny)] = cur; queue.push([nx, ny]);
        }
      }
    }
    return null;
  }

  /**
   * decodificarRuta: aplica los movimientos desde el inicio. Un choque con
   * pared u obstaculo deja al robot en su lugar y suma una colision. Al
   * llegar a la meta el robot se detiene y el resto de genes se ignora.
   */
  function decodificarRuta(ind, map, start, goal) {
    var x = start[0], y = start[1], pasos = 0, col = 0, path = [[x, y]], used = 0;
    var llego = (x === goal[0] && y === goal[1]);
    for (var i = 0; i < ind.length && !llego; i++) {
      used++;
      var nx = x + MOVES[ind[i]][0], ny = y + MOVES[ind[i]][1];
      if (isFree(map, nx, ny)) { x = nx; y = ny; pasos++; path.push([x, y]); }
      else col++;
      if (x === goal[0] && y === goal[1]) llego = true;
    }
    return { pos: [x, y], pasos: pasos, colisiones: col, path: path, llego: llego, genesUsados: used };
  }

  /** Ecuacion (2): F = alpha*dM(pf, meta) + beta*pasos + gamma*colisiones. */
  function aptitud(dec, goal, w) {
    return w.alpha * manhattan(dec.pos, goal) + w.beta * dec.pasos + w.gamma * dec.colisiones;
  }

  // ------------------------- Mapas de la practica -------------------------
  function fromCells(N, cells) {
    var m = emptyMap(N);
    cells.forEach(function (c) { m[c[1]][c[0]] = 1; });
    return m;
  }
  function hline(y, x1, x2) { var c = []; for (var x = x1; x <= x2; x++) c.push([x, y]); return c; }
  function vline(x, y1, y2) { var c = []; for (var y = y1; y <= y2; y++) c.push([x, y]); return c; }

  var N_BASE = 12;
  // Pared principal del diseno: dos muros en "S" que se traslapan, uno
  // anclado al borde inferior (x = 5) y otro al superior (x = 8). Ninguna
  // ruta monotona (solo derecha/arriba) los cruza: el robot debe bajar,
  // asi que la ruta minima es mas larga que la distancia Manhattan.
  var WALL = vline(5, 1, 7).concat(vline(8, 7, 12));

  /** Mapa de la Fase 1 (12 x 12, 29 obstaculos = 20.1 %, con pared en S). */
  function baseMap() {
    var cells = WALL.concat([
      [3, 3], [2, 5], [3, 9], [2, 11], [7, 3], [10, 3], [11, 4], [10, 9],
      [11, 10], [12, 6], [6, 10], [4, 11], [10, 6], [3, 6], [7, 10], [11, 12]
    ]);
    return fromCells(N_BASE, cells);
  }

  /**
   * Variante del mapa con un porcentaje objetivo de obstaculos: conserva la
   * pared principal y agrega celdas al azar (semilla fija) hasta alcanzar el
   * porcentaje, repitiendo si la BFS no encuentra ruta.
   */
  function densityMap(percent, seed) {
    var N = N_BASE, target = Math.round(N * N * percent / 100);
    var rng = new MT19937(seed), start = [1, 1], goal = [N, N];
    var wall = WALL;
    for (var attempt = 0; attempt < 500; attempt++) {
      var m = fromCells(N, wall), count = countObstacles(m);
      while (count < target) {
        var x = rng.randi(N), y = rng.randi(N);
        var nearStart = x <= 2 && y <= 2, nearGoal = x >= N - 1 && y >= N - 1;
        if (m[y][x] === 0 && !nearStart && !nearGoal) { m[y][x] = 1; count++; }
      }
      if (bfs(m, start, goal)) return m;
    }
    throw new Error('No se pudo generar un mapa factible');
  }

  /**
   * Mapa con obstaculo en U abierto hacia el inicio: base horizontal en
   * y = 10 (lado de la meta) y brazos que bajan hasta y = 2, de modo que la
   * boca mira hacia la fila del inicio. La direccion "codiciosa" que sugiere
   * la distancia Manhattan mete al robot dentro de la U.
   */
  function uMap() {
    return fromCells(N_BASE, hline(10, 2, 11).concat(vline(2, 2, 9)).concat(vline(11, 2, 9)));
  }

  // ----------------------------- Algoritmo genetico -----------------------------
  var DEFAULTS = {
    tamPob: 100, maxGen: 200, pc: 0.85, pm: 0.05, nElite: 2,
    seleccion: 'torneo', kTorneo: 3,
    alpha: 10, beta: 1, gamma: 2, seed: 7, factorL: 2
  };

  function RobotGA(map, options) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    for (k in options || {}) if (options[k] !== undefined) o[k] = options[k];
    this.p = o;
    this.map = map;
    this.N = sizeOf(map);
    this.start = o.start || [1, 1];
    this.goal = o.goal || [this.N, this.N];
    this.w = { alpha: o.alpha, beta: o.beta, gamma: o.gamma };
    this.L = o.L || Math.round(o.factorL * manhattan(this.start, this.goal));
    this.rng = new MT19937(o.seed);

    this.pop = [];
    for (var i = 0; i < o.tamPob; i++) {
      var ind = new Array(this.L);
      for (var j = 0; j < this.L; j++) ind[j] = this.rng.randi(4);
      this.pop.push(ind);
    }
    this.gen = 0;
    this.bestHistory = [];
    this.meanHistory = [];
    this.done = false;
    this._evaluate();
  }

  RobotGA.prototype._evaluate = function () {
    var self = this, sum = 0, bi = 0;
    this.fitness = this.pop.map(function (ind) {
      return aptitud(decodificarRuta(ind, self.map, self.start, self.goal), self.goal, self.w);
    });
    for (var i = 0; i < this.fitness.length; i++) {
      sum += this.fitness[i];
      if (this.fitness[i] < this.fitness[bi]) bi = i;
    }
    this.bestFit = this.fitness[bi];
    this.best = this.pop[bi].slice();
    this.bestDec = decodificarRuta(this.best, this.map, this.start, this.goal);
    this.meanFit = sum / this.fitness.length;
  };

  RobotGA.prototype._select = function (count) {
    var o = this.p, rng = this.rng, pool = [], i, j;
    if (o.seleccion === 'ruleta') {
      var apt = this.fitness.map(function (f) { return 1 / (1 + f); });
      var total = apt.reduce(function (a, b) { return a + b; }, 0), acc = 0;
      var cum = apt.map(function (a) { acc += a; return acc / total; });
      for (i = 0; i < count; i++) {
        var r = rng.rand(), sel = cum.length - 1;
        for (j = 0; j < cum.length; j++) if (cum[j] >= r) { sel = j; break; }
        pool.push(this.pop[sel].slice());
      }
      return pool;
    }
    for (i = 0; i < count; i++) {
      var win = -1;
      for (j = 0; j < o.kTorneo; j++) {
        var c = rng.randi(o.tamPob) - 1;
        if (win < 0 || this.fitness[c] < this.fitness[win]) win = c;
      }
      pool.push(this.pop[win].slice());
    }
    return pool;
  };

  RobotGA.prototype.step = function () {
    if (this.done) return false;
    var o = this.p, rng = this.rng, self = this, L = this.L, i, j;
    this.bestHistory.push(this.bestFit);
    this.meanHistory.push(this.meanFit);

    var order = this.fitness.map(function (f, idx) { return idx; })
      .sort(function (a, b) { return self.fitness[a] - self.fitness[b]; });
    var elite = order.slice(0, o.nElite).map(function (idx) { return self.pop[idx].slice(); });
    var pool = this._select(o.tamPob - o.nElite);

    // Cruza de un punto
    var off = new Array(pool.length);
    for (i = 0; i + 1 < pool.length; i += 2) {
      var a = pool[i], b = pool[i + 1];
      if (rng.rand() < o.pc) {
        var cut = rng.randi(L - 1); // punto de corte en 1..L-1
        off[i] = a.slice(0, cut).concat(b.slice(cut));
        off[i + 1] = b.slice(0, cut).concat(a.slice(cut));
      } else { off[i] = a; off[i + 1] = b; }
    }
    if (pool.length % 2 === 1) off[pool.length - 1] = pool[pool.length - 1];

    // Mutacion por cambio aleatorio de gen (pm por gen)
    for (i = 0; i < off.length; i++) {
      for (j = 0; j < L; j++) {
        if (rng.rand() < o.pm) {
          var g = rng.randi(3);                   // otro valor distinto al actual
          off[i][j] = g >= off[i][j] ? g + 1 : g;
        }
      }
    }

    this.pop = elite.concat(off);
    this.gen++;
    this._evaluate();
    if (this.gen >= o.maxGen) this.done = true;
    return true;
  };

  RobotGA.prototype.run = function () { while (this.step()) {} return this.summary(); };

  RobotGA.prototype.summary = function () {
    var series = this.bestHistory.concat([this.bestFit]);
    var d = this.bestDec;
    return {
      bestFit: this.bestFit, meanFit: this.meanFit,
      llego: d.llego, pasos: d.pasos, colisiones: d.colisiones, pos: d.pos,
      dM: manhattan(d.pos, this.goal),
      convergence: Math.min(series.indexOf(this.bestFit) + 1, this.p.maxGen),
      moves: this.best.slice(0, d.genesUsados),
      path: d.path
    };
  };

  var api = {
    RobotGA: RobotGA, DEFAULTS: DEFAULTS, MOVES: MOVES, MOVE_NAMES: MOVE_NAMES,
    MOVE_ARROWS: MOVE_ARROWS, manhattan: manhattan, bfs: bfs,
    decodificarRuta: decodificarRuta, aptitud: aptitud, emptyMap: emptyMap,
    cloneMap: cloneMap, countObstacles: countObstacles, sizeOf: sizeOf,
    baseMap: baseMap, densityMap: densityMap, uMap: uMap, fromCells: fromCells
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GARobot = api;
})(typeof self !== 'undefined' ? self : this);
