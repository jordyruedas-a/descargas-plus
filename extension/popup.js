// Popup de Descargas+ YouTube: detecta video/lista en la pestaña y manda el pedido al ayudante local.
// API y cookiesYouTube() vienen de cookies.js
const ORIGENES = ['https://*.youtube.com/*', 'http://127.0.0.1:39871/*'];
const $ = (id) => document.getElementById(id);

// chrome.* con callbacks funciona igual en Chrome, Opera y Firefox.
const promesa = (fn, ...args) => new Promise((ok) => fn(...args, ok));

let pagina = null; // { id, video, lista, titulo }
let tituloLista = '';
const abiertos = new Set(); // listas de errores que el usuario dejó abiertas

async function api(ruta, datos = {}) {
  const r = await fetch(API + ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error || `Error ${r.status}`);
  return json;
}

function el(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

const icono = (nombre) => $(`i-${nombre}`).content.cloneNode(true);

function avisar(texto) {
  $('aviso').textContent = texto;
  $('aviso').hidden = !texto;
}

function estado(conectado) {
  $('estado').hidden = false;
  $('estado').classList.toggle('apagado', !conectado);
  $('estado-txt').textContent = conectado ? 'Listo' : 'Apagado';
}

// Tarjeta central para cuando no hay nada que descargar todavía.
function mensaje(nombreIcono, titulo, ...texto) {
  $('vacio').hidden = false;
  $('vacio-icono').replaceChildren(icono(nombreIcono));
  $('vacio-titulo').textContent = titulo;
  $('vacio-texto').replaceChildren(...texto.map((t) => (typeof t === 'string' ? t : el('code', '', t.code))));
}

function leerPestana(tab) {
  let url;
  try { url = new URL(tab.url); } catch { return null; }
  if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
  const id = url.searchParams.get('v')
    || (url.pathname.startsWith('/shorts/') ? url.pathname.split('/')[2] : null);
  const lista = url.searchParams.get('list');
  if (!id && !lista) return null;
  return {
    id,
    video: id && `https://www.youtube.com/watch?v=${id}`,
    lista: lista && `https://www.youtube.com/playlist?list=${lista}`,
    titulo: (tab.title || '').replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube( Music)?$/, ''),
  };
}

function mostrarInfo(galletas) {
  if (pagina.video) {
    $('video').hidden = false;
    $('video-titulo').textContent = pagina.titulo;
    const img = $('miniatura');
    img.onload = () => img.classList.add('cargada');
    img.src = `https://i.ytimg.com/vi/${pagina.id}/hqdefault.jpg`;
    api('/info', { url: pagina.video, cookies: galletas }).then((d) => {
      $('video-titulo').textContent = d.titulo || pagina.titulo;
      $('sello').textContent = d.musica ? 'Música' : 'Video';
      $('sello').hidden = false;
      document.querySelector(`#video [data-formato="${d.musica ? 'mp3' : 'mp4'}"]`).classList.add('recomendado');
    }).catch(() => {});
  }
  if (pagina.lista) {
    $('lista').hidden = false;
    api('/info', { url: pagina.lista, cookies: galletas }).then((d) => {
      tituloLista = d.titulo || 'Lista';
      $('lista-titulo').textContent = tituloLista;
      $('lista-cuenta').textContent = `${d.cantidad} ${d.cantidad === 1 ? 'elemento' : 'elementos'}`;
    }).catch((e) => {
      $('lista-titulo').textContent = 'No se pudo leer la lista';
      $('lista-cuenta').textContent = e.message;
    });
  }
}

async function descargar(boton) {
  const esLista = boton.dataset.que === 'lista';
  const url = esLista ? pagina.lista : pagina.video;
  const titulo = esLista ? tituloLista || 'Lista' : $('video-titulo').textContent;
  boton.disabled = true;
  avisar('');
  try {
    await api('/descargar', { url, formato: boton.dataset.formato, titulo, cookies: await cookiesYouTube() });
    actualizar();
  } catch (e) {
    avisar(e.message);
  } finally {
    setTimeout(() => { boton.disabled = false; }, 1500);
  }
}

