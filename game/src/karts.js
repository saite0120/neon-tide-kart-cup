// Kart and driver painting: one chunky, readable kart per racer,
// drawn pointing along +x so rotation is just the heading angle.

import { drawItemIcon } from './items.js';
import { roundRect } from './track.js';

export function drawKart(ctx, kart, time) {
  const { racer } = kart;
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Soft contact shadow, stretched a little by speed.
  ctx.fillStyle = 'rgba(18,32,52,0.34)';
  ctx.beginPath();
  ctx.ellipse(5, 11, 34 + Math.abs(kart.speed) * 0.018, 20, kart.angle, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(kart.angle + kart.spinAngle);

  // Boost flames lick out of the twin exhausts.
  if (kart.boostTimer > 0) {
    const flame = 26 + Math.sin(time * 42 + kart.index * 3) * 9 + kart.boostPower * 16;
    for (const side of [-9, 9]) {
      const gradient = ctx.createLinearGradient(-28, side, -28 - flame, side);
      gradient.addColorStop(0, '#fff3b0');
      gradient.addColorStop(0.45, '#ff9f2e');
      gradient.addColorStop(1, 'rgba(230,59,78,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(-27, side - 6);
      ctx.lineTo(-28 - flame, side);
      ctx.lineTo(-27, side + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawWheel(ctx, 19, -19, kart.steerVisual);
  drawWheel(ctx, 19, 19, kart.steerVisual);
  drawWheel(ctx, -19, -20, 0);
  drawWheel(ctx, -19, 20, 0);

  // Rear wing on two struts.
  ctx.fillStyle = '#17203a';
  ctx.fillRect(-31, -21, 7, 42);
  ctx.fillStyle = racer.trim;
  roundRect(ctx, -35, -24, 11, 48, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(-35, -24, 4, 48);

  // Body: nose cone, side pods and a glossy main shell.
  ctx.fillStyle = shade(racer.body, -32);
  roundRect(ctx, -27, -18, 52, 36, 13); ctx.fill();
  ctx.fillStyle = racer.body;
  roundRect(ctx, -27, -19, 52, 35, 13); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -13);
  ctx.quadraticCurveTo(40, -6, 42, 0);
  ctx.quadraticCurveTo(40, 6, 20, 13);
  ctx.closePath();
  ctx.fillStyle = racer.body;
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.moveTo(24, -5);
  ctx.quadraticCurveTo(40, -3, 42, 0);
  ctx.quadraticCurveTo(40, 3, 24, 5);
  ctx.closePath();
  ctx.fill();
  // Racing stripe and side-pod intakes.
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(-24, -4.5, 44, 9);
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-24, -1.8, 44, 3.6);
  ctx.fillStyle = 'rgba(23,32,58,0.85)';
  roundRect(ctx, -12, -19, 20, 7, 3); ctx.fill();
  roundRect(ctx, -12, 12, 20, 7, 3); ctx.fill();
  // Gloss highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.beginPath();
  ctx.ellipse(2, -10, 20, 6, -0.12, 0, Math.PI * 2);
  ctx.fill();

  // Seat, driver torso and arms to the wheel.
  ctx.fillStyle = '#17203a';
  roundRect(ctx, -20, -12, 22, 24, 8); ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.ellipse(-9, 0, 11, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = racer.trim;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.quadraticCurveTo(4, -11, 9, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, 8); ctx.quadraticCurveTo(4, 11, 9, 6); ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#17203a';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(11, 0, 5, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#17203a';
  ctx.beginPath(); ctx.arc(11, 0, 2.6, 0, Math.PI * 2); ctx.fill();

  // Helmet with visor and a stripe, leaning into the turn.
  const lean = kart.steerVisual * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.arc(-6, 3 + lean * 0.4, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(-7, lean * 0.4, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = racer.body;
  ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.arc(-7, lean * 0.4, 8.6, -0.7, 0.7); ctx.stroke();
  ctx.fillStyle = '#17203a';
  ctx.beginPath(); ctx.ellipse(-1, lean * 0.4, 6, 8.4, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  ctx.fillStyle = 'rgba(140,225,255,0.9)';
  ctx.beginPath(); ctx.ellipse(0.5, lean * 0.4 - 2.5, 3.4, 4.6, 0.3, -Math.PI / 2, Math.PI / 2); ctx.fill();

  // Number roundel on the nose.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(27, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17203a';
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.index + 1), 27, 0.5);
  ctx.textBaseline = 'alphabetic';

  // Bubble shield wraps the whole kart.
  if (kart.shieldTimer > 0) {
    const wobble = 1 + Math.sin(time * 5 + kart.index) * 0.03;
    ctx.strokeStyle = 'rgba(87,215,255,0.95)';
    ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(87,215,255,0.16)';
    ctx.beginPath(); ctx.arc(2, 0, 44 * wobble, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(2, 0, 38 * wobble, -2.4, -1.5); ctx.stroke();
  }
  ctx.restore();

  drawNameTag(ctx, kart);
}

function drawWheel(ctx, x, y, steer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steer * 0.55);
  ctx.fillStyle = '#141a2a';
  roundRect(ctx, -10, -6, 20, 12, 5); ctx.fill();
  ctx.fillStyle = '#2c3650';
  roundRect(ctx, -10, -6, 20, 5, 3); ctx.fill();
  ctx.fillStyle = '#c7d2e8';
  ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17203a';
  ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawNameTag(ctx, kart) {
  const label = kart.isPlayer ? 'YOU ▼' : kart.racer.name;
  ctx.font = '800 13px system-ui, sans-serif';
  const width = ctx.measureText(label).width + 16;
  const y = kart.y - 46 + Math.sin(kart.bobPhase) * 1.5;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,107,87,0.95)' : 'rgba(23,32,58,0.72)';
  roundRect(ctx, kart.x - width / 2, y - 13, width, 20, 10); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(label, kart.x, y + 2);
  // A rival holding an item telegraphs it, so slicks never feel unfair.
  if (!kart.isPlayer && kart.item) {
    ctx.fillStyle = 'rgba(255,248,236,0.92)';
    ctx.beginPath();
    ctx.arc(kart.x + width / 2 + 13, y - 3, 11, 0, Math.PI * 2);
    ctx.fill();
    drawItemIcon(ctx, kart.item, kart.x + width / 2 + 13, y - 3, 8);
  }
}

// Darken or lighten a #rrggbb colour by an amount.
export function shade(hex, amount) {
  const value = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (value >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((value >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (value & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}
