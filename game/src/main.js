// Hammer & Hoarfrost — input, the game loop, the rival's turn, and sound.
// The world simulates; the renderer draws; this file wires them to a player.

import { BEST_KEY, MATCH, SHEET, SHOT, STEP } from './config.js';
import { PHASE_AIM, PHASE_END, PHASE_MATCH, PHASE_SLIDE, World, aiShot, clamp } from './world.js';
import { Renderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const world = new World();

const ui = {
  screen: SCREEN_TITLE,
  angle: -0.02,
  power: SHOT.drawPower,
  spin: 0.7,
  hint: 'Mouse aims · ← → weight · A/D curl · click to release · hold to sweep',
  best: Number(localStorage.getItem(BEST_KEY) || 0),
};

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  Object.assign(ui, stageShot(shot, world));
}

let aiTimer = 0;
let aiPlan = null;
let pointerDown = false;
let keys = new Set();
let announced = '';

function announce(text) {
  if (text && text !== announced) {
    announced = text;
    status.textContent = text;
  }
}

// ---------- sound (WebAudio, created on first interaction) ----------
let audio = null;
function ensureAudio() {
  if (audio) { if (audio.state === 'suspended') audio.resume(); return; }
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
}
function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null) {
  if (!audio) return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t); osc.stop(t + dur);
}
function noiseBurst(dur, gain = 0.05, freq = 900) {
  if (!audio) return;
  const t = audio.currentTime;
  const buffer = audio.createBuffer(1, audio.sampleRate * dur, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = audio.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(audio.destination);
  src.start(t);
}
const sfx = {
  release: () => noiseBurst(0.35, 0.04, 500),
  click: (strength) => { tone(1900, 0.07, 'triangle', Math.min(0.16, 0.04 + strength / 900)); noiseBurst(0.05, 0.05, 2600); },
  sweep: () => noiseBurst(0.16, 0.025, 1500),
  score: () => { tone(660, 0.16); setTimeout(() => tone(880, 0.22), 130); },
  hog: () => tone(220, 0.3, 'sawtooth', 0.05, 140),
};

// ---------- input ----------
canvas.addEventListener('pointermove', (e) => {
  const p = renderer.toField(e.clientX, e.clientY);
  if (ui.screen === SCREEN_PLAY && world.s.phase === PHASE_AIM && world.s.thrower === MATCH.playerTeam) {
    ui.angle = clamp(Math.atan2(p.y - SHEET.centreY, Math.max(60, p.x - SHEET.hackX)), -SHOT.maxAngle, SHOT.maxAngle);
  }
});

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  pointerDown = true;
  canvas.setPointerCapture?.(e.pointerId);
  press();
});
window.addEventListener('pointerup', () => { pointerDown = false; });

function press() {
  if (ui.screen === SCREEN_TITLE) {
    ui.screen = SCREEN_PLAY;
    world.reset();
    return;
  }
  if (ui.screen === SCREEN_OVER || world.s.phase === PHASE_MATCH) {
    ui.screen = SCREEN_PLAY;
    world.reset();
    return;
  }
  if (world.s.phase === PHASE_END) { world.nextEnd(); return; }
  if (world.s.phase === PHASE_AIM && world.s.thrower === MATCH.playerTeam) {
    world.release(MATCH.playerTeam, ui.angle, ui.power, ui.spin);
    sfx.release();
  }
}

