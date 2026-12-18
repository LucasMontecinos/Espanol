// Capa de datos: Firestore + Firebase Auth, o un modo demo en localStorage
// cuando js/config.js no tiene la configuración de Firebase.
//
// Colecciones:
//   sitio/config        datos generales (cuota, temporada, links, socios activos)
//   sitio/foto          foto de la plantilla actual
//   plantilla           jugadores (públicos): nombre, número, posición, categoría, foto
//   jugadores_sueldo    sueldo de cada jugador (privado, id = id del jugador)
//   pagosSueldo         sueldo pagado por mes (id = jugador_AAAA-MM)
//   gastos              gastos variables
//   ingresos            ingresos de auspiciadores
//   socios              socios del club (privado; cada socio ve el suyo)
//   pagosCuota          cuotas pagadas (id = socio_AAAA-MM)
//   partidos            calendario y resultados
//   tabla               tabla general
//   historico           plantillas de años anteriores
//   admins              usuarios del panel (id = uid) con su rol
import { CONFIG } from './config.js';
import { hoy, periodoActual } from './util.js';

export const DEMO = !CONFIG.firebase.apiKey;
const CDN = 'https://www.gstatic.com/firebasejs/10.12.0/';
let fb = null; // { app, db, auth, fs, au }

export async function iniciar() {
  if (DEMO) { sembrarDemo(); return; }
  if (fb) return;
  const [{ initializeApp }, fs, au] = await Promise.all([
    import(CDN + 'firebase-app.js'),
    import(CDN + 'firebase-firestore.js'),
    import(CDN + 'firebase-auth.js'),
  ]);
  const app = initializeApp(CONFIG.firebase);
  fb = { app, fs, au, db: fs.getFirestore(app), auth: au.getAuth(app) };
}

// ───────────────────────── modo demo ─────────────────────────
const CLAVE_DEMO = 'cet_demo_v2';
const leerDemo = () => JSON.parse(localStorage.getItem(CLAVE_DEMO) || '{}');
const escribirDemo = d => localStorage.setItem(CLAVE_DEMO, JSON.stringify(d));
const nuevoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function reiniciarDemo() { localStorage.removeItem(CLAVE_DEMO); sembrarDemo(); }

