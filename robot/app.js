(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var R = window.GARobot, Charts = window.Charts;
  var map = R.baseMap(), ga = null, timer = null, running = false;

  // Semillas fijas de los mapas de densidad (mismas que en el reporte)
  var DENSITY_SEEDS = { d10: 10, d20: 20, d30: 30 };

  function presetMap(name, N) {
    if (name === 'base') return R.baseMap();
    if (name === 'u') return R.uMap();
    if (DENSITY_SEEDS[name]) return R.densityMap(+name.slice(1), DENSITY_SEEDS[name]);
    if (name === 'random') return randomMap(N, +$('randPct').value, +$('seed').value);
    return R.emptyMap(N);
  }
  function randomMap(N, pct, seed) {
    var rng = new MT19937(seed + 1000), target = Math.round(N * N * pct / 100);
    for (var t = 0; t < 300; t++) {
      var m = R.emptyMap(N), c = 0;
      while (c < target) {
        var x = rng.randi(N), y = rng.randi(N);
        if ((x <= 2 && y <= 2) || (x >= N - 1 && y >= N - 1) || m[y][x]) continue;
        m[y][x] = 1; c++;
      }
      if (R.bfs(m, [1, 1], [N, N])) return m;
    }
    return R.emptyMap(N);
  }

  function params() {
    var p = {
      tamPob: +$('tamPob').value, maxGen: +$('maxGen').value, pc: +$('pc').value, pm: +$('pm').value,
      nElite: +$('nElite').value, seleccion: $('seleccion').value, kTorneo: +$('kTorneo').value,
      factorL: +$('factorL').value, alpha: +$('alpha').value, beta: +$('beta').value,
      gamma: +$('gamma').value, seed: +$('seed').value
    };
    if (p.tamPob % 2) p.tamPob += 1;
    return p;
  }
  function Lfor(m, p) { var N = R.sizeOf(m); return Math.round(p.factorL * 2 * (N - 1)); }

  // ------------------------------- Dibujo -------------------------------
  function drawMap(canvas, m, opts) {
    opts = opts || {};
    var s = Charts.setup(canvas, 1), ctx = s.ctx, W = s.w, H = s.h, css = Charts.css;
    var N = R.sizeOf(m), mg = { l: 34, r: 12, t: 34, b: 34 };
    var size = Math.min(W - mg.l - mg.r, H - mg.t - mg.b), cs = size / N;
    var ox = mg.l + (W - mg.l - mg.r - size) / 2, oy = mg.t;
    var cx = function (x) { return ox + (x - 0.5) * cs; }, cy = function (y) { return oy + (N - y + 0.5) * cs; };
    ctx.fillStyle = css('--panel'); ctx.fillRect(0, 0, W, H);
    for (var y = 1; y <= N; y++) for (var x = 1; x <= N; x++) {
      ctx.fillStyle = m[y][x] ? css('--obstacle') : css('--free');
      ctx.fillRect(ox + (x - 1) * cs, oy + (N - y) * cs, cs, cs);
    }
    ctx.strokeStyle = css('--grid'); ctx.lineWidth = 1;
    for (var i = 0; i <= N; i++) {
      ctx.beginPath(); ctx.moveTo(ox + i * cs, oy); ctx.lineTo(ox + i * cs, oy + size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ox, oy + i * cs); ctx.lineTo(ox + size, oy + i * cs); ctx.stroke();
    }
    ctx.strokeStyle = css('--muted'); ctx.strokeRect(ox, oy, size, size);
    ctx.fillStyle = css('--muted'); ctx.font = '11px Oswald, system-ui, sans-serif';
    var stepLbl = N > 16 ? 2 : 1;
    for (i = 1; i <= N; i += stepLbl) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(i, cx(i), oy + size + 5);
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(i, ox - 5, cy(i));
    }
    function path(pts, color, width, dash, offset) {
      if (!pts || pts.length < 2) return;
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach(function (p, k) { var X = cx(p[0]) + (offset || 0), Y = cy(p[1]) + (offset || 0); if (k === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (opts.bfsPath) path(opts.bfsPath, css('--orange'), Math.max(2, cs * 0.12), [cs * 0.25, cs * 0.18], -cs * 0.12);
    if (opts.path) {
      path(opts.path, css('--blue'), Math.max(2.5, cs * 0.16), null, cs * 0.08);
      var end = opts.path[opts.path.length - 1];
      ctx.fillStyle = css('--blue'); ctx.beginPath(); ctx.arc(cx(end[0]) + cs * 0.08, cy(end[1]) + cs * 0.08, cs * 0.2, 0, 7); ctx.fill();
    }
    ctx.fillStyle = css('--green'); ctx.fillRect(cx(1) - cs * 0.3, cy(1) - cs * 0.3, cs * 0.6, cs * 0.6);
    ctx.fillStyle = css('--accent'); ctx.beginPath(); ctx.arc(cx(N), cy(N), cs * 0.32, 0, 7); ctx.fill();
    ctx.fillStyle = css('--ink'); Charts.title(ctx, opts.title || '', W / 2, 9, W - 12);
    canvas._grid = { ox: ox, oy: oy, cs: cs, N: N };
  }

  function drawConv(canvas, g, title, aspect) {
    var pal = Charts.palette();
    Charts.lineChart(canvas, {
      aspect: aspect || 1, title: title || 'Convergencia de la aptitud', xLabel: 'Generación', yLabel: 'Aptitud F (menor es mejor)',
      xMax: g ? g.p.maxGen : +$('maxGen').value,
      series: [
        { name: 'Mejor aptitud', data: g ? g.bestHistory : [], color: pal[0], width: 2.2 },
        { name: 'Aptitud promedio', data: g ? g.meanHistory : [], color: pal[1], dash: [6, 4], width: 1.6 }
      ]
    });
  }

  function mapStats(m) {
    var N = R.sizeOf(m), obs = R.countObstacles(m), b = R.bfs(m, [1, 1], [N, N]);
    return { N: N, obs: obs, pct: obs / (N * N) * 100, dM: 2 * (N - 1), bfs: b };
  }
  function moveString(moves) { return moves.map(function (g) { return R.MOVE_ARROWS[g]; }).join(''); }

  function render() {
    var st = mapStats(map), p = params();
    $('mapInfo').textContent =
      'Cuadrícula: ' + st.N + ' × ' + st.N + '\n' +
      'Obstáculos: ' + st.obs + ' (' + st.pct.toFixed(1) + ' %)\n' +
      'Distancia Manhattan inicio-meta: ' + st.dM + '\n' +
      'Ruta mínima (BFS): ' + (st.bfs ? st.bfs.length + ' movimientos' : 'NO EXISTE') + '\n' +
      'Longitud del cromosoma L: ' + Lfor(map, p);
    var bfsPath = $('showBfs').checked && st.bfs ? st.bfs.path : null;
    if (!ga) {
      drawMap($('mapCanvas'), map, { bfsPath: bfsPath, title: 'Espacio de trabajo ' + st.N + ' × ' + st.N });
      drawConv($('convCanvas'), null);
      return;
    }
    var d = ga.bestDec, shown = Math.max(1, ga.bestHistory.length);
    drawMap($('mapCanvas'), map, { bfsPath: bfsPath, path: d.path,
      title: 'Gen ' + shown + '/' + ga.p.maxGen + ' | F = ' + ga.bestFit.toFixed(1) + ' | pasos = ' + d.pasos });
    drawConv($('convCanvas'), ga);
    $('sGen').textContent = ga.gen;
    $('sBest').textContent = ga.bestFit.toFixed(1);
    $('sMean').textContent = ga.meanFit.toFixed(1);
    $('sSteps').textContent = d.pasos;
    $('sCol').textContent = d.colisiones;
    $('sGoal').innerHTML = d.llego ? '<span class="pill ok">sí</span>' : '<span class="pill bad">no</span>';
    if (ga.done) {
      var sm = ga.summary();
      $('console').textContent = '=== RESUMEN FINAL ROBOT ===\n' +
        'Aptitud F: ' + sm.bestFit.toFixed(2) + '   (llegó a la meta: ' + (sm.llego ? 'sí' : 'no') + ')\n' +
        'Posición final: (' + sm.pos.join(', ') + ')   d_M a la meta: ' + sm.dM + '\n' +
        'Pasos: ' + sm.pasos + '   Colisiones: ' + sm.colisiones + '   Ruta mínima BFS: ' + (st.bfs ? st.bfs.length : '–') + '\n' +
        'Generación de convergencia: ' + sm.convergence + '\n' +
        'Secuencia (' + sm.moves.length + ' genes usados): ' + moveString(sm.moves) + '\n' +
        'Códigos: ' + sm.moves.join(' ');
    } else {
      $('console').textContent = 'Generación ' + ga.gen + ' de ' + ga.p.maxGen + '…';
    }
  }

  // ------------------------------- Control -------------------------------
  function clearStats() { ['sGen', 'sBest', 'sMean', 'sSteps', 'sCol', 'sGoal'].forEach(function (id) { $(id).textContent = id === 'sGen' ? '0' : '–'; }); }
  function reset() { stop(); ga = null; clearStats(); render(); }
  function stop() { running = false; clearTimeout(timer); $('btnRun').disabled = false; $('btnPause').disabled = true; }
  function ensureGA() {
    if (ga) return true;
    var N = R.sizeOf(map);
    if (map[1][1] || map[N][N]) { $('console').textContent = 'El inicio y la meta deben quedar libres.'; return false; }
    ga = new R.RobotGA(map, params()); return true;
  }
  function loop() {
    if (!running) return;
    var delay = +$('speed').value, steps = delay === 0 ? 5 : 1;
    for (var i = 0; i < steps && !ga.done; i++) ga.step();
    render();
    if (ga.done) { stop(); return; }
    timer = setTimeout(loop, delay);
  }
  $('btnRun').onclick = function () {
    if (ga && ga.done) ga = null;
    if (!ensureGA()) return;
    running = true; $('btnRun').disabled = true; $('btnPause').disabled = false; loop();
  };
  $('btnPause').onclick = stop;
  $('btnStep').onclick = function () { stop(); if (ga && ga.done) ga = null; if (!ensureGA()) return; ga.step(); render(); };
  $('btnReset').onclick = function () { reset(); $('console').textContent = 'Listo. Presiona «Ejecutar».'; };
  $('speed').oninput = function () { $('speedLabel').textContent = +this.value === 0 ? 'Sin pausa (máxima velocidad)' : 'Pausa por generación: ' + this.value + ' ms'; };

  $('preset').onchange = function () {
    map = presetMap(this.value, +$('gridN').value);
    $('gridN').value = R.sizeOf(map); reset(); fillExamples();
  };
  $('gridN').onchange = function () {
    var N = Math.max(5, Math.min(30, +this.value));
    $('preset').value = $('preset').value === 'random' ? 'random' : 'empty';
    map = presetMap($('preset').value, N); reset(); fillExamples();
  };
  $('randPct').onchange = function () { if ($('preset').value === 'random') $('preset').onchange(); };
  $('showBfs').onchange = render;
  ['tamPob', 'maxGen', 'pc', 'pm', 'nElite', 'seleccion', 'kTorneo', 'factorL', 'alpha', 'beta', 'gamma', 'seed'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (!running) reset(); });
  });

  // Edicion del mapa con raton / tactil
  var painting = null;
  function cellAt(canvas, ev) {
    var g = canvas._grid; if (!g) return null;
    var r = canvas.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
    var x = Math.floor((px - g.ox) / g.cs) + 1, y = g.N - Math.floor((py - g.oy) / g.cs);
    if (x < 1 || y < 1 || x > g.N || y > g.N) return null;
    if ((x === 1 && y === 1) || (x === g.N && y === g.N)) return null;
    return [x, y];
  }
  var mc = $('mapCanvas');
  mc.addEventListener('pointerdown', function (ev) {
    if (running) return;
    var c = cellAt(mc, ev); if (!c) return;
    painting = map[c[1]][c[0]] ? 0 : 1; map[c[1]][c[0]] = painting;
    mc.setPointerCapture(ev.pointerId); ga = null; clearStats(); render();
  });
  mc.addEventListener('pointermove', function (ev) {
    if (painting === null) return;
    var c = cellAt(mc, ev); if (!c || map[c[1]][c[0]] === painting) return;
    map[c[1]][c[0]] = painting; render();
  });
  ['pointerup', 'pointercancel'].forEach(function (t) { mc.addEventListener(t, function () { if (painting !== null) { painting = null; fillExamples(); } }); });

  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('active', x === b); });
      document.querySelectorAll('.tab-pane').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab); });
    };
  });

  // ------------------------------- Fase 2 -------------------------------
  var LETTERS = { '1': 1, '2': 2, '3': 3, '4': 4, 'A': 1, 'B': 2, 'I': 3, 'D': 4, '↑': 1, '↓': 2, '←': 3, '→': 4 };
  function parseSeq(text) {
    var out = [];
    text.toUpperCase().split('').forEach(function (ch) { if (LETTERS[ch]) out.push(LETTERS[ch]); });
    return out;
  }
  function toMoves(path) {
    var mv = [];
    for (var i = 1; i < path.length; i++) {
      var dx = path[i][0] - path[i - 1][0], dy = path[i][1] - path[i - 1][1];
      mv.push(dy === 1 ? 1 : dy === -1 ? 2 : dx === -1 ? 3 : 4);
    }
    return mv;
  }
  function fillExamples() {
    var N = R.sizeOf(map), b = R.bfs(map, [1, 1], [N, N]);
    $('seq1').value = b ? toMoves(b.path).join('') : '';
    // Avanza a la derecha hasta chocar y luego sigue la ruta minima desde ahi
    var x = 1; while (x < N && !map[1][x + 1]) x++;
    var seq2 = '4'.repeat(x - 1) + '44';
    var rest = R.bfs(map, [x, 1], [N, N]);
    if (rest) seq2 += toMoves(rest.path).join('');
    $('seq2').value = seq2;
    $('seq3').value = '1'.repeat(Math.floor(N / 2)) + '4'.repeat(Math.floor(N / 3)) + '2';
  }
  $('fillF2').onclick = function () { fillExamples(); $('runF2').onclick(); };
  $('runF2').onclick = function () {
    var p = params(), w = { alpha: p.alpha, beta: p.beta, gamma: p.gamma }, N = R.sizeOf(map), goal = [N, N];
    var names = ['Llega a la meta sin chocar', 'Choca con un obstáculo', 'No llega a la meta'];
    var rows = '<tr><th>Secuencia de prueba</th><th>Genes</th><th>Posición final</th><th>d<sub>M</sub> a la meta</th><th>Pasos</th><th>Colisiones</th><th>Aptitud F</th></tr>';
    var box = $('chartsF2'); box.innerHTML = '';
    ['seq1', 'seq2', 'seq3'].forEach(function (id, k) {
      var seq = parseSeq($(id).value), d = R.decodificarRuta(seq, map, [1, 1], goal), F = R.aptitud(d, goal, w);
      rows += '<tr><td>' + names[k] + '</td><td>' + seq.length + '</td><td>(' + d.pos.join(', ') + ')</td><td>' + R.manhattan(d.pos, goal) +
        '</td><td>' + d.pasos + '</td><td>' + d.colisiones + '</td><td>' + F.toFixed(1) + '</td></tr>';
      var fig = document.createElement('figure'), c = document.createElement('canvas'), cap = document.createElement('figcaption');
      cap.textContent = names[k]; fig.appendChild(c); fig.appendChild(cap); box.appendChild(fig);
      drawMap(c, map, { path: d.path, title: 'F = ' + F.toFixed(1) });
    });
    $('tblF2').innerHTML = rows;
  };

  // ------------------------------- Fase 4 -------------------------------
  function later(fn) { return new Promise(function (res) { setTimeout(function () { res(fn()); }, 15); }); }
  $('runF4').onclick = async function () {
    var btn = this; btn.disabled = true;
    var seeds = $('f4seeds').value.split(',').map(function (s) { return parseInt(s, 10); }).filter(function (s) { return !isNaN(s); });
    var maps = [['Densidad baja', presetMap('d10')], ['Densidad media', presetMap('d20')], ['Densidad alta', presetMap('d30')], ['Obstáculo en U', presetMap('u')]];
    var head = '<tr><th>Mapa</th><th>Obstáculos (%)</th><th>Llegan a la meta (de ' + seeds.length + ')</th><th>Pasos promedio</th><th>Ruta mínima</th><th>Generación promedio de convergencia</th></tr>';
    var rows = '', box = $('chartsF4'); box.innerHTML = '';
    for (var i = 0; i < maps.length; i++) {
      var m = maps[i][1], st = mapStats(m), ok = 0, steps = 0, conv = 0, best = null;
      for (var k = 0; k < seeds.length; k++) {
        var g = await later(function () { var x = new R.RobotGA(m, Object.assign(params(), { seed: seeds[k] })); x.run(); return x; });
        var s = g.summary(); ok += s.llego ? 1 : 0; steps += s.pasos; conv += s.convergence;
        if (!best || s.bestFit < best.s.bestFit) best = { s: s, g: g };
      }
      rows += '<tr><td>' + maps[i][0] + '</td><td>' + st.pct.toFixed(1) + '</td><td>' + ok + '</td><td>' + (steps / seeds.length).toFixed(1) +
        '</td><td>' + (st.bfs ? st.bfs.length : '–') + '</td><td>' + (conv / seeds.length).toFixed(1) + '</td></tr>';
      $('tblF4').innerHTML = head + rows;
      var fig = document.createElement('figure'), c = document.createElement('canvas'), cap = document.createElement('figcaption');
      cap.textContent = maps[i][0] + ' · mejor de ' + seeds.length + ' corridas'; fig.appendChild(c); fig.appendChild(cap); box.appendChild(fig);
      drawMap(c, m, { path: best.s.path, bfsPath: st.bfs && st.bfs.path, title: maps[i][0] + ' | pasos = ' + best.s.pasos + (best.s.llego ? '' : ' (no llega)') });
    }
    btn.disabled = false;
  };

  window.addEventListener('resize', function () { if (!running) render(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!running) render(); });
  fillExamples();
  render();
})();
