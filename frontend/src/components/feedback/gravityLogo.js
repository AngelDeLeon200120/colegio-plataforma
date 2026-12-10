export function dropGravityLogo(host, src, options) {
  var settings = Object.assign({ delay: 1500, label: 'TecnoEdu' }, options);
  var GRAVITY = 2600;
  var BOUNCE = 0.45;
  var FRICTION = 0.9;
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var logo = document.createElement('img');
  logo.src = src;
  logo.alt = settings.label;
  logo.draggable = false;
  logo.title = 'Arrástrame';
  logo.style.cssText =
    'position:absolute;left:0;top:0;z-index:20;width:' +
    (host.clientWidth < 480 ? 140 : 180) +
    'px;height:auto;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;will-change:transform;' +
    'filter:drop-shadow(0 6px 10px rgba(0,0,0,.18));visibility:hidden';

  var x = 0;
  var y = 0;
  var vx = 0;
  var vy = 0;
  var angle = 0;
  var spin = 0;
  var dragging = null;
  var frame = 0;
  var last = 0;
  var timer = 0;

  function bounds() {
    return { width: host.clientWidth - logo.offsetWidth, height: host.clientHeight - logo.offsetHeight };
  }

  function paint() {
    logo.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'deg)';
  }

  function step(now) {
    var dt = Math.min((now - last) / 1000, 0.032);
    last = now;
    var box = bounds();
    if (!dragging) {
      vy += GRAVITY * dt;
      x += vx * dt;
      y += vy * dt;
      if (y > box.height) {
        y = box.height;
        vy = Math.abs(vy) < 120 ? 0 : -vy * BOUNCE;
        vx *= FRICTION;
        spin *= 0.6;
      }
      if (y < 0) {
        y = 0;
        vy = Math.abs(vy) * BOUNCE;
      }
      if (x < 0 || x > box.width) {
        x = x < 0 ? 0 : box.width;
        vx = -vx * BOUNCE;
        spin = -spin;
      }
      spin += (vx / 40 - spin) * Math.min(dt * 4, 1);
      angle += spin * dt * 10;
      angle *= y >= box.height ? 0.85 : 0.995;
    }
    paint();
    var resting = !dragging && y >= box.height && vy === 0 && Math.abs(vx) < 5 && Math.abs(angle) < 0.5;
    if (resting) {
      vx = 0;
      angle = 0;
      paint();
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(step);
  }

  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  }

  function pointer(event) {
    var rect = host.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, t: performance.now() };
  }

  function onDown(event) {
    var point = pointer(event);
    dragging = { dx: point.x - x, dy: point.y - y, prev: point, curr: point };
    logo.setPointerCapture(event.pointerId);
    logo.style.cursor = 'grabbing';
    vx = 0;
    vy = 0;
    wake();
  }

  function onMove(event) {
    if (!dragging) return;
    var point = pointer(event);
    var box = bounds();
    dragging.prev = dragging.curr;
    dragging.curr = point;
    var nextX = Math.max(0, Math.min(box.width, point.x - dragging.dx));
    angle = Math.max(-25, Math.min(25, (nextX - x) * 1.5));
    x = nextX;
    y = Math.max(0, Math.min(box.height, point.y - dragging.dy));
  }

  function onUp() {
    if (!dragging) return;
    var elapsed = Math.max((dragging.curr.t - dragging.prev.t) / 1000, 0.016);
    vx = Math.max(-2500, Math.min(2500, (dragging.curr.x - dragging.prev.x) / elapsed));
    vy = Math.max(-2500, Math.min(2500, (dragging.curr.y - dragging.prev.y) / elapsed));
    spin = vx / 40;
    dragging = null;
    logo.style.cursor = 'grab';
    wake();
  }

  function onResize() {
    var box = bounds();
    x = Math.min(x, Math.max(box.width, 0));
    y = Math.min(y, Math.max(box.height, 0));
    vy = vy || 1;
    wake();
  }

  function start() {
    host.appendChild(logo);
    var drop = function () {
      var box = bounds();
      x = Math.max(box.width, 0) * (0.25 + Math.random() * 0.5);
      if (still) {
        y = Math.max(box.height, 0);
        paint();
      } else {
        y = -logo.offsetHeight - 20;
        vx = (Math.random() - 0.5) * 300;
        spin = (Math.random() - 0.5) * 20;
        paint();
        wake();
      }
      logo.style.visibility = 'visible';
    };
    if (logo.complete && logo.naturalWidth) drop();
    else logo.addEventListener('load', drop, { once: true });
  }

  logo.addEventListener('pointerdown', onDown);
  logo.addEventListener('pointermove', onMove);
  logo.addEventListener('pointerup', onUp);
  logo.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', onResize);
  timer = setTimeout(start, settings.delay);

  return function stop() {
    clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
    window.removeEventListener('resize', onResize);
    logo.remove();
  };
}
