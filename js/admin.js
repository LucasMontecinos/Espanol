// Panel de administración del Municipal Español de Talca.
// Roles: 'administrador' ve todo (finanzas incluidas); 'editor' solo lo deportivo y el sitio.
import {
  iniciar, DEMO, alCambiarUsuario, entrar, salir, rolDe, listar, obtener, guardar, borrar,
  config, marcarCuota, crearUsuarioPanel, enviarEnlaceSocio, reiniciarDemo, historiaBase, plantillasBase,
} from './datos.js';
import {
  esc, clp, hoy, periodoActual, periodoDe, nombrePeriodo, periodosDelAnio, MESES, MESES_CORTOS,
  fechaNum, reducirImagen, iniciales, avisar, periodosEntre,
} from './util.js';
import { descargarExcel, imprimirInforme } from './exportar.js';

const $ = id => document.getElementById(id);
const caja = () => $('seccion');
let ROL = null;
const esAdmin = () => ROL === 'administrador';

export const CATEGORIAS_GASTO = ['Balones e implementación', 'Alimentación', 'Viajes', 'Alojamiento', 'Pago staff',
  'Arbitraje e inscripciones', 'Arriendo (contrato)', 'Agua', 'Luz', 'Gas', 'Internet y teléfono',
  'Salud y kinesiología', 'Indumentaria', 'Publicidad y difusión', 'Trámites y comisiones', 'Otros'];
const ESTADOS_GASTO = [['pagado', 'Pagado'], ['por pagar', 'Por pagar']];

// ───────────────────────── formulario genérico en un modal ─────────────────────────
// campos: [{ k, label, tipo: text|number|date|month|time|select|textarea|img|checkbox|email|password, opciones, ancho, req, ayuda }]
function formulario(titulo, campos, valores = {}) {
  return new Promise(resolve => {
    const velo = document.createElement('div');
    velo.className = 'velo';
    const control = c => {
      const v = valores[c.k] ?? c.def ?? '';
      const comunes = `id="c-${c.k}" name="${c.k}" ${c.req ? 'required' : ''}`;
      switch (c.tipo) {
        case 'select':
          return `<select ${comunes}>${c.opciones.map(o => {
            const [val, txt] = Array.isArray(o) ? o : [o, o];
            return `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(txt)}</option>`;
          }).join('')}</select>`;
        case 'textarea': return `<textarea ${comunes} rows="${c.filas || 3}">${esc(v)}</textarea>`;
        case 'checkbox': return `<label style="display:flex;gap:.5rem;align-items:center;font-weight:500"><input type="checkbox" ${comunes} style="width:auto" ${v ? 'checked' : ''}> ${esc(c.texto || '')}</label>`;
        case 'img': return `<input type="file" accept="image/*" ${comunes.replace('required', '')}>
          <img class="vista-img ${v ? '' : 'oculto'}" id="v-${c.k}" src="${esc(v)}" alt="">
          ${v ? `<label style="font-weight:500;display:flex;gap:.4rem;align-items:center;margin-top:.3rem"><input type="checkbox" id="q-${c.k}" style="width:auto"> Quitar imagen</label>` : ''}`;
        default:
          return `<input type="${c.tipo || 'text'}" ${comunes} value="${esc(v)}" ${c.tipo === 'number' ? 'step="any" min="0"' : ''} ${c.placeholder ? `placeholder="${esc(c.placeholder)}"` : ''}>`;
      }
    };
    velo.innerHTML = `<form class="modal" novalidate>
      <h2>${esc(titulo)}</h2>
      <div class="campos">${campos.map(c => `<div class="${c.ancho || ['textarea', 'img'].includes(c.tipo) ? 'ancho' : ''}">
        ${c.tipo === 'checkbox' ? '' : `<label for="c-${c.k}">${esc(c.label)}${c.req ? ' *' : ''}</label>`}${control(c)}
        ${c.ayuda ? `<p class="ayuda">${esc(c.ayuda)}</p>` : ''}</div>`).join('')}</div>
      <div class="pie"><button type="button" class="btn sec" data-cancelar>Cancelar</button><button class="btn" type="submit">Guardar</button></div>
    </form>`;
    document.body.appendChild(velo);
    const form = velo.querySelector('form');
    const imgs = {};
    for (const c of campos.filter(c => c.tipo === 'img')) {
      form.querySelector(`#c-${c.k}`).onchange = async e => {
        const f = e.target.files[0];
        if (!f) return;
        imgs[c.k] = await reducirImagen(f, c.max || 1200, .8);
        const vista = form.querySelector(`#v-${c.k}`);
        vista.src = imgs[c.k]; vista.classList.remove('oculto');
      };
    }
    const cerrar = r => { velo.remove(); resolve(r); };
    velo.querySelector('[data-cancelar]').onclick = () => cerrar(null);
    velo.onclick = e => { if (e.target === velo) cerrar(null); };
    form.querySelector('input,select,textarea')?.focus();
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const out = {};
      for (const c of campos) {
        const el = form.querySelector(`#c-${c.k}`);
        if (c.tipo === 'img') {
          if (imgs[c.k]) out[c.k] = imgs[c.k];
          else if (form.querySelector(`#q-${c.k}`)?.checked) out[c.k] = '';
          else out[c.k] = valores[c.k] || '';
        } else if (c.tipo === 'checkbox') out[c.k] = el.checked;
        else if (c.tipo === 'number') out[c.k] = el.value === '' ? '' : Number(el.value);
        else out[c.k] = el.value.trim();
      }
      cerrar(out);
    };
  });
}

const confirmar = texto => Promise.resolve(confirm(texto));

function cabecera(titulo, herramientas = '') {
  return `<div class="cabecera"><h1>${esc(titulo)}</h1><div class="herramientas">${herramientas}</div></div>`;
}

function selectorAnio(id, anio) {
  const actual = new Date().getFullYear();
  const anios = [];
  for (let a = actual + 1; a >= actual - 5; a--) anios.push(a);
  return `<select class="chico" id="${id}">${anios.map(a => `<option ${a === anio ? 'selected' : ''}>${a}</option>`).join('')}</select>`;
}

function selectorMes(id, periodo, conTodo = true) {
  const anio = periodo.slice(0, 4);
  return `<select class="chico" id="${id}">
    ${conTodo ? `<option value="${anio}" ${periodo.length === 4 ? 'selected' : ''}>Todo ${anio}</option>` : ''}
    ${periodosDelAnio(anio).map(p => `<option value="${p}" ${p === periodo ? 'selected' : ''}>${nombrePeriodo(p)}</option>`).join('')}
  </select>`;
}

const fotoMini = (src, nombre) => src
  ? `<img class="mini-foto" src="${esc(src)}" alt="">`
  : `<span class="mini-foto">${esc(iniciales(nombre))}</span>`;

// ───────────────────────── Resumen ─────────────────────────
const estado = { anioResumen: new Date().getFullYear(), periodoGastos: periodoActual(), periodoIngresos: periodoActual(), periodoSueldos: periodoActual(), anioSocios: new Date().getFullYear() };

async function calcularResumen(anio) {
  const [gastos, ingresos, cuotas, sueldos] = await Promise.all([listar('gastos'), listar('ingresos'), listar('pagosCuota'), listar('pagosSueldo')]);
  const meses = periodosDelAnio(anio).map(p => {
    const sum = (lista, f) => lista.filter(f).reduce((s, x) => s + (Number(x.monto) || 0), 0);
    const auspicios = sum(ingresos, x => periodoDe(x.fecha) === p);
    const cuotasM = sum(cuotas, x => x.periodo === p);
    const variables = sum(gastos, x => periodoDe(x.fecha) === p);
    const sueldosM = sum(sueldos, x => x.periodo === p && x.pagado !== false);
    return { p, auspicios, cuotas: cuotasM, ingresos: auspicios + cuotasM, variables, sueldos: sueldosM, gastos: variables + sueldosM };
  });
  const tot = k => meses.reduce((s, m) => s + m[k], 0);
  const balance = tot('ingresos') - tot('gastos');

  const porCat = {};
  for (const g of gastos.filter(g => String(g.fecha).startsWith(anio))) porCat[g.categoria || 'Otros'] = (porCat[g.categoria || 'Otros'] || 0) + (Number(g.monto) || 0);
  if (tot('sueldos')) porCat['Sueldos jugadores'] = tot('sueldos');
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const porPagar = gastos.filter(g => g.estado === 'por pagar').reduce((s, g) => s + (Number(g.monto) || 0), 0);
  return { anio, meses, tot, balance, cats, porPagar, gastos, ingresos, cuotas, sueldos };
}

