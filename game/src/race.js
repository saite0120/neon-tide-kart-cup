// Race simulation: grid, countdown, arcade kart physics, drift boost,
// AI rivals on a racing line, items, laps, positions and the finish.

import { DRIVE, ITEMS, RACE, RACERS, angleWrap, clamp, lerp, rollItem } from './config.js';
import { nearestIndex, pointAt, surfaceAt } from './track.js';

const GRID_ORDER = [1, 2, 3, 0, 4, 5, 6, 7]; // player starts 4th, in the pack

export function createRace(track, random = Math.random) {
  const race = {
    track, random,
    state: 'title',
    time: 0,
    countdown: RACE.countdownSeconds,
    countdownBeep: 4,
    karts: [],
    slicks: [],
    particles: [],
    floaters: [],
    events: [],
    message: '',
    messageTimer: 0,
    winner: null,
  };
  RACERS.forEach((racer, index) => {
    race.karts.push({
      index, racer, isPlayer: index === 0,
      x: 0, y: 0, angle: 0, moveAngle: 0, speed: 0, steerVisual: 0,
      progress: 0, lastIndex: track.startIndex, lap: 1, position: index + 1,
      item: null, rouletteTimer: 0, pendingItem: null,
      boostTimer: 0, boostPower: 0, shieldTimer: 0,
      spinTimer: 0, spinAngle: 0, spinDirection: 1,
      drifting: false, driftCharge: 0, driftTier: 0,
      surface: 'asphalt', bobPhase: index * 1.7,
      aiOffset: (random() - 0.5) * 70,
      aiWander: random() * Math.PI * 2,
      aiItemTimer: 0, aiSkillNow: racer.skill,
      finished: false, finishTime: Infinity,
      lapStart: 0, lastLapTime: null, bestLapTime: null,
      bumpCooldown: 0, padCooldown: 0,
    });
  });
  resetRace(race);
  return race;
}

export function resetRace(race) {
  const { track } = race;
  race.state = 'title';
  race.time = 0;
  race.countdown = RACE.countdownSeconds;
  race.countdownBeep = 4;
  race.slicks = [];
  race.particles = [];
  race.floaters = [];
  race.events = [];
  race.message = '';
  race.messageTimer = 0;
  race.winner = null;
  for (const crate of track.crates) { crate.active = true; crate.respawnAt = 0; }
  GRID_ORDER.forEach((kartIndex, slot) => {
    const kart = race.karts[kartIndex];
    const row = Math.floor(slot / 2);
    const lateral = slot % 2 === 0 ? -46 : 46;
    const distance = -86 - row * 84 - (slot % 2) * 30;
    const spot = pointAt(track, distance, lateral);
    Object.assign(kart, {
      x: spot.x, y: spot.y, angle: spot.angle, moveAngle: spot.angle,
      speed: 0, steerVisual: 0, progress: distance, lastIndex: spot.index,
      lap: 1, position: slot + 1, item: null, rouletteTimer: 0, pendingItem: null,
      boostTimer: 0, boostPower: 0, shieldTimer: 0, spinTimer: 0, spinAngle: 0,
      drifting: false, driftCharge: 0, driftTier: 0, surface: 'asphalt',
      finished: false, finishTime: Infinity, lapStart: 0,
      lastLapTime: null, bestLapTime: null, aiItemTimer: 0,
    });
  });
}

export function startCountdown(race) {
  resetRace(race);
  race.state = 'countdown';
  race.countdown = RACE.countdownSeconds;
  race.countdownBeep = 4;
}

export function playerKart(race) {
  return race.karts[0];
}

function emit(race, type, kart, extra = {}) {
  race.events.push({ type, kart, ...extra });
}

export function showMessage(race, text, seconds = 2.2) {
  race.message = text;
  race.messageTimer = seconds;
}

