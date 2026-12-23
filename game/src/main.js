// Neon Tide Kart Cup — entry point. Wires input, audio, camera and the
// race simulation together, and stages deterministic scenes for screenshots
// (?shot=cover|race|items|finish) so the cover shows the real game.

import { createAudio } from './audio.js';
import { clamp, lerp } from './config.js';
import { createInput } from './input.js';
import {
  createRace, playerKart, resetKartToTrack, showMessage, spawnBurst, spawnConfetti,
  startCountdown, updateRace,
} from './race.js';
import { drawGame } from './render.js';
import { buildTrack, pointAt, seededRandom } from './track.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 1);

const track = buildTrack();
const race = createRace(track, seededRandom(seed * 7919 + 13));
const input = createInput(canvas);
const audio = createAudio();
const ui = { paused: false, muted: false, frozen: false };
const camera = { x: 820, y: 980, zoom: 0.6 };
let buttons = [];
let viewWidth = 1280;
let viewHeight = 720;
let pixelRatio = 1;
let elapsed = 0;
let statusTimer = 0;

function resize() {
  pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  canvas.width = Math.round(viewWidth * pixelRatio);
  canvas.height = Math.round(viewHeight * pixelRatio);
}
window.addEventListener('resize', resize);
resize();

function placeKart(kart, progress, lateral, speed = 0, angleOffset = 0) {
  const spot = pointAt(track, progress, lateral);
  kart.x = spot.x;
  kart.y = spot.y;
  kart.angle = spot.angle + angleOffset;
  kart.moveAngle = spot.angle;
  kart.speed = speed;
  kart.progress = progress;
  kart.lastIndex = spot.index;
  kart.lap = clamp(Math.floor(progress / track.length) + 1, 1, 5);
  kart.steerVisual = angleOffset * 1.6;
}

function rankStaged(order) {
  race.ranked = order;
  order.forEach((kart, index) => { kart.position = index + 1; });
}

// Frozen, deterministic scenes rendered by the game's own code for screenshots.
function stageShot(name) {
  ui.frozen = true;
  race.state = 'racing';
  const [player, mara, juno, sol, wren, otto, pearl, bram] = race.karts;
  const length = track.length;

  if (name === 'cover') {
    race.time = 4.2;
    for (const kart of race.karts) kart.speed = 210;
    player.item = 'boost';
    showMessage(race, 'LAP 1 — GO!', 9);
    rankStaged([mara, juno, sol, player, wren, otto, pearl, bram]);
    camera.x = 880; camera.y = 1010; camera.zoom = 0.62;
  } else if (name === 'race') {
    race.time = 68.4;
    const base = length * 0.295;
    placeKart(mara, base + 150, -38, 405);
    placeKart(juno, base + 74, 42, 398);
    placeKart(player, base, -8, 428, -0.34);
    placeKart(sol, base - 88, 48, 392);
    placeKart(wren, base - 170, -52, 386);
    placeKart(otto, base - 258, 20, 380);
    placeKart(pearl, base - 340, -30, 374);
    placeKart(bram, base - 430, 54, 368);
    for (const kart of race.karts) kart.lap = 2;
    player.drifting = true;
    player.driftCharge = 1.7;
    player.driftTier = 2;
    player.item = 'shield';
    mara.boostTimer = 1.2; mara.boostPower = 0.9;
    sol.boostTimer = 0.9; sol.boostPower = 0.7;
    for (let i = 0; i < 26; i++) {
      spawnBurst(race, player.x - 30 + (i % 5) * 7, player.y + 24 - (i % 3) * 9, i % 2 ? '#ffc53d' : '#57d7ff', 2, 120);
    }
    showMessage(race, 'GOLD DRIFT!', 9);
    rankStaged([mara, juno, player, sol, wren, otto, pearl, bram]);
    camera.x = player.x + 60; camera.y = player.y - 30; camera.zoom = 0.92;
  } else if (name === 'items') {
    race.time = 96.7;
    const base = length * 0.545;
    placeKart(mara, base + 128, 30, 402);
    placeKart(player, base + 18, -34, 416);
    placeKart(juno, base - 70, 44, 394);
    placeKart(sol, base - 150, -18, 388);
    placeKart(wren, base - 238, 52, 381);
    placeKart(otto, base - 322, -46, 376);
    placeKart(pearl, base - 408, 12, 370);
    placeKart(bram, base - 492, -24, 364);
    for (const kart of race.karts) kart.lap = 2;
    player.item = 'comet';
    player.shieldTimer = 5;
    juno.spinTimer = 0.8;
    juno.spinAngle = 0.9;
    race.slicks.push({ x: juno.x - 96, y: juno.y + 58, life: 12, owner: 0, grace: 0, seed: 3.3 });
    race.slicks.push({ x: mara.x + 118, y: mara.y + 34, life: 12, owner: 2, grace: 0, seed: 6.1 });
    spawnBurst(race, player.x, player.y - 30, '#57d7ff', 16, 150);
    showMessage(race, 'COMET READY!', 9);
    rankStaged([mara, player, juno, sol, wren, otto, pearl, bram]);
    camera.x = player.x + 40; camera.y = player.y - 20; camera.zoom = 0.92;
  } else if (name === 'finish') {
    race.time = 151.8;
    placeKart(player, length * 5 + 185, -12, 438);
    placeKart(mara, length * 5 - 132, 40, 414);
    placeKart(juno, length * 5 - 228, -48, 406);
    placeKart(sol, length * 5 - 330, 22, 398);
    placeKart(wren, length * 5 - 446, -30, 390);
    placeKart(otto, length * 5 - 560, 52, 384);
    placeKart(pearl, length * 5 - 672, -14, 378);
    placeKart(bram, length * 5 - 790, 36, 372);
    for (const kart of race.karts) kart.lap = 5;
    player.finished = true;
    player.finishTime = race.time;
    player.bestLapTime = 29.4;
    player.boostTimer = 1; player.boostPower = 0.9;
    spawnConfetti(race, player.x + 30, player.y - 40, 70);
    spawnConfetti(race, player.x - 90, player.y - 10, 40);
    showMessage(race, 'FINISH — 1st!', 9);
    rankStaged([player, mara, juno, sol, wren, otto, pearl, bram]);
    camera.x = player.x - 30; camera.y = player.y - 70; camera.zoom = 0.74;
  }
}

