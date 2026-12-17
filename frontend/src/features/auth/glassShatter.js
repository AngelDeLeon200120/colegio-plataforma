const PARTICLE_COLORS = ['#ffffff', '#cffafe', '#67e8f9', '#22d3ee', '#60a5fa', '#3b82f6', '#c4b5fd'];
const FOCAL = 900;
const DRAG = 1.3;
const DURATION = 1.2;

const rand = (min, max) => min + Math.random() * (max - min);

function unitVector() {
  const z = rand(-1, 1);
  const angle = rand(0, Math.PI * 2);
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(angle), r * Math.sin(angle), z];
}

function rotate(v, k, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  return [
    v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * dot * (1 - c),
    v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * dot * (1 - c),
    v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * dot * (1 - c),
  ];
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

export function shatterGlass(canvas, rect, origin) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const vx = width / 2;
  const vy = height / 2;
  const reach = Math.hypot(rect.width, rect.height);
  const shards = makeShards(rect, origin, reach);
  const particles = makeParticles(rect, origin, reach);

  const project = (x, y, z) => {
    const depth = FOCAL - z;
    if (depth < 80) return null;
    const scale = FOCAL / depth;
    return [vx + (x - vx) * scale, vy + (y - vy) * scale, scale];
  };

  let frame = 0;
  let start = 0;

  const draw = (now) => {
    if (!start) start = now;
    const t = (now - start) / 1000;
    const fade = 1 - Math.min(Math.max((t - 0.6) / (DURATION - 0.6), 0), 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (t < 0.35) {
      const k = t / 0.35;
      const radius = 60 + k * reach;
      const flash = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, radius);
      flash.addColorStop(0, `rgba(207,250,254,${0.75 * (1 - k)})`);
      flash.addColorStop(1, 'rgba(34,211,238,0)');
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, width, height);
    }

    if (t < 0.7) {
      const k = t / 0.7;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 30 + k * Math.max(width, height) * 0.8, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(103,232,249,${0.7 * (1 - k)})`;
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.stroke();
    }

    ctx.lineJoin = 'round';
    for (const shard of shards) {
      const lt = Math.max(0, t - shard.delay);
      const d = travel(lt);
      const angle = shard.spin * d;
      const px = shard.cx + shard.vel[0] * d;
      const py = shard.cy + shard.vel[1] * d;
      const pz = shard.vel[2] * d;
      const normal = rotate([0, 0, 1], shard.axis, angle);
      const edge = 1 - Math.abs(normal[2]);
      const pts = [];
      for (const v of shard.verts) {
        const r = rotate(v, shard.axis, angle);
        const p = project(px + r[0], py + r[1], pz + r[2]);
        if (!p) break;
        pts.push(p);
      }
      if (pts.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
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
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const particle of particles) {
      const lt = t - particle.delay;
      if (lt <= 0) continue;
      const d = travel(lt);
      const p = project(particle.x + particle.vel[0] * d, particle.y + particle.vel[1] * d, particle.vel[2] * d);
      if (!p) continue;
      const twinkle = 0.65 + 0.35 * Math.sin(lt * particle.flicker);
      const radius = particle.size * p[2];
      ctx.fillStyle = particle.color;
      ctx.globalAlpha = 0.18 * twinkle * fade;
      ctx.beginPath();
      ctx.arc(p[0], p[1], radius * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = twinkle * fade;
      ctx.beginPath();
      ctx.arc(p[0], p[1], radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (t < DURATION) frame = requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, width, height);
  };

  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