export function updateRace(race, dt, playerIntent) {
  race.events = [];
  if (race.messageTimer > 0) race.messageTimer -= dt;
  updateParticles(race, dt);
  updateFloaters(race, dt);
  for (const kart of race.karts) kart.bobPhase += dt * (2 + Math.abs(kart.speed) * 0.02);

  if (race.state === 'countdown') {
    race.countdown -= dt;
    const beep = Math.ceil(race.countdown);
    if (beep < race.countdownBeep && beep >= 0) {
      race.countdownBeep = beep;
      emit(race, 'countdown', null, { final: beep === 0 });
    }
    // Engines rev on the grid; a held throttle creeps but cannot jump the start.
    for (const kart of race.karts) kart.steerVisual = lerp(kart.steerVisual, 0, dt * 6);
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.time = 0;
      for (const kart of race.karts) kart.lapStart = 0;
      showMessage(race, 'GO!', 1.1);
    }
    return;
  }
  if (race.state !== 'racing') return;

  race.time += dt;
  for (const kart of race.karts) {
    const intent = kart.isPlayer ? playerIntent : aiIntent(race, kart, dt);
    updateKart(race, kart, intent, dt);
    if (!kart.isPlayer && !kart.finished) marshalStuckRival(race, kart, dt);
  }
  resolveKartCollisions(race, dt);
  updateItems(race, dt);
  updatePositions(race);

  const player = playerKart(race);
  if (player.finished && race.state === 'racing') {
    race.state = 'finished';
    race.winner = [...race.karts].sort((a, b) => a.finishTime - b.finishTime)[0];
    emit(race, 'finish', player);
  }
}

function updateKart(race, kart, intent, dt) {
  const { track } = race;
  kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);
  kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);
  kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  if (kart.boostTimer === 0) kart.boostPower = 0;

  if (kart.rouletteTimer > 0) {
    kart.rouletteTimer -= dt;
    if (kart.rouletteTimer <= 0 && kart.pendingItem) {
      kart.item = kart.pendingItem;
      kart.pendingItem = null;
      if (kart.isPlayer) {
        showMessage(race, ITEMS[kart.item].label + '!', 1.4);
        emit(race, 'itemReady', kart);
      }
      kart.aiItemTimer = 0.8 + race.random() * 2.4;
    }
  }
  if (intent.useItem) useItem(race, kart);

  const surfaceInfo = surfaceAt(track, kart.x, kart.y, kart.lastIndex);
  kart.surface = surfaceInfo.surface;
  const spinning = kart.spinTimer > 0;
  if (spinning) {
    kart.spinTimer -= dt;
    kart.spinAngle += dt * 11 * kart.spinDirection;
    if (kart.spinTimer <= 0) kart.spinAngle = 0;
  }

  // Steering bites harder with speed, and hardest while drifting.
  const speedRatio = clamp(Math.abs(kart.speed) / DRIVE.topSpeed, 0, 1.25);
  const wantsDrift = intent.drift && Math.abs(intent.steer) > 0.25 && kart.speed > 165 && !spinning;
  if (wantsDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftCharge = 0;
    kart.driftTier = 0;
  }
  if (kart.drifting) {
    if (!intent.drift || kart.speed < 115 || spinning) {
      releaseDrift(race, kart);
    } else {
      kart.driftCharge += dt;
      const tier = kart.driftCharge >= DRIVE.driftChargeSeconds[1] ? 2
        : kart.driftCharge >= DRIVE.driftChargeSeconds[0] ? 1 : 0;
      if (tier > kart.driftTier) {
        kart.driftTier = tier;
        if (kart.isPlayer) emit(race, 'driftTier', kart, { tier });
      }
      spawnDriftSparks(race, kart, tier);
    }
  }

  if (!spinning) {
    const steerAuthority = DRIVE.steerRate * (0.35 + 0.75 * Math.min(1, speedRatio + 0.25));
    const driftBonus = kart.drifting ? DRIVE.driftSteerBonus : 1;
    const direction = kart.speed < -8 ? -1 : 1;
    kart.angle += intent.steer * steerAuthority * driftBonus * direction * dt;
  }
  kart.steerVisual = lerp(kart.steerVisual, spinning ? 0 : intent.steer, Math.min(1, dt * 10));

  // Top speed depends on surface, boost and (for rivals) skill.
  let topSpeed = DRIVE.topSpeed * (kart.isPlayer ? 1 : kart.aiSkillNow);
  if (kart.surface === 'grass') topSpeed = Math.min(topSpeed, DRIVE.grassTopSpeed);
  if (kart.surface === 'dirt') topSpeed = Math.min(topSpeed, DRIVE.dirtTopSpeed * (kart.isPlayer ? 1 : kart.aiSkillNow));
  if (kart.boostTimer > 0) topSpeed = Math.max(topSpeed, DRIVE.topSpeed + kart.boostPower * 180);
  if (spinning) topSpeed = 60;

  if (intent.throttle > 0 && !spinning) {
    const headroom = clamp(1 - kart.speed / (topSpeed * 1.12), 0.08, 1);
    kart.speed += DRIVE.acceleration * headroom * dt * (kart.boostTimer > 0 ? 1.7 : 1);
  } else if (intent.brake > 0 && !spinning) {
    kart.speed -= (kart.speed > 24 ? DRIVE.brakePower : DRIVE.acceleration * 0.62) * dt;
  } else {
    kart.speed -= kart.speed * DRIVE.drag * dt;
    if (Math.abs(kart.speed) < 4) kart.speed = 0;
  }
  if (kart.speed > topSpeed) kart.speed = Math.max(topSpeed, kart.speed - 340 * dt);
  kart.speed = clamp(kart.speed, DRIVE.reverseSpeed, DRIVE.cometSpeed);

  // Travel direction chases the nose; drifting loosens that chase.
  const grip = kart.drifting ? DRIVE.driftGrip : DRIVE.grip;
  kart.moveAngle += angleWrap(kart.angle - kart.moveAngle) * Math.min(1, grip * dt);
  kart.x += Math.cos(kart.moveAngle) * kart.speed * dt;
  kart.y += Math.sin(kart.moveAngle) * kart.speed * dt;
  keepOnIsland(kart);

  if (kart.surface === 'grass' && Math.abs(kart.speed) > 90) spawnGrassKick(race, kart);
  if (kart.boostTimer > 0 && Math.abs(kart.speed) > 200) spawnBoostTrail(race, kart);
  checkBoostPads(race, kart);
  updateProgress(race, kart);
}

