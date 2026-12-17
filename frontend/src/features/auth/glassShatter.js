const PARTICLE_COLORS = ['#ffffff', '#cffafe', '#67e8f9', '#22d3ee', '#60a5fa', '#3b82f6', '#c4b5fd'];
const FOCAL = 900;
const DRAG = 1.3;
const DURATION = 1.1;

const rand = (min, max) => min + Math.random() * (max - min);

function unitVector() {
  const z = rand(-1, 1);
  const angle = rand(0, Math.PI * 2);
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(angle), r * Math.sin(angle), z];
}

function outward(x, y, origin, reach) {
  const dx = x - origin.x;
  const dy = y - origin.y;
  const dist = Math.hypot(dx, dy) || 1;
  return { dx: dx / dist, dy: dy / dist, dist, near: 1 - Math.min(dist / reach, 1) };
}

function makeShards(rect, origin, reach) {
  const cols = Math.max(6, Math.round(rect.width / 40));
  const rows = Math.max(8, Math.round(rect.height / 40));
  const cw = rect.width / cols;
  const ch = rect.height / rows;
  const points = [];
  for (let j = 0; j <= rows; j += 1) {
    const row = [];
    for (let i = 0; i <= cols; i += 1) {
      const inner = i > 0 && i < cols && j > 0 && j < rows;
      row.push([rect.left + i * cw + (inner ? rand(-0.38, 0.38) * cw : 0), rect.top + j * ch + (inner ? rand(-0.38, 0.38) * ch : 0)]);
    }
    points.push(row);
  }
  const shards = [];
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const a = points[j][i];
      const b = points[j][i + 1];
      const c = points[j + 1][i + 1];
      const d = points[j + 1][i];
      const triangles =
        Math.random() < 0.5
          ? [
              [a, b, c],
              [a, c, d],
            ]
          : [
              [a, b, d],
              [b, c, d],
            ];
      for (const triangle of triangles) {
        const cx = (triangle[0][0] + triangle[1][0] + triangle[2][0]) / 3;
        const cy = (triangle[0][1] + triangle[1][1] + triangle[2][1]) / 3;
        const dir = outward(cx, cy, origin, reach);
        const speed = rand(260, 820) * (0.7 + dir.near * 0.8);
        shards.push({
          cx,
          cy,
          verts: triangle.map(([x, y]) => [x - cx, y - cy, 0]),
          vel: [dir.dx * speed + rand(-90, 90), dir.dy * speed + rand(-90, 90), rand(-250, 1200)],
          axis: unitVector(),
          spin: rand(3, 11) * (Math.random() < 0.5 ? -1 : 1),
          delay: dir.dist / 2200,
          glow: Math.random() < 0.1,
        });
      }
    }
  }
  return shards;
}

function makeParticles(rect, origin, reach) {
  const count = Math.min(420, Math.max(220, Math.round((rect.width * rect.height) / 450)));
  return Array.from({ length: count }, () => {
    const x = rect.left + Math.random() * rect.width;
    const y = rect.top + Math.random() * rect.height;
    const dir = outward(x, y, origin, reach);
    const speed = rand(180, 1400);
    const spread = unitVector();
    return {
      x,
      y,
      vel: [dir.dx * speed * 0.8 + spread[0] * speed * 0.5, dir.dy * speed * 0.8 + spread[1] * speed * 0.5, rand(-300, 1300)],
      size: rand(0.6, 2.6),
      color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
      flicker: rand(8, 22),
      delay: dir.dist / 2600,
    };
  });
}

const travel = (seconds) => (1 - Math.exp(-DRAG * seconds)) / DRAG;

const smooth = (value) => {
  const x = Math.min(Math.max(value, 0), 1);
  return x * x * (3 - 2 * x);
};

function matrix(k, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const [x, y, z] = k;
  return [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  ];
}

function makeSprite(color) {
  const size = 64;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.14, color);
  gradient.addColorStop(0.32, `${color}55`);
  gradient.addColorStop(1, `${color}00`);
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return sprite;
}

export function shatterGlass(canvas, rect, origin) {
  const ctx = canvas.getContext('2d');
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const vx = width / 2;
  const vy = height / 2;
  const reach = Math.hypot(rect.width, rect.height);
  const shards = makeShards(rect, origin, reach);
  const particles = makeParticles(rect, origin, reach);
  const sprites = new Map(PARTICLE_COLORS.map((color) => [color, makeSprite(color)]));
  const glare = makeSprite('#67e8f9');
  const ring = Math.max(width, height) * 0.8;

  let frame = 0;
  let start = 0;

  const draw = (now) => {
    if (!start) start = now;
    const t = (now - start) / 1000;
    const fade = 1 - smooth((t - 0.45) / (DURATION - 0.45));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (t < 0.4) {
      const k = smooth(t / 0.4);
      const radius = 60 + k * reach;
      ctx.globalAlpha = 0.7 * (1 - k);
      ctx.drawImage(glare, origin.x - radius, origin.y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
    }

    if (t < 0.75) {
      const k = 1 - (1 - t / 0.75) ** 3;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 30 + k * ring, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(103,232,249,${0.65 * (1 - k)})`;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.stroke();
    }

    ctx.lineJoin = 'round';
    ctx.lineWidth = 1;
    for (const shard of shards) {
      const lt = Math.max(0, t - shard.delay);
      const d = travel(lt);
      const m = matrix(shard.axis, shard.spin * d);
      const px = shard.cx + shard.vel[0] * d;
      const py = shard.cy + shard.vel[1] * d;
      const pz = shard.vel[2] * d;
      const edge = 1 - Math.abs(m[8]);
      ctx.beginPath();
      let visible = true;
      for (let i = 0; i < 3; i += 1) {
        const [a, b, c] = shard.verts[i];
        const depth = FOCAL - (pz + m[6] * a + m[7] * b + m[8] * c);
        if (depth < 80) {
          visible = false;
          break;
        }
        const scale = FOCAL / depth;
        const x = vx + (px + m[0] * a + m[1] * b + m[2] * c - vx) * scale;
        const y = vy + (py + m[3] * a + m[4] * b + m[5] * c - vy) * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (!visible) continue;
      ctx.closePath();
      if (shard.glow && lt > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(34,211,238,${(0.55 + 0.35 * edge) * fade})`;
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.fillStyle = `rgba(186,230,253,${(lt > 0 ? 0.1 + 0.3 * edge : 0.09) * fade})`;
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(255,255,255,${(lt > 0 ? 0.4 + 0.55 * edge : 0.55) * fade})`;
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const particle of particles) {
      const lt = t - particle.delay;
      if (lt <= 0) continue;
      const d = travel(lt);
      const depth = FOCAL - particle.vel[2] * d;
      if (depth < 80) continue;
      const scale = FOCAL / depth;
      const x = vx + (particle.x + particle.vel[0] * d - vx) * scale;
      const y = vy + (particle.y + particle.vel[1] * d - vy) * scale;
      const size = particle.size * scale * 7;
      if (x < -size || y < -size || x > width + size || y > height + size) continue;
      ctx.globalAlpha = (0.65 + 0.35 * Math.sin(lt * particle.flicker)) * fade;
      ctx.drawImage(sprites.get(particle.color), x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (t < DURATION) frame = requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, width, height);
  };

  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
