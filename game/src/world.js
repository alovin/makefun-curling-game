// Match state and stone physics for Hammer & Hoarfrost.
// Pure simulation: no canvas, no DOM. The renderer reads `world.state`;
// main.js feeds it shots and sweeping.

import { MATCH, SHEET, SHOT, STONE, SWEEP } from './config.js';

export const PHASE_AIM = 'aim';       // waiting for the thrower to release
export const PHASE_SLIDE = 'slide';   // a stone is moving
export const PHASE_SETTLE = 'settle'; // brief pause after everything stops
export const PHASE_END = 'end';       // end scored, banner up
export const PHASE_MATCH = 'match';   // match over

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: Math.random() * Math.PI * 2,
    moving: false, touched: false, trail: [], removed: false,
  };
}

export class World {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }

  reset() {
    this.state = {
      phase: PHASE_AIM,
      end: 1,
      hammer: 1,               // rival holds hammer in end 1; you throw first
      thrower: 0,
      thrown: [0, 0],          // stones thrown this end, per team
      stones: [],
      active: null,            // the stone currently sliding
      sweeping: false,
      sweepHeat: 0,            // 0..1, how polished the ice ahead is
      scores: [],              // per-end [teal, coral]
      totals: [0, 0],
      message: 'End 1 — you throw first. The rival holds the hammer.',
      lastShot: '',
      settleTimer: 0,
      time: 0,
      collisions: [],          // {x, y, strength, at} for sound/render flashes
      shotHistory: [],         // {end, team, angle, power, spin} per release
    };
  }

  get s() { return this.state; }

  /** Stones still to throw this end, per team. */
  remaining(team) { return MATCH.stonesPerEnd - this.s.thrown[team]; }

  /** Release a stone for `team`. angle: radians off straight; power: px/s; spin: -1..1. */
  release(team, angle, power, spin) {
    const s = this.s;
    if (s.phase !== PHASE_AIM || s.thrower !== team) return null;
    const stone = makeStone(team, SHEET.hackX, SHEET.centreY);
    stone.vx = Math.cos(angle) * power;
    stone.vy = Math.sin(angle) * power;
    stone.spin = spin;
    stone.moving = true;
    s.stones.push(stone);
    s.thrown[team] += 1;
    s.shotHistory.push({ end: s.end, team, angle, power, spin });
    s.active = stone;
    s.phase = PHASE_SLIDE;
    s.sweepHeat = 0;
    return stone;
  }

  setSweeping(on) {
    // Only the throwing team sweeps its own stone, and only while it slides.
    this.s.sweeping = Boolean(on) && this.s.phase === PHASE_SLIDE && this.s.active?.moving;
  }

  step(dt) {
    const s = this.s;
    s.time += dt;
    if (s.phase === PHASE_SLIDE) this.#slide(dt);
    else if (s.phase === PHASE_SETTLE) {
      s.settleTimer -= dt;
      if (s.settleTimer <= 0) this.#nextThrow();
    }
    s.collisions = s.collisions.filter((c) => s.time - c.at < 0.35);
  }

  #slide(dt) {
    const s = this.s;
    // Sweeping warms up and cools down; a hot line is a fast, straight line.
    s.sweepHeat = clamp(s.sweepHeat + (s.sweeping ? dt * SWEEP.heatRate : -dt * SWEEP.coolRate), 0, 1);

    for (const stone of s.stones) {
      if (!stone.moving) continue;
      const speed = Math.hypot(stone.vx, stone.vy);
      if (speed <= STONE.stopSpeed) { stone.moving = false; stone.vx = stone.vy = 0; continue; }

      const isActive = stone === s.active;
      const friction = isActive
        ? lerp(STONE.friction, STONE.sweptFriction, s.sweepHeat)
        : STONE.friction;
      // Curl bites harder as the stone slows; sweeping straightens it out.
      const curlScale = clamp(1.25 - speed / SHOT.maxPower, 0.15, 1.1);
      const curl = stone.spin * STONE.curl * curlScale * (isActive ? 1 - SWEEP.straighten * s.sweepHeat : 1);
      const px = -stone.vy / speed, py = stone.vx / speed; // left-hand perpendicular
      stone.vx += px * curl * dt;
      stone.vy += py * curl * dt;

      const decel = Math.min(friction * dt, speed);
      stone.vx -= (stone.vx / speed) * decel;
      stone.vy -= (stone.vy / speed) * decel;

      stone.x += stone.vx * dt;
      stone.y += stone.vy * dt;
      stone.angle += stone.spin * dt * 1.4;

      if (isActive) {
        stone.trail.push({ x: stone.x, y: stone.y, heat: s.sweepHeat, at: s.time });
        if (stone.trail.length > STONE.trailCap) stone.trail.shift();
      }
      this.#bounds(stone);
    }

    this.#collide();

    if (!s.stones.some((st) => st.moving)) {
      s.sweeping = false;
      this.#applyHogRule();
      s.phase = PHASE_SETTLE;
      s.settleTimer = 0.9;
      s.lastShot = this.#describeShot();
    }
  }

  #bounds(stone) {
    const r = STONE.radius;
    if (stone.y < SHEET.top + r || stone.y > SHEET.bottom - r || stone.x > SHEET.backLine + r) {
      stone.removed = true; stone.moving = false; stone.vx = stone.vy = 0;
    }
    if (stone.x < SHEET.left + r) { stone.x = SHEET.left + r; stone.vx = Math.abs(stone.vx) * 0.4; }
  }

  #collide() {
    const s = this.s;
    const live = s.stones.filter((st) => !st.removed);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = STONE.radius * 2;
        if (dist === 0 || dist >= min) continue;
        const nx = dx / dist, ny = dy / dist;
        const overlap = (min - dist) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const impulse = (rel * (1 + STONE.restitution)) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = b.moving = true;
        a.touched = b.touched = true;
        // A struck stone keeps a whisper of the striker's rotation.
        b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
        s.collisions.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: rel, at: s.time });
      }
    }
  }

  #applyHogRule() {
    const s = this.s;
    const stone = s.active;
    if (stone && !stone.removed && !stone.touched && stone.x < SHEET.hogFar) {
      stone.removed = true;
      s.message = 'Hogged! The stone never crossed the far hog line and comes off.';
    }
    s.stones = s.stones.filter((st) => !st.removed);
    s.active = null;
  }

  #describeShot() {
    const s = this.s;
    const counting = this.counting();
    if (!counting.team && counting.team !== 0) return 'Nothing counting in the house.';
    const who = counting.team === MATCH.playerTeam ? 'You sit' : 'Rival sits';
    return `${who} ${counting.count} in the house.`;
  }

  /** Who is counting right now: {team, count} or {team: null, count: 0}. */
  counting() {
    const inHouse = this.s.stones
      .map((st) => ({ team: st.team, d: Math.hypot(st.x - SHEET.houseX, st.y - SHEET.houseY) }))
      .filter((st) => st.d <= SHEET.rings[0] + STONE.radius)
      .sort((a, b) => a.d - b.d);
    if (!inHouse.length) return { team: null, count: 0 };
    const team = inHouse[0].team;
    let count = 0;
    for (const st of inHouse) {
      if (st.team !== team) break;
      count += 1;
    }
    return { team, count };
  }

  #nextThrow() {
    const s = this.s;
    const total = s.thrown[0] + s.thrown[1];
    if (total >= MATCH.stonesPerEnd * 2) { this.#scoreEnd(); return; }
    s.thrower = 1 - s.thrower;
    s.phase = PHASE_AIM;
    const who = s.thrower === MATCH.playerTeam ? 'Your stone.' : 'Rival to throw…';
    s.message = `${s.lastShot} ${who}`;
  }

  #scoreEnd() {
    const s = this.s;
    const { team, count } = this.counting();
    const score = [0, 0];
    if (team !== null) score[team] = count;
    s.scores.push(score);
    s.totals[0] += score[0];
    s.totals[1] += score[1];
    if (team !== null) s.hammer = 1 - team; // scoring team gives up the hammer; blank end keeps it
    s.phase = s.end >= MATCH.ends ? PHASE_MATCH : PHASE_END;
    s.message = team === null
      ? `End ${s.end} blanked — no score.`
      : `End ${s.end}: ${team === MATCH.playerTeam ? 'you take' : 'rival takes'} ${count}.`;
  }

  /** Advance from the end banner to the next end. */
  nextEnd() {
    const s = this.s;
    if (s.phase !== PHASE_END) return;
    s.end += 1;
    s.stones = [];
    s.thrown = [0, 0];
    s.thrower = 1 - s.hammer; // hammer throws last, so the other team leads off
    s.phase = PHASE_AIM;
    s.message = `End ${s.end} — ${s.thrower === MATCH.playerTeam ? 'you lead off' : 'rival leads off'}. ` +
      `${s.hammer === MATCH.playerTeam ? 'You hold' : 'Rival holds'} the hammer.`;
  }

  winner() {
    const [a, b] = this.s.totals;
    return a === b ? null : a > b ? 0 : 1;
  }
}