function releaseDrift(race, kart) {
  if (kart.drifting && kart.driftTier > 0) {
    const seconds = DRIVE.driftBoostSeconds[kart.driftTier - 1];
    kart.boostTimer = Math.max(kart.boostTimer, seconds);
    kart.boostPower = Math.max(kart.boostPower, kart.driftTier === 2 ? 0.95 : 0.62);
    if (kart.isPlayer) {
      showMessage(race, kart.driftTier === 2 ? 'GOLD DRIFT BOOST!' : 'DRIFT BOOST!', 1.1);
      emit(race, 'boost', kart);
    }
    spawnBurst(race, kart.x, kart.y, kart.driftTier === 2 ? '#ffc53d' : '#57d7ff', 16, 190);
  }
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
}

function keepOnIsland(kart) {
  // The island rim is a soft wall: slide along it instead of swimming.
  const dx = (kart.x - 1200) / 1105;
  const dy = (kart.y - 750) / 665;
  const reach = dx * dx + dy * dy;
  if (reach > 1) {
    const scale = 1 / Math.sqrt(reach);
    kart.x = 1200 + (kart.x - 1200) * scale;
    kart.y = 750 + (kart.y - 750) * scale;
    kart.speed *= 0.72;
  }
}

function updateProgress(race, kart) {
  const { track } = race;
  const near = nearestIndex(track, kart.x, kart.y, kart.lastIndex);
  const count = track.points.length;
  let delta = near.index - kart.lastIndex;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  kart.progress += delta * (track.length / count);
  kart.lastIndex = near.index;

  const lap = clamp(Math.floor(kart.progress / track.length) + 1, 1, RACE.laps);
  if (lap > kart.lap && !kart.finished) {
    const lapTime = race.time - kart.lapStart;
    kart.lastLapTime = lapTime;
    kart.bestLapTime = kart.bestLapTime === null ? lapTime : Math.min(kart.bestLapTime, lapTime);
    kart.lapStart = race.time;
    kart.lap = lap;
    if (kart.isPlayer) {
      if (lap === RACE.laps) {
        showMessage(race, 'FINAL LAP!', 2.4);
        emit(race, 'lap', kart, { final: true });
      } else {
        showMessage(race, `LAP ${lap} · ${lapTime.toFixed(1)}s`, 2);
        emit(race, 'lap', kart, { final: false });
      }
    }
  }
  if (!kart.finished && kart.progress >= RACE.laps * track.length) {
    kart.finished = true;
    kart.finishTime = race.time;
    kart.lap = RACE.laps;
    if (kart.isPlayer) showMessage(race, 'FINISH!', 3);
    spawnConfetti(race, kart.x, kart.y, 42);
  }
}