// ───────────────────────── lectura / escritura ─────────────────────────
export async function listar(col) {
  if (DEMO) return structuredClone(leerDemo()[col] || []);
  const s = await fb.fs.getDocs(fb.fs.collection(fb.db, col));
  return s.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Documentos de `col` cuyo `campo` es igual a `valor`. */
export async function donde(col, campo, valor) {
  if (DEMO) return (await listar(col)).filter(x => x[campo] === valor);
  const { fs, db } = fb;
  const s = await fs.getDocs(fs.query(fs.collection(db, col), fs.where(campo, '==', valor)));
  return s.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function obtener(col, id) {
  if (DEMO) return structuredClone((leerDemo()[col] || []).find(x => x.id === id) || null);
  const d = await fb.fs.getDoc(fb.fs.doc(fb.db, col, id));
  return d.exists() ? { id: d.id, ...d.data() } : null;
}

/** Crea (sin id) o actualiza (con id, mezclando campos). Devuelve el id. */
export async function guardar(col, id, datos) {
  const limpio = { ...datos };
  delete limpio.id;
  for (const k of Object.keys(limpio)) if (limpio[k] === undefined) delete limpio[k];
  if (DEMO) {
    const d = leerDemo();
    const lista = d[col] || (d[col] = []);
    if (!id) id = nuevoId();
    const i = lista.findIndex(x => x.id === id);
    if (i >= 0) lista[i] = { ...lista[i], ...limpio, id };
    else lista.push({ ...limpio, id });
    escribirDemo(d);
    return id;
  }
  const { fs, db } = fb;
  if (!id) return (await fs.addDoc(fs.collection(db, col), limpio)).id;
  await fs.setDoc(fs.doc(db, col, id), limpio, { merge: true });
  return id;
}

export async function borrar(col, id) {
  if (DEMO) {
    const d = leerDemo();
    d[col] = (d[col] || []).filter(x => x.id !== id);
    escribirDemo(d);
    return;
  }
  await fb.fs.deleteDoc(fb.fs.doc(fb.db, col, id));
}

/** Historia investigada que trae el sitio (datos/historia.json). */
export async function historiaBase() {
  const r = await fetch(new URL('../datos/historia.json', import.meta.url));
  return r.ok ? r.json() : [];
}

/** Planteles por temporada investigados (datos/plantillas.json). */
export async function plantillasBase() {
  const r = await fetch(new URL('../datos/plantillas.json', import.meta.url));
  return r.ok ? r.json() : [];
}

/** Planteles guardados; si aún no hay ninguno, los que trae el sitio. */
export async function plantillasHistoricas() {
  const guardadas = await listar('historico').catch(() => []);
  return guardadas.length ? guardadas : plantillasBase();
}

/** La historia guardada; si aún no se ha cargado ninguna, la que trae el sitio. */
export async function historia() {
  const guardada = await listar('historia').catch(() => []);
  return guardada.length ? guardada : historiaBase();
}

export async function config() {
  return (await obtener('sitio', 'config')) || {};
}

// ───────────────────────── sesión ─────────────────────────
const CLAVE_USUARIO_DEMO = 'cet_demo_usuario';

/** Llama a `cb(usuario|null)` cada vez que cambia la sesión. */
export function alCambiarUsuario(cb) {
  if (DEMO) {
    const u = sessionStorage.getItem(CLAVE_USUARIO_DEMO);
    cb(u ? JSON.parse(u) : null);
    return;
  }
  fb.au.onAuthStateChanged(fb.auth, u => cb(u ? { uid: u.uid, email: (u.email || '').toLowerCase() } : null));
}

export async function entrar(email, clave) {
  email = email.trim().toLowerCase();
  if (DEMO) {
    sessionStorage.setItem(CLAVE_USUARIO_DEMO, JSON.stringify({ uid: 'demo-' + email, email }));
    location.reload();
    return;
  }
  await fb.au.signInWithEmailAndPassword(fb.auth, email, clave);
}

export async function salir() {
  if (DEMO) { sessionStorage.removeItem(CLAVE_USUARIO_DEMO); location.reload(); return; }
  await fb.au.signOut(fb.auth);
}

/** Rol del usuario en el panel: 'administrador', 'editor' o null. */
export async function rolDe(usuario) {
  if (!usuario) return null;
  if (DEMO) return 'administrador';
  const a = await obtener('admins', usuario.uid).catch(() => null);
  return a?.rol || null;
}

/** Crea un usuario del panel sin cerrar la sesión actual (usa una app secundaria). */
export async function crearUsuarioPanel(email, clave, rol, nombre) {
  email = email.trim().toLowerCase();
  if (DEMO) return guardar('admins', 'demo-' + email, { email, rol, nombre });
  const { initializeApp } = await import(CDN + 'firebase-app.js');
  const app2 = initializeApp(CONFIG.firebase, 'secundaria-' + Date.now());
  const auth2 = fb.au.getAuth(app2);
  const cred = await fb.au.createUserWithEmailAndPassword(auth2, email, clave);
  await guardar('admins', cred.user.uid, { email, rol, nombre });
  await fb.au.signOut(auth2);
  return cred.user.uid;
}

// ── acceso de socios por enlace al correo (sin contraseña) ──
const CLAVE_CORREO_SOCIO = 'cet_correo_socio';

function urlPortalSocio() {
  return new URL('socio.html', location.href).href.split('?')[0];
}

/** Envía al correo un enlace para entrar al portal del socio. */
export async function enviarEnlaceSocio(email) {
  email = email.trim().toLowerCase();
  if (DEMO) return 'demo';
  await fb.au.sendSignInLinkToEmail(fb.auth, email, { url: urlPortalSocio(), handleCodeInApp: true });
  localStorage.setItem(CLAVE_CORREO_SOCIO, email);
  return 'enviado';
}

/** Si la página se abrió desde el enlace del correo, inicia la sesión. */
export async function completarEnlaceSocio() {
  if (DEMO || !fb.au.isSignInWithEmailLink(fb.auth, location.href)) return false;
  let email = localStorage.getItem(CLAVE_CORREO_SOCIO);
  if (!email) email = prompt('Confirma tu correo para entrar:');
  if (!email) return false;
  await fb.au.signInWithEmailLink(fb.auth, email.trim().toLowerCase(), location.href);
  localStorage.removeItem(CLAVE_CORREO_SOCIO);
  history.replaceState(null, '', urlPortalSocio());
  return true;
}

// ───────────────────────── pagos de cuotas ─────────────────────────
/** Pide a la función de Mercado Pago un checkout para pagar `periodos`. Devuelve la URL. */
export async function crearPagoCuota(periodos) {
  const { getFunctions, httpsCallable } = await import(CDN + 'firebase-functions.js');
  const fn = httpsCallable(getFunctions(fb.app, CONFIG.regionFunciones), 'crearPagoCuota');
  const r = await fn({ periodos, volver: urlPortalSocio() });
  return r.data.url;
}

/** Registra (o quita) una cuota pagada. */
export async function marcarCuota(socio, periodo, pagada, monto, medio = 'manual') {
  const id = `${socio.id}_${periodo}`;
  if (!pagada) return borrar('pagosCuota', id);
  return guardar('pagosCuota', id, {
    socioId: socio.id, email: socio.email, periodo, monto: Number(monto) || 0,
    fecha: hoy(), medio, estado: 'pagado',
  });
}

// ───────────────────────── datos de ejemplo (demo) ─────────────────────────
// Parte vacío. Con ?ejemplo en la dirección se cargan datos de muestra (lo usa la prueba).
function sembrarDemo() {
  localStorage.removeItem('cet_demo_v1');
  if (localStorage.getItem(CLAVE_DEMO)) return;
  const anio = new Date().getFullYear();
  if (!new URLSearchParams(location.search).has('ejemplo')) {
    escribirDemo({ sitio: [{ id: 'config', nombreClub: 'Municipal Español de Talca', temporada: String(anio),
      cuotaMensual: 0, lnbUrl: 'https://lnbchile.com/', linkPago: '', instagram: '', textoSocios: '', sociosActivos: 0 }] });
    return;
  }
  const p = periodoActual();
  const mes = (n, dia = 10) => {
    const d = new Date(anio, n, dia);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const enDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const jug = (id, nombre, numero, posicion, categoria, sueldo) => ({ id, nombre, numero, posicion, categoria, sueldo });
  const jugadores = [
    jug('j1', 'Matías Rojas', 4, 'Base', 'primer', 650000),
    jug('j2', 'Felipe Contreras', 7, 'Escolta', 'primer', 550000),
    jug('j3', 'Diego Muñoz', 10, 'Alero', 'primer', 500000),
    jug('j4', 'Jamal Williams', 23, 'Ala-pívot', 'primer', 1200000),
    jug('j5', 'Sebastián Parra', 15, 'Pívot', 'primer', 600000),
    jug('j6', 'Ignacio Fuentes', 8, 'Escolta', 'primer', 350000),
    jug('j7', 'Tomás Vergara', 12, 'Alero', 'proyeccion', 0),
    jug('j8', 'Benjamín Soto', 5, 'Base', 'proyeccion', 0),
    jug('j9', 'Vicente Olivares', 14, 'Pívot', 'proyeccion', 0),
  ];
  const socios = [
    { id: 's1', nombre: 'Juan Pérez', email: 'juan@ejemplo.cl', rut: '12.345.678-9', telefono: '+56 9 1111 1111', activo: true, desde: `${anio}-01` },
    { id: 's2', nombre: 'María González', email: 'maria@ejemplo.cl', rut: '15.222.333-4', telefono: '', activo: true, desde: `${anio}-03` },
    { id: 's3', nombre: 'Pedro Silva', email: 'pedro@ejemplo.cl', rut: '9.876.543-2', telefono: '', activo: false, desde: `${anio}-01` },
  ];
  const cuota = 10000;
  const pagosCuota = [];
  for (const s of socios.slice(0, 2)) {
    for (let m = +s.desde.slice(5); m < +p.slice(5); m++) {
      const per = `${anio}-${String(m).padStart(2, '0')}`;
      pagosCuota.push({ id: `${s.id}_${per}`, socioId: s.id, email: s.email, periodo: per, monto: cuota, fecha: `${per}-05`, medio: 'manual', estado: 'pagado' });
    }
  }
  const pagosSueldo = [];
  for (let m = 1; m < +p.slice(5); m++) {
    const per = `${anio}-${String(m).padStart(2, '0')}`;
    for (const j of jugadores.filter(j => j.sueldo)) {
      pagosSueldo.push({ id: `${j.id}_${per}`, jugadorId: j.id, periodo: per, monto: j.sueldo, fecha: `${per}-28`, pagado: true });
    }
  }
  const gastos = [], ingresos = [];
  for (let m = 0; m < +p.slice(5); m++) {
    gastos.push({ id: 'g' + m + 'a', fecha: mes(m, 6), categoria: 'Viajes', asunto: 'Bus a Santiago', descripcion: 'Viaje de visita', monto: 420000 });
    gastos.push({ id: 'g' + m + 'b', fecha: mes(m, 12), categoria: 'Alimentación', asunto: 'Colaciones', descripcion: 'Almuerzo del equipo', monto: 180000 });
    gastos.push({ id: 'g' + m + 'c', fecha: mes(m, 20), categoria: 'Pago staff', asunto: 'Kinesiólogo', descripcion: 'Honorarios del mes', monto: 400000 });
    gastos.push({ id: 'g' + m + 'l', fecha: mes(m, 8), categoria: 'Luz', asunto: 'Cuenta de luz sede', descripcion: '', proveedor: 'CGE', documento: '', monto: 85000, estado: 'pagado' });
    gastos.push({ id: 'g' + m + 'w', fecha: mes(m, 8), categoria: 'Agua', asunto: 'Cuenta de agua sede', descripcion: '', proveedor: 'Aguas Nuevo Sur', documento: '', monto: 32000, estado: 'pagado' });
    gastos.push({ id: 'g' + m + 'r', fecha: mes(m, 1), categoria: 'Arriendo (contrato)', asunto: 'Arriendo gimnasio entrenamientos', descripcion: `Mes ${m + 1} de 12`, proveedor: 'Corporación Municipal', documento: 'Contrato 2026-14', monto: 300000, estado: m === +p.slice(5) - 1 ? 'por pagar' : 'pagado' });
    ingresos.push({ id: 'i' + m, fecha: mes(m, 2), auspiciador: 'Constructora del Maule', asunto: 'Auspicio mensual', descripcion: 'Logo en camiseta', monto: 3500000 });
    if (m % 3 === 0) ingresos.push({ id: 'i' + m + 'b', fecha: mes(m, 15), auspiciador: 'Supermercado Talca', asunto: 'Auspicio trimestral', descripcion: 'Letrero en cancha', monto: 1500000 });
  }
  gastos.push({ id: 'gbal', fecha: mes(0, 25), categoria: 'Balones e implementación', asunto: 'Balones Molten', descripcion: '12 balones oficiales', monto: 600000 });
  const rivales = ['Colo-Colo', 'Universidad de Concepción', 'Puerto Varas', 'Las Ánimas', 'CD Valdivia', 'Deportes Castro', 'Boston College', 'Leones de Quilpué'];
  const partidos = rivales.map((r, i) => {
    const pasado = i < 4;
    return {
      id: 'p' + i, fecha: enDias(pasado ? -28 + i * 7 : (i - 3) * 6), hora: '20:00', rival: r,
      condicion: i % 2 ? 'visita' : 'local', lugar: i % 2 ? '' : 'Gimnasio Regional de Talca', competencia: 'LNB Chile',
      pts: pasado ? 78 + i * 3 : '', ptsRival: pasado ? 72 + (i % 3) * 5 : '',
    };
  });
  const equipos = ['Municipal Español de Talca', 'Universidad de Concepción', 'Colo-Colo', 'Puerto Varas', 'CD Valdivia', 'Las Ánimas', 'Deportes Castro', 'Boston College', 'Leones de Quilpué'];
  const tabla = equipos.map((e, i) => ({ id: 't' + i, equipo: e, pj: 12, pg: 10 - i, pp: 2 + i, pts: (10 - i) * 2 + (2 + i), orden: i + 1 }));
  escribirDemo({
    sitio: [{ id: 'config', nombreClub: 'Municipal Español de Talca', temporada: String(anio), cuotaMensual: cuota,
      lnbUrl: 'https://lnbchile.com/', linkPago: '', instagram: 'https://www.instagram.com/',
      textoSocios: 'Hazte socio y apoya al Español. Con tu cuota mensual financiamos la proyección y el primer equipo.',
      sociosActivos: socios.filter(s => s.activo).length }],
    plantilla: jugadores.map(({ sueldo, ...j }) => j),
    jugadores_sueldo: jugadores.map(j => ({ id: j.id, sueldo: j.sueldo, contratoDesde: j.sueldo ? `${anio}-01` : '', contratoHasta: j.sueldo ? `${anio}-11` : '' })),
    pagosSueldo, gastos, ingresos, socios, pagosCuota, partidos, tabla,
    historico: [
      { id: 'h1', anio: String(anio - 1), titulo: `Plantilla ${anio - 1}`, integrantes: 'Matías Rojas\nFelipe Contreras\nDiego Muñoz\nCristóbal Lagos\nAndrés Pino', logros: 'Semifinalistas LNB', foto: '' },
      { id: 'h2', anio: String(anio - 2), titulo: `Plantilla ${anio - 2}`, integrantes: 'Matías Rojas\nCristóbal Lagos\nRodrigo Bravo', logros: '', foto: '' },
    ],
    admins: [],
  });
}
