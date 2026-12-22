// Instala dist/descargas-yt-<version>.xpi como complemento temporal en Firefox real y abre el popup.
// Uso: node pruebas/firefox.js <carpeta de salida>   (el ayudante debe estar corriendo)
const path = require('path');
const fs = require('fs');
const base = path.resolve(__dirname, '../../subtitulos-es/pruebas/node_modules');
const { Builder, By } = require(path.join(base, 'selenium-webdriver'));
const firefox = require(path.join(base, 'selenium-webdriver/firefox'));

const SALIDA = process.argv[2] || __dirname;
const version = require('../extension/manifest.json').version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const opt = new firefox.Options().setBinary('C:/Program Files/Mozilla Firefox/firefox.exe')
    .windowSize({ width: 420, height: 900 });
  // UUID fijo para poder abrir moz-extension://<uuid>/popup.html
  const UUID = '0d3e6c1a-5b2f-4c7e-9a10-2f6b8d4e7c11';
  opt.setPreference('extensions.webextensions.uuids', JSON.stringify({ 'descargas-yt@local': UUID }));
  // Firefox no deja a Selenium abrir moz-extension:// desde una página; se abre desde el
  // contexto del navegador, que necesita este permiso (no se puede pasar como argumento).
  process.env.MOZ_REMOTE_ALLOW_SYSTEM_ACCESS = '1';
  const d = await new Builder().forBrowser('firefox').setFirefoxOptions(opt).build();
  try {
    const id = await d.installAddon(path.resolve(__dirname, `../dist/descargas-yt-${version}.xpi`), true);
    await d.setContext(firefox.Context.CHROME);
    await d.executeScript(`gBrowser.selectedBrowser.loadURI(Services.io.newURI(arguments[0]),
      { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() })`,
    `moz-extension://${UUID}/popup.html`);
    await d.setContext(firefox.Context.CONTENT);
    await sleep(3000);
    const estado = await d.executeScript(`return {
      estado: document.getElementById('estado-txt').textContent,
      mensaje: document.getElementById('vacio-titulo').textContent,
      permiso: !document.getElementById('permiso').hidden }`);
    console.log('complemento', id, JSON.stringify(estado));
    const png = await (await d.findElement(By.css('main.app'))).takeScreenshot();
    fs.writeFileSync(path.join(SALIDA, 'firefox.png'), png, 'base64');
  } finally {
    await d.quit();
  }
})();
