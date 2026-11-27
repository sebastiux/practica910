(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var TSPGA = GATSP.TSPGA, Charts = window.Charts;

  var ga = null, timer = null, running = false, customCities = null;

  function readParams() {
    var p = {
      nCiudades: +$('nCiudades').value, tamArea: +$('tamArea').value, tamPob: +$('tamPob').value,
      maxGen: +$('maxGen').value, pc: +$('pc').value, pm: +$('pm').value, nElite: +$('nElite').value,
      seed: +$('seed').value, seleccion: $('seleccion').value, kTorneo: +$('kTorneo').value
    };
    if (p.tamPob % 2) p.tamPob += 1;
    if (customCities) p.cities = customCities;
    return p;
  }

  // ------------------------------- Dibujo -------------------------------
  function drawRoute(canvas, cities, route, area, title, opts) {
    opts = opts || {};
    var s = Charts.setup(canvas, 1), ctx = s.ctx, W = s.w, H = s.h;
    var css = Charts.css, m = { l: 46, r: 14, t: 34, b: 40 };
    var size = Math.min(W - m.l - m.r, H - m.t - m.b);
    var ox = m.l + (W - m.l - m.r - size) / 2, oy = m.t;
    var X = function (x) { return ox + x / area * size; }, Y = function (y) { return oy + (1 - y / area) * size; };
    ctx.fillStyle = css('--panel'); ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = css('--grid'); ctx.lineWidth = 1;
    ctx.font = '12px Oswald, system-ui, sans-serif'; ctx.fillStyle = css('--muted');
    for (var t = 0; t <= 10; t++) {
      var v = area * t / 10;
      ctx.beginPath(); ctx.moveTo(X(v), Y(0)); ctx.lineTo(X(v), Y(area)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(area), Y(v)); ctx.stroke();
      if (t % 2 === 0) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(+v.toFixed(1) + '', X(v), Y(0) + 5);
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(+v.toFixed(1) + '', X(0) - 6, Y(v));
      }
    }
    ctx.strokeStyle = css('--muted'); ctx.strokeRect(X(0), Y(area), size, size);
    var blue = css('--blue');
    if (route && route.length > 1) {
      ctx.strokeStyle = blue; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
      route.concat([route[0]]).forEach(function (c, i) {
        var p = cities[c - 1]; if (i === 0) ctx.moveTo(X(p[0]), Y(p[1])); else ctx.lineTo(X(p[0]), Y(p[1]));
      });
      ctx.stroke();
    }
    var showLabels = cities.length <= 60;
    cities.forEach(function (p, i) {
      ctx.fillStyle = blue; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), cities.length > 60 ? 3 : 4.5, 0, 7); ctx.fill();
      if (showLabels) {
        ctx.fillStyle = css('--ink'); ctx.font = '600 11px Oswald, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.fillText(String(i + 1), X(p[0]) + 5, Y(p[1]) - 3);
      }
    });
    if (route && route.length) {
      var s0 = cities[route[0] - 1];
      ctx.fillStyle = css('--green'); ctx.fillRect(X(s0[0]) - 7, Y(s0[1]) - 7, 14, 14);
    }
    ctx.fillStyle = css('--ink'); Charts.title(ctx, title || '', W / 2, 9, W - 12);
    ctx.font = '12.5px Oswald, system-ui, sans-serif'; ctx.fillStyle = css('--muted'); ctx.textBaseline = 'bottom';
    ctx.fillText('Coordenada X', ox + size / 2, H - 4);
    if (!opts.noYLabel) {
      ctx.save(); ctx.translate(12, oy + size / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = 'middle';
      ctx.fillText('Coordenada Y', 0, 0); ctx.restore();
    }
    canvas._map = { X: X, Y: Y, ox: ox, oy: oy, size: size, area: area };
  }

  function drawConvergence(canvas, g, maxGen, title) {
    var pal = Charts.palette();
    Charts.lineChart(canvas, {
      aspect: 1, title: title || 'Convergencia del recorrido', xLabel: 'Generación', yLabel: 'Distancia total',
      xMax: maxGen,
      series: [
        { name: 'Mejor distancia', data: g.bestHistory, color: pal[0], width: 2.2 },
        { name: 'Distancia promedio', data: g.meanHistory, color: pal[1], dash: [6, 4], width: 1.6 }
      ]
    });
  }

  function fmt(x) { return (x === undefined || x === null || !isFinite(x)) ? '–' : x.toFixed(2); }

  function render() {
    if (!ga) {
      var p = readParams(), preview = new TSPGA(Object.assign({}, p, { tamPob: 2 }));
      drawRoute($('routeCanvas'), preview.cities, null, p.tamArea, 'Puntos a visitar (' + preview.n + ')');
      Charts.lineChart($('convCanvas'), { aspect: 1, title: 'Convergencia del recorrido', xLabel: 'Generación', yLabel: 'Distancia total', xMax: p.maxGen, series: [
        { name: 'Mejor distancia', data: [], color: Charts.palette()[0] },
        { name: 'Distancia promedio', data: [], color: Charts.palette()[1], dash: [6, 4] }] });
      $('citiesInfo').textContent = customCities ? 'Puntos personalizados: ' + customCities.length : 'Puntos generados con la semilla ' + p.seed + '.';
      return;
    }
    var g = ga, gShown = Math.max(1, g.bestHistory.length);
    drawRoute($('routeCanvas'), g.cities, g.bestRoute, g.p.tamArea,
      'Gen ' + gShown + '/' + g.p.maxGen + ' | Distancia total = ' + g.bestDist.toFixed(2));
    drawConvergence($('convCanvas'), g, g.p.maxGen);
    var sm = g.summary();
    $('sGen').textContent = g.gen;
    $('sBest').textContent = fmt(g.bestDist);
    $('sMean').textContent = fmt(g.meanDist);
    $('sFirst').textContent = fmt(g.bestHistory[0]);
    $('sLast').textContent = g.bestHistory.length ? sm.lastImprovement : '–';
    $('sCross').textContent = sm.crossings;
    if (g.done) {
      $('console').textContent = '=== RESUMEN FINAL TSP ===\n' +
        'Menor distancia encontrada: ' + sm.finalBest.toFixed(4) + '\n' +
        'Distancia promedio final: ' + sm.finalMean.toFixed(4) + '\n' +
        'Generación de la última mejora: ' + sm.lastImprovement + '\n' +
        '¿Ruta con cruces?: ' + (sm.crossings ? 'sí (' + sm.crossings + ')' : 'no') + '\n' +
        'Orden de visita: ' + sm.route.concat([sm.route[0]]).join(' -> ');
    } else {
      $('console').textContent = 'Generación ' + g.gen + ' de ' + g.p.maxGen + ' · selección por ' + g.p.seleccion + '…';
    }
  }

  // ------------------------------- Control -------------------------------
  function ensureGA() {
    if (ga) return true;
    var p = readParams();
    if (p.cities && p.cities.length < 4) { $('console').textContent = 'Agrega al menos 4 puntos con clic sobre el plano.'; return false; }
    ga = new TSPGA(p); return true;
  }
  function stop() {
    running = false; clearTimeout(timer);
    $('btnRun').disabled = false; $('btnPause').disabled = true;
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
    if (!ensureGA()) return; running = true;
    $('btnRun').disabled = true; $('btnPause').disabled = false; loop();
  };
  $('btnPause').onclick = function () { stop(); };
  $('btnStep').onclick = function () { stop(); if (ga && ga.done) ga = null; if (!ensureGA()) return; ga.step(); render(); };
  $('btnReset').onclick = function () { stop(); ga = null; $('console').textContent = 'Listo. Presiona «Ejecutar».'; clearStats(); render(); };
  $('btnRandomCities').onclick = function () { customCities = null; $('btnReset').onclick(); };
  $('btnClearCities').onclick = function () { customCities = []; stop(); ga = null; clearStats(); render(); };
  function clearStats() { ['sGen', 'sBest', 'sMean', 'sFirst', 'sLast', 'sCross'].forEach(function (id) { $(id).textContent = id === 'sGen' ? '0' : '–'; }); }

  ['nCiudades', 'tamArea', 'seed'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (id !== 'tamArea') customCities = null; stop(); ga = null; clearStats(); render(); });
  });
  ['tamPob', 'maxGen', 'pc', 'pm', 'nElite', 'seleccion', 'kTorneo'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (!running) { ga = null; clearStats(); render(); } });
  });
  $('speed').oninput = function () {
    var v = +this.value;
    $('speedLabel').innerHTML = v === 0 ? 'Sin pausa (máxima velocidad)' : 'Pausa por generación: ' + v + ' ms' + (v === 30 ? ' (como <code>pause(0.03)</code>)' : '');
  };

  // Edicion de puntos con clic
  $('routeCanvas').addEventListener('click', function (ev) {
    if (running) return;
    var mp = this._map; if (!mp) return;
    var r = this.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
    var x = (px - mp.ox) / mp.size * mp.area, y = (1 - (py - mp.oy) / mp.size) * mp.area;
    if (x < 0 || y < 0 || x > mp.area || y > mp.area) return;
    var base = customCities || (ga ? ga.cities : new TSPGA(Object.assign({}, readParams(), { tamPob: 2 })).cities);
    customCities = base.map(function (c) { return c.slice(); });
    if (ev.shiftKey) {
      var bi = -1, bd = Infinity;
      customCities.forEach(function (c, i) { var d = Math.hypot(c[0] - x, c[1] - y); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0 && bd < mp.area * 0.05) customCities.splice(bi, 1);
    } else customCities.push([x, y]);
    $('nCiudades').value = customCities.length;
    ga = null; clearStats(); render();
  });

  // ------------------------------- Experimentos -------------------------------
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('active', x === b); });
      document.querySelectorAll('.tab-pane').forEach(function (p) { p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab); });
    };
  });

  function later(fn) { return new Promise(function (res) { setTimeout(function () { res(fn()); }, 15); }); }
  function makeCanvas(container, caption) {
    var fig = document.createElement('figure'), c = document.createElement('canvas'), cap = document.createElement('figcaption');
    cap.textContent = caption; fig.appendChild(c); fig.appendChild(cap); container.appendChild(fig);
    return c;
  }
  function tableHTML(head, rows) {
    return '<tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('');
  }
  function baseParams() { var p = readParams(); delete p.cities; return Object.assign(p, customCities ? { cities: customCities } : {}); }

  $('runF2').onclick = async function () {
    var btn = this; btn.disabled = true;
    var base = baseParams();
    var vars = [['Base', {}], ['pm = 0.05', { pm: 0.05 }], ['pm = 0.60', { pm: 0.60 }], ['nElite = 0', { nElite: 0 }], ['maxGen = 500', { maxGen: 500 }]];
    var rows = [], box = $('chartsF2'); box.innerHTML = '';
    for (var i = 0; i < vars.length; i++) {
      var g = await later(function () { var x = new TSPGA(Object.assign({}, base, vars[i][1])); x.run(); return x; });
      var s = g.summary();
      rows.push([vars[i][0], s.finalBest.toFixed(2), s.lastImprovement, s.finalMean.toFixed(2), s.crossings ? 'sí' : 'no']);
      $('tblF2').innerHTML = tableHTML(['Variación', 'Mejor distancia final', 'Gen. última mejora', 'Distancia promedio final', '¿Cruces?'], rows);
      drawConvergence(makeCanvas(box, vars[i][0]), g, g.p.maxGen, vars[i][0]);
    }
    btn.disabled = false;
  };

  $('runF3').onclick = async function () {
    var btn = this; btn.disabled = true;
    var seeds = $('f3seeds').value.split(',').map(function (s) { return parseInt(s, 10); }).filter(function (s) { return !isNaN(s); });
    var rows = [], box = $('chartsF3'); box.innerHTML = '';
    for (var i = 0; i < seeds.length; i++) {
      var pr = Object.assign(baseParams(), { seed: seeds[i] });
      if (!customCities) delete pr.cities;
      var r = await later(function () { var x = new TSPGA(Object.assign({}, pr, { seleccion: 'ruleta' })); x.run(); return x; });
      var t = await later(function () { var x = new TSPGA(Object.assign({}, pr, { seleccion: 'torneo' })); x.run(); return x; });
      var sr = r.summary(), st = t.summary();
      rows.push([seeds[i], sr.finalBest.toFixed(2), st.finalBest.toFixed(2), sr.lastImprovement, st.lastImprovement]);
      $('tblF3').innerHTML = tableHTML(['Semilla', 'Ruleta: distancia final', 'Torneo: distancia final', 'Ruleta: última mejora', 'Torneo: última mejora'], rows);
      var pal = Charts.palette();
      Charts.lineChart(makeCanvas(box, 'Semilla ' + seeds[i]), {
        aspect: 0.8, title: 'Ruleta vs torneo · semilla ' + seeds[i], xLabel: 'Generación', yLabel: 'Distancia total', xMax: pr.maxGen,
        series: [
          { name: 'Ruleta (mejor)', data: r.bestHistory, color: pal[0], width: 2.2 },
          { name: 'Torneo (mejor)', data: t.bestHistory, color: pal[1], width: 2.2 },
          { name: 'Ruleta (promedio)', data: r.meanHistory, color: pal[0], dash: [5, 4], width: 1.2 },
          { name: 'Torneo (promedio)', data: t.meanHistory, color: pal[1], dash: [5, 4], width: 1.2 }
        ]
      });
    }
    btn.disabled = false;
  };

  /** Corre el AG por bloques para no congelar la pagina; mide solo el tiempo de computo. */
  function runChunked(g, onProgress) {
    return new Promise(function (resolve) {
      var busy = 0;
      (function chunk() {
        var s = performance.now();
        while (!g.done && performance.now() - s < 40) g.step();
        busy += performance.now() - s;
        onProgress(g);
        if (g.done) resolve(busy / 1000); else setTimeout(chunk, 0);
      })();
    });
  }

  $('runF4').onclick = async function () {
    var btn = this; btn.disabled = true;
    var rows = [], box = $('chartsF4'); box.innerHTML = '';
    var base = readParams(); delete base.cities;
    var sel = $('f4sel').value;
    var cfg = [18, 30, 50].map(function (n) { return { n: n, pob: +$('f4p' + n).value, gen: +$('f4g' + n).value }; });
    for (var i = 0; i < cfg.length; i++) {
      var c = cfg[i], t0 = performance.now();
      var g = new TSPGA(Object.assign({}, base, { nCiudades: c.n, tamPob: c.pob, maxGen: c.gen, seleccion: sel }));
      var tInit = (performance.now() - t0) / 1000;
      var t = tInit + await runChunked(g, function (x) {
        $('f4progress').textContent = c.n + ' puntos: generación ' + x.gen + ' / ' + x.p.maxGen + ' · mejor = ' + x.bestDist.toFixed(2);
      });
      var s = g.summary();
      rows.push([c.n, c.pob, c.gen, s.finalBest.toFixed(2), t.toFixed(3), s.crossings ? 'no (' + s.crossings + ')' : 'sí']);
      $('tblF4').innerHTML = tableHTML(['nCiudades', 'tamPob', 'maxGen', 'Mejor distancia final', 'Tiempo (s)', '¿Ruta sin cruces?'], rows);
      drawRoute(makeCanvas(box, c.n + ' puntos'), g.cities, s.route, base.tamArea, c.n + ' puntos | D = ' + s.finalBest.toFixed(2));
    }
    $('f4progress').textContent = 'Listo (selección por ' + sel + ').';
    btn.disabled = false;
  };

  window.addEventListener('resize', function () { if (!running) render(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!running) render(); });
  render();
})();