async function verResumen() {
  const anio = estado.anioResumen;
  const { meses, tot, balance, cats, porPagar } = await calcularResumen(anio);
  const maxCat = Math.max(1, ...cats.map(c => c[1]));

  caja().innerHTML = cabecera('Resumen de gastos e ingresos', `${selectorAnio('anio-resumen', anio)}
    <button class="btn sec" id="btn-excel">Exportar Excel</button><button class="btn" id="btn-pdf">Informe PDF</button>`) + `
    <div class="cifras">
      <div class="cifra"><div class="l"><span class="marca-serie" style="background:var(--series-1)"></span>Ingresos ${anio}</div><div class="n">${clp(tot('ingresos'))}</div><div class="desc">Auspicios ${clp(tot('auspicios'))} · Cuotas ${clp(tot('cuotas'))}</div></div>
      <div class="cifra"><div class="l"><span class="marca-serie" style="background:var(--series-2)"></span>Gastos ${anio}</div><div class="n">${clp(tot('gastos'))}</div><div class="desc">Variables ${clp(tot('variables'))} · Sueldos ${clp(tot('sueldos'))}</div></div>
      <div class="cifra"><div class="l">Balance ${anio}</div><div class="n ${balance < 0 ? 'neg' : 'pos'}">${balance < 0 ? '−' : ''}${clp(Math.abs(balance))}</div><div class="desc">${balance < 0 ? 'Déficit' : 'Superávit'}</div></div>
      <div class="cifra"><div class="l">Cuentas por pagar</div><div class="n ${porPagar ? 'neg' : ''}">${clp(porPagar)}</div><div class="desc">Gastos marcados «Por pagar»</div></div>
    </div>
    <div class="tarjeta">
      <h2>Ingresos y gastos por mes</h2>
      <div class="leyenda"><span style="--c:var(--series-1)">Ingresos</span><span style="--c:var(--series-2)">Gastos</span></div>
      <div class="grafico" id="grafico"></div>
    </div>
    <div class="tabla-wrap" style="margin-bottom:1rem"><table>
      <thead><tr><th>Mes</th><th class="num">Auspicios</th><th class="num">Cuotas socios</th><th class="num">Total ingresos</th><th class="num">Gastos variables</th><th class="num">Sueldos</th><th class="num">Total gastos</th><th class="num">Balance</th></tr></thead>
      <tbody>${meses.map(m => `<tr>
        <td>${MESES[+m.p.slice(5) - 1]}</td><td class="num">${clp(m.auspicios)}</td><td class="num">${clp(m.cuotas)}</td><td class="num"><b>${clp(m.ingresos)}</b></td>
        <td class="num">${clp(m.variables)}</td><td class="num">${clp(m.sueldos)}</td><td class="num"><b>${clp(m.gastos)}</b></td>
        <td class="num" style="color:${m.ingresos - m.gastos < 0 ? 'var(--critical)' : '#0a7d1c'}"><b>${m.ingresos - m.gastos < 0 ? '−' : ''}${clp(Math.abs(m.ingresos - m.gastos))}</b></td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total</td><td class="num">${clp(tot('auspicios'))}</td><td class="num">${clp(tot('cuotas'))}</td><td class="num">${clp(tot('ingresos'))}</td><td class="num">${clp(tot('variables'))}</td><td class="num">${clp(tot('sueldos'))}</td><td class="num">${clp(tot('gastos'))}</td><td class="num">${balance < 0 ? '−' : ''}${clp(Math.abs(balance))}</td></tr></tfoot>
    </table></div>
    <div class="tarjeta"><h2>Gastos por categoría (${anio})</h2>
      <div class="barras-cat">${cats.map(([c, v]) => `<div class="barra-cat"><span>${esc(c)}</span><div class="riel"><div style="width:${(v / maxCat * 100).toFixed(1)}%"></div></div><span class="num" style="text-align:right">${clp(v)}</span></div>`).join('') || '<div class="vacio">Sin gastos este año.</div>'}</div>
    </div>`;
  $('anio-resumen').onchange = e => { estado.anioResumen = +e.target.value; verResumen(); };
  $('btn-excel').onclick = () => exportarTodo(anio);
  $('btn-pdf').onclick = () => informePDF(anio);
  dibujarGrafico($('grafico'), meses);
}

const filaGasto = g => ({ Fecha: fechaNum(g.fecha), Tipo: g.categoria || 'Otros', Asunto: g.asunto || '', Descripción: g.descripcion || '',
  Proveedor: g.proveedor || '', Documento: g.documento || '', Estado: g.estado === 'por pagar' ? 'Por pagar' : 'Pagado', Monto: Number(g.monto) || 0 });
const filaIngreso = i => ({ Fecha: fechaNum(i.fecha), Auspiciador: i.auspiciador || '', Asunto: i.asunto || '', Descripción: i.descripcion || '', Monto: Number(i.monto) || 0 });
const deAnio = (lista, anio, campo = 'fecha') => lista.filter(x => String(x[campo] || '').startsWith(anio))
  .sort((a, b) => String(a[campo]).localeCompare(String(b[campo])));

/** Libro Excel con todo el año: resumen, ingresos, gastos, sueldos, contratos, socios y cuotas. */
async function exportarTodo(anio) {
  avisar('Preparando Excel…');
  const r = await calcularResumen(anio);
  const [plantilla, contratos, socios] = await Promise.all([listar('plantilla'), listar('jugadores_sueldo'), listar('socios')]);
  const nombreJug = Object.fromEntries(plantilla.map(j => [j.id, j.nombre]));
  const nombreSoc = Object.fromEntries(socios.map(x => [x.id, x.nombre]));
  await descargarExcel(`Español Talca - Finanzas ${anio}`, [
    { nombre: 'Resumen mensual', filas: [...r.meses.map(m => ({
      Mes: nombrePeriodo(m.p), Auspicios: m.auspicios, 'Cuotas socios': m.cuotas, 'Total ingresos': m.ingresos,
      'Gastos variables': m.variables, Sueldos: m.sueldos, 'Total gastos': m.gastos, Balance: m.ingresos - m.gastos })),
      { Mes: 'TOTAL', Auspicios: r.tot('auspicios'), 'Cuotas socios': r.tot('cuotas'), 'Total ingresos': r.tot('ingresos'),
        'Gastos variables': r.tot('variables'), Sueldos: r.tot('sueldos'), 'Total gastos': r.tot('gastos'), Balance: r.balance }] },
    { nombre: 'Gastos por categoría', filas: r.cats.map(([c, v]) => ({ Categoría: c, Total: v })) },
    { nombre: 'Ingresos', filas: deAnio(r.ingresos, anio).map(filaIngreso) },
    { nombre: 'Gastos', filas: deAnio(r.gastos, anio).map(filaGasto) },
    { nombre: 'Sueldos pagados', filas: deAnio(r.sueldos, anio, 'periodo').map(x => ({ Mes: nombrePeriodo(x.periodo), Jugador: nombreJug[x.jugadorId] || x.nombre || x.jugadorId, 'Fecha de pago': fechaNum(x.fecha), Monto: Number(x.monto) || 0 })) },
    { nombre: 'Contratos jugadores', filas: plantilla.map(j => filaContrato(j, contratos.find(c => c.id === j.id), r.sueldos)) },
    { nombre: 'Cuotas socios', filas: deAnio(r.cuotas, anio, 'periodo').map(x => ({ Mes: nombrePeriodo(x.periodo), Socio: nombreSoc[x.socioId] || x.email, Correo: x.email, Medio: x.medio || 'manual', 'Fecha de pago': fechaNum(x.fecha), Monto: Number(x.monto) || 0 })) },
    { nombre: 'Socios', filas: socios.map(x => ({ Nombre: x.nombre, Correo: x.email, RUT: x.rut || '', Teléfono: x.telefono || '', 'Socio desde': nombrePeriodo(x.desde), Estado: x.activo === false ? 'Inactivo' : 'Activo' })) },
  ]);
}

/** Informe para reuniones de directiva: año completo o un mes. */
async function informePDF(anio) {
  const v = await formulario('Informe PDF para la reunión', [
    { k: 'periodo', label: 'Periodo', tipo: 'select', ancho: true, opciones: [[String(anio), `Año ${anio} completo`], ...periodosDelAnio(anio).map(p => [p, nombrePeriodo(p)])] },
    { k: 'detalle', label: '', tipo: 'checkbox', texto: 'Incluir el detalle de cada ingreso y gasto', def: true },
  ], { periodo: String(anio) === periodoActual().slice(0, 4) ? periodoActual() : String(anio) });
  if (!v) return;
  const r = await calcularResumen(anio);
  const per = v.periodo;
  const esMes = per.length === 7;
  const meses = esMes ? r.meses.filter(m => m.p === per) : r.meses;
  const sum = k => meses.reduce((s, m) => s + m[k], 0);
  const bal = sum('ingresos') - sum('gastos');
  const ingresos = deAnio(r.ingresos, per);
  const gastos = deAnio(r.gastos, per);
  const porCat = {};
  for (const g of gastos) porCat[g.categoria || 'Otros'] = (porCat[g.categoria || 'Otros'] || 0) + (Number(g.monto) || 0);
  if (sum('sueldos')) porCat['Sueldos jugadores'] = sum('sueldos');
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const totalCats = cats.reduce((s, c) => s + c[1], 0) || 1;
  const porPagar = gastos.filter(g => g.estado === 'por pagar');
  const [socios] = await Promise.all([listar('socios')]);
  const activos = socios.filter(x => x.activo !== false);
  const pMes = esMes ? per : (per === periodoActual().slice(0, 4) ? periodoActual() : per + '-12');
  const alDia = activos.filter(x => r.cuotas.some(c => c.socioId === x.id && c.periodo === pMes)).length;
  const signo = n => (n < 0 ? '−' : '') + clp(Math.abs(n));
  const tablaMov = (filas, cols) => `<table><thead><tr>${cols.map(c => `<th${c[2] ? ' style="text-align:right"' : ''}>${c[0]}</th>`).join('')}</tr></thead>
    <tbody>${filas.map(f => `<tr>${cols.map(c => `<td${c[2] ? ' style="text-align:right"' : ''}>${c[1](f)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}">Sin registros</td></tr>`}</tbody></table>`;

  const cuerpo = `
    <div class="inf-cifras">
      <div>Ingresos<b>${clp(sum('ingresos'))}</b></div><div>Gastos<b>${clp(sum('gastos'))}</b></div>
      <div>Balance<b style="color:${bal < 0 ? '#b3121a' : '#0a7d1c'}">${signo(bal)}</b></div>
      <div>Socios al día (${esc(nombrePeriodo(pMes))})<b>${alDia} de ${activos.length}</b></div>
    </div>
    ${esMes ? '' : `<h2>Ingresos y gastos por mes</h2><div class="leyenda"><span style="--c:var(--series-1)">Ingresos</span><span style="--c:var(--series-2)">Gastos</span></div><div class="grafico" id="inf-grafico"></div>`}
    <h2>Resumen ${esMes ? 'del mes' : 'mensual'}</h2>
    <table><thead><tr><th>Mes</th><th style="text-align:right">Auspicios</th><th style="text-align:right">Cuotas</th><th style="text-align:right">Ingresos</th><th style="text-align:right">Gastos var.</th><th style="text-align:right">Sueldos</th><th style="text-align:right">Gastos</th><th style="text-align:right">Balance</th></tr></thead>
      <tbody>${meses.map(m => `<tr><td>${esc(nombrePeriodo(m.p))}</td><td style="text-align:right">${clp(m.auspicios)}</td><td style="text-align:right">${clp(m.cuotas)}</td><td style="text-align:right"><b>${clp(m.ingresos)}</b></td><td style="text-align:right">${clp(m.variables)}</td><td style="text-align:right">${clp(m.sueldos)}</td><td style="text-align:right"><b>${clp(m.gastos)}</b></td><td style="text-align:right">${signo(m.ingresos - m.gastos)}</td></tr>`).join('')}</tbody>
      ${esMes ? '' : `<tfoot><tr><td>Total</td><td style="text-align:right">${clp(sum('auspicios'))}</td><td style="text-align:right">${clp(sum('cuotas'))}</td><td style="text-align:right">${clp(sum('ingresos'))}</td><td style="text-align:right">${clp(sum('variables'))}</td><td style="text-align:right">${clp(sum('sueldos'))}</td><td style="text-align:right">${clp(sum('gastos'))}</td><td style="text-align:right">${signo(bal)}</td></tr></tfoot>`}
    </table>
    <h2>Gastos por categoría</h2>
    ${tablaMov(cats, [['Categoría', c => esc(c[0])], ['%', c => Math.round(c[1] / totalCats * 100) + '%', 1], ['Total', c => clp(c[1]), 1]])}
    ${porPagar.length ? `<h2>Cuentas por pagar</h2>${tablaMov(porPagar, [['Fecha', g => esc(fechaNum(g.fecha))], ['Tipo', g => esc(g.categoria)], ['Asunto', g => esc(g.asunto)], ['Proveedor', g => esc(g.proveedor || '')], ['Monto', g => clp(g.monto), 1]])}` : ''}
    ${v.detalle ? `
      <h2>Detalle de ingresos</h2>${tablaMov(ingresos, [['Fecha', i => esc(fechaNum(i.fecha))], ['Auspiciador', i => esc(i.auspiciador)], ['Asunto', i => esc(i.asunto)], ['Monto', i => clp(i.monto), 1]])}
      <h2>Detalle de gastos</h2>${tablaMov(gastos, [['Fecha', g => esc(fechaNum(g.fecha))], ['Tipo', g => esc(g.categoria)], ['Asunto', g => esc(g.asunto)], ['Estado', g => g.estado === 'por pagar' ? 'Por pagar' : 'Pagado'], ['Monto', g => clp(g.monto), 1]])}` : ''}`;
  imprimirInforme(`Informe financiero ${esMes ? nombrePeriodo(per) : 'año ' + per}`, 'Municipal Español de Talca · Directiva', cuerpo);
  const g = document.getElementById('inf-grafico');
  if (g) { dibujarGrafico(g, meses); g.querySelector('.tooltip')?.remove(); }
}

/** Barras agrupadas ingresos/gastos por mes, con tooltip al pasar el mouse. */
function dibujarGrafico(cont, meses) {
  const W = 900, H = 280, iz = 64, ab = 26, ar = 10;
  const max = Math.max(100000, ...meses.flatMap(m => [m.ingresos, m.gastos]));
  const paso = Math.pow(10, Math.floor(Math.log10(max)));
  const tope = Math.ceil(max / paso) * paso;
  const y = v => ar + (H - ar - ab) * (1 - v / tope);
  const ancho = (W - iz) / 12;
  const bw = Math.min(26, (ancho - 14) / 2);
  const corto = v => v >= 1e6 ? `$${(v / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 })}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${v}`;
  const barra = (x, v, color) => {
    if (!v) return '';
    const h = H - ab - y(v), r = Math.min(4, h);
    return `<path d="M${x},${H - ab} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + bw - r} Q${x + bw},${y(v)} ${x + bw},${y(v) + r} V${H - ab} Z" fill="${color}"/>`;
  };
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ingresos y gastos por mes">`;
  for (let i = 0; i <= 4; i++) {
    const v = tope * i / 4;
    svg += `<line class="grilla-l" x1="${iz}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="eje" x="${iz - 8}" y="${y(v) + 4}" text-anchor="end">${corto(v)}</text>`;
  }
  meses.forEach((m, i) => {
    const x0 = iz + i * ancho + (ancho - (bw * 2 + 2)) / 2;
    svg += barra(x0, m.ingresos, 'var(--series-1)') + barra(x0 + bw + 2, m.gastos, 'var(--series-2)');
    svg += `<text class="eje" x="${iz + i * ancho + ancho / 2}" y="${H - 8}" text-anchor="middle">${MESES_CORTOS[i]}</text>`;
    svg += `<rect data-i="${i}" x="${iz + i * ancho}" y="0" width="${ancho}" height="${H - ab}" fill="transparent"/>`;
  });
  svg += '</svg>';
  cont.innerHTML = svg + '<div class="tooltip oculto"></div>';
  const tip = cont.querySelector('.tooltip');
  cont.querySelector('svg').addEventListener('mousemove', e => {
    const i = e.target.dataset?.i;
    if (i === undefined) { tip.classList.add('oculto'); return; }
    const m = meses[i];
    const caja = cont.getBoundingClientRect();
    tip.innerHTML = `<b>${MESES[i]}</b><br>Ingresos: ${clp(m.ingresos)}<br>Gastos: ${clp(m.gastos)}<br>Balance: ${clp(m.ingresos - m.gastos)}`;
    tip.style.left = (e.clientX - caja.left) + 'px';
    tip.style.top = (e.clientY - caja.top) + 'px';
    tip.classList.remove('oculto');
  });
  cont.querySelector('svg').addEventListener('mouseleave', () => tip.classList.add('oculto'));
}

// ───────────────────────── Gastos e ingresos ─────────────────────────
const CAMPOS_GASTO = [
  { k: 'fecha', label: 'Fecha', tipo: 'date', req: true },
  { k: 'categoria', label: 'Tipo de gasto', tipo: 'select', opciones: CATEGORIAS_GASTO },
  { k: 'asunto', label: 'Asunto', req: true, ancho: true, placeholder: 'Ej: Bus a Valdivia · Cuenta de luz marzo · Arriendo gimnasio' },
  { k: 'descripcion', label: 'Descripción', tipo: 'textarea' },
  { k: 'proveedor', label: 'Proveedor / empresa', placeholder: 'Ej: CGE, Aguas Nuevo Sur' },
  { k: 'documento', label: 'N° boleta, factura o contrato' },
  { k: 'monto', label: 'Monto ($)', tipo: 'number', req: true },
  { k: 'estado', label: 'Estado', tipo: 'select', opciones: ESTADOS_GASTO },
];
const CAMPO_REPETIR = { k: 'repetir', label: 'Repetir cada mes (contratos y cuentas fijas)', tipo: 'number', ancho: true,
  ayuda: 'Ej: un arriendo de 10 meses → 10. Crea un gasto por mes con la misma fecha del mes. Déjalo vacío para un gasto único.' };
const CAMPOS_INGRESO = [
  { k: 'fecha', label: 'Fecha', tipo: 'date', req: true },
  { k: 'auspiciador', label: 'Nombre del auspiciador', req: true },
  { k: 'asunto', label: 'Asunto', req: true, ancho: true, placeholder: 'Ej: Auspicio mensual camiseta' },
  { k: 'descripcion', label: 'Descripción', tipo: 'textarea' },
  { k: 'monto', label: 'Monto ($)', tipo: 'number', req: true },
];

async function verMovimientos(tipo) {
  const esGasto = tipo === 'gastos';
  const clave = esGasto ? 'periodoGastos' : 'periodoIngresos';
  const periodo = estado[clave];
  const campos = esGasto ? CAMPOS_GASTO : CAMPOS_INGRESO;
  const todos = await listar(tipo);
  const lista = todos.filter(x => String(x.fecha || '').startsWith(periodo)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const total = lista.reduce((s, x) => s + (Number(x.monto) || 0), 0);
  const porPagar = lista.filter(x => x.estado === 'por pagar').reduce((s, x) => s + (Number(x.monto) || 0), 0);
  const filtroCat = esGasto ? `<select class="chico" id="f-cat"><option value="">Todas las categorías</option>${CATEGORIAS_GASTO.map(c => `<option>${esc(c)}</option>`).join('')}</select>` : '';

  caja().innerHTML = cabecera(esGasto ? 'Gastos' : 'Ingresos de auspiciadores',
    `${selectorMes('f-periodo', periodo)}${filtroCat}<button class="btn sec" id="btn-excel">Excel</button><button class="btn" id="btn-nuevo">+ ${esGasto ? 'Nuevo gasto' : 'Nuevo ingreso'}</button>`) + `
    <div class="cifras"><div class="cifra"><div class="l">Total ${periodo.length === 4 ? periodo : nombrePeriodo(periodo)}</div><div class="n" id="total-mov">${clp(total)}</div></div>
    <div class="cifra"><div class="l">Registros</div><div class="n" id="n-mov">${lista.length}</div></div>
    ${esGasto ? `<div class="cifra"><div class="l">Por pagar</div><div class="n ${porPagar ? 'neg' : ''}">${clp(porPagar)}</div></div>` : ''}</div>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Fecha</th>${esGasto ? '<th>Tipo</th>' : '<th>Auspiciador</th>'}<th>Asunto</th><th class="num">Monto</th><th></th></tr></thead>
      <tbody id="cuerpo-mov"></tbody>
    </table></div>`;

  const pintar = () => {
    const cat = $('f-cat')?.value || '';
    const filas = lista.filter(x => !cat || x.categoria === cat);
    $('total-mov').textContent = clp(filas.reduce((s, x) => s + (Number(x.monto) || 0), 0));
    $('n-mov').textContent = filas.length;
    $('cuerpo-mov').innerHTML = filas.map(x => `<tr>
      <td>${esc(fechaNum(x.fecha))}</td>
      <td>${esGasto ? `<span class="chip">${esc(x.categoria || 'Otros')}</span>` : `<b>${esc(x.auspiciador)}</b>`}</td>
      <td>${esc(x.asunto)}${x.descripcion ? `<div class="desc">${esc(x.descripcion)}</div>` : ''}
        ${x.proveedor || x.documento ? `<div class="desc">${esc([x.proveedor, x.documento && 'N° ' + x.documento].filter(Boolean).join(' · '))}</div>` : ''}</td>
      <td class="num"><b>${clp(x.monto)}</b>${esGasto ? `<div><button class="estado ${x.estado === 'por pagar' ? 'pend' : 'ok'}" data-estado="${x.id}" title="Clic para cambiar">${x.estado === 'por pagar' ? '● Por pagar' : '✓ Pagado'}</button></div>` : ''}</td>
      <td class="acc"><button class="btn sec peq" data-editar="${x.id}">Editar</button> <button class="btn peligro peq" data-borrar="${x.id}">Borrar</button></td>
    </tr>`).join('') || `<tr><td colspan="5" class="vacio">Sin registros en este periodo.</td></tr>`;
  };
  pintar();
  $('f-cat') && ($('f-cat').onchange = pintar);
  $('f-periodo').onchange = e => { estado[clave] = e.target.value; verMovimientos(tipo); };
  $('btn-excel').onclick = () => {
    const cat = $('f-cat')?.value || '';
    const filas = lista.filter(x => !cat || x.categoria === cat).map(esGasto ? filaGasto : filaIngreso);
    const nombre = `${esGasto ? 'Gastos' : 'Ingresos'} ${periodo.length === 4 ? periodo : nombrePeriodo(periodo)}${cat ? ' - ' + cat : ''}`;
    descargarExcel(`Español Talca - ${nombre}`, [{ nombre: esGasto ? 'Gastos' : 'Ingresos', filas }]);
  };
  $('btn-nuevo').onclick = async () => {
    const fechaDef = periodo.length === 7 && periodo !== periodoActual() ? periodo + '-01' : hoy();
    const v = await formulario(esGasto ? 'Nuevo gasto' : 'Nuevo ingreso', esGasto ? [...campos, CAMPO_REPETIR] : campos,
      { fecha: fechaDef, categoria: CATEGORIAS_GASTO[0], estado: 'pagado' });
    if (!v) return;
    const veces = Math.min(36, Math.max(1, Math.round(Number(v.repetir) || 1)));
    delete v.repetir;
    for (let i = 0; i < veces; i++) {
      const fecha = i ? sumarMeses(v.fecha, i) : v.fecha;
      const extra = veces > 1 ? { descripcion: [v.descripcion, `Mes ${i + 1} de ${veces}`].filter(Boolean).join(' · '),
        estado: fecha > hoy() ? 'por pagar' : v.estado } : {};
      await guardar(tipo, null, { ...v, fecha, ...extra });
    }
    avisar(veces > 1 ? `${veces} gastos mensuales creados` : 'Guardado');
    verMovimientos(tipo);
  };
  caja().onclick = async e => {
    const d = e.target.closest('button')?.dataset || {};
    if (d.estado) {
      const x = lista.find(y => y.id === d.estado);
      await guardar(tipo, x.id, { estado: x.estado === 'por pagar' ? 'pagado' : 'por pagar' });
      return verMovimientos(tipo);
    }
    const id = d.editar || d.borrar;
    if (!id) return;
    const x = lista.find(y => y.id === id);
    if (d.editar) {
      const v = await formulario('Editar', campos, x);
      if (!v) return;
      await guardar(tipo, id, v);
    } else {
      if (!await confirmar(`¿Borrar "${x.asunto}" por ${clp(x.monto)}?`)) return;
      await borrar(tipo, id);
    }
    avisar('Listo');
    verMovimientos(tipo);
  };
}

/** Misma fecha (día) N meses después; si el día no existe, el último del mes. */
function sumarMeses(fecha, n) {
  const [a, m, d] = fecha.split('-').map(Number);
  const ultimo = new Date(a, m - 1 + n + 1, 0).getDate();
  const f = new Date(a, m - 1 + n, Math.min(d, ultimo));
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
}

// ───────────────────────── Jugadores (plantilla, proyección y sueldos) ─────────────────────────
/** Datos del contrato de un jugador: meses, total, pagado y saldo. */
function contratoDe(c = {}, pagos = [], jugadorId) {
  const sueldo = Number(c.sueldo) || 0;
  const meses = c.contratoDesde && c.contratoHasta && c.contratoHasta >= c.contratoDesde ? periodosEntre(c.contratoDesde, c.contratoHasta) : [];
  const total = sueldo * meses.length;
  const pagado = pagos.filter(p => p.jugadorId === jugadorId && p.pagado !== false).reduce((s, p) => s + (Number(p.monto) || 0), 0);
  return { sueldo, meses, total, pagado, saldo: Math.max(0, total - pagado), desde: c.contratoDesde, hasta: c.contratoHasta };
}
const rangoContrato = k => k.meses.length ? `${MESES_CORTOS[+k.desde.slice(5) - 1]} ${k.desde.slice(2, 4)} – ${MESES_CORTOS[+k.hasta.slice(5) - 1]} ${k.hasta.slice(2, 4)}` : '';
function filaContrato(j, c, pagos) {
  const k = contratoDe(c, pagos, j.id);
  return { Nombre: j.nombre, Número: j.numero ?? '', Posición: j.posicion || '', Categoría: j.categoria === 'proyeccion' ? 'Proyección' : 'Primer equipo',
    'Sueldo mensual': k.sueldo, Desde: nombrePeriodo(k.desde), Hasta: nombrePeriodo(k.hasta), Meses: k.meses.length,
    'Total contrato': k.total, 'Total pagado': k.pagado, 'Saldo por pagar': k.saldo };
}

const CAMPOS_JUGADOR = () => [
  { k: 'nombre', label: 'Nombre completo', req: true, ancho: true },
  { k: 'numero', label: 'Número', tipo: 'number' },
  { k: 'posicion', label: 'Posición', tipo: 'select', opciones: ['Base', 'Escolta', 'Alero', 'Ala-pívot', 'Pívot', 'Entrenador', 'Cuerpo técnico'] },
  { k: 'categoria', label: 'Categoría', tipo: 'select', opciones: [['primer', 'Primer equipo'], ['proyeccion', 'Proyección (menores)']] },
  { k: 'nacimiento', label: 'Fecha de nacimiento', tipo: 'date' },
  ...(esAdmin() ? [
    { k: 'sueldo', label: 'Sueldo mensual ($)', tipo: 'number', ancho: true, ayuda: 'Privado: solo lo ven los administradores.' },
    { k: 'contratoDesde', label: 'Contrato desde (mes)', tipo: 'month' },
    { k: 'contratoHasta', label: 'Contrato hasta (mes)', tipo: 'month', ayuda: 'Los meses que estará en el club. Con esto se calcula el total de su pago.' },
  ] : []),
  { k: 'foto', label: 'Foto', tipo: 'img', max: 600 },
];

async function verJugadores() {
  const periodo = estado.periodoSueldos;
  const [plantilla, sueldos, pagos] = await Promise.all([
    listar('plantilla'),
    esAdmin() ? listar('jugadores_sueldo') : [],
    esAdmin() ? listar('pagosSueldo') : [],
  ]);
  const sueldoDe = Object.fromEntries(sueldos.map(s => [s.id, Number(s.sueldo) || 0]));
  const contrato = Object.fromEntries(sueldos.map(s => [s.id, contratoDe(s, pagos, s.id)]));
  const enContrato = id => { const k = contrato[id]; return !k?.meses.length || k.meses.includes(periodo); };
  const pagoDe = Object.fromEntries(pagos.filter(p => p.periodo === periodo).map(p => [p.jugadorId, p]));
  const orden = (a, b) => (a.categoria === 'proyeccion') - (b.categoria === 'proyeccion') || (Number(a.numero) || 999) - (Number(b.numero) || 999);
  const lista = plantilla.sort(orden);
  const conSueldo = lista.filter(j => sueldoDe[j.id] && enContrato(j.id));
  const totContratos = Object.values(contrato).reduce((s, k) => s + k.total, 0);
  const saldoContratos = Object.values(contrato).reduce((s, k) => s + k.saldo, 0);
  const totalSueldos = conSueldo.reduce((s, j) => s + sueldoDe[j.id], 0);
  const pagado = conSueldo.filter(j => pagoDe[j.id]).reduce((s, j) => s + (Number(pagoDe[j.id].monto) || 0), 0);

  caja().innerHTML = cabecera('Jugadores', `${esAdmin() ? selectorMes('f-periodo', periodo, false) + '<button class="btn sec" id="btn-excel">Excel</button>' : ''}<button class="btn" id="btn-nuevo">+ Añadir jugador</button>`) +
    (esAdmin() ? `<div class="cifras">
      <div class="cifra"><div class="l">Planilla de sueldos (${esc(nombrePeriodo(periodo))})</div><div class="n">${clp(totalSueldos)}</div></div>
      <div class="cifra"><div class="l">Pagado</div><div class="n pos">${clp(pagado)}</div></div>
      <div class="cifra"><div class="l">Pendiente del mes</div><div class="n ${totalSueldos - pagado > 0 ? 'neg' : ''}">${clp(Math.max(0, totalSueldos - pagado))}</div></div>
      <div class="cifra"><div class="l">Total contratos</div><div class="n">${clp(totContratos)}</div><div class="desc">Saldo por pagar: <b>${clp(saldoContratos)}</b></div></div>
    </div>` : '') + `
    <div class="tabla-wrap"><table>
      <thead><tr><th></th><th>#</th><th>Nombre</th><th>Posición</th><th>Categoría</th>${esAdmin() ? '<th class="num">Sueldo</th><th>Contrato</th><th class="num">Total contrato</th><th class="num">Pagado / saldo</th><th>Pago del mes</th>' : ''}<th></th></tr></thead>
      <tbody>${lista.map(j => `<tr>
        <td>${fotoMini(j.foto, j.nombre)}</td><td><b>${esc(j.numero ?? '')}</b></td><td><b>${esc(j.nombre)}</b></td><td>${esc(j.posicion || '')}</td>
        <td><span class="chip">${j.categoria === 'proyeccion' ? 'Proyección' : 'Primer equipo'}</span></td>
        ${esAdmin() ? `<td class="num">${sueldoDe[j.id] ? clp(sueldoDe[j.id]) : '—'}</td>
          <td style="white-space:nowrap">${contrato[j.id]?.meses.length ? `${esc(rangoContrato(contrato[j.id]))}<div class="desc">${contrato[j.id].meses.length} meses</div>` : '<span class="desc">Sin fechas</span>'}</td>
          <td class="num">${contrato[j.id]?.total ? clp(contrato[j.id].total) : '—'}</td>
          <td class="num">${contrato[j.id]?.pagado || contrato[j.id]?.total ? `${clp(contrato[j.id].pagado)}<div class="desc">Saldo ${clp(contrato[j.id].saldo)}</div>` : '—'}</td>
          <td>${!enContrato(j.id) && !pagoDe[j.id] ? '<span class="desc">Fuera de contrato</span>' : sueldoDe[j.id] ? (pagoDe[j.id]
            ? `<button class="estado ok" data-pago="${j.id}" title="Pagado el ${esc(fechaNum(pagoDe[j.id].fecha))}. Clic para deshacer.">✓ Pagado</button>`
            : `<button class="estado pend" data-pago="${j.id}" title="Marcar como pagado">● Pendiente</button>`) : ''}</td>` : ''}
        <td class="acc"><button class="btn sec peq" data-editar="${j.id}">Editar</button> <button class="btn peligro peq" data-borrar="${j.id}">Borrar</button></td>
      </tr>`).join('') || `<tr><td colspan="11" class="vacio">Aún no hay jugadores. Añade el primero.</td></tr>`}</tbody>
    </table></div>
    <p class="ayuda">La categoría «Proyección» aparece en la sección de atletas menores del sitio.</p>`;

  $('f-periodo') && ($('f-periodo').onchange = e => { estado.periodoSueldos = e.target.value; verJugadores(); });
  if ($('btn-excel')) $('btn-excel').onclick = () => descargarExcel('Español Talca - Jugadores y contratos', [
    { nombre: 'Contratos', filas: lista.map(j => filaContrato(j, sueldos.find(s => s.id === j.id), pagos)) },
    { nombre: 'Sueldos pagados', filas: pagos.sort((a, b) => a.periodo.localeCompare(b.periodo)).map(p => ({
      Mes: nombrePeriodo(p.periodo), Jugador: lista.find(j => j.id === p.jugadorId)?.nombre || p.nombre || '', 'Fecha de pago': fechaNum(p.fecha), Monto: Number(p.monto) || 0 })) },
  ]);

  const guardarJugador = async (id, v) => {
    const { sueldo, contratoDesde, contratoHasta, ...publico } = v;
    const nuevoId = await guardar('plantilla', id, publico);
    if (esAdmin()) await guardar('jugadores_sueldo', nuevoId, { sueldo: Number(sueldo) || 0, contratoDesde: contratoDesde || '', contratoHasta: contratoHasta || '' });
  };
  $('btn-nuevo').onclick = async () => {
    const v = await formulario('Añadir jugador', CAMPOS_JUGADOR(), { categoria: 'primer', posicion: 'Base', contratoDesde: periodoActual() });
    if (!v) return;
    await guardarJugador(null, v);
    avisar('Jugador añadido');
    verJugadores();
  };
  caja().onclick = async e => {
    const d = e.target.closest('button')?.dataset || {};
    const j = lista.find(x => x.id === (d.editar || d.borrar || d.pago));
    if (!j) return;
    if (d.editar) {
      const c = sueldos.find(s => s.id === j.id) || {};
      const v = await formulario('Editar jugador', CAMPOS_JUGADOR(), { ...j, sueldo: sueldoDe[j.id] || '', contratoDesde: c.contratoDesde || '', contratoHasta: c.contratoHasta || '' });
      if (!v) return;
      await guardarJugador(j.id, v);
    } else if (d.borrar) {
      if (!await confirmar(`¿Borrar a ${j.nombre}? Se mantiene el historial de sueldos pagados.`)) return;
      await borrar('plantilla', j.id);
      if (esAdmin()) await borrar('jugadores_sueldo', j.id);
    } else if (d.pago) {
      const id = `${j.id}_${periodo}`;
      if (pagoDe[j.id]) {
        if (!await confirmar(`¿Quitar el pago de ${nombrePeriodo(periodo)} a ${j.nombre}?`)) return;
        await borrar('pagosSueldo', id);
      } else {
        await guardar('pagosSueldo', id, { jugadorId: j.id, nombre: j.nombre, periodo, monto: sueldoDe[j.id], fecha: hoy(), pagado: true });
      }
    }
    avisar('Listo');
    verJugadores();
  };
}

// ───────────────────────── Socios y cuotas ─────────────────────────
const CAMPOS_SOCIO = [
  { k: 'nombre', label: 'Nombre completo', req: true, ancho: true },
  { k: 'email', label: 'Correo', tipo: 'email', req: true, ayuda: 'Con este correo el socio entra al portal y paga su cuota.' },
  { k: 'rut', label: 'RUT' },
  { k: 'telefono', label: 'Teléfono' },
  { k: 'desde', label: 'Socio desde (mes)', tipo: 'month', req: true },
  { k: 'activo', label: '', tipo: 'checkbox', texto: 'Socio activo', def: true },
];

async function actualizarConteoSocios() {
  const socios = await listar('socios');
  await guardar('sitio', 'config', { sociosActivos: socios.filter(s => s.activo !== false).length });
}

async function verSocios() {
  const anio = estado.anioSocios;
  const [socios, pagos, cfg] = await Promise.all([listar('socios'), listar('pagosCuota'), config()]);
  const cuota = Number(cfg.cuotaMensual) || 0;
  const periodos = periodosDelAnio(anio);
  const pagadoPor = new Map(pagos.map(p => [`${p.socioId}_${p.periodo}`, p]));
  const lista = socios.sort((a, b) => (b.activo !== false) - (a.activo !== false) || a.nombre.localeCompare(b.nombre));
  const recaudado = pagos.filter(p => p.periodo.startsWith(anio)).reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const actual = periodoActual();
  const activos = lista.filter(s => s.activo !== false);
  const alDia = activos.filter(s => pagadoPor.has(`${s.id}_${actual}`)).length;

  caja().innerHTML = cabecera('Socios y cuotas', `${selectorAnio('f-anio', anio)}<button class="btn sec" id="btn-excel">Excel</button><button class="btn" id="btn-nuevo">+ Añadir socio</button>`) + `
    <div class="cifras">
      <div class="cifra"><div class="l">Cuota mensual</div>
        <div style="display:flex;gap:.4rem;margin-top:.3rem"><input id="in-cuota" type="number" min="0" step="500" value="${cuota || ''}" placeholder="Ej: 10000"><button class="btn peq" id="btn-cuota">Guardar</button></div></div>
      <div class="cifra"><div class="l">Socios activos</div><div class="n">${activos.length}</div><div class="desc">${alDia} al día en ${esc(nombrePeriodo(actual))}</div></div>
      <div class="cifra"><div class="l">Recaudado ${anio}</div><div class="n pos">${clp(recaudado)}</div></div>
    </div>
    <div class="tabla-wrap"><table>
      <thead><tr><th>Socio</th>${MESES_CORTOS.map(m => `<th style="text-align:center;padding:.6rem .2rem">${m}</th>`).join('')}<th></th></tr></thead>
      <tbody>${lista.map(s => `<tr>
        <td><b>${esc(s.nombre)}</b> ${s.activo === false ? '<span class="chip">Inactivo</span>' : ''}<div class="desc">${esc(s.email)}${s.rut ? ' · ' + esc(s.rut) : ''}</div></td>
        ${periodos.map(p => {
          const pago = pagadoPor.get(`${s.id}_${p}`);
          if (s.desde && p < s.desde && !pago) return `<td style="padding:.3rem .15rem;text-align:center"><button class="celda-mes fuera" disabled>·</button></td>`;
          return `<td style="padding:.3rem .15rem;text-align:center"><button class="celda-mes ${pago ? 'ok' : ''}" data-socio="${s.id}" data-periodo="${p}"
            title="${esc(nombrePeriodo(p))}: ${pago ? `pagada (${esc(pago.medio || 'manual')}, ${esc(fechaNum(pago.fecha))})` : 'pendiente — clic para registrar pago'}">${pago ? '✓' : ''}</button></td>`;
        }).join('')}
        <td class="acc"><button class="btn sec peq" data-acceso="${s.id}" title="Enviar al correo el enlace del portal del socio">Enviar acceso</button> <button class="btn sec peq" data-editar="${s.id}">Editar</button> <button class="btn peligro peq" data-borrar="${s.id}">Borrar</button></td>
      </tr>`).join('') || `<tr><td colspan="14" class="vacio">Aún no hay socios.</td></tr>`}</tbody>
    </table></div>
    <p class="ayuda">Clic en un mes para registrar o quitar el pago de la cuota. «Enviar acceso» envía al socio un enlace a su correo para entrar al portal y pagar en línea.</p>`;

  $('f-anio').onchange = e => { estado.anioSocios = +e.target.value; verSocios(); };
  $('btn-excel').onclick = () => descargarExcel(`Español Talca - Socios ${anio}`, [{ nombre: `Cuotas ${anio}`, filas: lista.map(s => ({
    Nombre: s.nombre, Correo: s.email, RUT: s.rut || '', Teléfono: s.telefono || '', Estado: s.activo === false ? 'Inactivo' : 'Activo',
    ...Object.fromEntries(periodos.map((p, i) => [MESES_CORTOS[i], pagadoPor.has(`${s.id}_${p}`) ? 'Pagada' : (s.desde && p < s.desde ? '' : 'Pendiente')])),
    'Total pagado': periodos.reduce((t, p) => t + (Number(pagadoPor.get(`${s.id}_${p}`)?.monto) || 0), 0),
  })) }]);
  $('btn-cuota').onclick = async () => {
    await guardar('sitio', 'config', { cuotaMensual: Number($('in-cuota').value) || 0 });
    avisar('Cuota actualizada');
  };
  $('btn-nuevo').onclick = async () => {
    const v = await formulario('Añadir socio', CAMPOS_SOCIO, { desde: actual, activo: true });
    if (!v) return;
    v.email = v.email.toLowerCase();
    await guardar('socios', null, v);
    await actualizarConteoSocios();
    avisar('Socio añadido');
    verSocios();
  };
  caja().onclick = async e => {
    const d = e.target.closest('button')?.dataset || {};
    const s = lista.find(x => x.id === (d.socio || d.editar || d.borrar || d.acceso));
    if (!s) return;
    if (d.socio) {
      const pagado = pagadoPor.has(`${s.id}_${d.periodo}`);
      if (pagado && !await confirmar(`¿Quitar el pago de ${nombrePeriodo(d.periodo)} de ${s.nombre}?`)) return;
      await marcarCuota(s, d.periodo, !pagado, cuota);
    } else if (d.editar) {
      const v = await formulario('Editar socio', CAMPOS_SOCIO, s);
      if (!v) return;
      v.email = v.email.toLowerCase();
      await guardar('socios', s.id, v);
      await actualizarConteoSocios();
    } else if (d.borrar) {
      if (!await confirmar(`¿Borrar al socio ${s.nombre}? Sus pagos registrados se mantienen en el resumen.`)) return;
      await borrar('socios', s.id);
      await actualizarConteoSocios();
    } else if (d.acceso) {
      try {
        const r = await enviarEnlaceSocio(s.email);
        avisar(r === 'demo' ? 'Modo demo: no se envían correos' : `Enlace enviado a ${s.email}`);
      } catch (err) { console.error(err); avisar('No se pudo enviar el correo', 'error'); }
      return;
    }
    avisar('Listo');
    verSocios();
  };
}

// ───────────────────────── listas simples: calendario, tabla, histórico ─────────────────────────
const SIMPLES = {
  calendario: {
    titulo: 'Calendario de partidos', col: 'partidos', nuevo: 'Nuevo partido',
    campos: [
      { k: 'fecha', label: 'Fecha', tipo: 'date', req: true },
      { k: 'hora', label: 'Hora', tipo: 'time' },
      { k: 'rival', label: 'Rival', req: true },
      { k: 'condicion', label: 'Condición', tipo: 'select', opciones: [['local', 'Local'], ['visita', 'Visita']] },
      { k: 'lugar', label: 'Lugar / gimnasio' },
      { k: 'competencia', label: 'Competencia', placeholder: 'LNB Chile' },
      { k: 'pts', label: 'Puntos Español', tipo: 'number', ayuda: 'Déjalo vacío si aún no se juega.' },
      { k: 'ptsRival', label: 'Puntos rival', tipo: 'number' },
    ],
    def: () => ({ fecha: hoy(), hora: '20:00', condicion: 'local', competencia: 'LNB Chile' }),
    orden: (a, b) => String(a.fecha).localeCompare(String(b.fecha)),
    cols: ['Fecha', 'Rival', 'Condición', 'Resultado'],
    fila: p => [`${esc(fechaNum(p.fecha))} ${esc(p.hora || '')}`, `<b>${esc(p.rival)}</b><div class="desc">${esc(p.lugar || '')} ${esc(p.competencia || '')}</div>`,
      p.condicion === 'visita' ? 'Visita' : 'Local', p.pts !== '' && p.pts != null ? `<b>${esc(p.pts)} - ${esc(p.ptsRival)}</b>` : '<span class="desc">Por jugar</span>'],
    nombre: p => `el partido vs ${p.rival}`,
  },
  tabla: {
    titulo: 'Tabla general', col: 'tabla', nuevo: 'Nuevo equipo',
    campos: [
      { k: 'orden', label: 'Posición', tipo: 'number', req: true },
      { k: 'equipo', label: 'Equipo', req: true },
      { k: 'pj', label: 'PJ', tipo: 'number' }, { k: 'pg', label: 'PG', tipo: 'number' },
      { k: 'pp', label: 'PP', tipo: 'number' }, { k: 'pts', label: 'Puntos', tipo: 'number' },
    ],
    def: lista => ({ orden: lista.length + 1 }),
    orden: (a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99),
    cols: ['#', 'Equipo', 'PJ', 'PG', 'PP', 'Pts'],
    fila: t => [esc(t.orden), `<b>${esc(t.equipo)}</b>`, esc(t.pj ?? ''), esc(t.pg ?? ''), esc(t.pp ?? ''), `<b>${esc(t.pts ?? '')}</b>`],
    nombre: t => t.equipo,
    ayuda: 'Copia la tabla oficial desde LNB Chile. El equipo que diga «Español» se destaca en el sitio.',
  },
  historia: {
    titulo: 'Historia del club', col: 'historia', nuevo: 'Nuevo hito',
    campos: [
      { k: 'orden', label: 'Año (para ordenar)', tipo: 'number', ayuda: 'Ej: 2017. Deja 0 para recintos, dirigentes o figuras sin año.' },
      { k: 'anio', label: 'Año o temporada (como se muestra)', placeholder: '2016-17' },
      { k: 'tipo', label: 'Tipo', tipo: 'select', opciones: ['Campeonato', 'Hito', 'Temporada', 'Internacional', 'Recinto', 'Directiva', 'Figura'] },
      { k: 'fecha', label: 'Fecha exacta', tipo: 'date' },
      { k: 'titulo', label: 'Título', req: true, ancho: true },
      { k: 'competencia', label: 'Competencia' },
      { k: 'rival', label: 'Rival en la final' },
      { k: 'resultado', label: 'Resultado', ancho: true },
      { k: 'estrella', label: '', tipo: 'checkbox', texto: 'Cuenta como estrella (título de campeón de Chile)' },
      { k: 'verificar', label: '', tipo: 'checkbox', texto: 'Dato por confirmar' },
      { k: 'texto', label: 'Descripción', tipo: 'textarea', filas: 4 },
      { k: 'jugadores', label: 'Jugadores (uno por línea)', tipo: 'textarea', filas: 5 },
      { k: 'cuerpoTecnico', label: 'Cuerpo técnico (uno por línea)', tipo: 'textarea', filas: 2 },
      { k: 'dirigentes', label: 'Dirigentes (uno por línea)', tipo: 'textarea', filas: 2 },
      { k: 'notas', label: 'Notas', tipo: 'textarea', filas: 2 },
      { k: 'fuentes', label: 'Fuentes (un enlace por línea)', tipo: 'textarea', filas: 2 },
    ],
    def: () => ({ tipo: 'Hito', orden: new Date().getFullYear(), anio: String(new Date().getFullYear()) }),
    orden: (a, b) => (Number(a.orden) || 9999) - (Number(b.orden) || 9999),
    cols: ['Año', 'Tipo', 'Título', 'Estado'],
    fila: h => [`<b>${esc(h.anio || '—')}</b>`, `<span class="chip">${esc(h.tipo || '')}</span>`,
      `${esc(h.titulo)}${h.resultado ? `<div class="desc">${esc(h.resultado)}</div>` : ''}`,
      `${h.estrella ? '<span class="chip" style="background:#fff7cc">Estrella</span> ' : ''}${h.verificar ? '<span class="chip" style="background:#fff3e6">Por confirmar</span>' : ''}`],
    nombre: h => `«${h.titulo}»`,
    extra: '<button class="btn sec" id="btn-importar">Cargar historia investigada</button>',
    ayuda: 'Mientras esta lista esté vacía, el sitio muestra la historia investigada que trae el sitio. Al cargarla aquí la puedes corregir y completar.',
  },
  historico: {
    titulo: 'Plantillas históricas', col: 'historico', nuevo: 'Nueva temporada',
    campos: [
      { k: 'anio', label: 'Año / temporada', req: true, placeholder: '2016-17' },
      { k: 'orden', label: 'Año para ordenar', tipo: 'number', ayuda: 'Ej: 2017 para la temporada 2016-17.' },
      { k: 'titulo', label: 'Título', placeholder: 'Plantilla 2025' },
      { k: 'entrenador', label: 'Entrenador' },
      { k: 'logros', label: 'Campaña / logros', ancho: true, placeholder: 'Ej: Campeón de la Liga Nacional' },
      { k: 'integrantes', label: 'Integrantes (uno por línea)', tipo: 'textarea', filas: 8 },
      { k: 'notas', label: 'Notas', tipo: 'textarea', filas: 2 },
      { k: 'fuentes', label: 'Fuentes (un enlace por línea)', tipo: 'textarea', filas: 2 },
      { k: 'verificar', label: '', tipo: 'checkbox', texto: 'Dato por confirmar' },
      { k: 'foto', label: 'Foto de la plantilla', tipo: 'img' },
    ],
    def: () => ({ anio: String(new Date().getFullYear() - 1), orden: new Date().getFullYear() - 1 }),
    orden: (a, b) => (Number(a.orden) || Number(String(a.anio).slice(0, 4)) || 0) - (Number(b.orden) || Number(String(b.anio).slice(0, 4)) || 0),
    cols: ['', 'Año', 'Título', 'Integrantes'],
    fila: h => [fotoMini(h.foto, h.anio), `<b>${esc(h.anio)}</b>`, `${esc(h.titulo || '')}<div class="desc">${esc(h.logros || '')}</div>${h.entrenador ? `<div class="desc">DT: ${esc(h.entrenador)}</div>` : ''}`,
      String(h.integrantes || '').split('\n').filter(s => s.trim()).length + ' jugadores'],
    nombre: h => `la temporada ${h.anio}`,
    extra: '<button class="btn sec" id="btn-importar-pl">Cargar planteles investigados</button><button class="btn sec" id="btn-archivar">Archivar plantilla actual</button>',
    ayuda: 'Mientras esta lista esté vacía, el sitio muestra los planteles investigados. Al cargarlos aquí los puedes corregir y completar.',
  },
};

async function verSimple(clave) {
  const def = SIMPLES[clave];
  const lista = (await listar(def.col)).sort(def.orden);
  caja().innerHTML = cabecera(def.titulo, `${def.extra || ''}<button class="btn" id="btn-nuevo">+ ${def.nuevo}</button>`) + `
    <div class="tabla-wrap"><table>
      <thead><tr>${def.cols.map(c => `<th>${c}</th>`).join('')}<th></th></tr></thead>
      <tbody>${lista.map(x => `<tr>${def.fila(x).map(c => `<td>${c}</td>`).join('')}
        <td class="acc"><button class="btn sec peq" data-editar="${x.id}">Editar</button> <button class="btn peligro peq" data-borrar="${x.id}">Borrar</button></td></tr>`).join('')
        || `<tr><td colspan="${def.cols.length + 1}" class="vacio">Sin registros.</td></tr>`}</tbody>
    </table></div>${def.ayuda ? `<p class="ayuda">${esc(def.ayuda)}</p>` : ''}`;
  $('btn-nuevo').onclick = async () => {
    const v = await formulario(def.nuevo, def.campos, def.def(lista));
    if (!v) return;
    await guardar(def.col, null, v);
    avisar('Guardado');
    verSimple(clave);
  };
  if ($('btn-archivar')) $('btn-archivar').onclick = () => archivarPlantilla();
  if ($('btn-importar-pl')) $('btn-importar-pl').onclick = async () => {
    const base = await plantillasBase();
    const nuevos = base.filter(h => !lista.some(x => x.id === h.id));
    if (!nuevos.length) { avisar('Los planteles investigados ya están cargados'); return; }
    if (!await confirmar(`¿Cargar ${nuevos.length} temporadas investigadas? Las que ya editaste no se tocan.`)) return;
    for (const h of nuevos) await guardar('historico', h.id, h);
    avisar(`${nuevos.length} temporadas cargadas`);
    verSimple(clave);
  };
  if ($('btn-importar')) $('btn-importar').onclick = async () => {
    const base = await historiaBase();
    const nuevos = base.filter(h => !lista.some(x => x.id === h.id));
    if (!nuevos.length) { avisar('La historia investigada ya está cargada'); return; }
    if (!await confirmar(`¿Cargar ${nuevos.length} hitos de la historia investigada? Los que ya editaste no se tocan.`)) return;
    for (const h of nuevos) await guardar('historia', h.id, h);
    avisar(`${nuevos.length} hitos cargados`);
    verSimple(clave);
  };
  caja().onclick = async e => {
    const d = e.target.closest('button')?.dataset || {};
    const x = lista.find(y => y.id === (d.editar || d.borrar));
    if (!x) return;
    if (d.editar) {
      const v = await formulario('Editar', def.campos, x);
      if (!v) return;
      await guardar(def.col, x.id, v);
    } else {
      if (!await confirmar(`¿Borrar ${def.nombre(x)}?`)) return;
      await borrar(def.col, x.id);
    }
    avisar('Listo');
    verSimple(clave);
  };
}

/** Copia la plantilla actual (nombres y foto) al histórico de su temporada. */
async function archivarPlantilla() {
  const [cfg, plantilla, foto] = await Promise.all([config(), listar('plantilla'), obtener('sitio', 'foto')]);
  const primer = plantilla.filter(j => j.categoria !== 'proyeccion').sort((a, b) => (Number(a.numero) || 99) - (Number(b.numero) || 99));
  const anio = String(cfg.temporada || new Date().getFullYear());
  const v = await formulario('Archivar plantilla actual', SIMPLES.historico.campos, {
    anio, titulo: `Plantilla ${anio}`, foto: foto?.img || '',
    integrantes: primer.map(j => `${j.numero ? '#' + j.numero + ' ' : ''}${j.nombre}`).join('\n'),
  });
  if (!v) return;
  await guardar('historico', null, v);
  avisar('Temporada archivada');
  verSimple('historico');
}

// ───────────────────────── Sitio y foto ─────────────────────────
async function verSitio() {
  const [cfg, foto] = await Promise.all([config(), obtener('sitio', 'foto')]);
  caja().innerHTML = cabecera('Sitio y foto de la plantilla') + `
    <div class="tarjeta"><h2>Foto de la plantilla actual</h2>
      ${foto?.img ? `<img src="${esc(foto.img)}" alt="" style="max-width:520px;width:100%;border-radius:10px;margin-bottom:.8rem">` : '<p class="desc">Aún no hay foto. Se muestra el escudo en su lugar.</p>'}
      <input type="file" accept="image/*" id="in-foto" style="max-width:420px">
      ${foto?.img ? '<button class="btn peligro peq" id="btn-quitar-foto" style="margin-top:.6rem">Quitar foto</button>' : ''}
    </div>
    <div class="tarjeta"><h2>Datos generales</h2>
      <form id="f-sitio" class="campos">
        <div><label>Nombre del club</label><input name="nombreClub" value="${esc(cfg.nombreClub || '')}"></div>
        <div><label>Temporada actual</label><input name="temporada" value="${esc(cfg.temporada || new Date().getFullYear())}"></div>
        <div class="ancho"><label>Link de estadísticas (LNB Chile)</label><input name="lnbUrl" value="${esc(cfg.lnbUrl || 'https://lnbchile.com/')}"></div>
        <div class="ancho"><label>Link de pago de cuotas (Mercado Pago / Webpay)</label><input name="linkPago" value="${esc(cfg.linkPago || '')}" placeholder="https://mpago.la/..."><p class="ayuda">Se usa si el pago automático no está activado (ver README).</p></div>
        <div class="ancho"><label>Instagram</label><input name="instagram" value="${esc(cfg.instagram || '')}"></div>
        <div class="ancho"><label>Texto de la sección Socios</label><textarea name="textoSocios" rows="3">${esc(cfg.textoSocios || '')}</textarea></div>
        <div class="ancho"><button class="btn" type="submit">Guardar</button></div>
      </form>
    </div>
    ${DEMO ? '<div class="tarjeta"><h2>Modo demo</h2><p class="desc">Los datos están solo en este navegador.</p><button class="btn peligro" id="btn-reiniciar">Borrar todos los datos</button></div>' : ''}`;
  $('in-foto').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    await guardar('sitio', 'foto', { img: await reducirImagen(f, 1600, .78) });
    avisar('Foto actualizada');
    verSitio();
  };
  if ($('btn-quitar-foto')) $('btn-quitar-foto').onclick = async () => { await guardar('sitio', 'foto', { img: '' }); verSitio(); };
  if ($('btn-reiniciar')) $('btn-reiniciar').onclick = async () => { if (await confirmar('¿Borrar todos los datos cargados en este navegador?')) { reiniciarDemo(); location.reload(); } };
  $('f-sitio').onsubmit = async e => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.target));
    await guardar('sitio', 'config', datos);
    avisar('Guardado');
  };
}

