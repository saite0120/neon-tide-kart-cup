// The Neon Tide circuit: a closed spline loop on a sunset harbour island.
// Builds the sampled centreline, answers surface questions for physics,
// and paints the island, asphalt, kerbs, shortcut and scenery.

import { PALETTE, RACE, clamp } from './config.js';

export function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hand-placed loop: harbour straight, lighthouse sweep, S-bends, hairpin home.
const CONTROL_POINTS = [
  [430, 1080], [820, 1155], [1280, 1145], [1680, 1055], [1960, 850],
  [2090, 610], [1900, 380], [1520, 300], [1200, 235], [880, 300],
  [590, 330], [360, 470], [300, 760], [340, 990],
];

export const WORLD = { width: 2400, height: 1500 };
// The dirt shortcut chords the lighthouse sweep: shorter, slower, signposted.
export const SHORTCUT = { ax: 1585, ay: 1090, bx: 2005, by: 700, halfWidth: 74 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const samplesPerSpan = 46;
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let s = 0; s < samplesPerSpan; s++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / samplesPerSpan);
      points.push({ x, y, angle: 0, length: 0, curvature: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    const prev = points[(i - 1 + points.length) % points.length];
    points[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    points[i].length = total;
    total += Math.hypot(next.x - points[i].x, next.y - points[i].y);
  }
  for (let i = 0; i < points.length; i++) {
    const ahead = points[(i + 14) % points.length];
    let turn = ahead.angle - points[i].angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    points[i].curvature = Math.abs(turn);
  }
  // The start line sits on the harbour straight, grandstand behind it.
  let startIndex = 0, best = Infinity;
  points.forEach((point, index) => {
    const d = Math.hypot(point.x - 760, point.y - 1152);
    if (d < best) { best = d; startIndex = index; }
  });
  const track = {
    points, length: total, startIndex,
    startLength: points[startIndex].length,
    halfWidth: RACE.trackWidth / 2,
  };
  track.crates = crateRows(track);
  track.boostPads = boostPads(track);
  track.scenery = buildScenery(track);
  return track;
}

// Position on the centreline `distance` past the start line, offset sideways.
export function pointAt(track, distance, lateral = 0) {
  const wrapped = ((track.startLength + distance) % track.length + track.length) % track.length;
  const points = track.points;
  let low = 0, high = points.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (points[mid].length <= wrapped) low = mid; else high = mid - 1;
  }
  const here = points[low];
  const next = points[(low + 1) % points.length];
  const span = (next.length - here.length + track.length) % track.length || 1;
  const t = clamp((wrapped - here.length) / span, 0, 1);
  const x = here.x + (next.x - here.x) * t;
  const y = here.y + (next.y - here.y) * t;
  const angle = here.angle;
  return {
    x: x - Math.sin(angle) * lateral,
    y: y + Math.cos(angle) * lateral,
    angle, index: low, curvature: here.curvature,
  };
}

export function nearestIndex(track, x, y, hint = -1) {
  const points = track.points;
  const count = points.length;
  let best = hint >= 0 ? hint : 0;
  let bestDistance = Infinity;
  const scan = (index) => {
    const point = points[((index % count) + count) % count];
    const d = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (d < bestDistance) { bestDistance = d; best = ((index % count) + count) % count; }
  };
  if (hint >= 0) {
    for (let offset = -70; offset <= 70; offset++) scan(hint + offset);
  } else {
    for (let index = 0; index < count; index += 4) scan(index);
    const coarse = best;
    bestDistance = Infinity;
    for (let offset = -6; offset <= 6; offset++) scan(coarse + offset);
  }
  return { index: best, distance: Math.sqrt(bestDistance) };
}

function distanceToSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}

// What the tyres are on right now: asphalt, shortcut dirt, or island grass.
export function surfaceAt(track, x, y, hintIndex) {
  const near = nearestIndex(track, x, y, hintIndex);
  if (near.distance <= track.halfWidth) return { surface: 'asphalt', ...near };
  const dirt = distanceToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by);
  if (dirt <= SHORTCUT.halfWidth) return { surface: 'dirt', ...near };
  return { surface: 'grass', ...near };
}

