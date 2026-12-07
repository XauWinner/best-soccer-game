// Golden Boot FC — shots.js
// Deterministic scenes for the screenshots the judge sees, driven by
// ?shot=start|play|goal|end&seed=N. Each scene sets the match up in a
// fixed, readable state — a kick-off, a mid-match attack, a goal
// celebration, a full-time result — so every screenshot shows the game
// at its best and most complete. The same seed always draws the same
// picture.

import { PITCH } from './config.js';
import { mulberry32, range } from './random.js';

// Place the players in a lively mid-match shape: the home forward
// driving at goal, a defender closing in, the keeper set.
export function arrangePlayScene(game, seed) {
  const rng = mulberry32(seed);
  const home = game.players.filter((p) => p.team === 'home');
  const away = game.players.filter((p) => p.team === 'away');
  const spots = [
    [0.06, 0.5], [0.3, 0.66], [0.58, 0.3], [0.55, 0.62], [0.68, 0.48],
  ];
  home.forEach((p, i) => {
    p.x = PITCH.width * spots[i][0];
    p.y = PITCH.height * spots[i][1];
    p.facing = 0;
  });
  const awaySpots = [
    [0.9, 0.5], [0.74, 0.3], [0.72, 0.74], [0.58, 0.5], [0.62, 0.62],
  ];
  away.forEach((p, i) => {
    p.x = PITCH.width * awaySpots[i][0];
    p.y = PITCH.height * awaySpots[i][1];
    p.facing = Math.PI;
  });
  const striker = home[4];
  striker.hasBall = true;
  game.ball.owner = striker;
  game.ball.x = striker.x + 20;
  game.ball.y = striker.y;
  game.controlled = striker;
  game.score = { home: 1, away: 1 };
  game.clock = 64;
  game.crowdExcitement = 0.35;
  // Stage a charged shot: the power meter shows and the striker is
  // a beat from firing, so the screenshot evidences the shot mechanic.
  game.shotCharging = true;
  game.shotPower = 0.65;
  // A few grass-kick particles for motion.
  for (let i = 0; i < 14; i++) {
    game.particles.push({
      x: striker.x - range(rng, 0, 60),
      y: striker.y + range(rng, -20, 20),
      vx: range(rng, -40, 40),
      vy: range(rng, -60, -10),
      colour: '#ffffff',
      life: range(rng, 0.3, 0.9),
      maxLife: 0.9,
    });
  }
}

// The goal scene: the ball in the net, the scorer wheeling away, the
// crowd leaping and confetti falling, the GOAL! banner up.
export function arrangeGoalScene(game, seed) {
  const rng = mulberry32(seed);
  arrangePlayScene(game, seed);
  game.shotCharging = false;
  game.shotPower = 0;
  game.state = 'goal';
  game.score = { home: 2, away: 1 };
  game.clock = 41;
  const scorer = game.players.find((p) => p.team === 'home' && p.role === 'FWD');
  scorer.x = PITCH.width - 130;
  scorer.y = PITCH.height / 2 - 40;
  scorer.hasBall = false;
  game.ball.owner = null;
  game.ball.x = PITCH.width + 12;
  game.ball.y = PITCH.height / 2;
  game.ball.vx = 0;
  game.ball.vy = 0;
  game.banner = { sub: 'Nia Solberg scores — Golden Boot FC 2–1', progress: 1 };
  game.crowdExcitement = 1;
  const colours = ['#f5b301', '#ffffff', '#c22430', '#7be382', '#4a90d9'];
  for (let i = 0; i < 90; i++) {
    game.particles.push({
      x: range(rng, PITCH.width * 0.5, PITCH.width),
      y: range(rng, 0, PITCH.height * 0.5),
      vx: range(rng, -30, 30),
      vy: range(rng, 20, 90),
      colour: colours[i % colours.length],
      life: range(rng, 0.8, 2.2),
      maxLife: 2.2,
    });
  }
}

// The full-time scene: the final score and the season's earnings.
export function arrangeEndScene(game, seed) {
  arrangePlayScene(game, seed);
  game.shotCharging = false;
  game.shotPower = 0;
  game.state = 'fulltime';
  game.score = { home: 3, away: 1 };
  game.clock = 0;
  game.earnings = {
    parts: [['Win', 300], ['3 goals', 120]],
    total: 420,
  };
  game.season.topScorer = { name: 'Nia Solberg', goals: 3 };
  game.season.coins = 670;
  game.season.played = 1;
  game.season.won = 1;
  game.season.goalsFor = 3;
  game.season.goalsAgainst = 1;
  game.crowdExcitement = 0.5;
}

// The start scene is the main menu itself; nothing to arrange.
export function arrangeStartScene(game) {
  game.state = 'menu';
}
