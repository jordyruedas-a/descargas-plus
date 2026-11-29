"""Ayudante local de Descargas+ YouTube.

Recibe pedidos de la extensión en http://127.0.0.1:39871 y descarga con yt-dlp:
MP3 con portada cuadrada, título y artista, o MP4. Hasta 4 videos al mismo tiempo.
Solo acepta pedidos que vengan de una extensión (Origin chrome-extension:// o
moz-extension://) y solo URLs de YouTube.
"""
import copy
import json
import logging
import os
import queue
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

PUERTO = 39871
AQUI = Path(__file__).resolve().parent
CONFIG = AQUI / 'config.json'

logging.basicConfig(
    filename=AQUI / 'servidor.log', level=logging.INFO, encoding='utf-8',
    format='%(asctime)s %(levelname)s %(message)s')
log = logging.getLogger('descargas')

# YouTube cambia seguido y rompe yt-dlp viejos: actualizar al arrancar.
if '--sin-actualizar' not in sys.argv:
    try:
        subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', '-U', 'yt-dlp[default]'],
                       timeout=180, capture_output=True,
                       creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except Exception as e:  # sin internet, etc.: seguir con la versión instalada
        log.warning('No se pudo actualizar yt-dlp: %s', e)

import yt_dlp  # noqa: E402
from yt_dlp.postprocessor import PostProcessor  # noqa: E402

HOSTS = {'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'}
# "(Official Video)", "[Lyrics]", "(Audio Oficial)", etc.
BASURA = re.compile(
    r'\s*[(\[][^)\]]*\b(official|oficial|video|v[íi]deo|audio|lyrics?|letra|visualizer|'
    r'hd|hq|4k|mv|en vivo|live)\b[^)\]]*[)\]]', re.I)
RECORTE_CUADRADO = "crop='if(gt(ih,iw),iw,ih)':'if(gt(iw,ih),ih,iw)'"


def cargar_config():
    config = {
        'musica': str(Path.home() / 'Music' / 'YouTube'),
        'videos': str(Path.home() / 'Videos' / 'YouTube'),
    }
    if CONFIG.exists():
        config.update(json.loads(CONFIG.read_text(encoding='utf-8')))
    return config


def url_valida(url):
    p = urlparse(url or '')
    return p.scheme == 'https' and p.hostname in HOSTS


def archivo_cookies(cookies):
    """Escribe las cookies que manda la extensión en formato Netscape (para listas privadas)."""
    if not cookies:
        return None
    f = tempfile.NamedTemporaryFile('w', suffix='.txt', delete=False, encoding='utf-8')
    f.write('# Netscape HTTP Cookie File\n')
    for c in cookies:
        dominio = c['domain']
        f.write('\t'.join([
            dominio, 'TRUE' if dominio.startswith('.') else 'FALSE', c.get('path', '/'),
            'TRUE' if c.get('secure') else 'FALSE', str(int(c.get('expira') or 0)),
            c['name'], c['value']]) + '\n')
    f.close()
    return f.name


class Etiquetas(PostProcessor):
    """Deja artista y título limpios antes de nombrar el archivo y escribir metadatos."""

    def __init__(self, album=None):
        super().__init__()
        self.album = album  # nombre de la lista, si el video viene de una

    def run(self, info):
        artista = info.get('artist') or next(iter(info.get('artists') or []), None)
        titulo = info.get('track')
        if not titulo:
            titulo = BASURA.sub('', info.get('title') or '').strip()
            partes = re.split(r'\s+[-–—]\s+', titulo, maxsplit=1)
            if not artista and len(partes) == 2:
                artista, titulo = (s.strip() for s in partes)
        if not artista:
            canal = info.get('uploader') or info.get('channel') or ''
            artista = re.sub(r'\s*-\s*Topic$', '', canal).strip() or 'Desconocido'
        info['artist'] = artista
        info['artists'] = [artista]
        info['track'] = titulo or info.get('title') or info.get('id')
        if not info.get('album') and self.album:
            info['album'] = self.album
        return [], info


class PortadaCuadrada(PostProcessor):
    """Recorta la miniatura al centro en cuadrado, como portada de disco.

    Se hace aparte porque yt-dlp no pasa por ffmpeg si la miniatura ya viene en JPG.
    """

    def run(self, info):
        for miniatura in info.get('thumbnails') or []:
            ruta = miniatura.get('filepath')
            if not ruta or not os.path.exists(ruta):
                continue
            temporal = ruta + '.cuadrada.jpg'
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', ruta, '-vf', RECORTE_CUADRADO,
                            '-q:v', '2', temporal],
                           creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            if os.path.exists(temporal):
                os.replace(temporal, ruta)
        return [], info


