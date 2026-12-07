// Golden Boot FC — physics.js
// The match engine: players, the ball, and everything that moves them.
// A player runs toward a target at a speed set by their pace rating and
// their stamina; sprinting is faster but drains stamina, and a tired
// player cannot sprint. The ball rolls with friction, bounces off the
// posts, and carries a height (z) when a shot lifts it off the ground.

import { PITCH, PHYSICS } from './config.js';
import { clamp, distance } from './random.js';

export function makePlayer(team, spec, index, formationSpot) {
  return {
    team, // 'home' | 'away'
    name: spec.name,
    role: spec.role,
    number: spec.number,
    pace: spec.pace,
    shot: spec.shot,
    pass: spec.pass,
    index,
    homeSpot: { x: formationSpot.x * PITCH.width, y: formationSpot.y * PITCH.height },
    x: formationSpot.x * PITCH.width,
    y: formationSpot.y * PITCH.height,
    vx: 0,
    vy: 0,
    facing: team === 'home' ? 0 : Math.PI,
    stamina: PHYSICS.staminaMax,
    hasBall: false,
    // Animation phase for the running bob.
    stride: Math.random() * Math.PI * 2,
    // Goalkeeper dive state.
    diving: 0,
    diveDirection: 0,
  };
}

export function makeBall() {
  return {
    x: PITCH.width / 2,
    y: PITCH.height / 2,
    z: 0, // height above the pitch; a shot lifts it, gravity brings it down
    vz: 0,
    vx: 0,
    vy: 0,
    owner: null, // the player dribbling it, or null when loose
    lastTouch: null,
    spin: 0,
  };
}

export function playerSpeed(player, sprinting) {
  const paceFactor = 0.72 + (player.pace / 100) * 0.56;
  let speed = PHYSICS.baseSpeed * paceFactor;
  if (player.stamina < PHYSICS.tiredBelow) speed *= 0.82;
  if (sprinting && player.stamina > 0) speed *= PHYSICS.sprintMultiplier;
  return speed;
}

// Move a player toward a target point. Returns true when it arrived.
export function movePlayerToward(player, tx, ty, dt, sprinting) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 4) {
    player.vx = 0;
    player.vy = 0;
    return true;
  }
  const speed = playerSpeed(player, sprinting);
  const step = Math.min(dist, speed * dt);
  player.vx = (dx / dist) * speed;
  player.vy = (dy / dist) * speed;
  player.x += (dx / dist) * step;
  player.y += (dy / dist) * step;
  player.facing = Math.atan2(dy, dx);
  player.stride += dt * speed * 0.06;
  drainStamina(player, sprinting, dt, true);
  return false;
}

export function movePlayerByInput(player, mx, my, dt, sprinting) {
  if (mx === 0 && my === 0) {
    player.vx = 0;
    player.vy = 0;
    // Standing still refills stamina fastest.
    regenStamina(player, dt, false);
    return;
  }
  const speed = playerSpeed(player, sprinting);
  player.vx = mx * speed;
  player.vy = my * speed;
  player.x += mx * speed * dt;
  player.y += my * speed * dt;
  player.facing = Math.atan2(my, mx);
  player.stride += dt * speed * 0.06;
  drainStamina(player, sprinting, dt, true);
}

export function drainStamina(player, sprinting, dt, moving) {
  if (sprinting && moving && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainPerSecond * dt);
  } else if (moving) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainPerSecond * 0.12 * dt);
  } else {
    regenStamina(player, dt, false);
  }
}

export function regenStamina(player, dt, moving) {
  const rate = moving ? PHYSICS.staminaRegenPerSecond : PHYSICS.staminaRegenIdlePerSecond;
  player.stamina = Math.min(PHYSICS.staminaMax, player.stamina + rate * dt);
}

export function keepPlayersInBounds(players) {
  for (const p of players) {
    // Keepers stay near their box; outfield players stay on the pitch.
    const margin = 6;
    p.x = clamp(p.x, margin, PITCH.width - margin);
    p.y = clamp(p.y, margin, PITCH.height - margin);
  }
}

