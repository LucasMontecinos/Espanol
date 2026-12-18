// Exportar a Excel (SheetJS, incluido en js/vendor) e imprimir informes en PDF.
import { esc } from './util.js';

let cargando = null;
function cargarXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  cargando ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/xlsx.full.min.js', import.meta.url).href;
    s.onload = () => resolve(window.XLSX);
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return cargando;
}

/**
 * Descarga un .xlsx. `hojas`: [{ nombre, filas: [{ Columna: valor, ... }] }].
 * Los números quedan como números (se pueden sumar en Excel).
 */
export async function descargarExcel(archivo, hojas) {
  const XLSX = await cargarXLSX();
  const libro = XLSX.utils.book_new();
  for (const h of hojas) {
    const filas = h.filas.length ? h.filas : [{ '': 'Sin registros' }];
    const hoja = XLSX.utils.json_to_sheet(filas);
    const cols = Object.keys(filas[0]);
    hoja['!cols'] = cols.map(c => ({ wch: Math.min(50, Math.max(c.length, ...filas.map(f => String(f[c] ?? '').length)) + 2) }));
    // formato de pesos en columnas de dinero
    const rango = XLSX.utils.decode_range(hoja['!ref']);
    cols.forEach((c, ci) => {
      if (!/monto|sueldo|total|pagado|saldo|ingreso|gasto|balance|cuota|auspicio|contrato/i.test(c)) return;
      for (let r = 1; r <= rango.e.r; r++) {
        const celda = hoja[XLSX.utils.encode_cell({ r, c: ci })];
        if (celda && celda.t === 'n') celda.z = '"$"#,##0';
      }
    });
    XLSX.utils.book_append_sheet(libro, hoja, h.nombre.slice(0, 31));
  }
  const datos = XLSX.write(libro, { bookType: 'xlsx', type: 'array' });
  descargar(new Blob([datos], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    archivo.endsWith('.xlsx') ? archivo : archivo + '.xlsx');
}

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  // sin tildes ni ñ: algunos navegadores descartan esos nombres y bajan "download"
  a.download = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .()-]/g, '_');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Muestra un informe listo para imprimir o "Guardar como PDF".
 * `cuerpo` es HTML ya escapado.
 */
export function imprimirInforme(titulo, subtitulo, cuerpo) {
  let hoja = document.getElementById('informe');
  if (!hoja) {
    hoja = document.createElement('div');
    hoja.id = 'informe';
    document.body.appendChild(hoja);
  }
  const ahora = new Date().toLocaleString('es-CL', { dateStyle: 'long', timeStyle: 'short' });
  hoja.innerHTML = `
    <header class="inf-cab">
      <img src="img/logo.png" alt="">
      <div><h1>${esc(titulo)}</h1><p>${esc(subtitulo)}</p><p class="inf-fecha">Generado el ${esc(ahora)}</p></div>
    </header>
    <div class="inf-franja"></div>
    ${cuerpo}
    <footer class="inf-pie">Municipal Español de Talca · Documento interno de la directiva</footer>`;
  document.body.classList.add('imprimiendo');
  const quitar = () => { document.body.classList.remove('imprimiendo'); window.removeEventListener('afterprint', quitar); };
  window.addEventListener('afterprint', quitar);
  // espera a que cargue el logo antes de abrir el diálogo
  const img = hoja.querySelector('img');
  const abrir = () => setTimeout(() => { window.print(); setTimeout(quitar, 1000); }, 50);
  if (img.complete) abrir(); else { img.onload = abrir; img.onerror = abrir; }
}
