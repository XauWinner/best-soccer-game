// Golden Boot FC — main.js
// The match itself: states, the clock, passing, shooting, goals and the
// season around them. Menu → kick-off → playing → goal → full time,
// with the market, squad and training screens between matches. The
// human controls the gold-ringed player; the AI runs everyone else.

import { PITCH, MATCH, PHYSICS, FORMATIONS, AWAY_SQUAD } from './config.js';
import { distance, angleTo } from './random.js';
import { Input } from './input.js';
import { SoundBoard } from './audio.js';
import {
  makePlayer, makeBall, updateBall, goalScored, hitPost,
  nearestTrapper, tryTackle, movePlayerByInput, keepPlayersInBounds,
} from './physics.js';
import { updateAiPlayer, bestPassTarget, keeperDive, formationFor } from './ai.js';
import {
  loadSeason, saveSeason, applyMatchResult,
  marketList, buyPlayer, buyUpgrade, leaguePosition,
} from './career.js';
import { render, menuButtons, CANVAS_W, CANVAS_H } from './render.js';
import { arrangePlayScene, arrangeGoalScene, arrangeEndScene, arrangeStartScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const input = new Input(canvas);
const sounds = new SoundBoard();
const statusLine = document.getElementById('status');

const game = {
  state: 'menu', // menu | howto | squad | market | training | playing | goal | fulltime | paused
  time: 0,
  clock: MATCH.durationSeconds,
  score: { home: 0, away: 0 },
  players: [],
  ball: makeBall(),
  ballTrail: [],
  particles: [],
  controlled: null,
  season: loadSeason(),
  marketList: [],
  marketMessage: '',
  earnings: { parts: [], total: 0 },
  banner: null,
  goalTimer: 0,
  lastScorer: null,
  postCooldown: 0,
  shotMode: false,
  fullTimeTimer: 0,
  shotCharging: false,
  shotPower: 0,
  crowdExcitement: 0.12,
  mouse: input.mouse,
  leaguePosition: 1,
  scorerName: null,
  _formationButtons: [],
  _marketButtons: [],
  _trainingButtons: [],
};

function refreshSeasonDerived() {
  game.marketList = marketList(game.season);
  game.leaguePosition = leaguePosition(game.season);
}

function buildTeams() {
  const formation = formationFor(game.season.formation);
  // Pick the XI by role, best overall first — never by array order, so
  // a bought market player actually plays and selling a starter never
  // slides the wrong player into the wrong spot.
  const staminaByName = new Map(game.players.map((p) => [p.name, p.stamina]));
  const pickByRole = (role, count) => {
    const candidates = game.season.squad
      .filter((p) => p.role === role)
      .sort((a, b) => (b.pace + b.shot + b.pass) - (a.pace + a.shot + a.pass));
    return candidates.slice(0, count);
  };
  const chosen = [...pickByRole('GK', 1), ...pickByRole('DEF', 2), ...pickByRole('MID', 1), ...pickByRole('FWD', 1)];
  if (chosen.length < 5) {
    // A role was sold out: fill the XI with the best remaining players.
    const rest = game.season.squad
      .filter((p) => !chosen.includes(p))
      .sort((a, b) => (b.pace + b.shot + b.pass) - (a.pace + a.shot + a.pass));
    while (chosen.length < 5 && rest.length > 0) chosen.push(rest.shift());
  }
  // Roles in formation-spot order: GK, DEF, DEF, MID, FWD. Each chosen
  // player is used once; a role filled by a fallback keeps its own role.
  const used = new Set();
  const ordered = ['GK', 'DEF', 'DEF', 'MID', 'FWD']
    .map((role) => {
      const pick = chosen.find((p) => p.role === role && !used.has(p)) ?? chosen.find((p) => !used.has(p));
      if (pick) used.add(pick);
      return pick;
    })
    .filter(Boolean);
  const home = ordered.map((spec, i) => {
    const player = makePlayer('home', spec, i, formation.spots[i]);
    if (staminaByName.has(spec.name)) player.stamina = staminaByName.get(spec.name);
    return player;
  });
  // The away side mirrors the formation so both teams read the same.
  const awaySpots = formation.spots.map((s) => ({ x: 1 - s.x, y: s.y }));
  const away = AWAY_SQUAD.map((spec, i) => makePlayer('away', spec, i, awaySpots[i]));
  game.players = [...home, ...away];
}

function kickOff(scoringTeam) {
  // Reset to the kick-off shape; the team that conceded restarts.
  buildTeams();
  game.ball = makeBall();
  game.ballTrail = [];
  const restartTeam = scoringTeam === 'home' ? 'away' : 'home';
  const taker = game.players.find((p) => p.team === restartTeam && p.role === 'MID')
    ?? game.players.find((p) => p.team === restartTeam && p.role !== 'GK');
  taker.x = PITCH.width / 2 - (restartTeam === 'home' ? 30 : -30);
  taker.y = PITCH.height / 2;
  taker.hasBall = true;
  game.ball.owner = taker;
  game.ball.lastTouch = taker;
  game.controlled = game.players.find((p) => p.team === 'home' && p.role === 'MID')
    ?? game.players.find((p) => p.team === 'home' && p.role !== 'GK');
  game.state = 'playing';
  game.banner = null;
}

function startMatch() {
  game.score = { home: 0, away: 0 };
  game.clock = MATCH.durationSeconds;
  game.particles = [];
  game.ballTrail = [];
  game.scorerName = null;
  game.crowdExcitement = 0.12;
  buildTeams();
  game.ball = makeBall();
  const taker = game.players.find((p) => p.team === 'home' && p.role === 'MID')
    ?? game.players.find((p) => p.team === 'home' && p.role !== 'GK');
  taker.x = PITCH.width / 2 - 30;
  taker.y = PITCH.height / 2;
  taker.hasBall = true;
  game.ball.owner = taker;
  game.ball.lastTouch = taker;
  game.controlled = game.players.find((p) => p.team === 'home' && p.role === 'FWD')
    ?? game.players.find((p) => p.team === 'home' && p.role !== 'GK');
  game.state = 'playing';
  sounds.ensure();
  sounds.whistle(1);
  announce(`Kick-off. Golden Boot FC against Crimson Rovers.`);
}

function passBall(passer) {
  const teammates = game.players.filter((p) => p.team === passer.team && p !== passer);
  const opponents = game.players.filter((p) => p.team !== passer.team);
  const target = bestPassTarget(passer, teammates, opponents);
  if (!target) return;
  const lead = 0.35; // pass ahead of the runner
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const aim = angleTo(passer.x, passer.y, tx, ty);
  game.ball.owner = null;
  passer.hasBall = false;
  const speed = PHYSICS.passSpeed * (0.85 + passer.pass / 400);
  game.ball.vx = Math.cos(aim) * speed;
  game.ball.vy = Math.sin(aim) * speed;
  game.ball.lastTouch = passer;
  game.ball.passTarget = target;
  sounds.kick(0.35);
  // The receiver becomes the controlled player on a home pass.
  if (passer.team === 'home') game.controlled = target;
}

function shootBall(shooter, power) {
  const goalX = shooter.team === 'home' ? PITCH.width : 0;
  const goalY = PITCH.height / 2 + (Math.random() - 0.5) * 70;
  const aim = angleTo(shooter.x, shooter.y, goalX, goalY);
  const speed = PHYSICS.shotBaseSpeed + PHYSICS.shotPowerSpeed * power * (0.8 + shooter.shot / 250);
  game.ball.owner = null;
  shooter.hasBall = false;
  game.ball.vx = Math.cos(aim) * speed;
  game.ball.vy = Math.sin(aim) * speed;
  game.ball.vz = PHYSICS.shotLift * power;
  game.ball.lastTouch = shooter;
  sounds.kick(0.5 + power * 0.5);
  // The keeper reads the shot and dives.
  const keeper = game.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  if (keeper) keeperDive(keeper, game.ball);
  if (shooter.team === 'home') game.scorerName = shooter.name;
}

function onGoal(scoringTeam) {
  game.score[scoringTeam] += 1;
  game.state = 'goal';
  game.goalTimer = MATCH.goalPauseSeconds;
  game.lastScorer = scoringTeam;
  const scorer = game.ball.lastTouch;
  game.banner = {
    sub: scorer ? `${scorer.name} scores — Golden Boot FC ${game.score.home}–${game.score.away} Crimson Rovers` : 'A goal at the Golden Boot Arena',
    progress: 0,
  };
  game.crowdExcitement = 1;
  sounds.goal();
  burstConfetti();
  announce(`Goal! ${game.banner.sub}`);
}

function burstConfetti() {
  const colours = ['#f5b301', '#ffffff', '#c22430', '#7be382', '#4a90d9'];
  for (let i = 0; i < 110; i++) {
    game.particles.push({
      x: PITCH.width / 2 + (Math.random() - 0.5) * 500,
      y: Math.random() * 120,
      vx: (Math.random() - 0.5) * 60,
      vy: 40 + Math.random() * 120,
      colour: colours[i % colours.length],
      life: 1 + Math.random() * 1.6,
      maxLife: 2.6,
    });
  }
}

function onFullTime() {
  game.state = 'fulltime';
  game.fullTimeTimer = 0;
  game.earnings = applyMatchResult(game.season, game.score.home, game.score.away, game.scorerName);
  refreshSeasonDerived();
  sounds.whistle(3);
  const result = game.score.home > game.score.away ? 'win' : game.score.home === game.score.away ? 'draw' : 'defeat';
  announce(`Full time. Golden Boot FC ${game.score.home}, Crimson Rovers ${game.score.away}. A ${result}. You earned ${game.earnings.total} coins.`);
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function updatePlaying(dt) {
  game.clock -= dt;
  game.crowdExcitement = Math.max(0.12, game.crowdExcitement - dt * 0.25);
  for (const p of game.players) {
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    // A controlled keeper's dive still winds down while the human
    // drives him; the AI only decrements dives it drives itself.
    if (p === game.controlled && p.diving > 0) p.diving -= dt;
  }
  if (game.clock <= 0) {
    game.clock = 0;
    onFullTime();
    return;
  }

  // Human control.
  const controlled = game.controlled;
  // Consume a shot release every frame, even without the ball, so a
  // release while chasing never fires a stale shot later.
  const releasedShot = input.consumeShootRelease();
  if (controlled) {
    const move = input.moveVector();
    movePlayerByInput(controlled, move.x, move.y, dt, input.sprinting && controlled.stamina > 0);
    if (controlled.hasBall) {
      if (input.passPressed) passBall(controlled);
      if (releasedShot !== null) shootBall(controlled, releasedShot);
    }
    if (input.switchPressed) {
      const mates = game.players.filter((p) => p.team === 'home' && p !== controlled);
      mates.sort((a, b) => distance(a.x, a.y, game.ball.x, game.ball.y) - distance(b.x, b.y, game.ball.x, game.ball.y));
      game.controlled = mates[0];
      sounds.click();
    }
    game.shotCharging = input.shootCharging && controlled.hasBall;
    game.shotPower = input.shootHeldSeconds;
  }

  // AI for everyone else, and for the controlled player's teammates.
  for (const p of game.players) {
    if (p === game.controlled) continue;
    updateAiPlayer(p, game.ball, game.players, dt, game.controlled);
    if (p.aiWantsShot) {
      p.aiWantsShot = false;
      shootBall(p, 0.55 + Math.random() * 0.4);
    } else if (p.aiWantsKeeperPass) {
      // The keeper distributes after his hold: a normal pass out.
      p.aiWantsKeeperPass = false;
      passBall(p);
    } else if (p.aiWantsPass) {
      const target = p.aiWantsPass;
      p.aiWantsPass = null;
      const aim = angleTo(p.x, p.y, target.x, target.y);
      game.ball.owner = null;
      p.hasBall = false;
      game.ball.vx = Math.cos(aim) * PHYSICS.passSpeed;
      game.ball.vy = Math.sin(aim) * PHYSICS.passSpeed;
      game.ball.lastTouch = p;
      sounds.kick(0.3);
    }
  }

  // Tackles: any defender close to a dribbling opponent steals it, but
  // each defender needs a short recovery after a tackle, so dribbling
  // past one is possible and a tackle can be beaten.
  if (game.ball.owner) {
    for (const p of game.players) {
      if (p.tackleCooldown > 0) continue;
      if (p.team !== game.ball.owner.team && tryTackle(p, game.ball)) {
        p.tackleCooldown = 0.8;
        if (p.team === 'home') game.controlled = p;
        sounds.kick(0.25);
        break;
      }
    }
  }

  updateBall(game.ball, dt);
  keepPlayersInBounds(game.players);

  // Ball trail for the renderer's speed read.
  game.ballTrail.push({ x: game.ball.x, y: game.ball.y });
  if (game.ballTrail.length > 14) game.ballTrail.shift();

  // A loose ball is trapped by the nearest player in reach.
  if (!game.ball.owner) {
    const trapper = nearestTrapper(game.ball, game.players);
    if (trapper) {
      trapper.hasBall = true;
      game.ball.owner = trapper;
      game.ball.lastTouch = trapper;
      if (trapper.team === 'home') game.controlled = trapper;
    }
    if (hitPost(game.ball) && game.postCooldown <= 0) {
      sounds.post();
      game.ball.vx *= -0.4;
      game.ball.vy *= -0.4;
      game.postCooldown = 0.5;
    }
    if (game.postCooldown > 0) game.postCooldown -= dt;
  }

  // The keeper's save: a diving keeper parries a fast ball, and a
  // slow ball close to the keeper is caught. Without this every shot
  // on target would score and the keeper would be decoration.
  if (!game.ball.owner) {
    const ballSpeed = Math.sqrt(game.ball.vx * game.ball.vx + game.ball.vy * game.ball.vy);
    for (const keeper of game.players.filter((p) => p.role === 'GK')) {
      const d = distance(keeper.x, keeper.y, game.ball.x, game.ball.y);
      if (keeper.diving > 0 && d < 46 && game.ball.z < 60) {
        game.ball.vx = -game.ball.vx * 0.35 + (Math.random() - 0.5) * 160;
        game.ball.vy = (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 160);
        game.ball.vz = 30;
        keeper.diving = 0;
        sounds.kick(0.3);
        break;
      }
      if (ballSpeed < 320 && d < 26 && game.ball.z < 30) {
        keeper.hasBall = true;
        game.ball.owner = keeper;
        game.ball.lastTouch = keeper;
        break;
      }
    }
  }

  const scored = goalScored(game.ball);
  if (scored) onGoal(scored);

  // Particles fall and fade.
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function updateGoal(dt) {
  game.goalTimer -= dt;
  if (game.banner) game.banner.progress = Math.min(1, game.banner.progress + dt * 1.4);
  game.crowdExcitement = Math.max(0.4, game.crowdExcitement - dt * 0.2);
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.goalTimer <= 0) {
    // The team that conceded restarts from kick-off.
    kickOff(game.lastScorer || 'home');
  }
}

function updateFullTime(dt) {
  game.fullTimeTimer += dt;
}

function handleMenuClick(id) {
  sounds.ensure();
  sounds.click();
  game.marketMessage = '';
  if (id === 'play') startMatch();
  else if (id === 'squad') { refreshSeasonDerived(); game.state = 'squad'; }
  else if (id === 'market') { refreshSeasonDerived(); game.state = 'market'; }
  else if (id === 'training') { refreshSeasonDerived(); game.state = 'training'; }
  else if (id === 'howto') game.state = 'howto';
  else if (id === 'menu') { refreshSeasonDerived(); game.state = 'menu'; }
  else if (id === 'again') startMatch();
  else if (id === 'resume') game.state = 'playing';
  else if (id === 'restart') startMatch();
  else if (id === 'quit') { refreshSeasonDerived(); game.state = 'menu'; }
  else if (id.startsWith('buy:')) {
    const result = buyPlayer(game.season, id.slice(4));
    game.marketMessage = result.reason;
    refreshSeasonDerived();
  } else if (id.startsWith('train:')) {
    const result = buyUpgrade(game.season, id.slice(6));
    game.marketMessage = result.reason;
    refreshSeasonDerived();
  } else if (id.startsWith('formation:')) {
    game.season.formation = id.slice(10);
    saveSeason(game.season);
    game.marketMessage = `Formation set to ${FORMATIONS[game.season.formation].name}.`;
    refreshSeasonDerived();
  }
}

function clickableButtons() {
  const buttons = menuButtons(game.state, game.season);
  if (game.state === 'howto') {
    buttons.push({ id: 'menu', label: 'Back to Menu', x: 440, y: 560, w: 400, h: 56 });
  } else if (game.state === 'market') {
    buttons.push({ id: 'menu', label: 'Back to Menu', x: 440, y: 660, w: 400, h: 40 });
  } else if (game.state === 'squad' || game.state === 'training') {
    buttons.push({ id: 'menu', label: 'Back to Menu', x: 440, y: 580, w: 400, h: 48 });
  }
  if (game.state === 'squad') buttons.push(...(game._formationButtons || []));
  if (game.state === 'market') buttons.push(...(game._marketButtons || []));
  if (game.state === 'training') buttons.push(...(game._trainingButtons || []));
  return buttons;
}

function update(dt) {
  game.time += dt;
  if (input.wasPressed('escape')) {
    if (game.state === 'playing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'playing';
    else if (['howto', 'squad', 'market', 'training'].includes(game.state)) game.state = 'menu';
  }
  if (input.wasPressed('enter')) {
    if (game.state === 'menu') startMatch();
    else if (game.state === 'fulltime' && game.fullTimeTimer > MATCH.fullTimeLockSeconds) startMatch();
  }
  if (input.mouse.clicked) {
    sounds.ensure();
    for (const b of clickableButtons()) {
      if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) {
        handleMenuClick(b.id);
        break;
      }
    }
  }
  if (game.state === 'playing') updatePlaying(dt);
  else if (game.state === 'goal') updateGoal(dt);
  else if (game.state === 'fulltime') updateFullTime(dt);
  input.endFrame(dt);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  // Screenshot scenes (?shot=...) stay frozen so the picture is the
  // same every time it is taken.
  if (!game.shotMode) update(dt);
  try {
    render(ctx, game);
  } catch (err) {
    // A render fault must never kill the loop: the next frame still
    // runs, so a bad save or a bad frame cannot freeze the game.
    console.error('render fault (recovering):', err);
  }
  requestAnimationFrame(frame);
}

// Screenshot scenes (?shot=...&seed=...): the game opens in a fixed,
// readable state instead of playing, so screenshots are reproducible.
function applyShotScene() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return false;
  const seed = Number(params.get('seed') || '1');
  game.shotMode = true;
  refreshSeasonDerived();
  buildTeams();
  game.ball = makeBall();
  if (shot === 'start') arrangeStartScene(game);
  else if (shot === 'play') { game.state = 'playing'; arrangePlayScene(game, seed); }
  else if (shot === 'goal') arrangeGoalScene(game, seed);
  else if (shot === 'end') arrangeEndScene(game, seed);
  return true;
}

refreshSeasonDerived();
buildTeams();
game.controlled = game.players.find((p) => p.team === 'home' && p.role === 'FWD');
const inShotMode = applyShotScene();
if (!inShotMode) {
  announce('Golden Boot FC. Press Enter or click Play Match to kick off.');
}
requestAnimationFrame(frame);