export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbled: the ball sits just ahead of the owner's foot.
    const p = ball.owner;
    ball.x = p.x + Math.cos(p.facing) * 20;
    ball.y = p.y + Math.sin(p.facing) * 20;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spin += dt * 4;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const friction = Math.pow(PHYSICS.ballFriction, dt * 60);
  ball.vx *= friction;
  ball.vy *= friction;
  if (Math.abs(ball.vx) < 4) ball.vx = 0;
  if (Math.abs(ball.vy) < 4) ball.vy = 0;
  // Height: gravity pulls a lifted ball back to the ground.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  ball.spin += dt * (Math.abs(ball.vx) + Math.abs(ball.vy)) * 0.02;
  bounceBallOffBounds(ball);
}

function bounceBallOffBounds(ball) {
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  const inGoalMouth = ball.y > goalTop && ball.y < goalBottom;
  // Top and bottom touchlines always bounce the ball back in.
  if (ball.y < PHYSICS.ballRadius) {
    ball.y = PHYSICS.ballRadius;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.height - PHYSICS.ballRadius) {
    ball.y = PITCH.height - PHYSICS.ballRadius;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  // Goal lines bounce unless the ball is inside a goal mouth, where it
  // runs into the net instead (the match logic scores it there).
  if (!inGoalMouth || ball.z > 0) {
    if (ball.x < PHYSICS.ballRadius) {
      ball.x = PHYSICS.ballRadius;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH.width - PHYSICS.ballRadius) {
      ball.x = PITCH.width - PHYSICS.ballRadius;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  // Safety net: a loose ball that somehow stops outside the pitch is
  // put back at the nearest spot inside, so a match can never stall.
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (!ball.owner && speed < 5) {
    if (ball.x < 0 || ball.x > PITCH.width || ball.y < 0 || ball.y > PITCH.height) {
      ball.x = clamp(ball.x, 40, PITCH.width - 40);
      ball.y = clamp(ball.y, 40, PITCH.height - 40);
      ball.vx = 0;
      ball.vy = 0;
    }
  }
  // The net stops a ball that crossed the line inside the mouth.
  if (ball.x < -PITCH.goalDepth + 6) {
    ball.x = -PITCH.goalDepth + 6;
    ball.vx = 0;
  }
  if (ball.x > PITCH.width + PITCH.goalDepth - 6) {
    ball.x = PITCH.width + PITCH.goalDepth - 6;
    ball.vx = 0;
  }
}

// A ball is in a goal when it crosses the line inside the mouth, on the
// ground or low in the air. Returns 'home' when the home team scored
// (ball in the away goal, on the right) or 'away', else null.
export function goalScored(ball) {
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  if (ball.y < goalTop || ball.y > goalBottom) return null;
  if (ball.z > 70) return null; // over the bar
  if (ball.x <= 0) return 'away';
  if (ball.x >= PITCH.width) return 'home';
  return null;
}

// Did the ball just clip a post? Used for the metallic ping and a small
// deflection so a post shot feels earned rather than lost.
export function hitPost(ball) {
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  for (const postY of [goalTop, goalBottom]) {
    for (const postX of [0, PITCH.width]) {
      if (distance(ball.x, ball.y, postX, postY) < PHYSICS.ballRadius + 5 && ball.z < 60) {
        return true;
      }
    }
  }
  return false;
}

// Who can trap a loose ball right now? The nearest player inside the
// trap radius, keepers included. A fast ball can only be trapped by a
// player running toward it, so wild clearances stay loose.
export function nearestTrapper(ball, players) {
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  let best = null;
  let bestDist = PHYSICS.trapRadius;
  for (const p of players) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestDist) {
      best = p;
      bestDist = d;
    }
  }
  if (best && speed > 700) return null;
  return best;
}

// A tackle: the defender within reach steals a dribbled ball.
export function tryTackle(defender, ball) {
  if (!ball.owner || ball.owner.team === defender.team) return false;
  if (distance(defender.x, defender.y, ball.x, ball.y) > PHYSICS.tackleRadius) return false;
  ball.owner.hasBall = false;
  ball.owner = defender;
  defender.hasBall = true;
  ball.lastTouch = defender;
  return true;
}
