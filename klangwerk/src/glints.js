// Funkelsterne über getroffenen Stäben. Position und Farbe folgen allein aus seed und age.
import { GLINT } from './scene.js';
import { seeded } from './geometry.js';

const COLORS = ['#40f0d0', '#ffd27a', '#ff7a6b', '#fff6e0']; // Lagune, Sonne, Koralle, Gischt
const SPARKS = 5;

export function drawGlints(ctx, glints) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 1.5;
  ctx.shadowBlur = 0;
  for (const g of glints) {
    const random = seeded(g.seed + 1);
    const life = g.age / GLINT;
    for (let i = 0; i < SPARKS; i++) {
      const x = g.x + (random() - 0.5) * 70;
      const y = g.y - random() * 40 - life * 45;
      const twinkle = Math.abs(Math.sin(g.age * (18 + random() * 14) + random() * 6));
      const size = (3 + (g.velocity / 127) * 9) * (1 - life) * (0.4 + 0.6 * twinkle);
      ctx.strokeStyle = COLORS[Math.floor(random() * COLORS.length)];
      ctx.globalAlpha = 1 - life;
      ctx.beginPath();
      ctx.moveTo(x - size, y);
      ctx.lineTo(x + size, y);
      ctx.moveTo(x, y - size);
      ctx.lineTo(x, y + size);
      ctx.stroke();
    }
  }
  ctx.restore();
}
