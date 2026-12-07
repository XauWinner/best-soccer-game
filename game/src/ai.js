// Golden Boot FC — ai.js
// The brains of both teams. Teammates hold their formation shape, push
// up when their side has the ball and make runs into space; opponents
// press the ball carrier, mark the nearest threat and shoot when a lane
// opens. The goalkeeper tracks the ball along the goal line and dives
// at a shot. Every decision reads the same match state the player sees.

import { PITCH, PHYSICS, FORMATIONS } from './config.js';
import { clamp, distance, angleTo } from './random.js';
import { movePlayerToward, playerSpeed } from './physics.js';

// Normalise an angle difference into (-PI, PI] so a player facing
// -3.10 rad at a goal bearing +3.01 rad reads as facing the goal.
function normaliseAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

function attackDirection(team) {
  return team === 'home' ? 1 : -1;
}

function defendGoalX(team) {
  return team === 'home' ? 0 : PITCH.width;
}

function attackGoalX(team) {
  return team === 'home' ? PITCH.width : 0;
}

// Where a player stands when their team does not have the ball: their
// formation spot, shifted toward the ball so the team stays compact.
export function formationPosition(player, ball, hasPossession) {
  const dir = attackDirection(player.team);
  const spot = player.homeSpot;
  const shift = hasPossession ? 0.14 : 0.05;
  // The shift follows the ball, the same way for both teams: the whole
  // team compacts toward the ball, whatever end it attacks.
  const x = spot.x + (ball.x - PITCH.width / 2) * shift * 0.4 + (hasPossession ? dir * 60 : 0);
  const y = spot.y + (ball.y - PITCH.height / 2) * 0.12;
  return { x: clamp(x, 20, PITCH.width - 20), y: clamp(y, 20, PITCH.height - 20) };
}

// A forward's run: ahead of the ball, toward the far post, timed so a
// through ball finds them in stride.
export function runTarget(player, ball) {
  const dir = attackDirection(player.team);
  const goalX = attackGoalX(player.team);
  const goalY = PITCH.height / 2 + (ball.y > PITCH.height / 2 ? 60 : -60);
  return {
    x: clamp(ball.x + dir * 190, 60, PITCH.width - 60),
    y: clamp(goalY, 60, PITCH.height - 60),
  };
}

// The closest opponent to the ball, and the second closest: the press.
export function pressingPair(players, ball) {
  const sorted = [...players].sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
  return { first: sorted[0], second: sorted[1] };
}

// Pick the best pass target for a player with the ball: the teammate
// furthest up the pitch who is open (no opponent within 60 units) and
// roughly in the direction the passer faces. Falls back to the most
// advanced teammate.
export function bestPassTarget(passer, teammates, opponents) {
  const dir = attackDirection(passer.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === passer) continue;
    const dx = (mate.x - passer.x) * dir;
    const dy = mate.y - passer.y;
    if (dx < -30) continue; // never pass backwards into trouble
    const openness = Math.min(...opponents.map((o) => distance(o.x, o.y, mate.x, mate.y)));
    const forward = dx;
    const score = forward * 0.7 + Math.min(openness, 220) * 1.4 - Math.abs(dy) * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (best) return best;
  // No forward target (the passer is the most advanced player): pass
  // to the least-pressed teammate rather than doing nothing.
  let safest = null;
  let safestPress = -Infinity;
  for (const mate of teammates) {
    if (mate === passer) continue;
    const press = Math.min(...opponents.map((o) => distance(o.x, o.y, mate.x, mate.y)));
    if (press > safestPress) {
      safestPress = press;
      safest = mate;
    }
  }
  return safest;
}

// Should this player shoot? Inside the final third, roughly facing the
// goal, with a lane that is not blocked by a defender.
export function shouldShoot(player, opponents) {
  const goalX = attackGoalX(player.team);
  const distToGoal = Math.abs(goalX - player.x);
  if (distToGoal > 380) return false;
  const goalY = PITCH.height / 2;
  const angle = Math.abs(normaliseAngle(angleTo(player.x, player.y, goalX, goalY) - player.facing));
  if (angle > 0.9) return false;
  for (const o of opponents) {
    if (o.role === 'GK') continue;
    const d = distance(o.x, o.y, player.x, player.y);
    if (d < 55) return false; // closed down: pass instead
  }
  return true;
}

