<p align="center">
  <img src="docs/portada.png" alt="Descargas+ — de YouTube a MP3 con portada o a MP4, listas completas" width="100%">
</p>

<p align="center">
  <img alt="Versión" src="https://img.shields.io/badge/versión-1.2.0-ff4063">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-1c1c1f">
  <img alt="Navegadores" src="https://img.shields.io/badge/Chrome%20·%20Opera%20·%20Edge%20·%20Firefox-compatible-34a853">
  <img alt="Ayudante" src="https://img.shields.io/badge/ayudante-Python%20%2B%20yt--dlp-3776ab">
  <img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-blue">
</p>

**Descargas+** es una extensión con un pequeño ayudante local para bajar de YouTube:

- **MP3** con portada cuadrada, título y artista incrustados, para que tu reproductor de música los muestre bien.
- **MP4** con la mejor calidad disponible (H.264, compatible con todo).
- **Listas completas**, incluso privadas: cada lista en su carpeta, y si la vuelves a bajar solo descarga lo nuevo.

<p align="center">
  <img src="docs/video-en-lista.png" alt="Popup de Descargas+ con un video, su lista y descargas en curso" width="340">
</p>

> Capturas con *Big Buck Bunny* (Blender Foundation, licencia Creative Commons Attribution 3.0).
> Usa Descargas+ solo con contenido que tengas derecho a descargar.

## Qué hace

| | |
|---|---|
| 🎯 **Detecta lo que ves** | Un video, una lista o un video dentro de una lista. |
| 🎵 **Recomienda el formato** | MP3 si parece música (categoría Música, canal "- Topic" o datos de canción); MP4 si no. |
| 🖼️ **MP3 bien etiquetado** | Portada recortada en cuadrado, título y artista separados ("Artista – Canción"). |
| 📂 **Listas privadas** | Le pasa al ayudante tu sesión de YouTube, que nunca sale de tu PC. |
| ⚡ **4 a la vez** | Un álbum de 9 canciones bajó de 189 s a 77 s, con archivos idénticos bit por bit. |
| 🔁 **Sin duplicados** | Al repetir una lista, solo baja las canciones nuevas. |
| 🧾 **Errores claros** | "No disponible en tu país", "solo para YouTube Music Premium"… con el nombre de la canción. |

## Capturas

<table>
  <tr>
    <td align="center"><img src="docs/sin-descargas.png" alt="Video listo para bajar" width="260"><br><sub>Video listo para bajar</sub></td>
    <td align="center"><img src="docs/fuera-de-youtube.png" alt="Fuera de YouTube" width="260"><br><sub>Fuera de YouTube</sub></td>
    <td align="center"><img src="docs/ayudante-apagado.png" alt="Ayudante apagado" width="260"><br><sub>Si el ayudante está apagado</sub></td>
  </tr>
</table>

## Cómo funciona

```
Extensión (popup) ──pedido──►  ayudante/servidor.py (127.0.0.1:39871) ──►  yt-dlp + ffmpeg
```

- El ayudante solo acepta pedidos de extensiones (no de páginas web) y solo enlaces de YouTube.
- Al arrancar actualiza yt-dlp, porque YouTube cambia seguido.
- YouTube renueva las cookies cada pocos minutos: la extensión le reenvía la sesión al ayudante cuando cambia,
  y cada video de una lista larga se baja con cookies recientes.
- El análisis que hace al abrir el popup se reutiliza al darle descargar: un video empieza a bajar en ~2 s en vez de ~9 s.

## Instalar

**Requisitos:** Windows, Python 3.11+, [ffmpeg](https://ffmpeg.org) y [deno](https://deno.com) en el PATH (yt-dlp usa deno para YouTube).

**1. Ayudante (una vez)**

```powershell
powershell -ExecutionPolicy Bypass -File ayudante\instalar.ps1
```

Crea `ayudante\.venv`, instala yt-dlp, lo pone a arrancar con Windows y lo inicia.

**2. Extensión** — descarga la última versión en **[Releases](../../releases/latest)**.
- **Chrome, Opera o Edge:** descomprime el `.zip` → `chrome://extensions` → **Modo de desarrollador** → **Cargar descomprimida**.
- **Firefox, de prueba:** `about:debugging` → **Este Firefox** → **Cargar complemento temporal** → el `.xpi`.
- **Firefox, permanente:** súbelo gratis a [addons.mozilla.org/developers](https://addons.mozilla.org/developers/) como
  **En tu propio sitio**, descarga el `.xpi` firmado y arrástralo a Firefox.

## Carpetas

- Música: `%USERPROFILE%\Music\YouTube\` (cada lista en su subcarpeta)
- Videos: `%USERPROFILE%\Videos\YouTube\`

Para cambiarlas crea `ayudante\config.json`:

```json
{ "musica": "D:\\Musica", "videos": "D:\\Videos" }
```

## Si algo falla

- El popup dice **"El ayudante está apagado"**: abre `ayudante\iniciar.vbs`.
- Errores raros de YouTube: reinicia el ayudante (se actualiza yt-dlp solo). El registro está en `ayudante\servidor.log`.
- Probar a mano sin actualizar: `ayudante\.venv\Scripts\python.exe ayudante\servidor.py --sin-actualizar`.
- Las pistas "- Topic" sin licencia en tu país y las de YouTube Music Premium no se pueden bajar.

## Privacidad

Todo pasa en tu PC. La extensión solo habla con el ayudante en `127.0.0.1`. Tu sesión de YouTube se usa para las
listas privadas: el ayudante la guarda en memoria, la escribe en un archivo temporal solo mientras yt-dlp la usa y
lo borra al terminar. No se manda a ningún otro lado.

## Pruebas

```bash
npm install
npx playwright install chromium
node pruebas/demo.js              # capturas del popup (simula el ayudante)
npm run prueba                    # popup en Chromium con el ayudante corriendo
npm run prueba:firefox            # popup en Firefox (Selenium)
```

## Archivos

| Archivo | Para qué |
|---|---|
| `extension/` | La extensión (Manifest V3): popup, detección de la página y envío de la sesión. |
| `ayudante/servidor.py` | Servidor local con yt-dlp: análisis, descargas en paralelo, etiquetas y portadas. |
| `ayudante/instalar.ps1` | Instala el ayudante y lo pone a arrancar con Windows. |
| `pruebas/` | Pruebas y capturas. |

## Licencia

[MIT](LICENSE). Descargas+ usa [yt-dlp](https://github.com/yt-dlp/yt-dlp) y [ffmpeg](https://ffmpeg.org).
