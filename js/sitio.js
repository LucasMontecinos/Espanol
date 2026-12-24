// Sitio público: lee la plantilla, el calendario, la tabla y el histórico.
import { iniciar, listar, obtener, config, historia, plantillasHistoricas, DEMO } from './datos.js';
import { esc, clp, fechaCorta, hoy, iniciales } from './util.js';

const $ = id => document.getElementById(id);
const NUESTRO = /espa[ñn]ol/i;

$('boton-menu').onclick = () => $('menu').classList.toggle('abierto');
$('menu').onclick = e => { if (e.target.tagName === 'A') $('menu').classList.remove('abierto'); };

function tarjetaJugador(j) {
  const foto = j.foto ? `<img src="${esc(j.foto)}" alt="${esc(j.nombre)}" loading="lazy">` : esc(iniciales(j.nombre));
  return `<article class="jugador">
    <div class="retrato">${foto}</div>
    ${j.numero !== '' && j.numero != null ? `<div class="numero">${esc(j.numero)}</div>` : ''}
    <div class="datos"><div class="nombre">${esc(j.nombre)}</div><div class="pos">${esc(j.posicion || '')}</div></div>
  </article>`;
}

const porNumero = (a, b) => (Number(a.numero) || 999) - (Number(b.numero) || 999);
const vacio = t => `<div class="vacio">${t}</div>`;

function textoCondicion(p) {
  return p.condicion === 'visita' ? 'Visita' : 'Local';
}

function marcador(p) {
  if (p.pts === '' || p.pts == null || p.ptsRival === '' || p.ptsRival == null) return '';
  const g = Number(p.pts) > Number(p.ptsRival);
  return `<span class="marcador ${g ? 'g' : 'p'}">${g ? 'G' : 'P'} ${esc(p.pts)}-${esc(p.ptsRival)}</span>`;
}