function crateRows(track) {
  const rows = [0.045, 0.21, 0.38, 0.55, 0.72, 0.88];
  const crates = [];
  for (const fraction of rows) {
    for (const lateral of [-54, 0, 54]) {
      const spot = pointAt(track, fraction * track.length, lateral);
      crates.push({ x: spot.x, y: spot.y, angle: spot.angle, active: true, respawnAt: 0, spin: fraction * 9 + lateral });
    }
  }
  return crates;
}

function boostPads(track) {
  const pads = [];
  for (const [fraction, lateral] of [[0.13, -30], [0.31, 34], [0.47, -34], [0.64, 30], [0.8, -28], [0.955, 0]]) {
    const spot = pointAt(track, fraction * track.length, lateral);
    pads.push({ x: spot.x, y: spot.y, angle: spot.angle });
  }
  // One pad rewards committing to the dirt shortcut.
  pads.push({ x: 1795, y: 895, angle: Math.atan2(SHORTCUT.by - SHORTCUT.ay, SHORTCUT.bx - SHORTCUT.ax) });
  return pads;
}

function buildScenery(track) {
  const random = seededRandom(20261223);
  const trees = [], flowers = [], rocks = [];
  let guard = 0;
  while (trees.length < 130 && guard++ < 4000) {
    const x = 120 + random() * (WORLD.width - 240);
    const y = 90 + random() * (WORLD.height - 180);
    if (nearestIndex(track, x, y).distance < track.halfWidth + 52) continue;
    if (distanceToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) < SHORTCUT.halfWidth + 40) continue;
    if (Math.hypot(x - 770, y - 1330) < 300) continue; // keep the grandstand clear
    trees.push({ x, y, size: 26 + random() * 30, hue: random(), palm: random() < 0.42 });
  }
  guard = 0;
  while (flowers.length < 260 && guard++ < 3000) {
    const x = 140 + random() * (WORLD.width - 280);
    const y = 110 + random() * (WORLD.height - 220);
    if (nearestIndex(track, x, y).distance < track.halfWidth + 18) continue;
    flowers.push({ x, y, color: ['#ffd23d', '#ff8fc7', '#ffffff', '#ff6b57'][Math.floor(random() * 4)], size: 3 + random() * 4 });
  }
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2 + random() * 0.2;
    rocks.push({ x: 1200 + Math.cos(angle) * (1090 + random() * 90), y: 750 + Math.sin(angle) * (660 + random() * 70), size: 16 + random() * 30 });
  }
  const crowd = [];
  for (let row = 0; row < 5; row++) {
    for (let seat = 0; seat < 46; seat++) {
      crowd.push({
        x: 500 + seat * 12.4 + (row % 2) * 5, y: 1296 + row * 17,
        color: ['#ff6b57', '#ffc53d', '#12c2b2', '#ff8fc7', '#ffffff', '#3d8bff'][Math.floor(random() * 6)],
        bounce: random() * Math.PI * 2,
      });
    }
  }
  return { trees, flowers, rocks, crowd };
}

// ---------- painting ----------

