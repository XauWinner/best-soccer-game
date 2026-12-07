// Golden Boot FC — config.js
// Every tunable number of the game in one place: pitch, teams, players,
// match length, physics and the season economy. Nothing here touches the
// network; the whole game runs from these files alone.

export const PITCH = {
  // Logical pitch size in world units. The canvas scales it to fit.
  width: 1050,
  height: 680,
  // Margin around the pitch for the stands and the scoreboard.
  marginX: 90,
  marginY: 64,
  goalWidth: 190,
  goalDepth: 34,
  centerRadius: 92,
  boxWidth: 165,
  boxHeight: 300,
  sixYardWidth: 62,
  sixYardHeight: 170,
  penaltySpotX: 118,
  cornerRadius: 14,
};

export const MATCH = {
  // A full match lasts two minutes of play; the clock counts down and the
  // match can end in a win, a draw or a loss.
  durationSeconds: 120,
  // Kick-off pause after a goal, in seconds.
  goalPauseSeconds: 2.6,
  // How long the full-time screen waits before it accepts a keypress.
  fullTimeLockSeconds: 1.2,
};

// Player roles on a 5-a-side team: one keeper, two defenders, one
// midfielder and one forward. Formations shift the outfield spots.
export const ROLES = ['GK', 'DEF', 'DEF', 'MID', 'FWD'];

export const FORMATIONS = {
  balanced: {
    name: 'Balanced 2-1-1',
    spots: [
      { x: 0.06, y: 0.5 }, // GK
      { x: 0.28, y: 0.24 }, // DEF
      { x: 0.28, y: 0.76 }, // DEF
      { x: 0.52, y: 0.5 }, // MID
      { x: 0.72, y: 0.5 }, // FWD
    ],
  },
  attacking: {
    name: 'Attacking 1-2-1',
    spots: [
      { x: 0.06, y: 0.5 },
      { x: 0.3, y: 0.5 },
      { x: 0.52, y: 0.22 },
      { x: 0.52, y: 0.78 },
      { x: 0.76, y: 0.5 },
    ],
  },
  defensive: {
    name: 'Defensive 3-1-0',
    spots: [
      { x: 0.06, y: 0.5 },
      { x: 0.26, y: 0.2 },
      { x: 0.26, y: 0.5 },
      { x: 0.26, y: 0.8 },
      { x: 0.5, y: 0.5 },
    ],
  },
};

export const TEAMS = {
  home: {
    name: 'Golden Boot FC',
    short: 'GBF',
    kit: '#f5b301', // gold
    kitTrim: '#1c1c22',
    shorts: '#1c1c22',
    socks: '#f5b301',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f2c89b', '#c98d5f'],
  },
  away: {
    name: 'Crimson Rovers',
    short: 'CRV',
    kit: '#c22430', // crimson
    kitTrim: '#ffffff',
    shorts: '#ffffff',
    socks: '#c22430',
    skin: ['#c98d5f', '#f2c89b', '#8a5a3b', '#f2c89b', '#c98d5f'],
  },
};

// The home squad. Each player has a pace, a shot and a pass rating from
// 1 to 99; the market sells twelve more players with their own ratings.
export const HOME_SQUAD = [
  { name: 'Mara Voss', role: 'GK', pace: 62, shot: 34, pass: 58, number: 1 },
  { name: 'Ivo Kett', role: 'DEF', pace: 71, shot: 52, pass: 66, number: 2 },
  { name: 'Lena Rook', role: 'DEF', pace: 74, shot: 55, pass: 70, number: 3 },
  { name: 'Dario Finch', role: 'MID', pace: 78, shot: 68, pass: 82, number: 8 },
  { name: 'Nia Solberg', role: 'FWD', pace: 88, shot: 90, pass: 72, number: 9 },
];

export const AWAY_SQUAD = [
  { name: 'Bruno Hale', role: 'GK', pace: 60, shot: 30, pass: 55, number: 1 },
  { name: 'Oskar Venn', role: 'DEF', pace: 70, shot: 50, pass: 64, number: 4 },
  { name: 'Tomas Rea', role: 'DEF', pace: 72, shot: 48, pass: 62, number: 5 },
  { name: 'Felix Marl', role: 'MID', pace: 76, shot: 66, pass: 78, number: 7 },
  { name: 'Rudi Ash', role: 'FWD', pace: 84, shot: 86, pass: 68, number: 11 },
];

