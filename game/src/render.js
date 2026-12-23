// Scene and interface painting: camera view of the island, HUD with lap
// counter, position, minimap, item slot and speedometer, plus the title,
// countdown, pause and results screens. Buttons are reported back for clicks.

import { DRIVE, ITEMS, PALETTE, RACE, angleWrap, clamp, formatTime, ordinal } from './config.js';
import { drawCrates, drawItemIcon, drawItemSlot, drawSlicks, drawStar } from './items.js';
import { drawKart } from './karts.js';
import { playerKart } from './race.js';
import { WORLD, drawGantry, drawIsland, drawScenery, drawTrackSurface, roundRect } from './track.js';

export function drawGame(ctx, race, view, ui, time) {
  const { width, height, camera } = view;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  drawIsland(ctx, race.track, time);
  drawTrackSurface(ctx, race.track, time);
  drawSlicks(ctx, race.slicks, time);
  drawCrates(ctx, race.track.crates, time);
  drawScenery(ctx, race.track, time);
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawParticles(ctx, race);
  drawGantry(ctx, race.track, time);
  drawFloaters(ctx, race);
  ctx.restore();

  // Sunset vignette warms the corners without dimming the action.
  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42, width / 2, height / 2, Math.max(width, height) * 0.78);
  vignette.addColorStop(0, 'rgba(255,150,80,0)');
  vignette.addColorStop(1, 'rgba(40,16,64,0.30)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  const scale = clamp(Math.min(width / 1280, height / 720), 0.62, 1.25);
  const buttons = [];
  if (race.state === 'title') drawTitle(ctx, race, width, height, scale, time, buttons);
  else {
    drawHud(ctx, race, width, height, scale, time, ui);
    if (race.state === 'countdown') drawCountdown(ctx, race, width, height, scale);
    if (race.state === 'finished') drawResults(ctx, race, width, height, scale, time, buttons);
    if (ui.paused) drawPause(ctx, width, height, scale, buttons);
  }
  return buttons;
}

