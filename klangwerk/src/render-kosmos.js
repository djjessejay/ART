// Theme "Kosmos": gleiche Physik und gleiche Trefferpunkte wie render.js, anderes Bühnenbild.
// Glühen über additive Doppelstriche statt shadowBlur, das hält die Bildrate stabil.
import { WIDTH, HEIGHT } from './scene.js';
import { drawGlints } from './glints.js';
import { hexCenters, metatronNodes, seeded } from './geometry.js';

const C = { bg: '#070a1c', gold: '#ffd27a', cyan: '#3fe0e8', violet: '#b86bff', white: '#fff6e0' };
const AXIS = 240;
const TAU = Math.PI * 2;

const random = seeded(975);
const STARS = Array.from({ length: 380 }, () => ({ x: random() * WIDTH, y: random() * HEIGHT, r: 0.4 + random() ** 3 * 2, p: random() * TAU }));
const DUST = Array.from({ length: 420 }, (_, i) => ({ arm: i % 3, d: random() ** 0.7, j: random() - 0.5 }));
const FLOWER = hexCenters(3, 30);
const NODES = metatronNodes(78);
const NEBULAE = [[220, 640, 330, '120,40,140'], [1000, 90, 360, '20,110,130'], [1180, 560, 280, '110,30,90'], [640, 240, 420, '90,70,30']];
const TICKS = Array.from({ length: 160 }, () => 0.2 + random() ** 2);

export function drawKosmos(ctx, score, state, t) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.globalCompositeOperation = 'lighter';

  drawNebulae(ctx);
  drawStars(ctx, t);
  drawGalaxy(ctx, 1140, 120, t, state.pulse);
  drawGalaxy(ctx, 140, 560, -t, state.pulse);
  drawAxis(ctx, state, t);
  drawMetatron(ctx, 265, AXIS, t * 0.15, C.cyan, side(state.strings, 0));
  drawMetatron(ctx, WIDTH - 265, AXIS, -t * 0.15, C.violet, side(state.strings, 1));
  drawMandala(ctx, WIDTH / 2, AXIS, t, state.pulse);

  score.bars.forEach((bar, i) => drawCrystal(ctx, bar, state.bars[i], i % 2 ? C.violet : C.cyan));
  score.launchers.forEach((l, i) => {
    const k = state.launchers[i];
    glowStroke(ctx, C.gold, 0.5 + 0.5 * k, () => circle(ctx, l.x, l.y + 8, 20 + 10 * k));
    dot(ctx, l.x, l.y + 8, 6 + 8 * k, C.white, 0.9);
  });
  for (const b of state.balls) {
    dot(ctx, b.x, b.y, 16 + b.velocity / 12, C.gold, 0.18 * b.alpha);
    dot(ctx, b.x, b.y, 4 + b.velocity / 26, C.white, b.alpha);
  }

  drawGlints(ctx, state.glints);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

const side = (strings, half) => Math.max(...strings.slice((half * strings.length) / 2, ((half + 1) * strings.length) / 2));

function circle(ctx, x, y, r) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

function glowStroke(ctx, color, alpha, path) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  path();
  ctx.lineWidth = 5;
  ctx.globalAlpha = 0.14 * alpha;
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.85 * alpha;
  ctx.stroke();
}

function dot(ctx, x, y, r, color, alpha) {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function drawNebulae(ctx) {
  ctx.globalAlpha = 1;
  for (const [x, y, r, rgb] of NEBULAE) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},0.28)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}

function drawStars(ctx, t) {
  for (const s of STARS) dot(ctx, s.x, s.y, s.r, C.white, 0.35 + 0.3 * Math.sin(t * 1.3 + s.p));
}