// Drive one AI player for a frame. `controlled` is the human's player
// (skipped here); `ball` is the match ball; `all` is every player.
export function updateAiPlayer(player, ball, all, dt, controlled) {
  if (player === controlled) return;
  const teammates = all.filter((p) => p.team === player.team);
  const opponents = all.filter((p) => p.team !== player.team);
  const myTeamHasBall = ball.owner && ball.owner.team === player.team;
  const iHaveBall = ball.owner === player;

  if (player.role === 'GK') {
    updateGoalkeeper(player, ball, dt);
    return;
  }

  if (iHaveBall) {
    // Dribble up the pitch, then pass or shoot.
    const goalX = attackGoalX(player.team);
    const goalY = PITCH.height / 2;
    const distToGoal = Math.abs(goalX - player.x);
    if (shouldShoot(player, opponents)) {
      // The match logic reads this flag and takes the shot.
      player.aiWantsShot = true;
      return;
    }
    const target = bestPassTarget(player, teammates, opponents);
    const presser = opponents.reduce((a, b) => (distance(a.x, a.y, player.x, player.y) < distance(b.x, b.y, player.x, player.y) ? a : b));
    if (target && distance(presser.x, presser.y, player.x, player.y) < 70) {
      player.aiWantsPass = target;
      return;
    }
    if (distToGoal < 300 && target && Math.random() < 0.01) {
      player.aiWantsPass = target;
      return;
    }
    // Dribble: veer away from the nearest opponent, toward the goal.
    const away = Math.atan2(player.y - presser.y, player.x - presser.x);
    const tx = player.x + Math.cos(away) * 60 + (goalX - player.x) * 0.25;
    const ty = clamp(player.y + Math.sin(away) * 60 + (goalY - player.y) * 0.1, 30, PITCH.height - 30);
    movePlayerToward(player, tx, ty, dt, false);
    return;
  }

  if (myTeamHasBall) {
    if (player.role === 'FWD') {
      const run = runTarget(player, ball);
      movePlayerToward(player, run.x, run.y, dt, true);
    } else {
      const spot = formationPosition(player, ball, true);
      movePlayerToward(player, spot.x, spot.y, dt, false);
    }
    return;
  }

  // Defending: the closest outfield player presses, the second cuts the
  // passing lane, the rest fall back to shape. A loose ball is chased
  // too — a pass or a parry must be contested, never left to roll dead.
  const { first, second } = pressingPair(teammates.filter((p) => p.role !== 'GK'), ball);
  if (!ball.owner) {
    if (player === first) {
      movePlayerToward(player, ball.x, ball.y, dt, true);
    } else if (player === second) {
      const receiver = ball.passTarget;
      if (receiver && receiver.team === player.team) {
        movePlayerToward(player, receiver.x, receiver.y, dt, true);
      } else {
        const spot = formationPosition(player, ball, false);
        movePlayerToward(player, spot.x, spot.y, dt, false);
      }
    } else {
      const spot = formationPosition(player, ball, false);
      movePlayerToward(player, spot.x, spot.y, dt, false);
    }
    return;
  }
  if (player === first && ball.owner) {
    movePlayerToward(player, ball.x, ball.y, dt, true);
  } else if (player === second && ball.owner) {
    const midX = (ball.x + attackGoalX(player.team)) / 2;
    const midY = (ball.y + PITCH.height / 2) / 2;
    movePlayerToward(player, midX, midY, dt, false);
  } else {
    const spot = formationPosition(player, ball, false);
    movePlayerToward(player, spot.x, spot.y, dt, false);
  }
}

function updateGoalkeeper(player, ball, dt) {
  const goalX = defendGoalX(player.team);
  const lineX = player.team === 'home' ? goalX + 26 : goalX - 26;
  if (player.diving > 0) {
    // Mid-dive: keep sliding toward the dive direction.
    player.diving -= dt;
    player.y += player.diveDirection * PHYSICS.goalkeeperDiveSpeed * dt;
    player.y = clamp(player.y, 30, PITCH.height - 30);
    return;
  }
  // A keeper with the ball distributes it: hold briefly, then pass to
  // the most open teammate, so the ball never sticks to his feet.
  if (player.hasBall) {
    player.holdTime = (player.holdTime || 0) + dt;
    if (player.holdTime > 0.9) {
      player.holdTime = 0;
      player.aiWantsKeeperPass = true;
    }
    return;
  }
  player.holdTime = 0;
  // Track the ball along the line, staying goal-side: glide to the line
  // instead of teleporting, so a keeper who ran out walks back.
  const targetY = clamp(ball.y, (PITCH.height - PITCH.goalWidth) / 2 + 20, (PITCH.height + PITCH.goalWidth) / 2 - 20);
  const dy = targetY - player.y;
  const speed = 150;
  if (Math.abs(dy) > 4) {
    player.y += Math.sign(dy) * Math.min(Math.abs(dy), speed * dt);
    player.facing = player.team === 'home' ? 0 : Math.PI;
  }
  const dx = lineX - player.x;
  if (Math.abs(dx) > 2) {
    player.x += Math.sign(dx) * Math.min(Math.abs(dx), 200 * dt);
  }
}

// The keeper dives when a shot is coming at the goal: pick the side the
// ball is heading for.
export function keeperDive(keeper, ball) {
  if (keeper.diving > 0) return;
  keeper.diving = 0.55;
  keeper.diveDirection = ball.y > keeper.y ? 1 : -1;
  if (Math.abs(ball.y - keeper.y) < 40) keeper.diveDirection = ball.vy >= 0 ? 1 : -1;
}

export function formationFor(name) {
  return FORMATIONS[name] ?? FORMATIONS.balanced;
}
