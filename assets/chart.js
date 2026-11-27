/* Graficador de lineas minimo sobre <canvas>, con soporte HiDPI y varias series. */
(function (root) {
  'use strict';
  function css(name, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  /** Ajusta el canvas a su ancho CSS y la relacion de aspecto dada. Devuelve ctx en px CSS. */
  function setup(canvas, aspect) {
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
    var h = Math.round(w * (aspect || 0.75));
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.height = 'auto'; canvas.style.aspectRatio = w + ' / ' + h;
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  /** Escribe un titulo centrado reduciendo la fuente hasta que quepa en maxW. */
  function title(ctx, text, x, y, maxW, size) {
    size = size || 14;
    ctx.font = '600 ' + size + 'px Oswald, system-ui, sans-serif';
    while (size > 9 && ctx.measureText(text).width > maxW) { size -= 0.5; ctx.font = '600 ' + size + 'px Oswald, system-ui, sans-serif'; }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(text, x, y);
  }

  function niceStep(range, ticks) {
    var raw = range / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }

  /**
   * opts: { title, xLabel, yLabel, xMax, series: [{name, data, color, dash, width}], aspect }
   * data es un arreglo y[i] para x = i + 1.
   */
  function lineChart(canvas, opts) {
    var s = setup(canvas, opts.aspect || 0.75), ctx = s.ctx, W = s.w, H = s.h;
    var ink = css('--ink', '#1d2330'), muted = css('--muted', '#5b6475'), grid = css('--grid', '#e9ecf1');
    var panel = css('--panel', '#fff');
    ctx.fillStyle = panel; ctx.fillRect(0, 0, W, H);
    var compact = W < 440;
    ctx.font = '12px Oswald, system-ui, sans-serif';
    // En graficas pequenas la leyenda va debajo del eje para no tapar los datos
    var legendRows = [], row = [], rowW = 0, avail = W - 20;
    if (compact) {
      opts.series.forEach(function (se) {
        var wItem = 28 + ctx.measureText(se.name).width + 10;
        if (row.length && rowW + wItem > avail) { legendRows.push(row); row = []; rowW = 0; }
        row.push({ se: se, w: wItem }); rowW += wItem;
      });
      if (row.length) legendRows.push(row);
      // Se agranda el lienzo para que la leyenda no le quite altura al area de datos
      var extra = legendRows.length * 17 + 4;
      s = setup(canvas, (opts.aspect || 0.75) + extra / W); ctx = s.ctx; H = s.h;
      ctx.fillStyle = panel; ctx.fillRect(0, 0, W, H);
      ctx.font = '12px Oswald, system-ui, sans-serif';
    }
    var m = { l: 62, r: 16, t: opts.title ? 34 : 14, b: 46 + (compact ? legendRows.length * 17 + 4 : 0) };
    var pw = W - m.l - m.r, ph = H - m.t - m.b;
    var xMax = opts.xMax || 1, yMin = Infinity, yMax = -Infinity;
    opts.series.forEach(function (se) {
      se.data.forEach(function (v) { if (isFinite(v)) { if (v < yMin) yMin = v; if (v > yMax) yMax = v; } });
      xMax = Math.max(xMax, se.data.length);
    });
    if (!isFinite(yMin)) { yMin = 0; yMax = 1; }
    if (yMax - yMin < 1e-9) { yMax += 1; yMin -= 1; }
    var pad = (yMax - yMin) * 0.06; yMin -= pad; yMax += pad;
    var step = niceStep(yMax - yMin, 6);
    yMin = Math.floor(yMin / step) * step; yMax = Math.ceil(yMax / step) * step;
    var X = function (x) { return m.l + (x - 1) / Math.max(1, xMax - 1) * pw; };
    var Y = function (y) { return m.t + (1 - (y - yMin) / (yMax - yMin)) * ph; };

    ctx.font = '12px Oswald, system-ui, sans-serif'; ctx.lineWidth = 1;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (var yv = yMin; yv <= yMax + step / 2; yv += step) {
      ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(m.l, Y(yv)); ctx.lineTo(m.l + pw, Y(yv)); ctx.stroke();
      ctx.fillStyle = muted; ctx.fillText(+yv.toFixed(6) + '', m.l - 6, Y(yv));
    }
    var xs = niceStep(xMax, 6);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var xv = 0; xv <= xMax; xv += xs) {
      var xx = X(Math.max(1, xv));
      ctx.strokeStyle = grid; ctx.beginPath(); ctx.moveTo(xx, m.t); ctx.lineTo(xx, m.t + ph); ctx.stroke();
      ctx.fillStyle = muted; ctx.fillText(Math.max(1, xv) + '', xx, m.t + ph + 6);
    }
    ctx.strokeStyle = muted; ctx.strokeRect(m.l, m.t, pw, ph);

    ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t, pw, ph); ctx.clip();
    opts.series.forEach(function (se) {
      if (!se.data.length) return;
      ctx.strokeStyle = se.color; ctx.lineWidth = se.width || 2; ctx.setLineDash(se.dash || []);
      ctx.beginPath();
      se.data.forEach(function (v, i) { if (i === 0) ctx.moveTo(X(1), Y(v)); else ctx.lineTo(X(i + 1), Y(v)); });
      if (se.data.length === 1) ctx.lineTo(X(1) + 1, Y(se.data[0]));
      ctx.stroke();
    });
    ctx.restore(); ctx.setLineDash([]);

    ctx.fillStyle = ink; ctx.textAlign = 'center';
    if (opts.title) title(ctx, opts.title, W / 2, 9, W - 12);
    ctx.font = '12.5px Oswald, system-ui, sans-serif'; ctx.fillStyle = muted; ctx.textBaseline = 'bottom';
    ctx.fillText(opts.xLabel || '', m.l + pw / 2, m.t + ph + 40);
    ctx.save(); ctx.translate(14, m.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = 'middle';
    ctx.fillText(opts.yLabel || '', 0, 0); ctx.restore();

    if (compact) {
      ctx.font = '12px Oswald, system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      legendRows.forEach(function (r, ri) {
        var tot = r.reduce(function (a, it) { return a + it.w; }, 0), x0 = (W - tot) / 2, yy = m.t + ph + 52 + ri * 17;
        r.forEach(function (it) {
          ctx.strokeStyle = it.se.color; ctx.lineWidth = it.se.width || 2; ctx.setLineDash(it.se.dash || []);
          ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 + 24, yy); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = ink; ctx.fillText(it.se.name, x0 + 30, yy); x0 += it.w;
        });
      });
      return;
    }
    // Leyenda
    var ly = m.t + 10, lx = m.l + pw - 10;
    ctx.font = '12px Oswald, system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    var maxW = 0;
    opts.series.forEach(function (se) { maxW = Math.max(maxW, ctx.measureText(se.name).width); });
    var boxW = maxW + 44, boxH = opts.series.length * 18 + 8;
    ctx.fillStyle = panel; ctx.globalAlpha = 0.9; ctx.fillRect(lx - boxW, ly - 6, boxW + 4, boxH); ctx.globalAlpha = 1;
    ctx.strokeStyle = grid; ctx.strokeRect(lx - boxW, ly - 6, boxW + 4, boxH);
    opts.series.forEach(function (se, i) {
      var yy = ly + 4 + i * 18;
      ctx.strokeStyle = se.color; ctx.lineWidth = se.width || 2; ctx.setLineDash(se.dash || []);
      ctx.beginPath(); ctx.moveTo(lx - boxW + 8, yy); ctx.lineTo(lx - boxW + 30, yy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = ink; ctx.fillText(se.name, lx - 4, yy);
    });
  }

  var PALETTE = function () {
    return [css('--blue', '#1f6fd1'), css('--orange', '#e8590c'), css('--green', '#2f9e44'),
            css('--violet', '#7048e8'), css('--accent', '#ef3e42'), css('--muted', '#5b6475')];
  };

  root.Charts = { title: title, setup: setup, lineChart: lineChart, css: css, palette: PALETTE };
})(this);
