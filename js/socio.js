// Portal del socio: entra con un enlace a su correo, ve sus cuotas y paga.
import { CONFIG } from './config.js';
import {
  iniciar, DEMO, alCambiarUsuario, enviarEnlaceSocio, completarEnlaceSocio, salir,
  donde, config, crearPagoCuota, entrar, marcarCuota,
} from './datos.js';
import { esc, clp, periodoActual, periodosEntre, nombrePeriodo, avisar } from './util.js';

const $ = id => document.getElementById(id);
const caja = () => $('contenido');

function pantallaIngreso() {
  caja().innerHTML = `
    <div class="tarjeta">
      <p>Ingresa el correo con el que estás registrado como socio. Te enviaremos un enlace para entrar, sin contraseña.</p>
      <form id="f-ingreso">
        <label for="email">Correo</label>
        <input id="email" type="email" required placeholder="tucorreo@ejemplo.cl" autocomplete="email">
        <p><button class="btn" type="submit">Enviarme el enlace</button></p>
      </form>
      ${DEMO ? '<p class="sub">Modo demo: prueba con <b>juan@ejemplo.cl</b> o <b>maria@ejemplo.cl</b>; entra directo.</p>' : ''}
      <p class="sub" id="msg-ingreso"></p>
    </div>`;
  $('f-ingreso').onsubmit = async e => {
    e.preventDefault();
    const email = $('email').value;
    const btn = e.submitter; btn.disabled = true;
    try {
      if (DEMO) { await entrar(email, ''); return; }
      await enviarEnlaceSocio(email);
      $('msg-ingreso').innerHTML = `Listo. Revisa <b>${esc(email)}</b> (y la carpeta de spam) y abre el enlace desde este mismo dispositivo.`;
    } catch (err) {
      console.error(err);
      $('msg-ingreso').textContent = 'No se pudo enviar el enlace. Revisa el correo e intenta de nuevo.';
    } finally { btn.disabled = false; }
  };
}

async function pantallaSocio(usuario) {
  $('btn-salir').style.display = '';
  $('btn-salir').onclick = e => { e.preventDefault(); salir(); };
  const [socios, cfg] = await Promise.all([donde('socios', 'email', usuario.email), config()]);
  const socio = socios[0];
  if (!socio) {
    caja().innerHTML = `<div class="tarjeta"><p>El correo <b>${esc(usuario.email)}</b> no está registrado como socio.</p>
      <p class="sub">Si quieres hacerte socio o crees que es un error, contáctanos por nuestras redes.</p></div>`;
    return;
  }
  const pagos = await donde('pagosCuota', 'email', socio.email);
  const pagados = new Set(pagos.filter(p => p.socioId === socio.id).map(p => p.periodo));
  const cuota = Number(cfg.cuotaMensual) || 0;
  const actual = periodoActual();
  const desde = socio.desde || actual;
  const todos = periodosEntre(desde, actual);
  // muestra hasta 2 meses adelantados para pagar por adelantado
  const lista = [...todos, ...siguientes(actual, 2)];
  const pendientes = todos.filter(p => !pagados.has(p));

  caja().innerHTML = `
    <div class="tarjeta">
      <h2 style="margin:0">Hola, ${esc(socio.nombre.split(' ')[0])}</h2>
      <p class="sub">${esc(socio.email)} · Socio desde ${esc(nombrePeriodo(desde))} · ${socio.activo === false ? 'Inactivo' : 'Activo'}</p>
      <p>Cuota mensual: <b>${clp(cuota)}</b> · Pendientes: <b>${pendientes.length}</b></p>
    </div>
    <div class="tarjeta">
      <h3>Mis cuotas</h3>
      <p class="sub">Marca los meses que quieres pagar.</p>
      <div class="meses" id="meses">
        ${lista.map(p => pagados.has(p)
          ? `<div class="mes pagado"><span>✓</span><span>${esc(nombrePeriodo(p))}<span class="estado">Pagada</span></span></div>`
          : `<label class="mes"><input type="checkbox" value="${p}" ${pendientes.includes(p) ? 'checked' : ''}><span>${esc(nombrePeriodo(p))}<span class="estado">${p > actual ? 'Adelantar' : 'Pendiente'}</span></span></label>`
        ).join('')}
      </div>
      <div class="total-pagar">
        <div>Total a pagar<div class="monto" id="total">$0</div></div>
        <button class="btn" id="btn-pagar">Pagar</button>
      </div>
      <p class="sub" id="nota-pago"></p>
    </div>`;

  const marcados = () => [...document.querySelectorAll('#meses input:checked')].map(i => i.value);
  const actualizar = () => {
    const n = marcados().length;
    $('total').textContent = clp(n * cuota);
    $('btn-pagar').disabled = n === 0 || !cuota;
  };
  $('meses').onchange = actualizar;
  actualizar();

  if (CONFIG.modoPago === 'link' && !DEMO) {
    $('nota-pago').textContent = cfg.linkPago
      ? 'Al pagar, indica tu nombre y los meses en el comentario. Tesorería confirmará tu pago en esta página.'
      : 'El pago en línea aún no está habilitado. Consulta a tesorería.';
  }
  $('btn-pagar').textContent = CONFIG.modoPago === 'mercadopago' ? 'Pagar con Mercado Pago' : 'Ir a pagar';

  $('btn-pagar').onclick = async () => {
    const periodos = marcados();
    const btn = $('btn-pagar'); btn.disabled = true;
    try {
      if (DEMO) {
        for (const p of periodos) await marcarCuota(socio, p, true, cuota, 'demo');
        avisar('Pago de prueba registrado');
        return pantallaSocio(usuario);
      }
      if (CONFIG.modoPago === 'mercadopago') {
        location.href = await crearPagoCuota(periodos);
      } else if (cfg.linkPago) {
        window.open(cfg.linkPago, '_blank', 'noopener');
      }
    } catch (err) {
      console.error(err);
      avisar('No se pudo iniciar el pago. Intenta más tarde.', 'error');
    } finally { btn.disabled = false; }
  };

  const estado = new URLSearchParams(location.search).get('pago');
  if (estado === 'ok') avisar('¡Gracias! Tu pago se está confirmando.');
  if (estado === 'error') avisar('El pago no se completó.', 'error');
}

function siguientes(periodo, n) {
  let [a, m] = periodo.split('-').map(Number);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (++m > 12) { m = 1; a++; }
    out.push(`${a}-${String(m).padStart(2, '0')}`);
  }
  return out;
}

async function arrancar() {
  await iniciar();
  if (DEMO) $('banda-demo').innerHTML = '<div class="demo-banda">Modo demo: los pagos son de prueba.</div>';
  else await completarEnlaceSocio().catch(err => { console.error(err); avisar('El enlace expiró o ya fue usado. Pide uno nuevo.', 'error'); });
  alCambiarUsuario(u => Promise.resolve(u ? pantallaSocio(u) : pantallaIngreso()).catch(err => {
    console.error(err);
    caja().innerHTML = '<div class="vacio">No se pudieron cargar tus datos.</div>';
  }));
}

arrancar();