/**
 * Predict where a shot ends up (no collisions), for the aim guide and the AI.
 * Returns sampled points and the resting position.
 */
export function predict(angle, power, spin, swept = 0) {
  let x = SHEET.hackX, y = SHEET.centreY;
  let vx = Math.cos(angle) * power, vy = Math.sin(angle) * power;
  const points = [{ x, y }];
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 14; i++) {
    const speed = Math.hypot(vx, vy);
    if (speed <= STONE.stopSpeed) break;
    const friction = lerp(STONE.friction, STONE.sweptFriction, swept);
    const curlScale = clamp(1.25 - speed / SHOT.maxPower, 0.15, 1.1);
    const curl = spin * STONE.curl * curlScale * (1 - SWEEP.straighten * swept);
    vx += (-vy / speed) * curl * dt;
    vy += (vx / speed) * curl * dt;
    const decel = Math.min(friction * dt, speed);
    vx -= (vx / speed) * decel;
    vy -= (vy / speed) * decel;
    x += vx * dt; y += vy * dt;
    if (i % 4 === 0) points.push({ x, y });
    if (y < SHEET.top || y > SHEET.bottom || x > SHEET.backLine) break;
  }
  points.push({ x, y });
  return { points, rest: { x, y } };
}

/**
 * Pick a shot for the AI: draw to the button when the house is empty or the
 * rival is counting; otherwise try to remove or out-draw the shot stone.
 * Skill is expressed as aim/weight error, so the rival is beatable.
 */
