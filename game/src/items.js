// Item crates, dropped ink slicks and the little icons that name them.
// Crates float and spin so they read as pickups from across the track.

import { ITEMS } from './config.js';
import { roundRect } from './track.js';

export function drawCrates(ctx, crates, time) {
  for (const crate of crates) {
    if (!crate.active) continue;
    const bob = Math.sin(time * 2.6 + crate.spin) * 5;
    ctx.save();
    ctx.translate(crate.x, crate.y);
    // Glow pool on the asphalt, then the hovering crate itself.
    const glow = ctx.createRadialGradient(0, 6, 4, 0, 6, 46);
    glow.addColorStop(0, 'rgba(255,213,61,0.5)');
    glow.addColorStop(1, 'rgba(255,213,61,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 6, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(18,32,52,0.35)';
    ctx.beginPath(); ctx.ellipse(3, 16, 24, 9, 0, 0, Math.PI * 2); ctx.fill();

    ctx.translate(0, bob - 8);
    ctx.rotate(Math.sin(time * 1.8 + crate.spin) * 0.16);
    const size = 21;
    // Faceted gem-crate: bright top, shaded sides, white rim.
    ctx.fillStyle = '#ff9f2e';
    ctx.beginPath();
    ctx.moveTo(0, -size); ctx.lineTo(size, -size * 0.35); ctx.lineTo(size * 0.72, size);
    ctx.lineTo(-size * 0.72, size); ctx.lineTo(-size, -size * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffc53d';
    ctx.beginPath();
    ctx.moveTo(0, -size); ctx.lineTo(size, -size * 0.35); ctx.lineTo(0, size * 0.18); ctx.lineTo(-size, -size * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff6b57';
    ctx.beginPath();
    ctx.moveTo(0, size * 0.18); ctx.lineTo(size, -size * 0.35); ctx.lineTo(size * 0.72, size); ctx.lineTo(0, size);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -size); ctx.lineTo(size, -size * 0.35); ctx.lineTo(size * 0.72, size);
    ctx.lineTo(-size * 0.72, size); ctx.lineTo(-size, -size * 0.35);
    ctx.closePath(); ctx.stroke();
    drawStar(ctx, 0, -2, 10, 4.4, '#ffffff');
    ctx.restore();
  }
}

export function drawSlicks(ctx, slicks, time) {
  for (const slick of slicks) {
    const fade = Math.min(1, slick.life / 2);
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.globalAlpha = 0.88 * fade;
    ctx.fillStyle = '#241243';
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const radius = 30 + Math.sin(angle * 3 + slick.seed) * 8;
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius * 0.78;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(124,92,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-8, -6, 15, 8, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(87,215,255,0.65)';
    ctx.beginPath(); ctx.ellipse(10, 5, 10, 5, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-13, -10, 6, 3, -0.5, 0, Math.PI * 2); ctx.fill();
    // A slow bubble warns everyone it is still slippery.
    const bubble = (time * 0.7 + slick.seed) % 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(4, -2, 3 + bubble * 9, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function drawStar(ctx, x, y, outer, inner, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// One icon per item, shared by the HUD slot and floating pickup text.
export function drawItemIcon(ctx, item, x, y, size) {
  const info = ITEMS[item];
  if (!info) return;
  ctx.save();
  ctx.translate(x, y);
  if (info.icon === 'star') {
    drawStar(ctx, 0, 0, size, size * 0.45, info.color);
    drawStar(ctx, 0, 0, size * 0.55, size * 0.25, '#fff3b0');
  } else if (info.icon === 'bubble') {
    ctx.fillStyle = 'rgba(87,215,255,0.35)';
    ctx.strokeStyle = info.color;
    ctx.lineWidth = size * 0.16;
    ctx.beginPath(); ctx.arc(0, 0, size * 0.82, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = size * 0.14;
    ctx.beginPath(); ctx.arc(0, 0, size * 0.58, -2.5, -1.6); ctx.stroke();
  } else if (info.icon === 'drop') {
    ctx.fillStyle = info.color;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(size * 0.85, size * 0.1, size * 0.62, size * 0.55);
    ctx.quadraticCurveTo(size * 0.3, size, 0, size);
    ctx.quadraticCurveTo(-size * 0.3, size, -size * 0.62, size * 0.55);
    ctx.quadraticCurveTo(-size * 0.85, size * 0.1, 0, -size);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-size * 0.28, size * 0.3, size * 0.16, size * 0.3, 0.4, 0, Math.PI * 2); ctx.fill();
  } else {
    // Comet: bright head, streaming tail.
    const tail = ctx.createLinearGradient(-size * 1.3, size * 0.7, size * 0.4, -size * 0.4);
    tail.addColorStop(0, 'rgba(255,107,87,0)');
    tail.addColorStop(1, info.color);
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(size * 0.55, -size * 0.75);
    ctx.lineTo(-size * 1.35, size * 0.85);
    ctx.lineTo(-size * 0.55, size * 0.95);
    ctx.lineTo(size * 0.95, -size * 0.2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(size * 0.45, -size * 0.45, size * 0.52, 0, Math.PI * 2); ctx.fill();
    drawStar(ctx, size * 0.45, -size * 0.45, size * 0.42, size * 0.19, info.color);
  }
  ctx.restore();
}

export function drawItemSlot(ctx, kart, x, y, time) {
  const size = 86;
  ctx.save();
  ctx.fillStyle = 'rgba(23,32,58,0.78)';
  roundRect(ctx, x, y, size, size, 18); ctx.fill();
  ctx.strokeStyle = kart.item ? ITEMS[kart.item].color : 'rgba(255,248,236,0.45)';
  ctx.lineWidth = 4;
  roundRect(ctx, x, y, size, size, 18); ctx.stroke();
  ctx.fillStyle = 'rgba(255,248,236,0.85)';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ITEM · SPACE', x + size / 2, y + 18);
  if (kart.rouletteTimer > 0) {
    const choices = Object.keys(ITEMS);
    const shown = choices[Math.floor(time * 14) % choices.length];
    drawItemIcon(ctx, shown, x + size / 2, y + 50, 21);
  } else if (kart.item) {
    const pulse = 1 + Math.sin(time * 5) * 0.06;
    drawItemIcon(ctx, kart.item, x + size / 2, y + 48, 22 * pulse);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.fillText(ITEMS[kart.item].short, x + size / 2, y + 80);
  } else {
    ctx.fillStyle = 'rgba(255,248,236,0.4)';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('?', x + size / 2, y + 60);
  }
  ctx.restore();
}