class Registro:
    """Logger para yt-dlp: guarda los errores en el trabajo para mostrarlos en la extensión."""

    def __init__(self, trabajo, cancion=None):
        self.trabajo = trabajo
        self.cancion = cancion  # cada video de la lista trae su propio Registro (van en paralelo)

    def debug(self, msg):
        pass

    def info(self, msg):
        pass

    def warning(self, msg):
        log.warning(msg)

    def error(self, msg):
        msg = re.sub(r'\x1b\[[0-9;]*m', '', msg)
        log.error(msg)
        motivo = next((texto for clave, texto in MOTIVOS if clave in msg), None)
        if not motivo:
            motivo = msg.replace('ERROR: ', '')[:200]
        cancion = self.cancion
        self.trabajo['errores'].append(f'{cancion}: {motivo}' if cancion else motivo)


# Errores comunes de YouTube traducidos para el popup (el original queda en servidor.log).
MOTIVOS = [
    ('confirm your age', 'restricción de edad (inicia sesión en YouTube en este navegador)'),
    ('Music Premium', 'solo para YouTube Music Premium'),
    ('Private video', 'video privado'),
    ('not available', 'no disponible en tu país'),
    ('unavailable', 'no disponible en YouTube'),
    ('confirm you', 'YouTube pide confirmar que no eres un bot'),
]


def opciones(formato, carpeta, trabajo, cookies, cancion=None):
    op = {
        'outtmpl': str(Path(carpeta) / '%(artist)s - %(track)s.%(ext)s'),
        'noplaylist': True,
        'ignoreerrors': True,   # el error queda en el trabajo; no detiene la lista
        'nooverwrites': True,   # si ya está descargado, se salta
        'writethumbnail': True,
        'windowsfilenames': True,
        'concurrent_fragment_downloads': 4,
        'quiet': True,
        'noprogress': True,
        'logger': Registro(trabajo, cancion),
        'cookiefile': cookies,
    }
    if formato == 'mp3':
        op.update({
            'format': 'bestaudio/best',
            'postprocessors': [
                {'key': 'FFmpegThumbnailsConvertor', 'format': 'jpg', 'when': 'before_dl'},
                {'key': 'FFmpegExtractAudio', 'preferredcodec': 'mp3', 'preferredquality': '0'},
                {'key': 'FFmpegMetadata', 'add_metadata': True},
                {'key': 'EmbedThumbnail'},
            ],
        })
    else:
        op.update({
            # H.264 primero: AV1/VP9 no abren en muchos reproductores de Windows.
            'format': 'bv*[vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
            'merge_output_format': 'mp4',
            'postprocessors': [
                {'key': 'FFmpegThumbnailsConvertor', 'format': 'jpg', 'when': 'before_dl'},
                {'key': 'FFmpegMetadata', 'add_metadata': True},
                {'key': 'EmbedThumbnail'},
            ],
        })
    return op


TRABAJOS = {}
COLA = queue.Queue()
# Videos que se bajan al mismo tiempo (entre todas las descargas). Casi todo el tiempo de cada
# video es esperar a YouTube y convertir a MP3 en un solo núcleo: en paralelo rinde ~4 veces más,
# sin tocar la calidad. Más de 4 no conviene: la PC se traba y YouTube empieza a frenar.
PARALELO = 4
CUPOS = threading.BoundedSemaphore(PARALELO)
CANDADO = threading.Lock()
# Última sesión de YouTube que mandó la extensión (solo en memoria). YouTube rota las cookies
# cada pocos minutos, así que la extensión la reenvía y cada video usa la más reciente.
SESION = {'cookies': None}


def nombre_carpeta(texto):
    return re.sub(r'[<>:"/\\|?*]', '_', texto or '').strip(' .') or 'Lista'


def con_sesion(funcion, *args):
    """Corre funcion(cookiefile, *args) con la sesión más reciente escrita en un archivo temporal."""
    cookies = archivo_cookies(SESION['cookies'])
    try:
        return funcion(cookies, *args)
    finally:
        if cookies:
            Path(cookies).unlink(missing_ok=True)


def leer_lista(cookies, url):
    op = {'quiet': True, 'skip_download': True, 'cookiefile': cookies,
          'extract_flat': 'in_playlist', 'logger': Registro({'errores': []})}
    with yt_dlp.YoutubeDL(op) as ydl:
        datos = ydl.extract_info(url, download=False)
    videos = [(f"https://www.youtube.com/watch?v={e['id']}", e.get('title') or e['id'])
              for e in datos.get('entries') or [] if e and e.get('id')]
    return datos.get('title') or 'Lista', videos