// ───────────────────────── Usuarios del panel ─────────────────────────
async function verUsuarios() {
  const admins = await listar('admins');
  caja().innerHTML = cabecera('Usuarios del panel', '<button class="btn" id="btn-nuevo">+ Nuevo usuario</button>') + `
    <div class="tabla-wrap"><table>
      <thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th></th></tr></thead>
      <tbody>${admins.map(a => `<tr><td>${esc(a.nombre || '')}</td><td>${esc(a.email)}</td>
        <td><select class="chico" data-rol="${a.id}"><option value="administrador" ${a.rol === 'administrador' ? 'selected' : ''}>Administrador</option><option value="editor" ${a.rol === 'editor' ? 'selected' : ''}>Editor</option></select></td>
        <td class="acc"><button class="btn peligro peq" data-borrar="${a.id}">Quitar acceso</button></td></tr>`).join('') || '<tr><td colspan="4" class="vacio">Sin usuarios registrados.</td></tr>'}</tbody>
    </table></div>
    <p class="ayuda"><b>Administrador</b>: todo, incluidas finanzas, sueldos y socios. <b>Editor</b>: jugadores (sin sueldos), calendario, tabla, histórico y sitio.</p>`;
  $('btn-nuevo').onclick = async () => {
    const v = await formulario('Nuevo usuario del panel', [
      { k: 'nombre', label: 'Nombre', req: true },
      { k: 'email', label: 'Correo', tipo: 'email', req: true },
      { k: 'clave', label: 'Contraseña inicial', tipo: 'password', req: true, ayuda: 'Mínimo 6 caracteres. Compártela por un medio seguro.' },
      { k: 'rol', label: 'Rol', tipo: 'select', opciones: [['administrador', 'Administrador'], ['editor', 'Editor']] },
    ], { rol: 'editor' });
    if (!v) return;
    try {
      await crearUsuarioPanel(v.email, v.clave, v.rol, v.nombre);
      avisar('Usuario creado');
    } catch (err) { console.error(err); avisar('No se pudo crear: ' + (err.code || err.message), 'error'); }
    verUsuarios();
  };
  caja().onchange = async e => {
    if (!e.target.dataset.rol) return;
    await guardar('admins', e.target.dataset.rol, { rol: e.target.value });
    avisar('Rol actualizado');
  };
  caja().onclick = async e => {
    const id = e.target.dataset.borrar;
    if (!id) return;
    if (!await confirmar('¿Quitar el acceso al panel a este usuario?')) return;
    await borrar('admins', id);
    verUsuarios();
  };
}