if (shot) stageShot(shot);

function handleButtons(clicked) {
  if (!clicked) return false;
  const hit = buttons.find((entry) =>
    clicked.x >= entry.x && clicked.x <= entry.x + entry.width &&
    clicked.y >= entry.y && clicked.y <= entry.y + entry.height);
  if (!hit) return false;
  audio.unlock();
  audio.click();
  if (hit.id === 'play' || hit.id === 'again' || hit.id === 'restart') {
    ui.paused = false;
    startCountdown(race);
  } else if (hit.id === 'resume') {
    ui.paused = false;
  }
  return true;
}

function playEventSounds() {
  for (const event of race.events) {
    if (event.type === 'countdown') audio.countdown(event.final);
    else if (event.type === 'pickup' || event.type === 'itemReady') audio.pickup();
    else if (event.type === 'boost') audio.boost();
    else if (event.type === 'shield' || event.type === 'shieldBlock') audio.shield();
    else if (event.type === 'drop') audio.drop();
    else if (event.type === 'spin') audio.spin();
    else if (event.type === 'bump') audio.bump();
    else if (event.type === 'lap') audio.lap(event.final);
    else if (event.type === 'finish') audio.finish();
    else if (event.type === 'driftTier') audio.pickup();
  }
}

function updateCamera(dt) {
  if (ui.frozen) return;
  const player = playerKart(race);
  let targetX, targetY, targetZoom;
  if (race.state === 'title') {
    targetX = 860 + Math.sin(elapsed * 0.16) * 130;
    targetY = 960 + Math.cos(elapsed * 0.13) * 70;
    targetZoom = 0.6;
  } else {
    const lookAhead = clamp(player.speed * 0.3, -40, 150);
    targetX = player.x + Math.cos(player.moveAngle) * lookAhead;
    targetY = player.y + Math.sin(player.moveAngle) * lookAhead;
    targetZoom = race.state === 'countdown' ? 0.8
      : race.state === 'finished' ? 0.76
      : 0.94 - clamp(Math.abs(player.speed) / 640, 0, 1) * 0.14;
  }
  const blend = 1 - Math.exp(-dt * 3.6);
  camera.x = lerp(camera.x, targetX, blend);
  camera.y = lerp(camera.y, targetY, blend);
  camera.zoom = lerp(camera.zoom, targetZoom, 1 - Math.exp(-dt * 2.2));
}

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  elapsed += dt;

  const pressed = input.consume();
  if (pressed.mute) ui.muted = audio.toggleMute();
  if (pressed.clicked) audio.unlock();
  const clickedButton = handleButtons(pressed.clicked);

  if (!ui.frozen) {
    if (pressed.pause && (race.state === 'racing' || race.state === 'countdown')) {
      ui.paused = !ui.paused;
    }
    if (pressed.reset && race.state === 'racing') {
      resetKartToTrack(race, playerKart(race));
      showMessage(race, 'BACK ON TRACK!', 1.2);
    }
    if (pressed.restart && race.state !== 'title') {
      ui.paused = false;
      startCountdown(race);
    }
    if (pressed.confirm && !clickedButton && (race.state === 'title' || race.state === 'finished')) {
      audio.unlock();
      startCountdown(race);
    }

    if (!ui.paused) {
      input.poll(viewWidth, viewHeight);
      const intent = {
        steer: input.steer,
        throttle: input.throttle,
        brake: input.brake,
        drift: input.drift,
        useItem: pressed.item && race.state === 'racing',
      };
      updateRace(race, dt, intent);
      playEventSounds();
    }
    updateCamera(dt);
  } else {
    // Screenshot scenes keep their staging; only particles and bobbing move.
    race.messageTimer = Math.max(race.messageTimer, 5);
    for (const particle of race.particles) {
      particle.age += dt * 0.35;
      particle.x += particle.vx * dt * 0.35;
      particle.y += particle.vy * dt * 0.35;
      particle.vy += (particle.gravity || 0) * dt * 0.35;
      if (particle.spin !== undefined) particle.spin += dt * 3;
    }
    for (const kart of race.karts) kart.bobPhase += dt * 3;
  }

  const player = playerKart(race);
  audio.update(
    dt,
    clamp(Math.abs(player.speed) / 640, 0, 1),
    player.drifting,
    race.state === 'racing' && !ui.paused && !ui.frozen,
  );

  statusTimer -= dt;
  if (statusTimer <= 0) {
    statusTimer = 1;
    status.textContent = race.state === 'racing'
      ? `Lap ${player.lap} of 5, position ${player.position} of 8`
      : `Neon Tide Kart Cup, ${race.state}`;
  }

  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  buttons = drawGame(ctx, race, { width: viewWidth, height: viewHeight, camera }, ui, elapsed);
}

requestAnimationFrame(frame);