window.addEventListener('keydown', (e) => {
  ensureAudio();
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'Enter' || (e.code === 'Space' && ui.screen !== SCREEN_PLAY)) press();
  else if (e.code === 'Enter' && world.s.phase === PHASE_END) world.nextEnd();
  if (e.code === 'KeyA') ui.spin = clamp(ui.spin - 0.35, -1, 1);
  if (e.code === 'KeyD') ui.spin = clamp(ui.spin + 0.35, -1, 1);
  if (e.code === 'KeyR' && ui.screen === SCREEN_PLAY) world.reset();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('wheel', (e) => {
  ui.power = clamp(ui.power - Math.sign(e.deltaY) * 8, SHOT.minPower, SHOT.maxPower);
}, { passive: true });
window.addEventListener('resize', () => renderer.resize());

// ---------- loop ----------
let last = performance.now();
let accumulator = 0;
let sweepSoundAt = 0;
let seenCollisions = new Set();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (!shot) {
    // Held keys: weight and fine aim.
    if (keys.has('ArrowLeft')) ui.power = clamp(ui.power - 130 * dt, SHOT.minPower, SHOT.maxPower);
    if (keys.has('ArrowRight')) ui.power = clamp(ui.power + 130 * dt, SHOT.minPower, SHOT.maxPower);
    if (keys.has('ArrowUp')) ui.angle = clamp(ui.angle - 0.05 * dt, -SHOT.maxAngle, SHOT.maxAngle);
    if (keys.has('ArrowDown')) ui.angle = clamp(ui.angle + 0.05 * dt, -SHOT.maxAngle, SHOT.maxAngle);

    const s = world.s;
    // Sweeping: player holds mouse/space on their stone; rival sweeps per plan.
    const playerSweep = (pointerDown || keys.has('Space')) &&
      s.phase === PHASE_SLIDE && s.active?.team === MATCH.playerTeam;
    const rivalSweep = Boolean(aiPlan?.sweep) && s.phase === PHASE_SLIDE && s.active?.team === 1;
    world.setSweeping(playerSweep || rivalSweep);
    if (world.s.sweeping && now - sweepSoundAt > 240) {
      sweepSoundAt = now;
      sfx.sweep();
    }

    // Rival's turn: think, then throw.
    if (ui.screen === SCREEN_PLAY && s.phase === PHASE_AIM && s.thrower === 1) {
      aiTimer += dt;
      if (!aiPlan) aiPlan = aiShot(world);
      if (aiTimer > 1.15) {
        world.release(1, aiPlan.angle, aiPlan.power, aiPlan.spin);
        sfx.release();
        aiTimer = 0;
      }
    } else if (s.phase !== PHASE_SLIDE) {
      aiPlan = null;
      aiTimer = 0;
    }

    accumulator += dt;
    while (accumulator >= STEP) {
      world.step(STEP);
      accumulator -= STEP;
    }

    for (const c of world.s.collisions) {
      if (!seenCollisions.has(c)) { seenCollisions.add(c); sfx.click(c.strength); }
    }
    if (seenCollisions.size > 60) seenCollisions = new Set(world.s.collisions);

    if (world.s.phase === PHASE_MATCH && ui.screen === SCREEN_PLAY) {
      ui.screen = SCREEN_OVER;
      const margin = world.s.totals[0] - world.s.totals[1];
      if (margin > ui.best) {
        ui.best = margin;
        localStorage.setItem(BEST_KEY, String(margin));
      }
      if (margin > 0) sfx.score();
    }
    announce(world.s.message);
    ui.hint = hintFor();
  }

  renderer.draw(world, ui);
}

function hintFor() {
  const s = world.s;
  if (ui.screen === SCREEN_TITLE) return 'Click to take the ice';
  if (s.phase === PHASE_AIM && s.thrower === MATCH.playerTeam) {
    return 'Mouse aims · ← → / wheel weight · A/D curl · click to release';
  }
  if (s.phase === PHASE_SLIDE && s.active?.team === MATCH.playerTeam) {
    return 'Hold mouse or Space to SWEEP — farther and straighter!';
  }
  if (s.phase === PHASE_SLIDE) return 'Rival stone sliding…';
  if (s.phase === PHASE_END) return 'Click or press Enter for the next end';
  if (s.phase === PHASE_MATCH) return 'Click for a rematch';
  return 'Mouse aims · ← → weight · A/D curl · click to release · hold to sweep';
}

requestAnimationFrame(frame);