// ───────────────────────── navegación ─────────────────────────
const SECCIONES = {
  resumen: verResumen, ingresos: () => verMovimientos('ingresos'), gastos: () => verMovimientos('gastos'),
  socios: verSocios, jugadores: verJugadores, calendario: () => verSimple('calendario'),
  tabla: () => verSimple('tabla'), historia: () => verSimple('historia'), historico: () => verSimple('historico'), sitio: verSitio, usuarios: verUsuarios,
};
const SOLO_ADMIN = ['resumen', 'ingresos', 'gastos', 'socios', 'usuarios'];

async function ir(sec) {
  if (!SECCIONES[sec] || (SOLO_ADMIN.includes(sec) && !esAdmin())) sec = esAdmin() ? 'resumen' : 'jugadores';
  document.querySelectorAll('.lateral .nav').forEach(b => b.classList.toggle('activo', b.dataset.sec === sec));
  $('lateral').classList.remove('abierto');
  caja().onclick = caja().onchange = null;
  caja().innerHTML = '<div class="vacio">Cargando…</div>';
  if (location.hash !== '#' + sec) history.replaceState(null, '', '#' + sec);
  try { await SECCIONES[sec](); } catch (err) {
    console.error(err);
    caja().innerHTML = `<div class="vacio">No se pudo cargar esta sección (${esc(err.code || err.message)}).</div>`;
  }
}

