/*
 * Genera las figuras y tablas de los reportes ejecutando la pagina web real
 * en Chromium (Playwright). Uso:  node scripts/capture-figures.js
 */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

async function tableText(page, sel) {
  return page.$$eval(sel + ' tr', trs => trs.map(tr => [...tr.children].map(td => td.innerText.trim())));
}
async function setValue(page, sel, v) {
  await page.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('change')); e.dispatchEvent(new Event('input')); }, String(v));
}
/** Captura la pagina completa visible con el tema metal y regresa al tema claro. */
async function shotDark(page, file) {
  await page.evaluate(() => { window.scrollTo(0, 0); window.setTheme('dark'); });
  await page.waitForTimeout(400);
  await page.screenshot({ path: file });
  await page.evaluate(() => window.setTheme('light'));
  await page.waitForTimeout(200);
}
async function runMain(page) {
  await setValue(page, '#speed', 0);
  await page.click('#btnRun');
  await page.waitForFunction(() => document.getElementById('console').textContent.includes('RESUMEN'), null, { timeout: 120000 });
}

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('pageerror', e.message));
  const out = { tsp: {}, robot: {} };

  await page.goto(base + '/?tema=metal');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(ROOT, 'reports/tsp/images/web_portada.png') });
  fs.copyFileSync(path.join(ROOT, 'reports/tsp/images/web_portada.png'), path.join(ROOT, 'reports/robot/images/web_portada.png'));

  // ------------------------------ TSP ------------------------------
  const T = path.join(ROOT, 'reports/tsp/images');
  await page.goto(base + '/tsp/?tema=claro');
  await page.screenshot({ path: path.join(T, 'tsp_puntos.png'), clip: await (await page.$('#routeCanvas')).boundingBox() });
  await runMain(page);
  out.tsp.base = await page.textContent('#console');
  await shotDark(page, path.join(T, 'tsp_interfaz.png'));
  await (await page.$('.panels')).screenshot({ path: path.join(T, 'tsp_base.png') });

  await page.click('#runF2');
  await page.waitForFunction(() => document.querySelectorAll('#tblF2 tr').length === 6, null, { timeout: 120000 });
  out.tsp.f2 = await tableText(page, '#tblF2');
  await (await page.$('#chartsF2')).screenshot({ path: path.join(T, 'tsp_f2.png') });

  await page.click('[data-tab=f3]');
  await page.click('#runF3');
  await page.waitForFunction(() => document.querySelectorAll('#tblF3 tr').length === 4, null, { timeout: 120000 });
  out.tsp.f3 = await tableText(page, '#tblF3');
  await (await page.$('#chartsF3')).screenshot({ path: path.join(T, 'tsp_f3.png') });

  await page.click('[data-tab=f4]');
  await page.click('#runF4');
  await page.waitForFunction(() => document.getElementById('f4progress').textContent.startsWith('Listo'), null, { timeout: 600000 });
  out.tsp.f4 = await tableText(page, '#tblF4');
  await (await page.$('#chartsF4')).screenshot({ path: path.join(T, 'tsp_f4.png') });
  // Primeros intentos con los valores base (para documentar el ajuste)
  await setValue(page, '#f4g18', 150); await setValue(page, '#f4p30', 150); await setValue(page, '#f4g30', 600);
  await setValue(page, '#f4p50', 300); await setValue(page, '#f4g50', 1500);
  await page.click('#runF4');
  await page.waitForFunction(() => document.getElementById('f4progress').textContent.startsWith('Listo'), null, { timeout: 600000 });
  out.tsp.f4first = await tableText(page, '#tblF4');
  await (await page.$('#chartsF4')).screenshot({ path: path.join(T, 'tsp_f4_primer_intento.png') });
  await setValue(page, '#f4sel', 'torneo');
  await page.click('#runF4');
  await page.waitForFunction(() => document.getElementById('f4progress').textContent.includes('torneo'), null, { timeout: 600000 });
  out.tsp.f4torneo = await tableText(page, '#tblF4');
  await (await page.$('#chartsF4')).screenshot({ path: path.join(T, 'tsp_f4_torneo.png') });

  // Ruleta escalada (propuesta del cuestionario)
  await page.goto(base + '/tsp/?tema=claro');
  await setValue(page, '#seleccion', 'escalada');
  await runMain(page);
  out.tsp.escalada = await page.textContent('#console');
  await (await page.$('.panels')).screenshot({ path: path.join(T, 'tsp_escalada.png') });

  // ------------------------------ Robot ------------------------------
  const Rd = path.join(ROOT, 'reports/robot/images');
  await page.goto(base + '/robot/?tema=claro');
  out.robot.mapInfo = await page.textContent('#mapInfo');
  await (await page.$('#mapCanvas')).screenshot({ path: path.join(Rd, 'robot_mapa_base.png') });
  await page.click('#runF2');
  out.robot.f2 = await tableText(page, '#tblF2');
  out.robot.f2seqs = await page.$$eval('#seq1,#seq2,#seq3', es => es.map(e => e.value));
  await (await page.$('#chartsF2')).screenshot({ path: path.join(Rd, 'robot_f2.png') });
  await runMain(page);
  out.robot.base = await page.textContent('#console');
  await shotDark(page, path.join(Rd, 'robot_interfaz.png'));
  await (await page.$('.panels')).screenshot({ path: path.join(Rd, 'robot_base.png') });
  for (const [k, name] of [['d10', 'robot_mapa_d10'], ['d20', 'robot_mapa_d20'], ['d30', 'robot_mapa_d30'], ['u', 'robot_mapa_u']]) {
    await setValue(page, '#preset', k);
    await (await page.$('#mapCanvas')).screenshot({ path: path.join(Rd, name + '.png') });
  }
  await setValue(page, '#preset', 'base');
  await page.click('[data-tab=f4]');
  await page.click('#runF4');
  await page.waitForFunction(() => document.querySelectorAll('#tblF4 tr').length === 5, null, { timeout: 300000 });
  out.robot.f4 = await tableText(page, '#tblF4');
  await (await page.$('#chartsF4')).screenshot({ path: path.join(Rd, 'robot_f4.png') });
  // Variante: cromosoma mas largo (L = 3 dM)
  await setValue(page, '#factorL', 3);
  await page.click('#runF4');
  await page.waitForFunction(() => document.querySelectorAll('#tblF4 tr').length === 5 && !document.getElementById('runF4').disabled, null, { timeout: 300000 });
  out.robot.f4L3 = await tableText(page, '#tblF4');
  await (await page.$('#chartsF4')).screenshot({ path: path.join(Rd, 'robot_f4_L3.png') });

  fs.writeFileSync(path.join(ROOT, 'reports/resultados.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); server.close();
})();
