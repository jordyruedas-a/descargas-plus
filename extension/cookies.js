// Compartido por popup.js y background.js: lee la sesión de YouTube y se la pasa al ayudante
// (solo en tu PC) para bajar listas privadas y videos con restricción de edad.
const API = 'http://127.0.0.1:39871';

function cookiesYouTube() {
  return new Promise((ok) => chrome.cookies.getAll({ domain: 'youtube.com' }, (lista) => ok(
    (lista || []).map((c) => ({
      domain: c.domain, path: c.path, secure: c.secure,
      expira: Math.floor(c.expirationDate || 0), name: c.name, value: c.value,
    })),
  )));
}