async function arrancar() {
  await iniciar();
  if (DEMO) $('banda-demo').innerHTML = '<div class="demo-banda">Modo demo: entra con cualquier correo. Los datos quedan solo en este navegador.</div>';
  $('f-ingreso').onsubmit = async e => {
    e.preventDefault();
    $('i-msg').textContent = '';
    try { await entrar($('i-email').value, $('i-clave').value); } catch (err) {
      console.error(err);
      $('i-msg').textContent = 'Correo o contraseña incorrectos.';
    }
  };
  $('btn-salir').onclick = () => salir();
  $('btn-menu').onclick = () => $('lateral').classList.toggle('abierto');
  document.querySelectorAll('.lateral .nav').forEach(b => { b.onclick = () => ir(b.dataset.sec); });

  alCambiarUsuario(async u => {
    ROL = await rolDe(u);
    const dentro = !!(u && ROL);
    $('pantalla-ingreso').classList.toggle('oculto', dentro);
    $('pantalla-panel').classList.toggle('oculto', !dentro);
    if (u && !ROL) {
      $('i-msg').textContent = 'Esta cuenta no tiene acceso al panel.';
      await salir();
      return;
    }
    if (!dentro) return;
    $('u-email').textContent = u.email;
    $('u-rol').textContent = ROL === 'administrador' ? 'Administrador' : 'Editor';
    document.querySelectorAll('.solo-admin').forEach(el => el.classList.toggle('oculto', !esAdmin()));
    ir(location.hash.slice(1));
  });
}

arrancar();