// A rival wedged against the island rim gets waved back onto the circuit
// by the marshals, so one bad corner never ends anyone's race.
function marshalStuckRival(race, kart, dt) {
  if (kart.progress > (kart.progressMark ?? -Infinity) + 40) {
    kart.progressMark = kart.progress;
    kart.stuckTimer = 0;
    return;
  }
  kart.stuckTimer = (kart.stuckTimer || 0) + dt;
  if (kart.stuckTimer > 3.5 && kart.spinTimer <= 0) {
    resetKartToTrack(race, kart);
    kart.stuckTimer = 0;
    kart.progressMark = kart.progress;
  }
}

export function resetKartToTrack(race, kart) {
  const spot = pointAt(race.track, kart.progress, kart.isPlayer ? 0 : kart.aiOffset * 0.4);
  kart.x = spot.x;
  kart.y = spot.y;
  kart.angle = spot.angle;
  kart.moveAngle = spot.angle;
  kart.lastIndex = spot.index;
  kart.speed = 150;
  kart.spinTimer = 0;
  kart.spinAngle = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  spawnBurst(race, kart.x, kart.y, '#ffffff', 12, 150);
}

function updatePositions(race) {
  const ranked = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((kart, index) => { kart.position = index + 1; });
  race.ranked = ranked;
}

// ---------- AI rivals ----------

function aiIntent(race, kart, dt) {
  if (kart.finished) return { steer: 0, throttle: 0, brake: kart.speed > 30 ? 1 : 0, drift: false, useItem: false };
  const { track } = race;
  const player = playerKart(race);
  // Gentle rubber-banding keeps the pack honest without teleporting anyone.
  const gap = (player.progress - kart.progress) / track.length;
  kart.aiSkillNow = kart.racer.skill * clamp(1 + gap * 0.16, 0.94, 1.065);

  kart.aiWander += dt * 0.35;
  const lookAhead = 150 + Math.abs(kart.speed) * 0.55;
  const targetLateral = clamp(
    kart.aiOffset + Math.sin(kart.aiWander) * 34,
    -track.halfWidth + 42, track.halfWidth - 42,
  );
  const target = pointAt(track, kart.progress + lookAhead, targetLateral);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const error = angleWrap(desired - kart.angle);
  const steer = clamp(error * 2.4, -1, 1);

  // Brake for the corner the centreline is about to throw at them.
  const corner = pointAt(track, kart.progress + 260, 0).curvature;
  const cornerSpeed = DRIVE.topSpeed * kart.aiSkillNow * clamp(1.02 - corner * 0.95, 0.5, 1);
  const throttle = kart.speed < cornerSpeed + 40 ? 1 : 0;
  const brake = kart.speed > cornerSpeed + 95 ? 1 : 0;
  const drift = corner > 0.52 && kart.speed > 235 && Math.abs(steer) > 0.55;

  let useItem = false;
  if (kart.item) {
    kart.aiItemTimer -= dt;
    if (kart.aiItemTimer <= 0) useItem = true;
  }
  return { steer, throttle, brake, drift, useItem };
}

// ---------- items ----------

