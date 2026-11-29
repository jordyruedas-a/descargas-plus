// YouTube rota las cookies de sesión cada pocos minutos. Si el ayudante se quedara con las
// del inicio, a la mitad de una lista larga fallarían los videos que piden sesión (edad, privados).
// Cada vez que cambian, se reenvían al ayudante.
if (typeof importScripts === 'function') importScripts('cookies.js'); // Chrome; Firefox ya lo carga

let espera = null;

chrome.cookies.onChanged.addListener(({ cookie }) => {
  if (!/(^|\.)youtube\.com$/.test(cookie.domain.replace(/^\./, ''))) return;
  clearTimeout(espera);
  espera = setTimeout(async () => {
    fetch(`${API}/cookies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cookies: await cookiesYouTube() }),
    }).catch(() => {}); // ayudante apagado: no pasa nada
  }, 2000);
});
