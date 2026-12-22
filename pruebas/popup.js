// Fotos del popup en Chromium con la extensión cargada.
// Uso: node pruebas/popup.js <carpeta de salida>
// Simula la pestaña activa (un video dentro de una lista) y la lista de descargas; /info es real
// (el ayudante debe estar corriendo).
const path = require('path');
const { chromium } = require(process.env.USERPROFILE + '/.claude/skills/playwright-skill/node_modules/playwright');

const EXT = path.resolve(__dirname, '../extension');
const SALIDA = process.argv[2] || __dirname;

const TRABAJOS = [
  { id: 'a', titulo: 'Study', formato: 'mp3', lista: true, estado: 'descargando', actual: 37, total: 106, hechos: 35,
    porcentaje: 0, bajando: ['Prelude in E Minor, Op. 28 No. 4', 'Clair de Lune'], errores: [
      'If I Am With You: no disponible en tu país', 'Nocturne Op. 9 No. 2: solo para YouTube Music Premium'] },
  { id: 'b', titulo: 'En Cas De Malheur: Thème d\'Amour', formato: 'mp4', lista: false, estado: 'descargando',
    actual: 0, total: 1, hechos: 0, porcentaje: 64, bajando: [], errores: [] },
  { id: 'c', titulo: 'Soda Stereo · Signos (Full Album)', formato: 'mp3', lista: true, estado: 'listo', actual: 9,
    total: 9, hechos: 9, porcentaje: 0, bajando: [], errores: [] },
];

function simular({ url, trabajos, apagado }) {
  chrome.tabs.query = (_q, cb) => cb([{ url, title: '(3) Soda Stereo - De Música Ligera (Official Video) - YouTube' }]);
  const original = window.fetch;
  window.fetch = (u, op) => {
    if (apagado) return Promise.reject(new TypeError('Failed to fetch'));
    if (String(u).endsWith('/estado')) {
      return Promise.resolve(new Response(JSON.stringify({ version: 'x', trabajos }), { status: 200 }));
    }
    return original(u, op);
  };
}

(async () => {
  const exe = path.join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1255/chrome-win64/chrome.exe');
  const ctx = await chromium.launchPersistentContext(path.join(SALIDA, 'perfil'), {
    headless: false, executablePath: exe, viewport: { width: 372, height: 900 }, deviceScaleFactor: 2,
    args: ['--disable-extensions-except=' + EXT, '--load-extension=' + EXT],
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;

  const casos = [
    ['completo', { url: 'https://www.youtube.com/watch?v=T_FkEw27XJ0&list=PLWVo2tank-zyqOtXo1R1FNQBeDJBdchhM', trabajos: TRABAJOS }],
    ['sin-youtube', { url: 'https://www.google.com/', trabajos: [] }],
    ['apagado', { url: 'https://www.youtube.com/watch?v=T_FkEw27XJ0', trabajos: [], apagado: true }],
  ];
  for (const [nombre, datos] of casos) {
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    await page.addInitScript(simular, datos);
    await page.goto(`chrome-extension://${id}/popup.html`);
    await page.waitForTimeout(nombre === 'completo' ? 15000 : 1500); // /info real tarda unos segundos
    if (nombre === 'completo') await page.click('.t-errores summary');
    await page.locator('main.app').screenshot({ path: path.join(SALIDA, `${nombre}.png`) });
    console.log(nombre, errores.length ? errores : 'sin errores');
    await page.close();
  }
  await ctx.close();
})();