export function useItem(race, kart) {
  if (!kart.item || kart.rouletteTimer > 0 || kart.spinTimer > 0) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'boost') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.7);
    kart.boostPower = Math.max(kart.boostPower, 0.85);
    spawnBurst(race, kart.x, kart.y, '#ffc53d', 18, 210);
    if (kart.isPlayer) { showMessage(race, 'STARFRUIT BOOST!', 1.2); emit(race, 'boost', kart); }
  } else if (item === 'comet') {
    kart.boostTimer = Math.max(kart.boostTimer, 2.5);
    kart.boostPower = 1.25;
    kart.shieldTimer = Math.max(kart.shieldTimer, 2.5);
    spawnBurst(race, kart.x, kart.y, '#ff6b57', 26, 260);
    if (kart.isPlayer) { showMessage(race, 'COMET SURGE!', 1.4); emit(race, 'boost', kart); }
  } else if (item === 'shield') {
    kart.shieldTimer = Math.max(kart.shieldTimer, 7);
    if (kart.isPlayer) { showMessage(race, 'BUBBLE SHIELD UP!', 1.2); emit(race, 'shield', kart); }
  } else if (item === 'slick') {
    race.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 52,
      y: kart.y - Math.sin(kart.angle) * 52,
      life: 14, owner: kart.index, grace: 1.2, seed: race.random() * 9,
    });
    if (kart.isPlayer) { showMessage(race, 'INK SLICK DROPPED!', 1.2); emit(race, 'drop', kart); }
  }
  return true;
}

function updateItems(race, dt) {
  const { track } = race;
  for (const crate of track.crates) {
    if (!crate.active && race.time >= crate.respawnAt) crate.active = true;
    if (!crate.active) continue;
    for (const kart of race.karts) {
      if (kart.item || kart.rouletteTimer > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 40) {
        crate.active = false;
        crate.respawnAt = race.time + 6;
        kart.pendingItem = rollItem(kart.position, RACE.racers, race.random);
        kart.rouletteTimer = 0.75;
        spawnBurst(race, crate.x, crate.y, '#ffc53d', 14, 170);
        if (kart.isPlayer) emit(race, 'pickup', kart);
        break;
      }
    }
  }
  for (const slick of race.slicks) {
    slick.life -= dt;
    slick.grace = Math.max(0, slick.grace - dt);
    for (const kart of race.karts) {
      if (slick.life <= 0) break;
      if (kart.index === slick.owner && slick.grace > 0) continue;
      if (kart.spinTimer > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 36) {
        slick.life = 0;
        if (kart.shieldTimer > 0) {
          kart.shieldTimer = 0;
          spawnBurst(race, kart.x, kart.y, '#57d7ff', 20, 220);
          if (kart.isPlayer) { showMessage(race, 'SHIELD SAVED YOU!', 1.6); emit(race, 'shieldBlock', kart); }
        } else {
          kart.spinTimer = DRIVE.spinSeconds;
          kart.spinDirection = race.random() < 0.5 ? -1 : 1;
          kart.speed *= 0.32;
          kart.drifting = false;
          kart.driftCharge = 0;
          spawnBurst(race, kart.x, kart.y, '#7c5cff', 20, 230);
          if (kart.isPlayer) { showMessage(race, 'INKED! SPINNING!', 1.6); emit(race, 'spin', kart); }
          else if (slick.owner === 0) {
            showMessage(race, `${kart.racer.name} HIT YOUR INK!`, 1.6);
            emit(race, 'spin', kart);
          }
        }
      }
    }
  }
  race.slicks = race.slicks.filter((slick) => slick.life > 0);
}

function checkBoostPads(race, kart) {
  if (kart.padCooldown > 0) return;
  for (const pad of race.track.boostPads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52) {
      kart.padCooldown = 1.4;
      kart.boostTimer = Math.max(kart.boostTimer, 1.05);
      kart.boostPower = Math.max(kart.boostPower, 0.8);
      spawnBurst(race, pad.x, pad.y, '#57d7ff', 12, 180);
      if (kart.isPlayer) emit(race, 'boost', kart);
      break;
    }
  }
}

