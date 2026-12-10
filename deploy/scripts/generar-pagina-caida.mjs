// Explicación: arma la página del robot que se ve cuando la plataforma no se puede abrir. Escribe el mismo archivo en dos lugares:
// Explicación: deploy/nginx/caido.html (la muestra el balanceador si el servidor está caído) y frontend/public/sin-conexion.html (la guarda el service worker para cuando no hay internet).
// Explicación: lleva dentro la animación y el reproductor (lottie-web), así funciona aunque el servidor esté apagado.
// Explicación: se ejecuta desde la carpeta del proyecto con: node deploy/scripts/generar-pagina-caida.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const player = readFileSync(`${root}frontend/node_modules/lottie-web/build/player/lottie_light.min.js`, 'utf8');
const animation = JSON.stringify(JSON.parse(readFileSync(`${root}frontend/src/assets/error-404.json`, 'utf8')));
const gravityLogo = readFileSync(`${root}frontend/src/components/feedback/gravityLogo.js`, 'utf8').replace(/^export /m, '');
const logo = `data:image/png;base64,${readFileSync(`${root}frontend/src/assets/tecnoedu-logo.png`).toString('base64')}`;

const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>Plataforma no disponible</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100dvh;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#fff;color:#18181b;
       font-family:Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;padding:24px}
  main{max-width:460px;display:flex;flex-direction:column;align-items:center}
  #animacion{width:100%;max-width:288px;aspect-ratio:1}
  h1{font-size:20px;font-weight:600;margin:8px 0 0}
  p{font-size:14px;line-height:1.5;color:#71717a;margin:8px 0 0}
  button{margin-top:24px;height:36px;padding:0 20px;border:0;border-radius:999px;background:#1a73e8;color:#fff;font-size:14px;font-weight:500;cursor:pointer}
  button:disabled{opacity:.6;cursor:default}
  small{display:block;margin-top:12px;font-size:12px;color:#a1a1aa}
</style>
</head>
<body>
<main role="alert">
  <div id="animacion" aria-hidden="true"></div>
  <h1 id="titulo">La plataforma no está disponible</h1>
  <p id="mensaje">Estamos trabajando para que vuelva lo antes posible. No cierres esta página: en cuanto vuelva, se abre sola.</p>
  <button id="reintentar" type="button">Reintentar ahora</button>
  <small id="estado">Revisando de nuevo en unos segundos…</small>
</main>
<script>${player}</script>
<script>${gravityLogo}</script>
<script>
(function () {
  dropGravityLogo(document.body, '${logo}', { label: 'TecnoEdu · Educación inteligente' });
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var animation = lottie.loadAnimation({ container: document.getElementById('animacion'), renderer: 'svg', loop: !still, autoplay: !still, animationData: ${animation} });
  if (still) animation.goToAndStop(0, true);

  var button = document.getElementById('reintentar');
  var status = document.getElementById('estado');
  var title = document.getElementById('titulo');
  var message = document.getElementById('mensaje');
  var timer;

  function describe() {
    if (navigator.onLine === false) {
      title.textContent = 'Sin conexión a internet';
      message.textContent = 'Revisa tu Wi-Fi o tus datos. No cierres esta página: en cuanto vuelva la conexión, la plataforma se abre sola.';
    } else {
      title.textContent = 'La plataforma no está disponible';
      message.textContent = 'Estamos trabajando para que vuelva lo antes posible. No cierres esta página: en cuanto vuelva, se abre sola.';
    }
  }

  function check() {
    clearTimeout(timer);
    button.disabled = true;
    status.textContent = 'Revisando…';
    fetch('/api/v1/health', { cache: 'no-store' })
      .then(function (res) { if (res.ok) { window.location.reload(); } else { throw new Error(); } })
      .catch(function () {
        button.disabled = false;
        status.textContent = 'Todavía no responde. Revisando de nuevo en 15 segundos…';
        timer = setTimeout(check, 15000);
      });
  }

  describe();
  window.addEventListener('offline', describe);
  window.addEventListener('online', function () { describe(); check(); });
  button.addEventListener('click', check);
  timer = setTimeout(check, 15000);
})();
</script>
</body>
</html>
`;

mkdirSync(`${root}frontend/public`, { recursive: true });
for (const target of ['deploy/nginx/caido.html', 'frontend/public/sin-conexion.html']) {
  writeFileSync(`${root}${target}`, html);
  console.log(`${target} listo (${Math.round(html.length / 1024)} KB)`);
}
