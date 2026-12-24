// Prueba de humo en modo demo: abre el sitio, el portal del socio y el panel,
// recorre cada sección y falla si hay errores en la consola.
// Uso: node pruebas/humo.js  (necesita Playwright instalado)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
const CAPTURAS = process.env.CAPTURAS;

const servidor = http.createServer((req, res) => {
  const ruta = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/\/$/, '/index.html'));
  if (!ruta.startsWith(RAIZ) || !fs.existsSync(ruta)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] || 'application/octet-stream' });
  fs.createReadStream(ruta).pipe(res);
});

(async () => {
  await new Promise(r => servidor.listen(0, r));
  const base = `http://localhost:${servidor.address().port}/`;
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = [];
  pagina.on('pageerror', e => errores.push(e.message));
  pagina.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('dialog', d => d.accept());
  const foto = async nombre => { if (CAPTURAS) await pagina.screenshot({ path: path.join(CAPTURAS, nombre + '.png'), fullPage: true }); };
  const afirmar = (cond, msg) => { if (!cond) throw new Error('Falló: ' + msg); };

  // sitio público
  // sin datos: el sitio parte vacío
  await pagina.goto(base + 'index.html');
  await pagina.waitForSelector('#grilla-plantilla .vacio');
  afirmar(await pagina.locator('.jugador').count() === 0, 'sitio vacío por defecto');
  await pagina.waitForSelector('#linea-tiempo .hito');
  afirmar(await pagina.locator('#estrellas .estrella:not(.menor)').count() === 4, 'cuatro estrellas de campeón');
  afirmar(await pagina.locator('#recintos .tarjeta-h').count() >= 2, 'recintos');
  afirmar(await pagina.locator('#temporadas .temporada').count() >= 20, 'planteles por temporada');
  afirmar(await pagina.locator('#campeones .campeon').count() >= 5, 'equipos campeones');
  afirmar((await pagina.textContent('#campeones')).includes('Pedro Barraza Gómez'), 'plantel campeón 2013');
  await foto('0-historia');
  await pagina.evaluate(() => localStorage.clear());

  // con datos de muestra
  await pagina.goto(base + 'index.html?ejemplo');
  await pagina.waitForSelector('#grilla-plantilla .jugador');
  afirmar(await pagina.locator('#grilla-proyeccion .jugador').count() > 0, 'proyección');
  afirmar(await pagina.locator('#cuerpo-tabla tr.nuestro').count() === 1, 'tabla destaca al Español');
  afirmar(await pagina.locator('#proximos-rivales .rival-card').count() > 0, 'próximos rivales');
  afirmar((await pagina.getAttribute('#link-lnb', 'href')).includes('lnbchile'), 'link LNB');
  await foto('1-inicio');

  // portal del socio
  await pagina.goto(base + 'socio.html');
  await pagina.fill('#email', 'maria@ejemplo.cl');
  await pagina.click('button[type=submit]');
  await pagina.waitForSelector('#meses');
  await foto('2-socio');
  const pendientes = await pagina.locator('#meses input:checked').count();
  if (pendientes) {
    await pagina.click('#btn-pagar');
    await pagina.waitForTimeout(400);
    afirmar(await pagina.locator('#meses input:checked').count() === 0, 'pago demo marca las cuotas');
  }
  await pagina.click('#btn-salir');

  // panel
  await pagina.goto(base + 'admin.html');
  await pagina.fill('#i-email', 'admin@ejemplo.cl');
  await pagina.click('#f-ingreso button[type=submit]');
  await pagina.waitForSelector('#grafico svg');
  await foto('3-resumen');

  // nuevo gasto
  await pagina.click('[data-sec=gastos]');
  await pagina.click('#btn-nuevo');
  await pagina.fill('#c-asunto', 'Balones de prueba');
  await pagina.fill('#c-monto', '123456');
  await pagina.click('.modal button[type=submit]');
  await pagina.waitForSelector('text=Balones de prueba');
  // contrato de arriendo repetido 3 meses
  await pagina.click('#btn-nuevo');
  await pagina.selectOption('#c-categoria', 'Arriendo (contrato)');
  await pagina.fill('#c-asunto', 'Arriendo bodega prueba');
  await pagina.fill('#c-monto', '50000');
  await pagina.fill('#c-repetir', '3');
  await pagina.click('.modal button[type=submit]');
  await pagina.waitForTimeout(400);
  await pagina.selectOption('#f-periodo', String(new Date().getFullYear()));
  await pagina.waitForTimeout(300);
  afirmar(await pagina.locator('text=Arriendo bodega prueba').count() >= 1, 'arriendo repetido');
  const [descarga] = await Promise.all([pagina.waitForEvent('download'), pagina.click('#btn-excel')]);
  afirmar(descarga.suggestedFilename().endsWith('.xlsx'), 'excel de gastos: ' + descarga.suggestedFilename());
  await foto('4-gastos');

  // nuevo ingreso
  await pagina.click('[data-sec=ingresos]');
  await pagina.click('#btn-nuevo');
  await pagina.fill('#c-auspiciador', 'Auspiciador de prueba');
  await pagina.fill('#c-asunto', 'Auspicio prueba');
  await pagina.fill('#c-monto', '999000');
  await pagina.click('.modal button[type=submit]');
  await pagina.waitForSelector('text=Auspiciador de prueba');

  // jugadores: nuevo + pagar sueldo
  await pagina.click('[data-sec=jugadores]');
  await pagina.waitForSelector('#btn-nuevo');
  await pagina.click('#btn-nuevo');
  await pagina.fill('#c-nombre', 'Jugador Prueba');
  await pagina.fill('#c-numero', '99');
  await pagina.fill('#c-sueldo', '400000');
  await pagina.fill('#c-contratoHasta', `${new Date().getFullYear() + 1}-03`);
  await pagina.click('.modal button[type=submit]');
  await pagina.waitForSelector('text=Jugador Prueba');
  const pend = pagina.locator('button.estado.pend').first();
  if (await pend.count()) { await pend.click(); await pagina.waitForTimeout(300); }
  await foto('5-jugadores');

  // socios: cuota y registrar un mes
  await pagina.click('[data-sec=socios]');
  await pagina.waitForSelector('#in-cuota');
  await pagina.fill('#in-cuota', '12000');
  await pagina.click('#btn-cuota');
  await pagina.locator('button.celda-mes:not(.ok):not(.fuera)').first().click();
  await pagina.waitForTimeout(300);
  await foto('6-socios');

  for (const sec of ['calendario', 'tabla', 'historico', 'sitio', 'usuarios', 'resumen']) {
    await pagina.click(`[data-sec=${sec}]`);
    await pagina.waitForSelector('.cabecera');
  }
  await pagina.click('[data-sec=historia]');
  await pagina.click('#btn-importar');
  await pagina.waitForSelector('text=Tricampeón de la Liga Nacional');
  await pagina.click('[data-sec=historico]');
  await pagina.click('#btn-importar-pl');
  await pagina.waitForSelector('text=DT: Gabriel Schamberger (Argentina)');
  await pagina.click('#btn-archivar');
  await pagina.click('.modal button[type=submit]');
  await pagina.waitForTimeout(300);

  // el gasto e ingreso nuevos aparecen en el resumen
  await pagina.click('[data-sec=resumen]');
  await pagina.waitForSelector('#grafico svg');
  const texto = await pagina.textContent('#seccion');
  afirmar(texto.includes('Sueldos jugadores'), 'resumen incluye sueldos');
  const [libro] = await Promise.all([pagina.waitForEvent('download'), pagina.click('#btn-excel')]);
  if (CAPTURAS) await libro.saveAs(path.join(CAPTURAS, libro.suggestedFilename()));
  // informe PDF: se genera la vista de impresión
  await pagina.evaluate(() => { window.print = () => { window.__impreso = true; }; });
  await pagina.click('#btn-pdf');
  await pagina.selectOption('#c-periodo', String(new Date().getFullYear()));
  await pagina.click('.modal button[type=submit]');
  await pagina.waitForFunction(() => window.__impreso === true);
  afirmar(await pagina.locator('#informe table').count() >= 3, 'informe con tablas');
  if (CAPTURAS) {
    await pagina.emulateMedia({ media: 'print' });
    await pagina.evaluate(() => document.body.classList.add('imprimiendo'));
    await pagina.pdf({ path: path.join(CAPTURAS, 'informe.pdf'), format: 'A4', printBackground: true });
    await pagina.emulateMedia({ media: 'screen' });
  }

  // en móvil
  await pagina.setViewportSize({ width: 390, height: 844 });
  await pagina.goto(base + 'index.html');
  await pagina.waitForSelector('#grilla-plantilla .jugador');
  await foto('7-movil');

  await navegador.close();
  servidor.close();
  if (errores.length) { console.error('Errores en la consola:\n' + errores.join('\n')); process.exit(1); }
  console.log('OK: sitio, portal del socio y panel funcionan.');
})().catch(e => { console.error(e); servidor.close(); process.exit(1); });