def extraer_video(cookies, url):
    op = {'quiet': True, 'skip_download': True, 'cookiefile': cookies, 'noplaylist': True,
          'logger': Registro({'errores': []})}
    with yt_dlp.YoutubeDL(op) as ydl:
        return ydl.extract_info(url, download=False, process=False)


# Lo que /info ya analizó al abrir el popup se reutiliza al darle descargar: analizar un video
# en YouTube tarda 3-8 s y así la descarga empieza casi al instante.
ANALISIS = {}
VIGENCIA = 20 * 60  # los enlaces de descarga de YouTube duran horas; 20 min es seguro


def analizar(url, funcion):
    """funcion(cookies, url) una sola vez por URL; si ya va en curso, espera ese mismo resultado."""
    with CANDADO:
        for vieja in [u for u, a in ANALISIS.items() if time.time() - a['hora'] > VIGENCIA]:
            del ANALISIS[vieja]
        entrada = ANALISIS.get(url)
        propia = entrada is None
        if propia:
            entrada = ANALISIS[url] = {'listo': threading.Event(), 'datos': None, 'hora': time.time()}
    if propia:
        try:
            entrada['datos'] = con_sesion(funcion, url)
        finally:
            entrada['listo'].set()
            if entrada['datos'] is None:
                ANALISIS.pop(url, None)
    entrada['listo'].wait(90)
    if entrada['datos'] is None:
        raise RuntimeError(f'No se pudo analizar {url}')
    return entrada['datos']


def descargar_video(cookies, url, formato, carpeta, album, trabajo, cancion=None, crudo=None):
    def progreso(d):
        if d['status'] == 'downloading':
            total = d.get('total_bytes') or d.get('total_bytes_estimate')
            if total:
                trabajo['porcentaje'] = round(100 * d.get('downloaded_bytes', 0) / total)
        elif d['status'] == 'finished':
            trabajo['porcentaje'] = 100

    def terminado(_archivo):
        with CANDADO:
            trabajo['hechos'] += 1

    op = opciones(formato, carpeta, trabajo, cookies, cancion)
    if not trabajo['lista']:  # en listas el avance se cuenta por canciones terminadas
        op['progress_hooks'] = [progreso]
    op['post_hooks'] = [terminado]
    with yt_dlp.YoutubeDL(op) as ydl:
        ydl.add_post_processor(Etiquetas(album), when='pre_process')
        if formato == 'mp3':
            ydl.add_post_processor(PortadaCuadrada(), when='before_dl')
        if crudo:
            ydl.process_ie_result(copy.deepcopy(crudo), download=True)
        else:
            ydl.download([url])


def video_de_lista(trabajo, url, nombre, carpeta, album):
    with CUPOS:
        with CANDADO:
            trabajo['bajando'].append(nombre)
        try:
            # Cada video con la sesión del momento: YouTube la rota mientras avanza la lista.
            con_sesion(descargar_video, url, trabajo['formato'], carpeta, album, trabajo, nombre)
        finally:
            with CANDADO:
                trabajo['bajando'].remove(nombre)
                trabajo['actual'] += 1


def procesar(trabajo):
    config = cargar_config()
    base = Path(config['musica'] if trabajo['formato'] == 'mp3' else config['videos'])
    trabajo['carpeta'] = str(base)
    trabajo['estado'] = 'descargando'
    try:
        if trabajo['lista']:
            titulo, videos = analizar(trabajo['url'], leer_lista)
            trabajo['total'] = len(videos)
            carpeta = base / nombre_carpeta(titulo)
            with ThreadPoolExecutor(PARALELO) as hilos:
                for url, nombre in videos:
                    hilos.submit(video_de_lista, trabajo, url, nombre, carpeta, titulo)
        else:
            trabajo['total'] = 1
            try:
                crudo = analizar(trabajo['url'], extraer_video)
            except Exception:
                crudo = None  # sin análisis previo: yt-dlp lo hace y deja el error en el trabajo
            with CUPOS:
                con_sesion(descargar_video, trabajo['url'], trabajo['formato'], base, None, trabajo,
                           None, crudo)
            trabajo['actual'] = 1
        trabajo['estado'] = 'listo' if trabajo['hechos'] else 'error'
    except Exception as e:
        log.exception('Falló %s', trabajo['url'])
        trabajo['errores'].append(str(e)[:300])
        trabajo['estado'] = 'error'