// The transfer market: twelve original players a season's coins can buy.
// Buying one swaps them into the squad; selling returns half the price.
export const MARKET_PLAYERS = [
  { name: 'Kofi Mensah', role: 'FWD', pace: 91, shot: 88, pass: 70, price: 900, number: 10 },
  { name: 'Aya Tanaka', role: 'MID', pace: 86, shot: 74, pass: 90, price: 850, number: 6 },
  { name: 'Petr Novak', role: 'DEF', pace: 82, shot: 60, pass: 78, price: 700, number: 15 },
  { name: 'Sofia Lima', role: 'FWD', pace: 89, shot: 84, pass: 76, price: 800, number: 19 },
  { name: 'Jonas Berg', role: 'GK', pace: 68, shot: 30, pass: 66, price: 650, number: 12 },
  { name: 'Mia Okafor', role: 'MID', pace: 84, shot: 72, pass: 86, price: 780, number: 14 },
  { name: 'Luca Ferraro', role: 'DEF', pace: 80, shot: 58, pass: 74, price: 620, number: 21 },
  { name: 'Elif Demir', role: 'FWD', pace: 87, shot: 82, pass: 72, price: 760, number: 17 },
  { name: 'Noah Lindt', role: 'MID', pace: 82, shot: 70, pass: 84, price: 720, number: 16 },
  { name: 'Zara Haddad', role: 'DEF', pace: 79, shot: 55, pass: 80, price: 600, number: 23 },
  { name: 'Emil Sorensen', role: 'GK', pace: 66, shot: 32, pass: 62, price: 580, number: 22 },
  { name: 'Rosa Vidal', role: 'FWD', pace: 90, shot: 86, pass: 74, price: 880, number: 20 },
];

// Season economy: coins earned per match and the price of the three
// training upgrades. Upgrades persist across matches (carry-over).
export const ECONOMY = {
  winCoins: 300,
  drawCoins: 150,
  lossCoins: 50,
  goalCoins: 40,
  cleanSheetCoins: 60,
  upgrades: [
    { id: 'boots', name: 'Sprint Boots', desc: '+6 pace for the whole squad', price: 400, stat: 'pace', amount: 6, max: 3 },
    { id: 'finishing', name: 'Finishing School', desc: '+6 shot for the whole squad', price: 450, stat: 'shot', amount: 6, max: 3 },
    { id: 'vision', name: 'Vision Drills', desc: '+6 pass for the whole squad', price: 350, stat: 'pass', amount: 6, max: 3 },
  ],
};

// The four-team league table the season plays in. Results for the other
// two fixtures are simulated after each of your matches.
export const LEAGUE_TEAMS = [
  'Golden Boot FC',
  'Crimson Rovers',
  'Harbour Lights',
  'Northgate United',
];

export const PHYSICS = {
  playerRadius: 15,
  ballRadius: 9,
  // Base run speed in world units per second at pace 70.
  baseSpeed: 235,
  sprintMultiplier: 1.45,
  // Stamina: sprint drains it, standing still refills it fastest.
  staminaMax: 100,
  staminaDrainPerSecond: 34,
  staminaRegenPerSecond: 16,
  staminaRegenIdlePerSecond: 30,
  // Below this stamina a player runs tired and cannot sprint.
  tiredBelow: 22,
  ballFriction: 0.92, // per second, exponential decay
  ballMaxSpeed: 980,
  passSpeed: 560,
  shotBaseSpeed: 620,
  shotPowerSpeed: 420,
  // A hard shot lifts off the ground; z is its height in pixels.
  shotLift: 46,
  goalkeeperDiveSpeed: 330,
  // Ball control: how close the ball must be to stick to a foot.
  trapRadius: 24,
  tackleRadius: 26,
};

export const COLOURS = {
  pitchA: '#3da35d',
  pitchB: '#359650',
  line: 'rgba(255,255,255,0.92)',
  stand: '#232a3d',
  standRoof: '#1a2030',
  scoreboard: '#101623',
  gold: '#f5b301',
  crimson: '#c22430',
};
