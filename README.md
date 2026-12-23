# Descargas+ YouTube

Extensión (Chrome, Opera, Edge, Firefox) + ayudante local para descargar de YouTube:

- **MP3** con portada cuadrada, título y artista incrustados (lo que ve tu reproductor de música).
- **MP4** con la mejor calidad disponible.
- **Listas completas** (incluso privadas, como "Sunday" o "Study"): cada lista en su propia carpeta;
  si vuelves a bajar la lista, solo descarga las canciones nuevas.


<!-- demo -->
<p align="center"><img src="docs/portada.png" alt="Descargas+ YouTube" width="720"></p>

## Así se ve

| Ayudante apagado | Fuera de YouTube | Un video detectado |
|---|---|---|
| <img src="docs/ayudante-apagado.png" alt="La extensión avisa que el ayudante está apagado" width="260"> | <img src="docs/fuera-de-youtube.png" alt="Pide abrir un video o lista de YouTube" width="260"> | <img src="docs/sin-descargas.png" alt="Video con botones MP3 y MP4" width="260"> |

**Una lista completa con su progreso de descarga:**

<img src="docs/video-en-lista.png" alt="Lista de YouTube descargándose" width="300">

### Paso a paso
1. Enciende el ayudante (`Encender ayudante.bat`); el aviso del menú cambia de *Apagado* a *Listo*.
2. Abre un video o una lista de YouTube y pulsa el icono de Descargas+.
3. Elige **MP3** (con portada, título y artista) o **MP4** (hasta 1080p) y sigue el progreso en el mismo menú.
<!-- /demo -->

## Cómo funciona

```
Extensión (popup)  --pedido-->  ayudante\servidor.py (127.0.0.1:39871)  -->  yt-dlp + ffmpeg
```

La extensión detecta si estás en un video, una lista o un video dentro de una lista, y recomienda
MP3 si parece música (categoría Música, canal "- Topic" o datos de canción) o MP4 si no.
Para listas privadas le pasa al ayudante tu sesión de YouTube; nunca sale de tu PC.

El ayudante solo acepta pedidos de extensiones (no de páginas web) y solo enlaces de YouTube.
Al arrancar actualiza yt-dlp, porque YouTube cambia seguido. Usa el puerto 39871
(el 8765 es del MCP de Google Workspace).

**Velocidad:** baja hasta 4 videos al mismo tiempo. Casi todo el tiempo de cada video es esperar
a YouTube (~7 s) y convertir a MP3 en un núcleo (~5 s por 3.5 min), no la descarga en sí.
Con 4 a la vez un álbum de 9 canciones bajó de 189 s a 77 s, con archivos idénticos bit por bit
(misma calidad). Se cambia con `PARALELO` en `servidor.py`.
Además reutiliza el análisis que hace al abrir el popup (un video empieza a bajar en ~2 s en vez
de ~9 s) y al arrancar hace un análisis de calentamiento, porque el primero tarda más (~8 s contra ~3 s).

## Instalar

1. Ayudante (una vez): `powershell -ExecutionPolicy Bypass -File ayudante\instalar.ps1`
   Crea `.venv`, instala yt-dlp, lo pone a arrancar con Windows y lo inicia.
   Requiere `ffmpeg` y `deno` en el PATH (yt-dlp usa deno para YouTube).
2. Extensión:
   - Chrome / Opera / Edge: `chrome://extensions` → Modo desarrollador → **Cargar descomprimida** → carpeta `extension`.
   - Firefox, de prueba: `about:debugging` → Este Firefox → Cargar complemento temporal →
     `dist\descargas-yt-1.2.0.xpi` (se quita al cerrar Firefox).
   - **Firefox, permanente:** Firefox solo instala para siempre complementos firmados por Mozilla
     (gratis, unos minutos):
     1. Entra a https://addons.mozilla.org/developers/ → **Enviar un nuevo complemento**.
     2. Elige **En tu propio sitio** (no se publica en la tienda).
     3. Sube `dist\descargas-yt-1.2.0.xpi`. Si pregunta por código fuente: no hace falta (no está minificado).
     4. Descarga el `.xpi` firmado y arrástralo a una ventana de Firefox → **Añadir**.
     Para una versión nueva: sube la versión en ese mismo complemento (el `version` del manifest debe subir).

## Armar el .xpi

```
npx web-ext lint  --source-dir extension
npx web-ext build --source-dir extension --artifacts-dir dist --filename "descargas-yt-{version}.zip" --overwrite-dest
copy dist\descargas-yt-<versión>.zip dist\descargas-yt-<versión>.xpi
```

Pruebas: `node pruebas/popup.js <carpeta>` (fotos en Chromium) y `node pruebas/firefox.js <carpeta>`
(instala el .xpi en Firefox real). Ambas necesitan el ayudante corriendo.

## Carpetas

- Música: `%USERPROFILE%\Music\YouTube\` (listas en `Music\YouTube\<nombre de la lista>\`)
- Videos: `%USERPROFILE%\Videos\YouTube\`

Para cambiarlas crea `ayudante\config.json`:

```json
{ "musica": "D:\\Musica", "videos": "D:\\Videos" }
```

## Si algo falla

- Popup dice "El ayudante está apagado": abre `ayudante\iniciar.vbs`.
- Errores raros de YouTube: reinicia el ayudante (se actualiza yt-dlp solo). Registro en `ayudante\servidor.log`.
- Probar a mano sin actualizar: `ayudante\.venv\Scripts\python.exe ayudante\servidor.py --sin-actualizar`

<!-- readme-completo -->

## Requisitos

- Windows 10 u 11 con conexión a internet (para la primera instalación).

## Uso

Con el ayudante encendido, abre un video de YouTube y usa el botón de la extensión para bajar MP3 (con portada y artista) o MP4.

## Cómo funciona (diagrama)

```mermaid
flowchart LR
  A[Extension] -->|127.0.0.1:39871| B[ayudante/servidor.py]
  B --> C[yt-dlp + ffmpeg]
  C --> D[(Carpeta de descargas)]
```

## Pruebas

`npm run prueba` y `prueba:firefox` (requieren `npm install`).

## Diagnóstico

El instalador guarda un registro en `instalacion.log` (versión de Windows, pasos y errores) y, si algo falla, lo copia al portapapeles listo para pegar. No incluye contraseñas ni datos personales.

## Licencia

MIT, ver [`LICENSE`](LICENSE).

<!-- instalador -->
## Instalación en una PC nueva (sin Claude ni nada previo)

1. Descarga el repositorio (`Code` → `Download ZIP`, descomprime) o clónalo con `git clone`.
2. Haz doble clic en **`Instalar.bat`**.
3. Espera a que termine: prepara todo lo que necesita (herramientas, librerías y configuración) y deja el proyecto listo.

Si algo falla, el instalador copia solo un **diagnóstico** al portapapeles (versión, sistema y registro de la instalación, sin datos personales). Pégalo en el chat para que te ayuden. El registro completo queda en `instalacion.log`.

Requisitos: Windows 10/11 con internet. Todo lo demás lo instala el propio `Instalar.bat` (usa `winget`).