function resolveKartCollisions(race, dt) {
  const karts = race.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      if (a.finished || b.finished) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minimum = 46;
      if (distance === 0 || distance >= minimum) continue;
      const push = (minimum - distance) / 2;
      const nx = dx / distance, ny = dy / distance;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const closing = (a.speed - b.speed);
      a.speed -= closing * 0.16;
      b.speed += closing * 0.16;
      if ((a.isPlayer || b.isPlayer) && Math.abs(closing) > 60 && a.bumpCooldown === 0) {
        a.bumpCooldown = 0.5;
        emit(race, 'bump', a.isPlayer ? a : b);
        spawnBurst(race, (a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 8, 130);
      }
    }
  }
  void dt;
}

// ---------- particles and floating text ----------

export function spawnBurst(race, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const angle = race.random() * Math.PI * 2;
    const velocity = speed * (0.35 + race.random() * 0.85);
    race.particles.push({
      x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
      life: 0.45 + race.random() * 0.5, age: 0, size: 3 + race.random() * 5,
      color, gravity: 0, shape: 'circle',
    });
  }
}

export function spawnConfetti(race, x, y, count) {
  const colors = ['#ff6b57', '#ffc53d', '#12c2b2', '#7c5cff', '#ff8fc7', '#ffffff'];
  for (let i = 0; i < count; i++) {
    race.particles.push({
      x, y,
      vx: (race.random() - 0.5) * 420, vy: -180 - race.random() * 260,
      life: 1.4 + race.random(), age: 0, size: 5 + race.random() * 6,
      color: colors[i % colors.length], gravity: 430, shape: 'rect',
      spin: race.random() * Math.PI * 2,
    });
  }
}

function spawnDriftSparks(race, kart, tier) {
  const color = tier === 2 ? '#ffc53d' : tier === 1 ? '#57d7ff' : '#ffffff';
  for (const side of [-16, 16]) {
    const x = kart.x - Math.cos(kart.angle) * 20 - Math.sin(kart.angle) * side;
    const y = kart.y - Math.sin(kart.angle) * 20 + Math.cos(kart.angle) * side;
    race.particles.push({
      x, y,
      vx: -Math.cos(kart.moveAngle) * 90 + (race.random() - 0.5) * 130,
      vy: -Math.sin(kart.moveAngle) * 90 + (race.random() - 0.5) * 130,
      life: 0.32, age: 0, size: 3.5 + tier * 1.6, color, gravity: 0, shape: 'circle',
    });
  }
}

function spawnGrassKick(race, kart) {
  if (race.random() < 0.55) return;
  race.particles.push({
    x: kart.x - Math.cos(kart.angle) * 24, y: kart.y - Math.sin(kart.angle) * 24,
    vx: -Math.cos(kart.moveAngle) * 70 + (race.random() - 0.5) * 90,
    vy: -Math.sin(kart.moveAngle) * 70 + (race.random() - 0.5) * 90,
    life: 0.5, age: 0, size: 5 + race.random() * 6, color: '#7a9a3d', gravity: 0, shape: 'circle',
  });
}

function spawnBoostTrail(race, kart) {
  race.particles.push({
    x: kart.x - Math.cos(kart.angle) * 34, y: kart.y - Math.sin(kart.angle) * 34,
    vx: -Math.cos(kart.moveAngle) * 160, vy: -Math.sin(kart.moveAngle) * 160,
    life: 0.34, age: 0, size: 7 + race.random() * 7,
    color: kart.boostPower > 1 ? '#ff8fc7' : '#57d7ff', gravity: 0, shape: 'circle',
  });
}

function updateParticles(race, dt) {
  for (const particle of race.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += (particle.gravity || 0) * dt;
    particle.vx *= 1 - dt * 1.6;
    if (particle.spin !== undefined) particle.spin += dt * 9;
  }
  race.particles = race.particles.filter((particle) => particle.age < particle.life);
  if (race.particles.length > 700) race.particles.splice(0, race.particles.length - 700);
}

export function addFloater(race, x, y, text, color = '#ffffff') {
  race.floaters.push({ x, y, text, color, age: 0, life: 1.5 });
}

function updateFloaters(race, dt) {
  for (const floater of race.floaters) {
    floater.age += dt;
    floater.y -= dt * 46;
  }
  race.floaters = race.floaters.filter((floater) => floater.age < floater.life);
}