function detalle(t) {
  const formato = t.formato.toUpperCase();
  if (t.estado === 'en cola') return `${formato} · en cola`;
  if (t.estado === 'error') return `${formato} · no se pudo descargar`;
  if (t.estado === 'listo') {
    return t.lista ? `${formato} · ${t.hechos} de ${t.total} bajadas` : `${formato} · listo`;
  }
  if (!t.lista) return `${formato} · ${t.porcentaje}%`;
  if (!t.total) return `${formato} · leyendo la lista…`;
  const ahora = t.bajando[0] ? ` · ${t.bajando[0]}` : '';
  return `${formato} · ${t.actual} de ${t.total}${ahora}`;
}

function avance(t) {
  if (t.estado === 'listo') return 100;
  if (t.lista) return t.total ? (t.actual / t.total) * 100 : 0;
  return t.porcentaje;
}

function pintarTrabajo(t) {
  const li = el('li', `trabajo ${t.estado === 'en cola' ? '' : t.estado}`);
  const caja = el('span', 't-icono');
  caja.append(icono(t.estado === 'listo' ? 'listo' : t.estado === 'error' ? 'error' : t.formato));
  li.append(caja, el('div', 't-nombre', t.titulo), el('div', 't-detalle', detalle(t)));

  if (t.estado === 'descargando' || t.estado === 'listo') {
    const barra = el('div', 'barra');
    const relleno = el('div');
    relleno.style.width = `${Math.min(100, avance(t))}%`;
    barra.append(relleno);
    li.append(barra);
  }
  if (t.errores.length) {
    const detalles = el('details', 't-errores');
    detalles.dataset.id = t.id;
    detalles.open = abiertos.has(t.id);
    detalles.ontoggle = () => (detalles.open ? abiertos.add(t.id) : abiertos.delete(t.id));
    const n = t.errores.length;
    detalles.append(el('summary', '', `${n} ${n === 1 ? 'no se pudo bajar' : 'no se pudieron bajar'}`));
    const ul = el('ul');
    ul.append(...t.errores.map((e) => el('li', '', e)));
    detalles.append(ul);
    li.append(detalles);
  }
  return li;
}


async function actualizar() {
  try {
    const { trabajos } = await api('/estado');
    $('trabajos').hidden = trabajos.length === 0;
    $('lista-trabajos').replaceChildren(...trabajos.map(pintarTrabajo));
    return true;
  } catch {
    return false;
  }
}

async function iniciar() {
  const permitido = await promesa(chrome.permissions.contains, { origins: ORIGENES });
  if (!permitido) {
    // Firefox puede instalar sin conceder los permisos de sitio.
    mensaje('llave', 'Falta un permiso', 'La extensión necesita acceso a YouTube y al ayudante de tu PC.');
    $('permiso').hidden = false;
    $('permiso').onclick = () => chrome.permissions.request({ origins: ORIGENES }, (ok) => ok && location.reload());
    return;
  }

  const conectado = await actualizar();
  estado(conectado);
  if (!conectado) {
    mensaje('apagado', 'El ayudante está apagado',
      'Ábrelo con ', { code: 'ayudante\\iniciar.vbs' }, '. Arranca solo al prender la PC.');
    return;
  }
  $('pie').hidden = false;
  setInterval(actualizar, 1000);

  const [tab] = await promesa(chrome.tabs.query, { active: true, currentWindow: true });
  pagina = tab && leerPestana(tab);
  if (!pagina) {
    mensaje('youtube', 'Abre algo de YouTube', 'Entra a un video o a una lista y vuelve a abrir Descargas+.');
    return;
  }
  mostrarInfo(await cookiesYouTube());
}

document.addEventListener('click', (e) => {
  const boton = e.target.closest('button');
  if (!boton) return;
  if (boton.dataset.formato) descargar(boton);
  if (boton.dataset.abrir) api('/abrir', { formato: boton.dataset.abrir }).catch((err) => avisar(err.message));
});

iniciar();
