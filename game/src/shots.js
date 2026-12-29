// Screenshot scenes behind ?shot=start|aim|play|end. Each stages a real
// match position through the world's own rules (stones placed, then physics
// run forward), so the frame is what a short game really looks like and the
// same seed always gives the same frame.

import { MATCH, SHEET, STEP } from './config.js';
import { PHASE_AIM, PHASE_MATCH, PHASE_SLIDE, World, makeStone } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function place(world, team, x, y, angle = 0.6) {
  const stone = makeStone(team, x, y);
  stone.angle = angle;
  stone.touched = true;
  world.s.stones.push(stone);
  return stone;
}

/** A believable mid-end house: guards, counters and a stone on the button. */
function stageHouse(world) {
  const hx = SHEET.houseX, hy = SHEET.houseY;
  place(world, 1, hx - 148, hy - 96, 2.4);   // coral guard, top
  place(world, 0, hx - 132, hy + 108, 1.1);  // teal guard, bottom
  place(world, 1, hx + 64, hy - 58, 0.4);   // coral in the 8ft
  place(world, 0, hx - 34, hy + 44, 2.9);   // teal in the 4ft
  place(world, 1, hx + 96, hy + 70, 1.8);   // coral back of the house
  place(world, 0, hx + 8, hy - 6, 0.9);     // teal on the button — shot stone
  world.s.thrown = [3, 3];
}

export function stageShot(name, world) {
  world.reset();
  const s = world.s;

  if (name === 'play') {
    // End 3, level scores, your stone sliding in under the brushes.
    s.end = 3;
    s.scores = [[2, 0], [0, 2]];
    s.totals = [2, 2];
    s.hammer = 0;
    stageHouse(world);
    s.thrown = [4, 3];
    s.thrower = 0;
    const stone = place(world, 0, SHEET.hackX, SHEET.centreY, 0.2);
    stone.touched = false;
    stone.vx = 388; stone.vy = -26; stone.spin = 0.7; stone.moving = true;
    s.active = stone;
    s.phase = PHASE_SLIDE;
    s.message = 'Your draw is curling in — sweep to carry it to the button!';
    // Run the real physics with the brushes down until it nears the house.
    world.setSweeping(true);
    for (let i = 0; i < 60 * 6 && stone.x < SHEET.houseX - 330; i++) {
      world.setSweeping(true);
      world.step(STEP);
    }
    world.setSweeping(true);
    s.sweepHeat = 0.9;
    return { screen: SCREEN_PLAY, angle: 0.01, power: 300, spin: 0.7, hint: 'Hold mouse or Space to sweep · sweeping = farther and straighter' };
  }

  if (name === 'end') {
    // Final end settled, scoreboard complete, match decided.
    s.end = MATCH.ends;
    s.scores = [[2, 0], [0, 2], [1, 0], [2, 0]];
    s.totals = [5, 2];
    s.hammer = 1;
    stageHouse(world);
    place(world, 0, SHEET.houseX - 58, SHEET.houseY - 30, 2.1);
    place(world, 1, SHEET.houseX + 128, SHEET.houseY - 24, 0.2);
    s.thrown = [6, 6];
    s.phase = PHASE_MATCH;
    s.message = 'End 4: you take 2.';
    return { screen: SCREEN_OVER, angle: 0, power: 300, spin: 0, hint: 'Click for a rematch' };
  }

  if (name === 'aim') {
    // End 2, your throw: aim guide, weight and curl on show.
    s.end = 2;
    s.scores = [[2, 0]];
    s.totals = [2, 0];
    s.hammer = 1;
    stageHouse(world);
    s.thrower = 0;
    s.phase = PHASE_AIM;
    s.message = 'Your stone — draw around the guard and sit on the button.';
    return { screen: SCREEN_PLAY, angle: -0.045, power: 296, spin: 0.7, hint: 'Mouse aims · ← → weight · A/D curl · click to release' };
  }

  // start: title over a fresh sheet with the first guards already down.
  s.end = 1;
  s.hammer = 1;
  place(world, 1, SHEET.houseX - 150, SHEET.houseY - 88, 2.2);
  place(world, 0, SHEET.houseX - 118, SHEET.houseY + 96, 1.0);
  place(world, 0, SHEET.houseX + 18, SHEET.houseY + 12, 0.7);
  place(world, 1, SHEET.houseX + 72, SHEET.houseY - 48, 1.6);
  s.thrown = [2, 2];
  s.phase = PHASE_AIM;
  return { screen: SCREEN_TITLE, angle: -0.02, power: 300, spin: 0.7, hint: 'Mouse aims · ← → weight · A/D curl · click to release · hold to sweep' };
}

export { World };