function drawGalaxy(ctx, cx, cy, t, pulse) {
  for (const p of DUST) {
    const a = p.arm * (TAU / 3) + p.d * 4.2 + t * 0.2 + p.j * 0.5;
    const r = p.d * 120;
    dot(ctx, cx + r * Math.cos(a), cy + r * Math.sin(a) * 0.62, 1.1, [C.cyan, C.violet, C.gold][p.arm], 0.75 * (1 - p.d * 0.6));
  }
  dot(ctx, cx, cy, 14 + 10 * pulse, C.gold, 0.35);
  dot(ctx, cx, cy, 5, C.white, 0.9);
}

// Wellenachse: jede Harfensaite ist eine Teilschwingung, ihre Hüllkurve die Amplitude.
function drawAxis(ctx, state, t) {
  glowStroke(ctx, C.white, 0.5 + 0.5 * state.pulse, () => {
    ctx.moveTo(0, AXIS);
    ctx.lineTo(WIDTH, AXIS);
  });
  const level = Math.max(state.pulse, ...state.strings, ...state.bars);
  glowStroke(ctx, C.gold, 0.7, () => TICKS.forEach((h, i) => {
    const x = i * (WIDTH / TICKS.length) + 4;
    const a = h * (3 + 34 * level * Math.abs(Math.sin(i * 0.7 + t * 9)));
    ctx.moveTo(x, AXIS - a);
    ctx.lineTo(x, AXIS + a);
  }));
  state.strings.forEach((e, i) => {
    const amp = 5 + 90 * e;
    glowStroke(ctx, i < state.strings.length / 2 ? C.cyan : C.violet, 0.2 + 0.8 * Math.min(1, e * 2), () => {
      for (let x = 0; x <= WIDTH; x += 8) {
        const y = AXIS + amp * Math.sin((x / WIDTH) * Math.PI) * Math.sin(x * (0.012 + i * 0.0021) + t * (2 + i * 0.35));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    });
  });
}

function drawMetatron(ctx, cx, cy, angle, color, energy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  glowStroke(ctx, color, 0.45 + 0.55 * Math.min(1, energy * 2), () => {
    NODES.forEach((a, i) => NODES.slice(i + 1).forEach((b) => {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }));
  });
  glowStroke(ctx, C.gold, 0.55, () => NODES.forEach((n) => circle(ctx, n.x, n.y, 18)));
  ctx.restore();
}

// Blume des Lebens im Ring, dreht langsam und atmet mit der Kick.
function drawMandala(ctx, cx, cy, t, pulse) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1 + 0.12 * pulse, 1 + 0.12 * pulse);
  ctx.rotate(t * 0.08);
  glowStroke(ctx, C.gold, 0.45 + 0.5 * pulse, () => FLOWER.forEach((c) => circle(ctx, c.x, c.y, 30)));
  glowStroke(ctx, C.cyan, 0.8, () => [124, 132, 156].forEach((r) => circle(ctx, 0, 0, r)));
  glowStroke(ctx, C.gold, 0.6, () => {
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24;
      const r = i % 2 ? 172 : 196;
      ctx.moveTo(132 * Math.cos(a), 132 * Math.sin(a));
      ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
  });
  dot(ctx, 0, 0, 30 + 26 * pulse, C.gold, 0.2);
  dot(ctx, 0, 0, 8, C.white, 1);
  ctx.restore();
}

// Stab als flacher Kristall; Oberkante liegt wie im Neon-Theme auf dem Trefferpunkt.
function drawCrystal(ctx, bar, energy, color) {
  const w = bar.width / 2;
  const y = bar.y + 6 * energy;
  const outline = () => {
    ctx.moveTo(bar.x - w, y + 8);
    ctx.lineTo(bar.x - w / 2, y);
    ctx.lineTo(bar.x + w / 2, y);
    ctx.lineTo(bar.x + w, y + 8);
    ctx.lineTo(bar.x + w / 2, y + 16);
    ctx.lineTo(bar.x - w / 2, y + 16);
    ctx.closePath();
  };
  glowStroke(ctx, color, 0.8 + 0.2 * energy, outline);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.15 + 0.75 * Math.min(1, energy);
  ctx.beginPath();
  outline();
  ctx.fill();
}
