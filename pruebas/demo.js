// Capturas del popup para el README, sin ayudante: /info y /estado se simulan.
// Video de ejemplo: "Big Buck Bunny" (Blender Foundation, licencia Creative Commons Attribution 3.0).
// Uso: node pruebas/demo.js  → deja las imágenes en docs/
const path = require('path'); const fs = require('fs'); const os = require('os');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '../extension');
const DOCS = path.resolve(__dirname, '../docs');

const TRABAJOS = [
  { id: 'a', titulo: 'Música libre para estudiar', formato: 'mp3', lista: true, estado: 'descargando', actual: 12, total: 24, hechos: 11,
    porcentaje: 0, bajando: ['Pista 12 · Lluvia en la ventana', 'Pista 13 · Café de madrugada'], errores: ['Pista 7: no disponible en tu país'] },
  { id: 'b', titulo: 'Big Buck Bunny', formato: 'mp4', lista: false, estado: 'descargando', actual: 0, total: 1, hechos: 0, porcentaje: 64, bajando: [], errores: [] },
  { id: 'c', titulo: 'Álbum de ejemplo (Creative Commons)', formato: 'mp3', lista: true, estado: 'listo', actual: 9, total: 9, hechos: 9, porcentaje: 0, bajando: [], errores: [] },
];

function simular({ url, titulo, trabajos, apagado, info }) {
  chrome.tabs.query = (_q, cb) => cb([{ url, title: titulo + ' - YouTube' }]);
  chrome.cookies && (chrome.cookies.getAll = (_q, cb) => (cb ? cb([]) : Promise.resolve([])));
  window.fetch = (u, op) => {
    if (apagado) return Promise.reject(new TypeError('Failed to fetch'));
    const ruta = String(u).replace(/^https?:\/\/[^/]+/, '');
    let cuerpo = { ok: true };
    if (ruta === '/estado') cuerpo = { version: 'demo', trabajos };
    if (ruta === '/info') { const pide = JSON.parse(op.body).url; cuerpo = /playlist/.test(pide) ? info.lista : info.video; }
    return new Promise((ok) => setTimeout(() => ok(new Response(JSON.stringify(cuerpo), { status: 200 })), 300));
  };
}

(async () => {
  fs.mkdirSync(DOCS, { recursive: true });
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'descargas-demo-')), {
    headless: false, executablePath: process.env.CHROMIUM || undefined, viewport: { width: 372, height: 900 }, deviceScaleFactor: 2,
    args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT],
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  const info = { video: { titulo: 'Big Buck Bunny', musica: false }, lista: { titulo: 'Música libre para estudiar', cantidad: 24 } };
  const casos = [
    ['video-en-lista', { url: 'https://www.youtube.com/watch?v=YE7VzlLtp-4&list=PLdemoMusicaLibre', titulo: 'Big Buck Bunny', trabajos: TRABAJOS, info }],
    ['sin-descargas', { url: 'https://www.youtube.com/watch?v=YE7VzlLtp-4', titulo: 'Big Buck Bunny', trabajos: [], info }],
    ['fuera-de-youtube', { url: 'https://www.wikipedia.org/', titulo: 'Wikipedia', trabajos: [], info }],
    ['ayudante-apagado', { url: 'https://www.youtube.com/watch?v=YE7VzlLtp-4', titulo: 'Big Buck Bunny', trabajos: [], apagado: true, info }],
  ];
  for (const [nombre, datos] of casos) {
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.addInitScript(simular, datos);
    await page.goto(`chrome-extension://${id}/popup.html`);
    await page.waitForTimeout(2500);
    if (nombre === 'video-en-lista') await page.click('.t-errores summary').catch(() => {});
    await page.waitForTimeout(400);
    await page.locator('main.app').screenshot({ path: path.join(DOCS, `${nombre}.png`) });
    console.log(nombre, errores.length ? errores : 'sin errores');
    await page.close();
  }
  await ctx.close();
})();