def trabajar():
    # Cada descarga en su propio hilo; CUPOS limita cuántos videos van al mismo tiempo en total.
    while True:
        trabajo = COLA.get()
        threading.Thread(target=procesar, args=(trabajo,), daemon=True).start()


def info(url):
    """Datos rápidos para el popup: título, si es música y cuántos videos trae la lista."""
    if '/playlist' in url:
        titulo, videos = analizar(url, leer_lista)
        return {'titulo': titulo, 'cantidad': len(videos)}
    datos = analizar(url, extraer_video)
    musica = ('Music' in (datos.get('categories') or []) or bool(datos.get('track'))
              or (datos.get('uploader') or '').endswith(' - Topic'))
    return {'titulo': datos.get('title'), 'musica': musica}


class Manejador(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def origen_valido(self):
        origen = self.headers.get('Origin', '')
        return origen.startswith(('chrome-extension://', 'moz-extension://'))

    def responder(self, codigo, datos):
        cuerpo = json.dumps(datos, ensure_ascii=False).encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(cuerpo)))
        if self.origen_valido():
            self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
            self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_OPTIONS(self):
        self.responder(204 if self.origen_valido() else 403, {})

    def do_POST(self):
        if not self.origen_valido():
            return self.responder(403, {'error': 'Solo la extensión puede usar el ayudante.'})
        try:
            largo = int(self.headers.get('Content-Length') or 0)
            datos = json.loads(self.rfile.read(largo) or b'{}')
        except ValueError:
            return self.responder(400, {'error': 'Pedido inválido.'})

        if datos.get('cookies'):
            SESION['cookies'] = datos['cookies']
        if self.path == '/cookies':
            return self.responder(200, {'ok': True})

        if self.path == '/estado':
            with CANDADO:  # las listas cambian mientras se bajan en paralelo
                recientes = [dict(t, bajando=list(t['bajando']), errores=list(t['errores']))
                             for t in sorted(TRABAJOS.values(), key=lambda t: t['creado'], reverse=True)[:6]]
            return self.responder(200, {'version': yt_dlp.version.__version__, 'trabajos': recientes})

        if self.path == '/abrir':
            config = cargar_config()
            carpeta = Path(config['musica'] if datos.get('formato') == 'mp3' else config['videos'])
            carpeta.mkdir(parents=True, exist_ok=True)
            os.startfile(carpeta)
            return self.responder(200, {'ok': True})

        url = datos.get('url')
        if not url_valida(url):
            return self.responder(400, {'error': 'Solo se aceptan enlaces de YouTube.'})

        if self.path == '/info':
            try:
                return self.responder(200, info(url))
            except Exception as e:
                return self.responder(502, {'error': str(e)[:300]})

        if self.path == '/descargar':
            formato = 'mp4' if datos.get('formato') == 'mp4' else 'mp3'
            trabajo = {
                'id': uuid.uuid4().hex[:8], 'url': url, 'formato': formato,
                'lista': '/playlist' in url, 'titulo': datos.get('titulo') or url,
                'estado': 'en cola', 'actual': 0, 'total': 0, 'hechos': 0,
                'porcentaje': 0, 'bajando': [], 'errores': [], 'carpeta': '', 'creado': time.time(),
            }
            TRABAJOS[trabajo['id']] = trabajo
            COLA.put(trabajo)
            return self.responder(200, {'id': trabajo['id']})

        self.responder(404, {'error': 'Ruta desconocida.'})


def calentar():
    """El primer análisis tras arrancar tarda ~8 s (YouTube carga su reproductor); después ~3 s.
    Se hace uno de prueba al arrancar para que tu primera descarga no pague esa espera."""
    try:
        extraer_video(None, 'https://www.youtube.com/watch?v=jNQXAC9IVRw')
    except Exception as e:
        log.warning('Calentamiento falló: %s', e)


def main():
    if not shutil.which('ffmpeg'):
        log.error('ffmpeg no está en el PATH: no se podrán crear MP3 ni unir MP4.')
    threading.Thread(target=trabajar, daemon=True).start()
    threading.Thread(target=calentar, daemon=True).start()
    servidor = ThreadingHTTPServer(('127.0.0.1', PUERTO), Manejador)
    log.info('Ayudante listo en http://127.0.0.1:%d (yt-dlp %s)', PUERTO, yt_dlp.version.__version__)
    servidor.serve_forever()


if __name__ == '__main__':
    main()