async function cargar() {
  await iniciar();
  if (DEMO) $('banda-demo').innerHTML = '<div class="demo-banda">Modo demo: los datos se guardan solo en este navegador.</div>';

  const [cfg, foto, plantilla, partidos, tabla, historico, hitos] = await Promise.all([
    config(), obtener('sitio', 'foto'), listar('plantilla'), listar('partidos'), listar('tabla'), plantillasHistoricas(), historia(),
  ]);
  pintarHistoria(hitos);

  // datos generales
  const lnb = (cfg.lnbUrl && !/lnbchile\.cl/.test(cfg.lnbUrl)) ? cfg.lnbUrl : 'https://lnbchile.com/';
  for (const id of ['link-lnb', 'link-lnb-menu', 'link-lnb-tabla']) $(id).href = lnb;
  if (cfg.instagram) $('link-instagram').href = cfg.instagram; else $('enlaces-pie').innerHTML = '<a href="admin.html">Administración</a>';
  $('lema').textContent = `Básquetbol · Liga Nacional · Temporada ${cfg.temporada || new Date().getFullYear()}`;
  if (cfg.nombreClub) $('pie-nombre').textContent = cfg.nombreClub;
  $('n-socios').textContent = cfg.sociosActivos ?? 0;
  $('valor-cuota').textContent = cfg.cuotaMensual ? clp(cfg.cuotaMensual) : '—';
  if (cfg.textoSocios) $('texto-socios').textContent = cfg.textoSocios;

  // foto de la plantilla actual
  if (foto?.img) {
    $('foto-portada').style.backgroundImage = `url("${foto.img}")`;
    $('foto-portada').classList.remove('vacia');
    $('foto-plantilla').innerHTML = `<div class="foto-plantilla"><img src="${esc(foto.img)}" alt="Plantilla ${esc(cfg.temporada || '')}"></div>`;
  }

  // plantilla y proyección
  const primer = plantilla.filter(j => j.categoria !== 'proyeccion').sort(porNumero);
  const proy = plantilla.filter(j => j.categoria === 'proyeccion').sort(porNumero);
  $('sub-plantilla').textContent = `Temporada ${cfg.temporada || ''} · ${primer.length} jugadores`;
  $('grilla-plantilla').innerHTML = primer.map(tarjetaJugador).join('') || vacio('Pronto publicaremos la plantilla.');
  $('grilla-proyeccion').innerHTML = proy.map(tarjetaJugador).join('') || vacio('Pronto publicaremos la proyección.');

  // calendario
  const orden = partidos.sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
  const h = hoy();
  const proximos = orden.filter(p => p.fecha >= h && !(p.pts !== '' && p.pts != null));
  $('lista-partidos').innerHTML = orden.map(p => `
    <div class="partido">
      <div class="fecha">${esc(fechaCorta(p.fecha))}<small>${esc(p.hora || '')}</small></div>
      <div class="rival">${p.condicion === 'visita' ? '@ ' : 'vs '}${esc(p.rival)}
        <small><span class="etiqueta ${p.condicion !== 'visita' ? 'local' : ''}">${textoCondicion(p)}</span> ${esc(p.lugar || '')} ${p.competencia ? '· ' + esc(p.competencia) : ''}</small></div>
      <div>${marcador(p)}</div>
    </div>`).join('') || vacio('El calendario se publicará pronto.');

  $('proximos-rivales').innerHTML = proximos.slice(0, 4).map(p => `
    <div class="rival-card">
      <div class="cuando">${esc(fechaCorta(p.fecha))} · ${esc(p.hora || '')} · ${textoCondicion(p)}</div>
      <div class="quien">${esc(p.rival)}</div>
      <div class="sub">${esc(p.lugar || p.competencia || '')}</div>
    </div>`).join('') || vacio('Sin partidos programados.');

  const sig = proximos[0];
  $('proximo').innerHTML = sig
    ? `<small>Próximo partido</small>
       <div class="vs">Español ${sig.condicion === 'visita' ? '@' : 'vs'} ${esc(sig.rival)}</div>
       <div class="info">${esc(fechaCorta(sig.fecha))} · ${esc(sig.hora || '')} hrs<br>${esc(sig.lugar || textoCondicion(sig))}</div>`
    : `<small>Temporada ${esc(cfg.temporada || '')}</small><div class="vs">¡Vamos Español!</div><div class="info">Sigue el calendario más abajo.</div>`;

  // tabla general
  const filas = tabla.sort((a, b) => (Number(a.orden) || 99) - (Number(b.orden) || 99) || (Number(b.pts) || 0) - (Number(a.pts) || 0));
  $('cuerpo-tabla').innerHTML = filas.map((t, i) => `
    <tr class="${NUESTRO.test(t.equipo) ? 'nuestro' : ''}">
      <td>${i + 1}</td><td class="eq">${esc(t.equipo)}</td><td>${esc(t.pj ?? '')}</td><td>${esc(t.pg ?? '')}</td><td>${esc(t.pp ?? '')}</td><td><b>${esc(t.pts ?? '')}</b></td>
    </tr>`).join('') || '<tr><td colspan="6">La tabla se publicará pronto.</td></tr>';

  // plantillas históricas
  const ordenT = t => Number(t.orden) || parseInt(String(t.anio).slice(-4).replace(/^(\d{2})$/, '20$1'), 10) || Number(String(t.anio).slice(0, 4)) || 0;
  const temps = historico.sort((a, b) => ordenT(a) - ordenT(b));
  $('temporadas').innerHTML = temps.map(t => {
    const nombres = lineas(t.integrantes);
    const campeon = /campe[oó]n/i.test(t.logros || '') && !/por confirmar/i.test(t.logros || '');
    return `<article class="temporada ${campeon ? 'campeona' : ''}">
      ${t.foto ? `<div class="img"><img src="${esc(t.foto)}" alt="${esc(t.titulo || t.anio)}" loading="lazy"></div>` : ''}
      <div class="c">
        <div class="anio">${campeon ? ESTRELLA : ''}${esc(t.anio)}${t.verificar ? ' <span class="etiqueta revisar">Por confirmar</span>' : ''}</div>
        ${t.titulo ? `<div>${esc(t.titulo)}</div>` : ''}
        ${t.logros ? `<div class="logro">${esc(t.logros)}</div>` : ''}
        ${t.entrenador ? `<div class="dt">Entrenador: ${esc(t.entrenador)}</div>` : ''}
        ${nombres.length ? `<ul>${nombres.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        ${t.notas ? `<p class="sub nota-t">${esc(t.notas)}</p>` : ''}
        ${t.fuentes ? `<p class="fuentes">Fuentes: ${enlaces(t.fuentes)}</p>` : ''}
      </div>
    </article>`;
  }).join('') || vacio('Aún no hay plantillas históricas cargadas.');
}

const ESTRELLA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';
const lineas = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
const lista = (titulo, t) => lineas(t).length ? `<div class="h-lista"><b>${titulo}</b><ul>${lineas(t).map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>` : '';
const enlaces = t => lineas(t).map(u => { try { return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace('www.', ''))}</a>`; } catch { return ''; } }).join(' · ');

function pintarHistoria(hitos) {
  const tiempo = hitos.filter(h => Number(h.orden)).sort((a, b) => Number(a.orden) - Number(b.orden) || String(a.fecha || '').localeCompare(String(b.fecha || '')));
  const titulos = tiempo.filter(h => h.tipo === 'Campeonato');
  const estrellas = titulos.filter(h => h.estrella);
  $('sub-historia').textContent = tiempo.length ? `${tiempo[0].anio} – ${tiempo[tiempo.length - 1].anio}` : '';
  $('estrellas').innerHTML = titulos.length ? titulos.map(h => `
    <div class="estrella ${h.estrella ? '' : 'menor'}" title="${esc(h.titulo)}">${ESTRELLA}<b>${esc(h.anio)}</b><span>${esc(h.competencia || '')}</span></div>`).join('')
    + `<p class="sub estrellas-total">${estrellas.length} estrellas de campeón de Chile</p>` : '';
  $('campeones').innerHTML = titulos.map(h => `
    <article class="campeon ${h.estrella ? '' : 'menor'}">
      <header><span class="c-estrella">${ESTRELLA}</span><div><b class="c-anio">${esc(h.anio)}</b><span class="c-comp">${esc(h.competencia || '')}</span></div>
        ${h.verificar ? '<span class="etiqueta revisar">Por confirmar</span>' : ''}</header>
      <h4>${esc(h.titulo)}</h4>
      ${h.resultado ? `<p class="hito-res">${h.rival ? 'Final vs ' + esc(h.rival) + ' · ' : ''}${esc(h.resultado)}</p>` : ''}
      ${lineas(h.cuerpoTecnico).length ? `<p class="dt">DT: ${lineas(h.cuerpoTecnico).map(t => esc(t.replace(/\s*\(entrenador(, )?/, ' (').replace(' ()', ''))).join(' · ')}</p>` : ''}
      ${lineas(h.jugadores).length ? `<ul class="c-plantel">${lineas(h.jugadores).map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p class="sub">Plantel por confirmar.</p>'}
      ${h.notas ? `<p class="nota-t">${esc(h.notas)}</p>` : ''}${h.fuentes ? `<p class="fuentes">Fuentes: ${enlaces(h.fuentes)}</p>` : ''}
    </article>`).join('') || '<div class="vacio">Sin títulos registrados.</div>';
  $('linea-tiempo').innerHTML = tiempo.map(h => `
    <article class="hito tipo-${esc(String(h.tipo || '').toLowerCase())}">
      <div class="hito-anio">${esc(h.anio)}</div>
      <div class="hito-cuerpo">
        <span class="etiqueta">${esc(h.tipo || '')}</span>${h.verificar ? ' <span class="etiqueta revisar">Por confirmar</span>' : ''}
        <h3>${h.tipo === 'Campeonato' && h.estrella ? ESTRELLA : ''}${esc(h.titulo)}</h3>
        ${h.resultado ? `<p class="hito-res">${h.rival ? 'vs ' + esc(h.rival) + ' · ' : ''}${esc(h.resultado)}</p>` : ''}
        <p>${esc(h.texto || '')}</p>
        ${lineas(h.jugadores).length || lineas(h.cuerpoTecnico).length || lineas(h.dirigentes).length || h.notas || h.fuentes ? `<details><summary>Plantel, cuerpo técnico y fuentes</summary>
          <div class="h-detalle">${lista('Jugadores', h.jugadores)}${lista('Cuerpo técnico', h.cuerpoTecnico)}${lista('Dirigentes', h.dirigentes)}</div>
          ${h.notas ? `<p class="sub">${esc(h.notas)}</p>` : ''}${h.fuentes ? `<p class="fuentes">Fuentes: ${enlaces(h.fuentes)}</p>` : ''}</details>` : ''}
      </div>
    </article>`).join('') || '<div class="vacio">Pronto publicaremos la historia del club.</div>';
  const tarjeta = h => `<div class="tarjeta-h"><h4>${esc(h.titulo)}</h4><p>${esc(h.texto || '')}</p>
    ${lista('', h.dirigentes) || lista('', h.jugadores)}${h.fuentes ? `<p class="fuentes">Fuentes: ${enlaces(h.fuentes)}</p>` : ''}</div>`;
  $('recintos').innerHTML = hitos.filter(h => h.tipo === 'Recinto').map(tarjeta).join('') || '<div class="vacio">Sin datos.</div>';
  $('dirigentes').innerHTML = hitos.filter(h => !Number(h.orden) && h.tipo === 'Directiva').map(tarjeta).join('') || '<div class="vacio">Sin datos.</div>';
}

cargar().catch(e => { console.error(e); document.body.insertAdjacentHTML('afterbegin', '<div class="demo-banda">No se pudieron cargar los datos. Intenta recargar la página.</div>'); });
