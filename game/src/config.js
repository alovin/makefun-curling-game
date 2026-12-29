// Hammer & Hoarfrost — every tuning number and colour in one place.
// The sheet is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The sheet runs left
// (hack) to right (house), compressed from a real 45 m sheet to fit 16:9.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const SHEET = {
  left: 64, right: 1216, top: 118, bottom: 602,
  hackX: 168, centreY: 360,
  hogNear: 356, hogFar: 848,
  houseX: 1022, houseY: 360,
  rings: [152, 104, 58, 24], // 12ft, 8ft, 4ft, button (compressed)
  backLine: 1174,
};

export const STONE = {
  radius: 17,
  friction: 52,        // px/s^2 of deceleration on unswept ice
  sweptFriction: 45,   // while the brushes are working
  curl: 11,            // lateral px/s^2 at full spin as the stone slows
  restitution: 0.93,   // stone-on-stone bounce
  stopSpeed: 4,
  trailCap: 240,       // remembered brush-trail points per sliding stone
};

export const SWEEP = {
  heatRate: 2.6,       // how fast sweeping polishes the ice (per second)
  coolRate: 1.8,       // how fast the polish fades once brushes lift
  straighten: 0.72,    // fraction of curl a fully swept line removes
};

export const MATCH = {
  ends: 4,
  stonesPerEnd: 6,     // per team, alternating; hammer throws last
  playerTeam: 0,
  teamNames: ['You — Teal', 'Rival — Coral'],
};

export const SHOT = {
  minPower: 200,       // release speed range, px/s
  maxPower: 470,
  drawPower: 300,      // roughly reaches the button unswept
  maxAngle: 0.16,      // radians either side of straight down the sheet
  spinStep: 0.35,      // A/D curl adjustment per press
};

export const PALETTE = {
  backdrop: '#0b1622',
  boards: '#14304a',
  ice: '#dceef7',
  iceDeep: '#b9d9ec',
  line: '#7fa8c4',
  ringBlue: '#2b6cb0',
  ringRed: '#c53030',
  ringWhite: '#f4fafd',
  teal: '#0e7c86',
  tealLight: '#35b6c2',
  coral: '#d9534f',
  coralLight: '#f0837c',
  granite: '#5a6672',
  graniteDark: '#39434d',
  panel: 'rgba(10, 26, 40, 0.88)',
  panelEdge: 'rgba(140, 200, 235, 0.35)',
  text: '#eef6fb',
  muted: '#9db8c9',
  gold: '#e9c46a',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'hammer-hoarfrost.best';
