import { LAYOUTS } from './layouts.js';
import { drawGlints } from './glints.js';

// Das Neon-Theme gibt es nur im Querformat.
const { width: WIDTH, height: HEIGHT } = LAYOUTS.landscape;

const C = { bg: '#0b0221', grid: '#3a1c71', cyan: '#2de2e6', pink: '#ff2a6d', violet: '#b967ff', gold: '#f9c80e', white: '#f4f0ff' };

export function draw(ctx, score, state, t) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawGrid(ctx, t, state.pulse);
  drawLogo(ctx, state.pulse);
  drawHarp(ctx, state.strings, t);

  score.bars.forEach((bar, i) => {
    const e = state.bars[i];
    glow(ctx, i % 2 ? C.violet : C.cyan, 8 + 40 * e);
    ctx.fillRect(bar.x - bar.width / 2, bar.y + 6 * e, bar.width, 14);
    ctx.globalAlpha = 0.25;
    ctx.fillRect(bar.x - 3, bar.y + 22, 6, 90 - (bar.y - 430) * 0.6);
    ctx.globalAlpha = 1;
  });

  score.launchers.forEach((l, i) => {
    const kick = state.launchers[i];
    glow(ctx, C.pink, 10 + 30 * kick);
    ctx.fillRect(l.x - 26, l.y + 8 * kick, 52, 18);
    ctx.fillRect(l.x - 8, l.y + 26, 16, 60);
  });

  for (const b of state.balls) {
    ctx.globalAlpha = b.alpha;
    glow(ctx, C.gold, 24);
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5 + b.velocity / 22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  drawGlints(ctx, state.glints);
}

function glow(ctx, color, blur) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

function drawGrid(ctx, t, pulse) {
  ctx.shadowBlur = 0;
  ctx.strokeStyle = C.grid;
  ctx.lineWidth = 1 + 2 * pulse;
  ctx.beginPath();
  for (let i = -14; i <= 14; i++) {
    ctx.moveTo(WIDTH / 2 + i * 22, 540);
    ctx.lineTo(WIDTH / 2 + i * 120, HEIGHT);
  }
  for (let i = 0; i < 9; i++) {
    const z = ((i + (((t * 0.8) % 1) + 1) % 1) / 9) ** 2;
    ctx.moveTo(0, 540 + z * 180);
    ctx.lineTo(WIDTH, 540 + z * 180);
  }
  ctx.stroke();
}

// JJ-Kreislogo, pulsiert mit der Kick.
function drawLogo(ctx, pulse) {
  ctx.save();
  ctx.translate(WIDTH / 2, 180);
  ctx.scale(1 + 0.18 * pulse, 1 + 0.18 * pulse);
  glow(ctx, C.pink, 18 + 50 * pulse);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 78, 0, Math.PI * 2);
  ctx.stroke();
  glow(ctx, C.white, 8 + 20 * pulse);
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JJ', 0, 4);
  ctx.restore();
}

// Zwei Harfenflügel; Saitenauslenkung = gedämpfte Stehwelle.
function drawHarp(ctx, strings, t) {
  ctx.lineWidth = 3;
  strings.forEach((e, i) => {
    const left = i < strings.length / 2;
    const k = left ? i : i - strings.length / 2;
    const x = left ? 120 + k * 42 : WIDTH - 120 - k * 42;
    glow(ctx, left ? C.cyan : C.violet, 4 + 30 * e);
    ctx.globalAlpha = 0.35 + 0.65 * Math.min(1, e * 2);
    const amp = 18 * e * Math.sin(t * (60 + i * 7));
    ctx.beginPath();
    ctx.moveTo(x, 80);
    ctx.quadraticCurveTo(x + amp * 2, 230, x, 380);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}
