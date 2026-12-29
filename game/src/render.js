// Canvas rendering for Hammer & Hoarfrost: a top-down sheet under arena
// lights, granite stones with team handles, brush trails while sweeping,
// and a clubhouse scoreboard. Reads world state; never mutates it.

import { FIELD, FONT, MATCH, PALETTE, SANS, SHEET, SHOT, STONE } from './config.js';
import { PHASE_AIM, PHASE_END, PHASE_MATCH, PHASE_SLIDE, predict } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const TEAM_COLOURS = [
  { main: PALETTE.teal, light: PALETTE.tealLight, name: 'TEAL' },
  { main: PALETTE.coral, light: PALETTE.coralLight, name: 'CORAL' },
];

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pebbles = makePebbles();
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.scale = Math.min(this.canvas.width / FIELD.width, this.canvas.height / FIELD.height);
    this.ox = (this.canvas.width - FIELD.width * this.scale) / 2;
    this.oy = (this.canvas.height - FIELD.height * this.scale) / 2;
  }

  /** Window point -> logical field point. */
  toField(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (this.canvas.width / rect.width);
    const py = (clientY - rect.top) * (this.canvas.height / rect.height);
    return { x: (px - this.ox) / this.scale, y: (py - this.oy) / this.scale };
  }

  draw(world, ui) {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, this.ox, this.oy);

    this.#arena();
    this.#sheet(world);
    if (ui.screen === SCREEN_PLAY && world.s.phase === PHASE_AIM && world.s.thrower === MATCH.playerTeam) {
      this.#aimGuide(ui);
    }
    for (const stone of world.s.stones) this.#trail(stone);
    for (const stone of world.s.stones) this.#stone(stone, world);
    this.#brushes(world);
    this.#collisions(world);
    this.#hud(world, ui);

    if (ui.screen === SCREEN_TITLE) this.#title(ui);
    if (world.s.phase === PHASE_END) this.#banner(world, 'Click or press Enter for the next end');
    if (ui.screen === SCREEN_OVER || world.s.phase === PHASE_MATCH) this.#matchOver(world, ui);
  }

  #arena() {
    const { ctx } = this;
    const grad = ctx.createRadialGradient(640, 330, 120, 640, 360, 900);
    grad.addColorStop(0, '#173650');
    grad.addColorStop(1, PALETTE.backdrop);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Crowd specks in the dark beyond the boards.
    ctx.fillStyle = 'rgba(190, 220, 240, 0.16)';
    for (let i = 0; i < 130; i++) {
      const x = (i * 173) % FIELD.width;
      const y = i % 2 ? 18 + ((i * 37) % 66) : FIELD.height - 84 + ((i * 41) % 66);
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }

  #sheet(world) {
    const { ctx } = this;
    const { left, right, top, bottom } = SHEET;
    // Boards and ice.
    roundRect(ctx, left - 14, top - 14, right - left + 28, bottom - top + 28, 18);
    ctx.fillStyle = PALETTE.boards; ctx.fill();
    const ice = ctx.createLinearGradient(left, top, right, bottom);
    ice.addColorStop(0, PALETTE.ice);
    ice.addColorStop(0.55, '#eaf5fb');
    ice.addColorStop(1, PALETTE.iceDeep);
    roundRect(ctx, left, top, right - left, bottom - top, 10);
    ctx.fillStyle = ice; ctx.fill();

    ctx.save();
    roundRect(ctx, left, top, right - left, bottom - top, 10);
    ctx.clip();
    // Pebble texture and skate scuffs.
    for (const p of this.pebbles) {
      ctx.fillStyle = p.light ? 'rgba(255,255,255,0.5)' : 'rgba(120,165,195,0.28)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(140,180,205,0.20)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 26; i++) {
      const y = top + 24 + ((i * 89) % (bottom - top - 48));
      ctx.beginPath();
      ctx.moveTo(left + 30 + ((i * 131) % 300), y);
      ctx.quadraticCurveTo(640, y + ((i % 5) - 2) * 9, right - 60 - ((i * 71) % 240), y + ((i % 3) - 1) * 14);
      ctx.stroke();
    }
    // Centre and side lines.
    ctx.strokeStyle = 'rgba(90,140,175,0.55)';
    ctx.lineWidth = 2;
    line(ctx, left, SHEET.centreY, right, SHEET.centreY);
    ctx.strokeStyle = 'rgba(90,140,175,0.35)';
    line(ctx, left, top + 6, right, top + 6);
    line(ctx, left, bottom - 6, right, bottom - 6);

    // The house: 12ft blue, 8ft white, 4ft red, button white.
    const ringColours = [PALETTE.ringBlue, PALETTE.ringWhite, PALETTE.ringRed, PALETTE.ringWhite];
    SHEET.rings.forEach((r, i) => {
      ctx.beginPath();
      ctx.arc(SHEET.houseX, SHEET.houseY, r, 0, Math.PI * 2);
      ctx.fillStyle = ringColours[i];
      ctx.globalAlpha = i === 1 || i === 3 ? 0.92 : 0.82;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(40,80,110,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    // Tee and back lines through the house.
    ctx.strokeStyle = 'rgba(60,110,150,0.7)';
    ctx.lineWidth = 2.5;
    line(ctx, SHEET.houseX, top, SHEET.houseX, bottom);
    line(ctx, SHEET.backLine, top, SHEET.backLine, bottom);

    // Hog lines.
    ctx.strokeStyle = 'rgba(197,48,48,0.75)';
    ctx.lineWidth = 5;
    line(ctx, SHEET.hogNear, top, SHEET.hogNear, bottom);
    line(ctx, SHEET.hogFar, top, SHEET.hogFar, bottom);

    // The hack.
    ctx.fillStyle = '#33475c';
    roundRect(ctx, SHEET.hackX - 26, SHEET.centreY - 30, 16, 60, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `600 13px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('HACK', SHEET.hackX - 18, SHEET.centreY + 52);
    ctx.fillStyle = 'rgba(51,71,92,0.8)';
    ctx.fillText('HOG', SHEET.hogFar, top + 22);
    ctx.fillText('TEE', SHEET.houseX, top + 22);
    ctx.restore();

    // Counting glow: ring the shot stone.
    const counting = world.counting();
    if (counting.team !== null && world.s.phase !== PHASE_SLIDE) {
      const best = [...world.s.stones].sort((a, b) =>
        Math.hypot(a.x - SHEET.houseX, a.y - SHEET.houseY) -
        Math.hypot(b.x - SHEET.houseX, b.y - SHEET.houseY))[0];
      if (best) {
        ctx.beginPath();
        ctx.arc(best.x, best.y, STONE.radius + 7 + Math.sin(world.s.time * 3) * 1.6, 0, Math.PI * 2);
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }

  #aimGuide(ui) {
    const { ctx } = this;
    const { points, rest } = predict(ui.angle, ui.power, ui.spin, 0);
    const swept = predict(ui.angle, ui.power, ui.spin, 1).rest;
    ctx.save();
    ctx.setLineDash([3, 9]);
    ctx.strokeStyle = 'rgba(14,124,134,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    // Resting ghost, plus where full sweeping would carry it.
    ghostStone(ctx, rest.x, rest.y, PALETTE.teal);
    ctx.beginPath();
    ctx.arc(swept.x, swept.y, STONE.radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(233,196,106,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(51,71,92,0.95)';
    ctx.font = `600 13px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('swept', swept.x, swept.y - STONE.radius - 8);
    ctx.restore();
  }

  #trail(stone) {
    if (!stone.trail?.length) return;
    const { ctx } = this;
    for (let i = 1; i < stone.trail.length; i++) {
      const a = stone.trail[i - 1], b = stone.trail[i];
      const fade = i / stone.trail.length;
      ctx.strokeStyle = b.heat > 0.25
        ? `rgba(120, 210, 235, ${0.10 + 0.30 * fade * b.heat})`
        : `rgba(90, 140, 175, ${0.05 + 0.10 * fade})`;
      ctx.lineWidth = 5 + 15 * b.heat * fade;
      ctx.lineCap = 'round';
      line(ctx, a.x, a.y, b.x, b.y);
    }
  }

  #stone(stone, world) {
    const { ctx } = this;
    const team = TEAM_COLOURS[stone.team];
    const r = STONE.radius;
    ctx.save();
    ctx.translate(stone.x, stone.y);
    // Shadow and granite body.
    ctx.beginPath(); ctx.ellipse(3, 5, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,60,85,0.35)'; ctx.fill();
    const body = ctx.createRadialGradient(-5, -6, 3, 0, 0, r);
    body.addColorStop(0, '#8b98a5');
    body.addColorStop(0.65, PALETTE.granite);
    body.addColorStop(1, PALETTE.graniteDark);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = body; ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,40,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    // Striking band in team colour.
    ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = team.main; ctx.lineWidth = 4.5; ctx.stroke();
    // Handle, rotated by the stone's spin.
    ctx.rotate(stone.angle);
    ctx.fillStyle = team.main;
    roundRect(ctx, -3.2, -r * 0.62, 6.4, r * 1.05, 3); ctx.fill();
    ctx.fillStyle = team.light;
    roundRect(ctx, -3.2, -r * 0.62, 6.4, 5, 2.5); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = '#e8eef2'; ctx.fill();
    ctx.restore();

    if (world.s.active === stone && stone.moving) {
      ctx.beginPath();
      ctx.arc(stone.x, stone.y, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  #brushes(world) {
    const s = world.s;
    if (s.phase !== PHASE_SLIDE || !s.active?.moving) return;
    const stone = s.active;
    const speed = Math.hypot(stone.vx, stone.vy) || 1;
    const ux = stone.vx / speed, uy = stone.vy / speed;
    const px = -uy, py = ux;
    const team = TEAM_COLOURS[stone.team];
    // Two sweepers ride ahead of the stone; they scrub when sweeping.
    for (const side of [-1, 1]) {
      const scrub = s.sweeping ? Math.sin(s.time * 26 + side * 2) * 9 : 0;
      const bx = stone.x + ux * (STONE.radius + 20) + px * side * 17 + ux * scrub;
      const by = stone.y + uy * (STONE.radius + 20) + py * side * 17 + uy * scrub;
      this.#brush(bx, by, Math.atan2(uy, ux), team, s.sweeping);
    }
    if (s.sweeping) {
      const { ctx } = this;
      ctx.fillStyle = '#0b5a63';
      ctx.font = `800 16px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText('SWEEP!', stone.x, stone.y - 44);
      // Ice spray.
      for (let i = 0; i < 14; i++) {
        const a = Math.atan2(uy, ux) + Math.PI + Math.sin(s.time * 31 + i * 2.4) * 0.7;
        const d = 22 + ((i * 13 + Math.floor(s.time * 90)) % 26);
        ctx.beginPath();
        ctx.arc(stone.x + Math.cos(a) * d, stone.y + Math.sin(a) * d, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(240,250,255,0.75)';
        ctx.fill();
      }
    }
  }

  #brush(x, y, heading, team, active) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = 3.4;
    line(ctx, -4, 0, -30, active ? 7 : 12); // shaft trailing back
    ctx.fillStyle = team.main;
    roundRect(ctx, -5, -13, 9, 26, 3); ctx.fill();
    ctx.fillStyle = active ? '#ffffff' : 'rgba(255,255,255,0.75)';
    for (let i = -2; i <= 2; i++) ctx.fillRect(4, i * 5 - 1.4, 5, 2.8); // bristles
    ctx.restore();
  }

  #collisions(world) {
    const { ctx } = this;
    for (const c of world.s.collisions) {
      const age = world.s.time - c.at;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 8 + age * 90, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 0.7 - age * 2)})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  #hud(world, ui) {
    const { ctx } = this;
    const s = world.s;
    // Top bar: title left, scoreboard centre-right.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 27px ${FONT}`;
    ctx.fillText('Hammer & Hoarfrost', 42, 52);
    ctx.font = `15px ${SANS}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Four ends · six stones a side · hammer throws last', 44, 76);

    this.#scoreboard(world);

    // Bottom-left: message and controls.
    panel(ctx, 42, 622, 760, 74);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 19px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText(s.message, 62, 652);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14.5px ${SANS}`;
    ctx.fillText(ui.hint, 62, 678);

    // Bottom-right: shot controls for the player.
    panel(ctx, 826, 622, 412, 74);
    this.#meter(852, 646, 220, 'WEIGHT', (ui.power - SHOT.minPower) / (SHOT.maxPower - SHOT.minPower), PALETTE.tealLight);
    this.#spinDial(1132, 652, ui.spin);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText('← → weight · A/D curl', 852, 686);
  }

  #scoreboard(world) {
    const { ctx } = this;
    const s = world.s;
    const x = 806, y = 26, w = 432, h = 78;
    panel(ctx, x, y, w, h);
    ctx.font = `700 14px ${SANS}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText(`END ${Math.min(s.end, MATCH.ends)} / ${MATCH.ends}`, x + 18, y + 24);
    // Per-end columns.
    for (let e = 0; e < MATCH.ends; e++) {
      const cx = x + 128 + e * 44;
      ctx.textAlign = 'center';
      ctx.fillStyle = e + 1 === s.end ? PALETTE.gold : PALETTE.muted;
      ctx.fillText(String(e + 1), cx, y + 24);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 17px ${SANS}`;
      ctx.fillText(s.scores[e] ? String(s.scores[e][0]) : '·', cx, y + 47);
      ctx.fillText(s.scores[e] ? String(s.scores[e][1]) : '·', cx, y + 70);
      ctx.font = `700 14px ${SANS}`;
    }
    // Team rows with hammer and stones remaining.
    [0, 1].forEach((team) => {
      const ry = y + 47 + team * 23;
      ctx.beginPath(); ctx.arc(x + 24, ry - 5, 7, 0, Math.PI * 2);
      ctx.fillStyle = TEAM_COLOURS[team].main; ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 15px ${SANS}`;
      ctx.textAlign = 'left';
      ctx.fillText(team === 0 ? 'YOU' : 'RIVAL', x + 38, ry);
      if (s.hammer === team) {
        ctx.fillStyle = PALETTE.gold;
        ctx.fillText('🔨', x + 92, ry);
      }
      for (let i = 0; i < MATCH.stonesPerEnd; i++) {
        ctx.beginPath();
        ctx.arc(x + 322 + i * 17, ry - 5, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = i < world.remaining(team) ? TEAM_COLOURS[team].light : 'rgba(255,255,255,0.14)';
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 20px ${SANS}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(s.totals[team]), x + w - 14, ry + 1);
    });
  }

  #meter(x, y, w, label, frac, colour) {
    const { ctx } = this;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 12px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 6);
    roundRect(ctx, x, y, w, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    roundRect(ctx, x, y, Math.max(12, w * clamp01(frac)), 12, 6);
    ctx.fillStyle = colour; ctx.fill();
    // Draw-weight tick.
    const tick = x + w * ((SHOT.drawPower - SHOT.minPower) / (SHOT.maxPower - SHOT.minPower));
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(tick - 1, y - 3, 2, 18);
  }

  #spinDial(cx, cy, spin) {
    const { ctx } = this;
    ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `700 11px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('CURL', cx, cy - 30);
    const a = -Math.PI / 2 + spin * 2.2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 17, cy + Math.sin(a) * 17, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = spin === 0 ? PALETTE.muted : PALETTE.tealLight;
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 13px ${SANS}`;
    ctx.fillText(spin < -0.05 ? '◀ in' : spin > 0.05 ? 'out ▶' : 'straight', cx, cy + 38);
  }

  #title(ui) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(6, 18, 30, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(ctx, 300, 150, 680, 420);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 17px ${SANS}`;
    ctx.fillText('THE FROSTLINE CURLING CLUB PRESENTS', 640, 206);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 58px ${FONT}`;
    ctx.fillText('Hammer & Hoarfrost', 640, 268);
    ctx.font = `19px ${SANS}`;
    ctx.fillStyle = PALETTE.muted;
    const lines = [
      'Four ends against the Coral rival. Six stones a side,',
      'hammer throws last, closest stone to the button scores.',
      '',
      'Mouse aims · ← → set the weight · A / D choose the curl',
      'Click to release · hold mouse or Space to sweep',
      'Sweeping carries the stone farther and straighter.',
      'Hogged stones — short of the far hog line — come off.',
    ];
    lines.forEach((lineText, i) => ctx.fillText(lineText, 640, 316 + i * 27));
    ctx.fillStyle = PALETTE.tealLight;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText('Click to take the ice', 640, 532);
    if (ui.best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${SANS}`;
      ctx.fillText(`Best margin so far: ${ui.best > 0 ? '+' : ''}${ui.best}`, 640, 558);
    }
  }

  #banner(world, prompt) {
    const { ctx } = this;
    panel(ctx, 390, 268, 500, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 16px ${SANS}`;
    ctx.fillText(`END ${world.s.end} COMPLETE`, 640, 312);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(world.s.message, 640, 356);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${SANS}`;
    ctx.fillText(`You ${world.s.totals[0]} — ${world.s.totals[1]} Rival`, 640, 386);
    ctx.fillStyle = PALETTE.tealLight;
    ctx.font = `700 16px ${SANS}`;
    ctx.fillText(prompt, 640, 408);
  }

  #matchOver(world, ui) {
    const { ctx } = this;
    const winner = world.winner();
    ctx.fillStyle = 'rgba(6, 18, 30, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(ctx, 340, 190, 600, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 16px ${SANS}`;
    ctx.fillText('FINAL SCORE', 640, 246);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 52px ${FONT}`;
    ctx.fillText(winner === null ? 'Honours even' : winner === 0 ? 'You take the bonspiel!' : 'The rival takes it', 640, 308);
    ctx.font = `700 40px ${SANS}`;
    ctx.fillStyle = PALETTE.tealLight;
    ctx.fillText(String(world.s.totals[0]), 540, 378);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `28px ${SANS}`;
    ctx.fillText('—', 640, 378);
    ctx.fillStyle = PALETTE.coralLight;
    ctx.font = `700 40px ${SANS}`;
    ctx.fillText(String(world.s.totals[1]), 740, 378);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${SANS}`;
    ctx.fillText(world.s.scores.map((sc, i) => `End ${i + 1}: ${sc[0]}–${sc[1]}`).join('   '), 640, 420);
    ctx.fillStyle = PALETTE.tealLight;
    ctx.font = `800 21px ${SANS}`;
    ctx.fillText('Click for a rematch', 640, 474);
    void ui;
  }
}

function makePebbles() {
  const pebbles = [];
  let seed = 1234567;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 900; i++) {
    pebbles.push({
      x: SHEET.left + rand() * (SHEET.right - SHEET.left),
      y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
      r: 0.8 + rand() * 1.7,
      light: rand() < 0.5,
    });
  }
  return pebbles;
}

function ghostStone(ctx, x, y, colour) {
  ctx.beginPath();
  ctx.arc(x, y, STONE.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