function traceLoop(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function strokeLoop(ctx, points, width, style, dash = null, dashOffset = 0) {
  traceLoop(ctx, points);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.lineDashOffset = dashOffset;
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawIsland(ctx, track, time) {
  // Open water with a sunset sheen and drifting foam arcs.
  const water = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  water.addColorStop(0, '#0e6e8c');
  water.addColorStop(0.55, PALETTE.water);
  water.addColorStop(1, PALETTE.deepWater);
  ctx.fillStyle = water;
  ctx.fillRect(-900, -700, WORLD.width + 1800, WORLD.height + 1400);
  ctx.strokeStyle = 'rgba(201,242,236,0.35)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = ((i * 373) % (WORLD.width + 600)) - 300 + Math.sin(time * 0.7 + i) * 14;
    const y = ((i * 211) % (WORLD.height + 400)) - 200;
    ctx.beginPath();
    ctx.arc(x, y, 26 + (i % 5) * 9, Math.PI * 0.15, Math.PI * 0.75);
    ctx.stroke();
  }
  // Sand rim, then grass, both following the island's soft outline.
  for (const [scale, color] of [[1.0, PALETTE.sand], [0.955, PALETTE.grass]]) {
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const angle = (i / 72) * Math.PI * 2;
      const wobble = 1 + 0.045 * Math.sin(angle * 3 + 1.2) + 0.03 * Math.cos(angle * 5);
      const x = 1200 + Math.cos(angle) * 1130 * scale * wobble;
      const y = 750 + Math.sin(angle) * 688 * scale * wobble;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  // Mown stripes across the infield.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(1200, 750, 1078, 657, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let x = 60; x < WORLD.width; x += 190) ctx.fillRect(x, 60, 95, WORLD.height - 120);
  ctx.restore();
  for (const flower of track.scenery.flowers) {
    ctx.fillStyle = flower.color;
    ctx.beginPath();
    ctx.arc(flower.x, flower.y, flower.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const rock of track.scenery.rocks) {
    ctx.fillStyle = '#8b93a7';
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y, rock.size, rock.size * 0.66, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(rock.x - rock.size * 0.3, rock.y - rock.size * 0.25, rock.size * 0.45, rock.size * 0.3, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawBoats(ctx, time);
}

function drawBoats(ctx, time) {
  const boats = [
    { x: 235, y: 215, angle: 0.5, hull: '#ff6b57' },
    { x: 2190, y: 240, angle: -0.7, hull: '#ffc53d' },
    { x: 2260, y: 1210, angle: 2.6, hull: '#12c2b2' },
    { x: 180, y: 1280, angle: 1.1, hull: '#ff8fc7' },
  ];
  for (const boat of boats) {
    ctx.save();
    ctx.translate(boat.x, boat.y + Math.sin(time * 1.3 + boat.x) * 5);
    ctx.rotate(boat.angle + Math.sin(time + boat.y) * 0.05);
    ctx.fillStyle = 'rgba(7,48,74,0.35)';
    ctx.beginPath(); ctx.ellipse(4, 10, 58, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = boat.hull;
    ctx.beginPath();
    ctx.moveTo(-56, -16); ctx.lineTo(38, -16); ctx.lineTo(62, 0); ctx.lineTo(38, 16); ctx.lineTo(-56, 16); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff8ec';
    ctx.fillRect(-38, -11, 52, 22);
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -58); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(5, -56); ctx.lineTo(5, -6); ctx.lineTo(42, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23d';
    ctx.beginPath(); ctx.moveTo(-1, -50); ctx.lineTo(-1, -8); ctx.lineTo(-30, -8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

export function drawTrackSurface(ctx, track, time) {
  const points = track.points;
  // Dirt shortcut first so the asphalt lips overlap its mouths.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b9824e';
  ctx.lineWidth = SHORTCUT.halfWidth * 2 + 16;
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.strokeStyle = '#d9a35f';
  ctx.lineWidth = SHORTCUT.halfWidth * 2;
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.strokeStyle = 'rgba(122,74,33,0.55)';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 34]);
  ctx.beginPath(); ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay); ctx.lineTo(SHORTCUT.bx, SHORTCUT.by); ctx.stroke();
  ctx.setLineDash([]);

  // Kerbs: white bed, red dashes, then asphalt with painted edges.
  strokeLoop(ctx, points, RACE.trackWidth + 30, PALETTE.kerbWhite);
  strokeLoop(ctx, points, RACE.trackWidth + 30, PALETTE.kerbRed, [52, 52]);
  strokeLoop(ctx, points, RACE.trackWidth + 8, '#2c3247');
  const asphalt = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  asphalt.addColorStop(0, '#454e66');
  asphalt.addColorStop(1, '#343b50');
  strokeLoop(ctx, points, RACE.trackWidth, asphalt);
  // Tyre-polished racing line and centre dashes.
  strokeLoop(ctx, points, RACE.trackWidth * 0.52, 'rgba(255,255,255,0.055)');
  strokeLoop(ctx, points, 6, 'rgba(255,248,236,0.75)', [34, 42]);

  drawDirectionArrows(ctx, track);
  drawBoostPads(ctx, track, time);
  drawStartLine(ctx, track);
}

function drawDirectionArrows(ctx, track) {
  ctx.fillStyle = 'rgba(255,197,61,0.85)';
  for (const fraction of [0.09, 0.27, 0.44, 0.6, 0.77, 0.92]) {
    const spot = pointAt(track, fraction * track.length, 0);
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.angle);
    ctx.beginPath();
    ctx.moveTo(34, 0); ctx.lineTo(-16, -30); ctx.lineTo(-2, 0); ctx.lineTo(-16, 30);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawBoostPads(ctx, track, time) {
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.72 + 0.28 * Math.sin(time * 6 + pad.x * 0.01);
    ctx.fillStyle = `rgba(18,194,178,${0.34 * pulse})`;
    roundRect(ctx, -46, -40, 92, 80, 16); ctx.fill();
    ctx.strokeStyle = `rgba(87,215,255,${pulse})`;
    ctx.lineWidth = 4;
    roundRect(ctx, -46, -40, 92, 80, 16); ctx.stroke();
    ctx.fillStyle = `rgba(255,213,61,${pulse})`;
    for (const offset of [-24, 2, 28]) {
      ctx.beginPath();
      ctx.moveTo(offset + 16, 0); ctx.lineTo(offset - 12, -24); ctx.lineTo(offset - 2, 0); ctx.lineTo(offset - 12, 24);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawStartLine(ctx, track) {
  const spot = pointAt(track, 0, 0);
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle);
  const square = 24.5;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#17203a' : '#ffffff';
      ctx.fillRect(-square + row * square, -track.halfWidth + col * square, square, square);
    }
  }
  ctx.restore();
  // Painted grid slots behind the line.
  ctx.strokeStyle = 'rgba(255,248,236,0.85)';
  ctx.lineWidth = 5;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const lateral = slot % 2 === 0 ? -46 : 46;
    const cell = pointAt(track, -86 - row * 84 - (slot % 2) * 30, lateral);
    ctx.save();
    ctx.translate(cell.x, cell.y);
    ctx.rotate(cell.angle);
    ctx.strokeRect(-36, -27, 72, 54);
    ctx.restore();
  }
}

export function drawScenery(ctx, track, time) {
  drawGrandstand(ctx, track, time);
  drawLighthouse(ctx, time);
  drawTents(ctx);
  const sorted = [...track.scenery.trees].sort((a, b) => a.y - b.y);
  for (const tree of sorted) drawTree(ctx, tree, time);
  drawShortcutSign(ctx);
}

function drawTree(ctx, tree, time) {
  const sway = Math.sin(time * 1.4 + tree.x * 0.02) * 2;
  ctx.fillStyle = 'rgba(20,60,35,0.30)';
  ctx.beginPath();
  ctx.ellipse(tree.x + 10, tree.y + 12, tree.size * 0.95, tree.size * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  if (tree.palm) {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tree.x, tree.y + 14);
    ctx.quadraticCurveTo(tree.x + 8, tree.y - tree.size * 0.7, tree.x + 16 + sway, tree.y - tree.size * 1.25);
    ctx.stroke();
    ctx.strokeStyle = '#2e9e57';
    ctx.lineWidth = 7;
    for (let frond = 0; frond < 7; frond++) {
      const angle = (frond / 7) * Math.PI * 2 + tree.hue;
      const tipX = tree.x + 16 + sway + Math.cos(angle) * tree.size * 1.05;
      const tipY = tree.y - tree.size * 1.25 + Math.sin(angle) * tree.size * 0.5 + 14;
      ctx.beginPath();
      ctx.moveTo(tree.x + 16 + sway, tree.y - tree.size * 1.25);
      ctx.quadraticCurveTo(tree.x + 16 + Math.cos(angle) * tree.size * 0.6, tree.y - tree.size * 1.55, tipX, tipY);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(tree.x + 12 + sway, tree.y - tree.size * 1.18, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(tree.x + 22 + sway, tree.y - tree.size * 1.14, 6, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(tree.x - 5, tree.y - 6, 10, 22);
    const greens = ['#2e8b47', '#3fae5a', '#63c873'];
    for (let blob = 0; blob < 5; blob++) {
      const angle = blob * 1.256 + tree.hue * 3;
      const bx = tree.x + Math.cos(angle) * tree.size * 0.42 + sway * 0.4;
      const by = tree.y - tree.size * 0.55 + Math.sin(angle) * tree.size * 0.3;
      ctx.fillStyle = greens[blob % 3];
      ctx.beginPath();
      ctx.arc(bx, by, tree.size * (0.52 - blob * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.size * 0.25, tree.y - tree.size * 0.85, tree.size * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrandstand(ctx, track, time) {
  const x = 470, y = 1278, width = 600, height = 112;
  ctx.fillStyle = 'rgba(20,40,60,0.30)';
  roundRect(ctx, x + 10, y + 16, width, height, 18); ctx.fill();
  ctx.fillStyle = '#274b73';
  roundRect(ctx, x, y, width, height, 18); ctx.fill();
  ctx.fillStyle = '#1b3554';
  roundRect(ctx, x, y + height - 26, width, 26, 12); ctx.fill();
  for (const fan of track.scenery.crowd) {
    const hop = Math.abs(Math.sin(time * 3.2 + fan.bounce)) * 4;
    ctx.fillStyle = fan.color;
    ctx.beginPath(); ctx.arc(fan.x, fan.y - hop, 5.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c49b';
    ctx.beginPath(); ctx.arc(fan.x, fan.y - 7 - hop, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Striped roof and bunting.
  for (let stripe = 0; stripe < 12; stripe++) {
    ctx.fillStyle = stripe % 2 ? '#fff8ec' : '#e63b4e';
    ctx.beginPath();
    ctx.moveTo(x + stripe * 50, y - 8);
    ctx.lineTo(x + stripe * 50 + 50, y - 8);
    ctx.lineTo(x + stripe * 50 + 38, y - 44);
    ctx.lineTo(x + stripe * 50 + 12, y - 44);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffc53d';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEON TIDE KART CUP', x + width / 2, y + height - 7);
}

function drawLighthouse(ctx, time) {
  const x = 2165, y = 425;
  ctx.fillStyle = 'rgba(20,40,60,0.28)';
  ctx.beginPath(); ctx.ellipse(x + 14, y + 96, 74, 24, 0, 0, Math.PI * 2); ctx.fill();
  // Rotating beam, soft over the water.
  const beam = time * 0.55;
  const gradient = ctx.createRadialGradient(x, y - 118, 8, x, y - 118, 340);
  gradient.addColorStop(0, 'rgba(255,240,170,0.55)');
  gradient.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(x, y - 118);
  ctx.arc(x, y - 118, 340, beam - 0.16, beam + 0.16);
  ctx.closePath(); ctx.fill();
  for (let band = 0; band < 5; band++) {
    ctx.fillStyle = band % 2 ? '#ffffff' : '#e63b4e';
    const topWidth = 34 - band * 2.4, bottomWidth = 36 - band * 2.4;
    const top = y + 88 - (band + 1) * 38, bottom = y + 88 - band * 38;
    ctx.beginPath();
    ctx.moveTo(x - topWidth, top); ctx.lineTo(x + topWidth, top);
    ctx.lineTo(x + bottomWidth, bottom); ctx.lineTo(x - bottomWidth, bottom);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#17203a';
  roundRect(ctx, x - 30, y - 138, 60, 42, 8); ctx.fill();
  ctx.fillStyle = '#ffe98a';
  roundRect(ctx, x - 20, y - 130, 40, 27, 6); ctx.fill();
  ctx.fillStyle = '#274b73';
  ctx.beginPath();
  ctx.moveTo(x - 40, y - 138); ctx.lineTo(x, y - 176); ctx.lineTo(x + 40, y - 138);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17203a';
  roundRect(ctx, x - 11, y + 42, 22, 46, 9); ctx.fill();
}

function drawTents(ctx) {
  const tents = [
    { x: 1060, y: 760, color: '#ff6b57' }, { x: 1215, y: 855, color: '#12c2b2' },
    { x: 930, y: 905, color: '#ffc53d' }, { x: 1420, y: 640, color: '#7c5cff' },
    { x: 620, y: 700, color: '#ff8fc7' },
  ];
  for (const tent of tents) {
    ctx.fillStyle = 'rgba(20,60,35,0.28)';
    ctx.beginPath(); ctx.ellipse(tent.x + 8, tent.y + 34, 66, 20, 0, 0, Math.PI * 2); ctx.fill();
    for (let stripe = 0; stripe < 6; stripe++) {
      ctx.fillStyle = stripe % 2 ? '#fff8ec' : tent.color;
      ctx.beginPath();
      ctx.moveTo(tent.x, tent.y - 58);
      ctx.lineTo(tent.x - 62 + stripe * 21, tent.y + 30);
      ctx.lineTo(tent.x - 41 + stripe * 21, tent.y + 30);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#17203a';
    ctx.beginPath();
    ctx.moveTo(tent.x - 14, tent.y + 30); ctx.lineTo(tent.x, tent.y - 8); ctx.lineTo(tent.x + 14, tent.y + 30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(tent.x, tent.y - 58); ctx.lineTo(tent.x, tent.y - 82); ctx.stroke();
    ctx.fillStyle = tent.color;
    ctx.beginPath();
    ctx.moveTo(tent.x, tent.y - 82); ctx.lineTo(tent.x + 30, tent.y - 74); ctx.lineTo(tent.x, tent.y - 66);
    ctx.closePath(); ctx.fill();
  }
}

function drawShortcutSign(ctx) {
  const x = 1495, y = 985;
  ctx.fillStyle = 'rgba(20,60,35,0.3)';
  ctx.beginPath(); ctx.ellipse(x + 6, y + 40, 74, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(x - 6, y - 6, 12, 48);
  ctx.save();
  ctx.translate(x, y - 26);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#fff3d6';
  roundRect(ctx, -96, -30, 192, 60, 12); ctx.fill();
  ctx.strokeStyle = '#b9824e'; ctx.lineWidth = 5;
  roundRect(ctx, -96, -30, 192, 60, 12); ctx.stroke();
  ctx.fillStyle = '#7a3b12';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DIRT SHORTCUT →', 0, 9);
  ctx.restore();
}

// The start gantry arches over the line; drawn after karts so they pass under it.
export function drawGantry(ctx, track, time) {
  const spot = pointAt(track, 0, 0);
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle);
  for (const side of [-1, 1]) {
    ctx.fillStyle = 'rgba(20,40,60,0.3)';
    ctx.beginPath(); ctx.ellipse(8, side * (track.halfWidth + 26) + 8, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#274b73';
    roundRect(ctx, -15, side * (track.halfWidth + 26) - 15, 30, 30, 7); ctx.fill();
    ctx.fillStyle = '#ffc53d';
    ctx.beginPath(); ctx.arc(0, side * (track.halfWidth + 26), 9, 0, Math.PI * 2); ctx.fill();
  }
  const banner = ctx.createLinearGradient(0, -track.halfWidth - 30, 0, track.halfWidth + 30);
  banner.addColorStop(0, '#7c5cff');
  banner.addColorStop(0.5, '#e63b4e');
  banner.addColorStop(1, '#ff8a3d');
  ctx.fillStyle = 'rgba(20,40,60,0.32)';
  roundRect(ctx, -24, -track.halfWidth - 22, 62, track.halfWidth * 2 + 60, 18); ctx.fill();
  ctx.fillStyle = banner;
  roundRect(ctx, -34, -track.halfWidth - 30, 62, track.halfWidth * 2 + 60, 18); ctx.fill();
  ctx.save();
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 23px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 3;
  ctx.fillText('★ NEON TIDE CUP ★', 0, -2);
  ctx.restore();
  // Chequered flags fluttering on the posts.
  for (const side of [-1, 1]) {
    const wave = Math.sin(time * 7 + side) * 5;
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = (row + col) % 2 ? '#17203a' : '#ffffff';
        ctx.fillRect(-52 + col * 13, side * (track.halfWidth + 26) - 34 + row * 13 + wave * (col / 4), 13, 13);
      }
    }
  }
  ctx.restore();
}