function drawParticles(ctx, race) {
  for (const particle of race.particles) {
    const alpha = 1 - particle.age / particle.life;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    if (particle.shape === 'rect') {
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.spin || 0);
      ctx.fillRect(-particle.size / 2, -particle.size / 4, particle.size, particle.size / 2);
    } else {
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * (0.5 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloaters(ctx, race) {
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const floater of race.floaters) {
    ctx.save();
    ctx.globalAlpha = 1 - floater.age / floater.life;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(23,32,58,0.85)';
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
    ctx.restore();
  }
}

function panel(ctx, x, y, width, height, radius, fill = 'rgba(23,32,58,0.78)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, width, height, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,236,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, width, height, radius);
  ctx.stroke();
}

function drawHud(ctx, race, width, height, s, time, ui) {
  const player = playerKart(race);
  // Lap counter and race clock, top left.
  panel(ctx, 18 * s, 16 * s, 218 * s, 86 * s, 18 * s);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(player.lap >= RACE.laps ? 'FINAL LAP' : 'LAP', 36 * s, 42 * s);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${42 * s}px system-ui, sans-serif`;
  ctx.fillText(`${player.lap}/${RACE.laps}`, 34 * s, 86 * s);
  ctx.font = `800 ${19 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,248,236,0.92)';
  ctx.fillText(formatTime(race.time), 140 * s, 62 * s);
  ctx.font = `700 ${14 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,248,236,0.7)';
  ctx.fillText(player.bestLapTime ? `BEST ${formatTime(player.bestLapTime)}` : 'BEST --:--.-', 140 * s, 86 * s);

  // Position, top right: the number the whole race is about.
  panel(ctx, width - 196 * s, 16 * s, 178 * s, 86 * s, 18 * s);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.teal;
  ctx.font = `900 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText('POSITION', width - 36 * s, 42 * s);
  ctx.fillStyle = player.position === 1 ? PALETTE.gold : '#ffffff';
  ctx.font = `900 ${46 * s}px system-ui, sans-serif`;
  ctx.fillText(`${ordinal(player.position)}`, width - 88 * s, 88 * s);
  ctx.font = `800 ${20 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,248,236,0.75)';
  ctx.fillText('/8', width - 36 * s, 88 * s);

  drawStandings(ctx, race, s);
  drawMinimap(ctx, race, width, s, time);
  drawItemSlotScaled(ctx, player, 20 * s, height - 118 * s, s, time);
  drawSpeedometer(ctx, player, width, height, s);
  drawDriftBar(ctx, player, width, height, s);

  // Centre message with a little pop.
  if (race.messageTimer > 0 && race.message) {
    const pop = 1 + Math.max(0, race.messageTimer - 1.9) * 0.25;
    ctx.save();
    ctx.translate(width / 2, height * 0.215);
    ctx.scale(pop, pop);
    ctx.font = `900 ${37 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 9 * s;
    ctx.strokeStyle = 'rgba(23,32,58,0.9)';
    ctx.strokeText(race.message, 0, 0);
    const gradient = ctx.createLinearGradient(-220 * s, 0, 220 * s, 0);
    gradient.addColorStop(0, '#ffc53d');
    gradient.addColorStop(0.55, '#ff6b57');
    gradient.addColorStop(1, '#ff8fc7');
    ctx.fillStyle = gradient;
    ctx.fillText(race.message, 0, 0);
    ctx.restore();
  }

  // Wrong-way warning, judged against the centreline direction.
  const trackAngle = race.track.points[player.lastIndex].angle;
  if (race.state === 'racing' && player.speed > 90 && Math.abs(angleWrap(player.moveAngle - trackAngle)) > 2.25) {
    ctx.font = `900 ${30 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 7 * s;
    ctx.strokeStyle = 'rgba(23,32,58,0.9)';
    const blink = Math.sin(time * 8) > -0.2 ? '⚠ WRONG WAY ⚠' : 'WRONG WAY';
    ctx.strokeText(blink, width / 2, height * 0.36);
    ctx.fillStyle = '#ff4757';
    ctx.fillText(blink, width / 2, height * 0.36);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,248,236,0.75)';
  ctx.font = `700 ${13 * s}px system-ui, sans-serif`;
  ctx.fillText(ui.muted ? 'M SOUND OFF' : 'T RESET TO TRACK · P PAUSE · R RESTART · M MUTE', width - 20 * s, height - 14 * s);
}

function drawStandings(ctx, race, s) {
  const ranked = race.ranked || [...race.karts].sort((a, b) => a.position - b.position);
  const rows = ranked.slice(0, 4);
  const player = playerKart(race);
  if (!rows.includes(player)) rows.push(player);
  panel(ctx, 18 * s, 112 * s, 168 * s, (rows.length * 27 + 14) * s, 14 * s, 'rgba(23,32,58,0.62)');
  ctx.textAlign = 'left';
  rows.forEach((kart, row) => {
    const y = (140 + row * 27) * s;
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(40 * s, y - 5 * s, 8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? PALETTE.gold : '#ffffff';
    ctx.font = `800 ${16 * s}px system-ui, sans-serif`;
    ctx.fillText(`${kart.position}. ${kart.racer.name}`, 56 * s, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,248,236,0.7)';
    ctx.font = `700 ${13 * s}px system-ui, sans-serif`;
    ctx.fillText(`L${kart.lap}`, 172 * s, y);
    ctx.textAlign = 'left';
  });
}

function drawMinimap(ctx, race, width, s, time) {
  const mapWidth = 216 * s, mapHeight = 136 * s;
  const x = width / 2 - mapWidth / 2, y = 14 * s;
  panel(ctx, x, y, mapWidth, mapHeight, 16 * s, 'rgba(7,48,74,0.66)');
  const project = (worldX, worldY) => [
    x + 14 * s + (worldX / WORLD.width) * (mapWidth - 28 * s),
    y + 12 * s + (worldY / WORLD.height) * (mapHeight - 24 * s),
  ];
  ctx.beginPath();
  race.track.points.forEach((point, index) => {
    const [px, py] = project(point.x, point.y);
    if (index === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,248,236,0.9)';
  ctx.lineWidth = 5 * s;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,197,61,0.85)';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  // Start tick.
  const start = race.track.points[race.track.startIndex];
  const [startX, startY] = project(start.x, start.y);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(startX - 2 * s, startY - 7 * s, 4 * s, 14 * s);
  for (const kart of race.karts) {
    const [px, py] = project(kart.x, kart.y);
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(23,32,58,0.8)';
    ctx.lineWidth = kart.isPlayer ? 2.6 * s : 1.4 * s;
    ctx.beginPath();
    ctx.arc(px, py, (kart.isPlayer ? 6.5 + Math.sin(time * 6) * 1.2 : 5) * s, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawItemSlotScaled(ctx, kart, x, y, s, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  drawItemSlot(ctx, kart, 0, 0, time);
  ctx.restore();
}

function drawSpeedometer(ctx, player, width, height, s) {
  const cx = width - 104 * s, cy = height - 96 * s, radius = 76 * s;
  panel(ctx, cx - radius - 8 * s, cy - radius + 18 * s, (radius + 8 * s) * 2, radius + 58 * s, 20 * s, 'rgba(23,32,58,0.62)');
  const ratio = clamp(Math.abs(player.speed) / DRIVE.cometSpeed, 0, 1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,248,236,0.25)';
  ctx.lineWidth = 13 * s;
  ctx.beginPath(); ctx.arc(cx, cy, radius - 12 * s, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  const gradient = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
  gradient.addColorStop(0, '#12c2b2');
  gradient.addColorStop(0.6, '#ffc53d');
  gradient.addColorStop(1, '#ff4757');
  ctx.strokeStyle = gradient;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 12 * s, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * ratio));
  ctx.stroke();
  const kmh = Math.round(Math.abs(player.speed) * 0.38);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${40 * s}px system-ui, sans-serif`;
  ctx.fillText(String(kmh), cx, cy + 16 * s);
  ctx.font = `800 ${13 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,248,236,0.75)';
  ctx.fillText(player.boostTimer > 0 ? 'BOOST km/h' : 'km/h', cx, cy + 38 * s);
}

function drawDriftBar(ctx, player, width, height, s) {
  if (!player.drifting && player.driftCharge <= 0) return;
  const barWidth = 300 * s, x = width / 2 - barWidth / 2, y = height - 64 * s;
  panel(ctx, x - 14 * s, y - 30 * s, barWidth + 28 * s, 58 * s, 16 * s, 'rgba(23,32,58,0.7)');
  ctx.textAlign = 'center';
  ctx.fillStyle = player.driftTier === 2 ? PALETTE.gold : player.driftTier === 1 ? '#57d7ff' : '#ffffff';
  ctx.font = `900 ${15 * s}px system-ui, sans-serif`;
  ctx.fillText(player.driftTier === 2 ? 'GOLD BOOST READY — RELEASE SHIFT!' : player.driftTier === 1 ? 'DRIFT BOOST READY!' : 'DRIFTING…', width / 2, y - 8 * s);
  ctx.fillStyle = 'rgba(255,248,236,0.25)';
  roundRect(ctx, x, y + 2 * s, barWidth, 14 * s, 7 * s); ctx.fill();
  const fill = clamp(player.driftCharge / DRIVE.driftChargeSeconds[1], 0, 1);
  const gradient = ctx.createLinearGradient(x, 0, x + barWidth, 0);
  gradient.addColorStop(0, '#57d7ff');
  gradient.addColorStop(0.55, '#7c5cff');
  gradient.addColorStop(1, '#ffc53d');
  ctx.fillStyle = gradient;
  if (fill > 0.01) { roundRect(ctx, x, y + 2 * s, barWidth * fill, 14 * s, 7 * s); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const tick = x + barWidth * (DRIVE.driftChargeSeconds[0] / DRIVE.driftChargeSeconds[1]);
  ctx.fillRect(tick - 1.5 * s, y, 3 * s, 18 * s);
}

function drawCountdown(ctx, race, width, height, s) {
  const remaining = Math.ceil(race.countdown);
  const label = remaining > 0 ? String(remaining) : 'GO!';
  // Start lights.
  const lights = 3;
  for (let i = 0; i < lights; i++) {
    const x = width / 2 + (i - 1) * 74 * s;
    const y = height * 0.2;
    ctx.fillStyle = 'rgba(23,32,58,0.85)';
    ctx.beginPath(); ctx.arc(x, y, 30 * s, 0, Math.PI * 2); ctx.fill();
    const lit = race.countdown <= lights - i;
    ctx.fillStyle = lit ? '#ff4757' : 'rgba(255,248,236,0.25)';
    ctx.beginPath(); ctx.arc(x, y, 22 * s, 0, Math.PI * 2); ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(x - 7 * s, y - 8 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.save();
  ctx.translate(width / 2, height * 0.42);
  const pulse = 1 + (race.countdown % 1) * 0.12;
  ctx.scale(pulse, pulse);
  ctx.font = `900 ${118 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 16 * s;
  ctx.strokeStyle = 'rgba(23,32,58,0.92)';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = remaining > 0 ? '#ffc53d' : '#3ddc84';
  ctx.fillText(label, 0, 0);
  ctx.restore();
  ctx.font = `800 ${20 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,248,236,0.95)';
  ctx.fillText('Hold W to launch · Shift + steer to drift · Space uses your item', width / 2, height * 0.52);
}

function button(ctx, buttons, id, x, y, width, height, label, s, primary = true) {
  const gradient = ctx.createLinearGradient(x, y, x, y + height);
  if (primary) {
    gradient.addColorStop(0, '#ff8a5c');
    gradient.addColorStop(1, '#e63b4e');
  } else {
    gradient.addColorStop(0, '#2a7fa8');
    gradient.addColorStop(1, '#17557a');
  }
  ctx.fillStyle = 'rgba(23,32,58,0.45)';
  roundRect(ctx, x, y + 6 * s, width, height, height / 2); ctx.fill();
  ctx.fillStyle = gradient;
  roundRect(ctx, x, y, width, height, height / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3 * s;
  roundRect(ctx, x, y, width, height, height / 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${26 * s}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + width / 2, y + height / 2 + 9 * s);
  buttons.push({ id, x, y, width, height });
}

function drawTitle(ctx, race, width, height, s, time, buttons) {
  // Dim the grid scene just enough for the title to sing.
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, 'rgba(23,16,64,0.52)');
  shade.addColorStop(0.55, 'rgba(23,16,64,0.08)');
  shade.addColorStop(1, 'rgba(23,16,64,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = 'center';
  drawStar(ctx, width / 2 - 330 * s, 92 * s, 26 * s, 11 * s, '#ffc53d');
  drawStar(ctx, width / 2 + 330 * s, 92 * s, 26 * s, 11 * s, '#ffc53d');
  ctx.font = `900 ${76 * s}px system-ui, sans-serif`;
  ctx.lineWidth = 14 * s;
  ctx.strokeStyle = 'rgba(23,32,58,0.92)';
  ctx.strokeText('NEON TIDE', width / 2, 104 * s);
  const gradient = ctx.createLinearGradient(width / 2 - 320 * s, 0, width / 2 + 320 * s, 0);
  gradient.addColorStop(0, '#57d7ff');
  gradient.addColorStop(0.5, '#12c2b2');
  gradient.addColorStop(1, '#ffc53d');
  ctx.fillStyle = gradient;
  ctx.fillText('NEON TIDE', width / 2, 104 * s);
  ctx.font = `900 ${52 * s}px system-ui, sans-serif`;
  ctx.lineWidth = 11 * s;
  ctx.strokeText('KART CUP', width / 2, 162 * s);
  const warm = ctx.createLinearGradient(width / 2 - 220 * s, 0, width / 2 + 220 * s, 0);
  warm.addColorStop(0, '#ffc53d');
  warm.addColorStop(0.55, '#ff6b57');
  warm.addColorStop(1, '#ff8fc7');
  ctx.fillStyle = warm;
  ctx.fillText('KART CUP', width / 2, 162 * s);
  ctx.font = `800 ${20 * s}px system-ui, sans-serif`;
  ctx.fillStyle = '#fff8ec';
  ctx.fillText('8 racers · 5 laps · items, drift boosts and one very tempting dirt shortcut', width / 2, 198 * s);

  const bob = Math.sin(time * 3) * 4 * s;
  button(ctx, buttons, 'play', width / 2 - 170 * s, height - 218 * s + bob, 340 * s, 74 * s, '🏁  START RACE', s);

  panel(ctx, width / 2 - 430 * s, height - 122 * s, 860 * s, 92 * s, 20 * s, 'rgba(23,32,58,0.82)');
  const controls = [
    ['W / ↑', 'accelerate'], ['A D / ← →', 'steer'], ['SHIFT', 'drift → boost'],
    ['SPACE', 'use item'], ['S / ↓', 'brake · reverse'], ['MOUSE', 'hold to steer'],
  ];
  controls.forEach(([key, action], index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = width / 2 - 400 * s + col * 280 * s;
    const y = height - 86 * s + row * 38 * s;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 ${17 * s}px system-ui, sans-serif`;
    ctx.fillText(key, x, y);
    ctx.fillStyle = 'rgba(255,248,236,0.92)';
    ctx.font = `700 ${16 * s}px system-ui, sans-serif`;
    ctx.fillText(action, x + 108 * s, y);
  });
  // Item legend along the top of the controls panel.
  Object.keys(ITEMS).forEach((item, index) => {
    const x = width / 2 - 300 * s + index * 200 * s;
    drawItemIcon(ctx, item, x, height - 262 * s, 17 * s);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${15 * s}px system-ui, sans-serif`;
    ctx.fillText(ITEMS[item].label, x + 26 * s, height - 256 * s);
  });
  void race;
}

function drawPause(ctx, width, height, s, buttons) {
  ctx.fillStyle = 'rgba(16,20,44,0.62)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${58 * s}px system-ui, sans-serif`;
  ctx.fillText('PAUSED', width / 2, height * 0.36);
  button(ctx, buttons, 'resume', width / 2 - 150 * s, height * 0.44, 300 * s, 64 * s, '▶  RESUME', s);
  button(ctx, buttons, 'restart', width / 2 - 150 * s, height * 0.44 + 86 * s, 300 * s, 64 * s, '↻  RESTART', s, false);
}

function drawResults(ctx, race, width, height, s, time, buttons) {
  const player = playerKart(race);
  const ranked = race.ranked || [...race.karts].sort((a, b) => a.position - b.position);
  ctx.fillStyle = 'rgba(16,20,44,0.45)';
  ctx.fillRect(0, 0, width, height);
  const panelWidth = 560 * s, panelHeight = 560 * s;
  const x = width / 2 - panelWidth / 2, y = height / 2 - panelHeight / 2;
  panel(ctx, x, y, panelWidth, panelHeight, 28 * s, 'rgba(23,32,58,0.92)');
  ctx.textAlign = 'center';
  const headline = player.position === 1 ? '🏆 YOU WIN THE CUP!' : player.position <= 3 ? `PODIUM — ${ordinal(player.position)}!` : `FINISHED ${ordinal(player.position)}`;
  ctx.font = `900 ${40 * s}px system-ui, sans-serif`;
  ctx.fillStyle = player.position === 1 ? PALETTE.gold : '#ffffff';
  ctx.fillText(headline, width / 2, y + 62 * s);
  ctx.font = `800 ${18 * s}px system-ui, sans-serif`;
  ctx.fillStyle = 'rgba(255,248,236,0.85)';
  ctx.fillText(`Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLapTime ?? NaN)}`, width / 2, y + 94 * s);

  ranked.forEach((kart, row) => {
    const rowY = y + (128 + row * 42) * s;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,107,87,0.30)';
      roundRect(ctx, x + 22 * s, rowY - 28 * s, panelWidth - 44 * s, 38 * s, 12 * s); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = row === 0 ? PALETTE.gold : '#ffffff';
    ctx.font = `900 ${21 * s}px system-ui, sans-serif`;
    ctx.fillText(`${row + 1}.`, x + 44 * s, rowY);
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 104 * s, rowY - 7 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? PALETTE.gold : '#ffffff';
    ctx.fillText(kart.isPlayer ? 'YOU (Pip)' : kart.racer.driver, x + 130 * s, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,248,236,0.85)';
    ctx.font = `800 ${18 * s}px system-ui, sans-serif`;
    const detail = kart.finished ? formatTime(kart.finishTime) : `Lap ${kart.lap} · ${Math.round(kart.progress / race.track.length * 100)}%`;
    ctx.fillText(detail, x + panelWidth - 44 * s, rowY);
    if (row === 0) drawStar(ctx, x + panelWidth - 196 * s, rowY - 8 * s, 13 * s, 5.5 * s, '#ffc53d');
  });

  const bob = Math.sin(time * 3) * 3 * s;
  button(ctx, buttons, 'again', width / 2 - 170 * s, y + panelHeight - 86 * s + bob, 340 * s, 62 * s, '↻  RACE AGAIN', s);
}
