// Utilidades compartidas: formato de dinero y fechas, escape de HTML, imágenes.

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export const clp = n => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');

export const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const dos = n => String(n).padStart(2, '0');

/** Fecha de hoy en hora local, como 'AAAA-MM-DD'. */
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`; };

/** Mes actual como 'AAAA-MM'. */
export const periodoActual = () => hoy().slice(0, 7);

/** 'AAAA-MM' de una fecha 'AAAA-MM-DD'. */
export const periodoDe = fecha => String(fecha || '').slice(0, 7);

export const nombrePeriodo = p => p ? `${MESES[+p.slice(5, 7) - 1]} ${p.slice(0, 4)}` : '';

/** Los 12 periodos 'AAAA-MM' de un año. */
export const periodosDelAnio = anio => MESES.map((_, i) => `${anio}-${dos(i + 1)}`);

/** Periodos desde `desde` hasta `hasta` (inclusive), ambos 'AAAA-MM'. */
export function periodosEntre(desde, hasta) {
  const out = [];
  let [a, m] = desde.split('-').map(Number);
  const [ah, mh] = hasta.split('-').map(Number);
  while (a < ah || (a === ah && m <= mh)) {
    out.push(`${a}-${dos(m)}`);
    if (++m > 12) { m = 1; a++; }
    if (out.length > 240) break;
  }
  return out;
}

export function fechaCorta(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function fechaNum(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}-${m}-${a}`;
}

/** Achica una imagen y la devuelve como data URL JPEG (cabe en un documento). */
export function reducirImagen(file, max = 1200, calidad = 0.8) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = reject;
    lector.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', calidad));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(file);
  });
}

export const iniciales = nombre => String(nombre || '?').split(/\s+/).filter(Boolean)
  .slice(0, 2).map(p => p[0].toUpperCase()).join('');

export function avisar(texto, tipo = 'ok') {
  let caja = document.getElementById('avisos');
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'avisos';
    document.body.appendChild(caja);
  }
  const a = document.createElement('div');
  a.className = 'aviso aviso-' + tipo;
  a.textContent = texto;
  caja.appendChild(a);
  setTimeout(() => a.remove(), 3500);
}