export function aiShot(world, rng = Math.random) {
  const s = world.s;
  const counting = world.counting();
  const stones = s.stones
    .map((st) => ({ ...st, d: Math.hypot(st.x - SHEET.houseX, st.y - SHEET.houseY) }))
    .sort((a, b) => a.d - b.d);
  const shotStone = stones.find((st) => st.d <= SHEET.rings[0] + STONE.radius);

  let targetX = SHEET.houseX, targetY = SHEET.houseY, takeout = false;
  if (shotStone && counting.team === MATCH.playerTeam) {
    if (rng() < 0.55) { targetX = shotStone.x; targetY = shotStone.y; takeout = true; }
    else { targetX = SHEET.houseX - 26; targetY = SHEET.houseY + (shotStone.y > SHEET.houseY ? -64 : 64); }
  } else if (shotStone && counting.team === 1) {
    targetY = SHEET.houseY + (shotStone.y > SHEET.houseY ? -78 : 78); // guard the count
    targetX = SHEET.houseX - 120;
  }

  const spin = rng() < 0.5 ? -0.7 : 0.7;
  // Search angle/power so the predicted rest (or arrival) lands on target.
  let best = null;
  for (let power = SHOT.minPower; power <= SHOT.maxPower; power += 6) {
    for (let angle = -SHOT.maxAngle; angle <= SHOT.maxAngle; angle += 0.004) {
      const { rest, points } = predict(angle, power, spin, 0.35);
      const probe = takeout ? closestPoint(points, targetX, targetY) : rest;
      const err = Math.hypot(probe.x - targetX, probe.y - targetY) + (takeout ? 0 : 0);
      if (!best || err < best.err) best = { angle, power, err };
    }
  }
  const errScale = takeout ? 1.5 : 1;
  return {
    angle: clamp(best.angle + gauss(rng) * 0.0038 * errScale, -SHOT.maxAngle, SHOT.maxAngle),
    power: clamp(best.power + gauss(rng) * 9 * errScale, SHOT.minPower, SHOT.maxPower),
    spin,
    sweep: rng() < 0.75,
  };
}

function closestPoint(points, x, y) {
  let best = points[0], bestD = Infinity;
  for (const p of points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function gauss(rng) {
  let u = 0, v = 0;
  while (!u) u = rng();
  while (!v) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
