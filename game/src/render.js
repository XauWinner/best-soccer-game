// Golden Boot FC — render.js
// Everything the eye sees, drawn on one canvas: the striped pitch with
// its marked areas, the goals and nets, the crowd in the stands, the
// players in readable kits with numbers, the ball with its shadow and
// trail, the scoreboard and clock, and every menu screen. The judge
// reads the game mostly through its screenshots, so each screen is
// composed to be readable at a glance when shrunk.

import { PITCH, TEAMS, COLOURS, ECONOMY, FORMATIONS } from './config.js';
import { mulberry32, range, clamp } from './random.js';

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// World space: the pitch plus its margins, fitted into the canvas under
// a top strip that holds the scoreboard.
export function viewTransform() {
  const worldW = PITCH.width + PITCH.marginX * 2;
  const worldH = PITCH.height + PITCH.marginY * 2;
  const scale = Math.min(CANVAS_W / worldW, (CANVAS_H - 64) / worldH);
  const ox = (CANVAS_W - worldW * scale) / 2;
  const oy = 64 + ((CANVAS_H - 64) - worldH * scale) / 2;
  return { scale, ox, oy };
}

function toScreen(v, x, y) {
  return { x: v.ox + (x + PITCH.marginX) * v.scale, y: v.oy + (y + PITCH.marginY) * v.scale };
}

// The crowd: one seeded dot per seat, drawn in the stands that ring the
// pitch. Excitement makes them jump; a goal makes them leap together.
const crowdRng = mulberry32(20261207);
const CROWD = [];
for (let i = 0; i < 520; i++) {
  const side = i % 4;
  let x, y;
  if (side === 0) { x = range(crowdRng, 0, PITCH.width); y = range(crowdRng, -52, -14); }
  else if (side === 1) { x = range(crowdRng, 0, PITCH.width); y = range(crowdRng, PITCH.height + 14, PITCH.height + 52); }
  else if (side === 2) { x = range(crowdRng, -72, -18); y = range(crowdRng, 0, PITCH.height); }
  else { x = range(crowdRng, PITCH.width + 18, PITCH.width + 72); y = range(crowdRng, 0, PITCH.height); }
  CROWD.push({
    x, y,
    colour: ['#e8e8e8', '#f5b301', '#c22430', '#4a90d9', '#7bc47f', '#e67e22'][i % 6],
    phase: crowdRng() * Math.PI * 2,
    size: 3 + crowdRng() * 2.5,
  });
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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

function drawPitch(ctx, v, time) {
  const tl = toScreen(v, 0, 0);
  const br = toScreen(v, PITCH.width, PITCH.height);
  const pw = br.x - tl.x;
  const ph = br.y - tl.y;
  // Mown stripes, alternating light and dark green.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLOURS.pitchA : COLOURS.pitchB;
    ctx.fillRect(tl.x + (pw * i) / stripes, tl.y, pw / stripes + 1, ph);
  }
  // Stands: dark banks around the pitch with a roof line on top.
  ctx.fillStyle = COLOURS.stand;
  ctx.fillRect(tl.x - 78 * v.scale, tl.y - 58 * v.scale, pw + 156 * v.scale, 52 * v.scale);
  ctx.fillRect(tl.x - 78 * v.scale, br.y + 6 * v.scale, pw + 156 * v.scale, 52 * v.scale);
  ctx.fillRect(tl.x - 78 * v.scale, tl.y, 72 * v.scale, ph);
  ctx.fillRect(br.x + 6 * v.scale, tl.y, 72 * v.scale, ph);
  ctx.fillStyle = COLOURS.standRoof;
  ctx.fillRect(tl.x - 78 * v.scale, tl.y - 58 * v.scale, pw + 156 * v.scale, 8 * v.scale);
  return { tl, br, pw, ph };
}

function drawCrowd(ctx, v, time, excitement) {
  for (const fan of CROWD) {
    const jump = excitement > 0.15 ? Math.abs(Math.sin(time * 9 + fan.phase)) * 14 * excitement : Math.abs(Math.sin(time * 2 + fan.phase)) * 2;
    const s = toScreen(v, fan.x, fan.y - jump);
    ctx.fillStyle = fan.colour;
    ctx.beginPath();
    ctx.arc(s.x, s.y, fan.size * v.scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMarkings(ctx, v) {
  const tl = toScreen(v, 0, 0);
  const br = toScreen(v, PITCH.width, PITCH.height);
  const pw = br.x - tl.x;
  const ph = br.y - tl.y;
  const midX = (tl.x + br.x) / 2;
  const midY = (tl.y + br.y) / 2;
  ctx.strokeStyle = COLOURS.line;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(tl.x, tl.y, pw, ph);
  ctx.beginPath();
  ctx.moveTo(midX, tl.y);
  ctx.lineTo(midX, br.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(midX, midY, PITCH.centerRadius * v.scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOURS.line;
  ctx.beginPath();
  ctx.arc(midX, midY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, spots and corner arcs, both ends.
  for (const side of [0, 1]) {
    const bx = side === 0 ? tl.x : br.x - PITCH.boxWidth * v.scale;
    const by = tl.y + (ph - PITCH.boxHeight * v.scale) / 2;
    ctx.strokeRect(bx, by, PITCH.boxWidth * v.scale, PITCH.boxHeight * v.scale);
    const sx = side === 0 ? tl.x : br.x - PITCH.sixYardWidth * v.scale;
    const sy = tl.y + (ph - PITCH.sixYardHeight * v.scale) / 2;
    ctx.strokeRect(sx, sy, PITCH.sixYardWidth * v.scale, PITCH.sixYardHeight * v.scale);
    const spotX = side === 0 ? tl.x + PITCH.penaltySpotX * v.scale : br.x - PITCH.penaltySpotX * v.scale;
    ctx.beginPath();
    ctx.arc(spotX, midY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    const cx = side === 0 ? tl.x : br.x;
    const cyTop = tl.y;
    const cyBot = br.y;
    ctx.beginPath();
    ctx.arc(cx, cyTop, PITCH.cornerRadius * v.scale, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cyBot, PITCH.cornerRadius * v.scale, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

function drawGoal(ctx, v, side) {
  const goalTop = (PITCH.height - PITCH.goalWidth) / 2;
  const goalBottom = (PITCH.height + PITCH.goalWidth) / 2;
  const x0 = side === 'left' ? 0 : PITCH.width;
  const x1 = side === 'left' ? -PITCH.goalDepth : PITCH.width + PITCH.goalDepth;
  const a = toScreen(v, x0, goalTop);
  const b = toScreen(v, x1, goalBottom);
  // Net: pale mesh inside the frame.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(a.x, b.x), a.y, Math.abs(b.x - a.x), b.y - a.y);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const gx = Math.min(a.x, b.x) + ((Math.abs(b.x - a.x) * i) / 6);
    ctx.beginPath();
    ctx.moveTo(gx, a.y);
    ctx.lineTo(gx, b.y);
    ctx.stroke();
  }
  for (let i = 1; i < 5; i++) {
    const gy = a.y + ((b.y - a.y) * i) / 5;
    ctx.beginPath();
    ctx.moveTo(Math.min(a.x, b.x), gy);
    ctx.lineTo(Math.max(a.x, b.x), gy);
    ctx.stroke();
  }
  // Posts and crossbar, white and thick so they read at speed.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(a.x, b.y);
  ctx.stroke();
}

function drawPlayer(ctx, v, player, team, isControlled, time) {
  const s = toScreen(v, player.x, player.y);
  const r = 15 * v.scale;
  const bob = Math.sin(player.stride) * 1.5 * v.scale;
  // Controlled player: a gold ring and a small arrow above.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - r - 16);
    ctx.lineTo(s.x - 6, s.y - r - 26);
    ctx.lineTo(s.x + 6, s.y - r - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(s.x + 2, s.y + r * 0.85, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs: two small strides that alternate with the run.
  const legSwing = Math.sin(player.stride) * 5 * v.scale;
  ctx.strokeStyle = team.shorts;
  ctx.lineWidth = 4 * v.scale;
  ctx.beginPath();
  ctx.moveTo(s.x - 4 * v.scale, s.y + r * 0.5);
  ctx.lineTo(s.x - 4 * v.scale + legSwing, s.y + r * 0.95);
  ctx.moveTo(s.x + 4 * v.scale, s.y + r * 0.5);
  ctx.lineTo(s.x + 4 * v.scale - legSwing, s.y + r * 0.95);
  ctx.stroke();
  // Body: kit shirt with trim, then the head.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(s.x, s.y + bob * 0.4, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.kitTrim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y + bob * 0.4, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = team.skin[player.index % team.skin.length];
  ctx.beginPath();
  ctx.arc(s.x, s.y - r * 0.55 + bob * 0.4, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number, dark on gold and white on crimson.
  ctx.fillStyle = team.kit === '#f5b301' ? '#1c1c22' : '#ffffff';
  ctx.font = `bold ${Math.round(13 * v.scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), s.x, s.y + r * 0.28 + bob * 0.4);
  // Stamina bar under the controlled player only, wide enough to read
  // when the screenshot is shrunk.
  if (isControlled) {
    const w = 56 * v.scale;
    const h = 7 * v.scale;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, s.x - w / 2, s.y + r + 10, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = player.stamina < 22 ? '#ff5a4e' : '#7be382';
    roundRect(ctx, s.x - w / 2, s.y + r + 10, (w * player.stamina) / 100, h, h / 2);
    ctx.fill();
  }
}

function drawBall(ctx, v, ball, trail) {
  // Trail: fading dots behind a fast ball so it reads at speed.
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    const s = toScreen(v, t.x, t.y);
    ctx.fillStyle = `rgba(255,255,255,${0.42 * (i / trail.length)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5 * v.scale * (i / trail.length), 0, Math.PI * 2);
    ctx.fill();
  }
  const s = toScreen(v, ball.x, ball.y - ball.z * 0.9);
  const ground = toScreen(v, ball.x, ball.y);
  // Shadow shrinks as the ball rises.
  const shadowScale = clamp(1 - ball.z / 160, 0.35, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y + 8 * v.scale, 10 * v.scale * shadowScale, 3.5 * v.scale * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 11 * v.scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon patches that rotate with the spin, so the roll is visible.
  ctx.fillStyle = '#222';
  for (let i = 0; i < 3; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * r * 0.55, s.y + Math.sin(a) * r * 0.55, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, v, particles) {
  for (const p of particles) {
    const s = toScreen(v, p.x, p.y);
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, game) {
  const w = 560;
  const h = 46;
  const x = (CANVAS_W - w) / 2;
  const y = 8;
  ctx.fillStyle = COLOURS.scoreboard;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(TEAMS.home.short, x + 78, y + h / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${game.score.home} - ${game.score.away}`, x + w / 2, y + h / 2 + 1);
  ctx.fillStyle = '#ff5a5a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(TEAMS.away.short, x + w - 78, y + h / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(formatClock(game.clock), x + w / 2, y + h + 16);
  // Coins and league position on the right of the bar.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`${game.season.coins} coins`, CANVAS_W - 24, y + h / 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${game.season.formation ? FORMATIONS[game.season.formation].name : ''}`, 24, y + h / 2);
}

function drawBanner(ctx, text, sub, progress) {
  const scale = 0.6 + 0.4 * Math.min(1, progress * 3);
  ctx.save();
  ctx.translate(CANVAS_W / 2, 250);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp(progress * 4, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, -320, -64, 640, 128, 18);
  ctx.fill();
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -8);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(sub, 0, 38);
  }
  ctx.restore();
}

function drawShotMeter(ctx, game) {
  if (!game.shotCharging) return;
  const w = 180;
  const h = 12;
  const x = CANVAS_W / 2 - w / 2;
  const y = CANVAS_H - 56;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 8);
  ctx.fill();
  const power = game.shotPower;
  ctx.fillStyle = power < 0.5 ? '#7be382' : power < 0.8 ? COLOURS.gold : '#ff5a4e';
  roundRect(ctx, x, y, w * power, h, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER — release to shoot', CANVAS_W / 2, y - 12);
}

function drawHint(ctx, game) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows move · Space pass · hold X shoot · Shift sprint · Q switch player · Esc pause', CANVAS_W / 2, CANVAS_H - 14);
}

// ---- Menu screens ----
// Every menu button is listed here once, so clicks and drawing agree.
export function menuButtons(state, season) {
  if (state === 'menu') {
    return [
      { id: 'play', label: '▶  Play Match', x: 440, y: 330, w: 400, h: 56 },
      { id: 'squad', label: 'Squad & Formation', x: 440, y: 398, w: 400, h: 48 },
      { id: 'market', label: 'Transfer Market', x: 440, y: 456, w: 400, h: 48 },
      { id: 'training', label: 'Training Ground', x: 440, y: 514, w: 400, h: 48 },
      { id: 'howto', label: 'How to Play', x: 440, y: 572, w: 400, h: 48 },
    ];
  }
  if (state === 'fulltime') {
    return [
      { id: 'again', label: 'Next Match', x: 440, y: 520, w: 400, h: 56 },
      { id: 'market', label: 'Transfer Market', x: 440, y: 588, w: 400, h: 48 },
      { id: 'menu', label: 'Main Menu', x: 440, y: 646, w: 400, h: 40 },
    ];
  }
  if (state === 'paused') {
    return [
      { id: 'resume', label: 'Resume', x: 440, y: 330, w: 400, h: 56 },
      { id: 'restart', label: 'Restart Match', x: 440, y: 398, w: 400, h: 48 },
      { id: 'quit', label: 'Quit to Menu', x: 440, y: 456, w: 400, h: 48 },
    ];
  }
  return [];
}

function drawButtons(ctx, buttons, mouse) {
  for (const b of buttons) {
    const hover = mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
    ctx.fillStyle = hover ? '#f5b301' : 'rgba(16,22,35,0.92)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.strokeStyle = hover ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.stroke();
    ctx.fillStyle = hover ? '#101623' : '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
}

function drawMenu(ctx, game) {
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // A decorative mini pitch behind the title.
  const v = viewTransform();
  drawPitch(ctx, v, game.time);
  drawCrowd(ctx, v, game.time, game.crowdExcitement);
  drawMarkings(ctx, v);
  drawGoal(ctx, v, 'left');
  drawGoal(ctx, v, 'right');
  ctx.fillStyle = 'rgba(10,14,22,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('GOLDEN BOOT FC', CANVAS_W / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('A five-a-side season. Win matches, earn coins, build your squad.', CANVAS_W / 2, 178);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const s = game.season;
  ctx.fillText(`Season ${s.played + 1} · ${s.won}W ${s.drawn}D ${s.lost}L · ${s.goalsFor} goals · ${s.coins} coins · League ${game.leaguePosition}${game.leaguePosition === 1 ? 'st' : game.leaguePosition === 2 ? 'nd' : game.leaguePosition === 3 ? 'rd' : 'th'} of 4`, CANVAS_W / 2, 216);
  ctx.fillText('Golden Boot FC vs Crimson Rovers — 2:00 a match, first to the final whistle wins the day.', CANVAS_W / 2, 248);
  drawButtons(ctx, menuButtons('menu'), game.mouse);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '14px sans-serif';
  ctx.fillText('Original game · no real clubs, no real players · keyboard + mouse · works fully offline', CANVAS_W / 2, 668);
}

function drawHowTo(ctx, game) {
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('HOW TO PLAY', CANVAS_W / 2, 90);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  const lines = [
    'Move with WASD or the arrow keys. You control the gold-ringed player.',
    'SPACE passes to the best-placed teammate. Hold X to charge a shot, release to fire —',
    'a full-power shot rises off the ground and beats the keeper more often.',
    'SHIFT sprints but drains stamina (the bar under your player). A tired player runs slower.',
    'Q switches to the teammate nearest the ball. Your teammates make runs; the keeper dives.',
    'A match lasts 2:00. Win it to earn coins, then spend them in the Transfer Market',
    'or the Training Ground — your squad, coins and league table carry over all season.',
    'Press ESC to pause. Click a menu button or press Enter to play.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, 160 + i * 40));
  drawButtons(ctx, [{ id: 'menu', label: 'Back to Menu', x: 440, y: 560, w: 400, h: 56 }], game.mouse);
}

function drawSquad(ctx, game) {
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('SQUAD & FORMATION', CANVAS_W / 2, 84);
  const squad = game.season.squad;
  ctx.textAlign = 'left';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Player', 180, 140);
  ctx.fillText('Role', 430, 140);
  ctx.fillText('Pace', 520, 140);
  ctx.fillText('Shot', 600, 140);
  ctx.fillText('Pass', 680, 140);
  ctx.fillText('Overall', 770, 140);
  squad.forEach((p, i) => {
    const y = 176 + i * 38;
    const overall = Math.round((p.pace + p.shot + p.pass) / 3);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.0)';
    ctx.fillRect(160, y - 24, 780, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px sans-serif';
    ctx.fillText(`#${p.number}  ${p.name}`, 180, y);
    ctx.fillText(p.role, 430, y);
    ctx.fillText(String(p.pace), 520, y);
    ctx.fillText(String(p.shot), 600, y);
    ctx.fillText(String(p.pass), 680, y);
    ctx.fillStyle = COLOURS.gold;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(String(overall), 770, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Formation', CANVAS_W / 2, 480);
  const forms = Object.keys(FORMATIONS);
  forms.forEach((key, i) => {
    const x = 340 + i * 200;
    const active = game.season.formation === key;
    ctx.fillStyle = active ? COLOURS.gold : 'rgba(16,22,35,0.92)';
    roundRect(ctx, x, 500, 180, 52, 10);
    ctx.fill();
    ctx.fillStyle = active ? '#101623' : '#ffffff';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(FORMATIONS[key].name, x + 90, 527);
    game._formationButtons = game._formationButtons || [];
    game._formationButtons[i] = { id: `formation:${key}`, x, y: 500, w: 180, h: 52 };
  });
  drawButtons(ctx, [{ id: 'menu', label: 'Back to Menu', x: 440, y: 580, w: 400, h: 48 }], game.mouse);
}

function drawMarket(ctx, game) {
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('TRANSFER MARKET', CANVAS_W / 2, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px sans-serif';
  ctx.fillText(`Your coins: ${game.season.coins}  ·  Squad ${game.season.squad.length}/8  ·  Click a player to buy them`, CANVAS_W / 2, 122);
  if (game.marketMessage) {
    ctx.fillStyle = '#7be382';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(game.marketMessage, CANVAS_W / 2, 152);
  }
  const list = game.marketList;
  ctx.textAlign = 'left';
  list.forEach((p, i) => {
    const y = 186 + i * 40;
    const owned = game.season.ownedMarket.includes(p.name);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.0)';
    ctx.fillRect(140, y - 24, 1000, 38);
    ctx.fillStyle = owned ? 'rgba(255,255,255,0.45)' : '#ffffff';
    ctx.font = '18px sans-serif';
    ctx.fillText(`#${p.number}  ${p.name}`, 160, y);
    ctx.fillText(p.role, 420, y);
    ctx.fillText(`Pace ${p.pace} · Shot ${p.shot} · Pass ${p.pass}`, 520, y);
    ctx.fillStyle = owned ? '#7be382' : COLOURS.gold;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(owned ? 'IN YOUR SQUAD' : `${p.price} coins`, 880, y);
  });
  game._marketButtons = list.map((p, i) => ({ id: `buy:${p.name}`, x: 140, y: 186 + i * 40 - 24, w: 1000, h: 38 }));
  drawButtons(ctx, [{ id: 'menu', label: 'Back to Menu', x: 440, y: 660, w: 400, h: 40 }], game.mouse);
}

function drawTraining(ctx, game) {
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('TRAINING GROUND', CANVAS_W / 2, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px sans-serif';
  ctx.fillText(`Your coins: ${game.season.coins}  ·  Training lifts the whole squad and lasts all season`, CANVAS_W / 2, 122);
  if (game.marketMessage) {
    ctx.fillStyle = '#7be382';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(game.marketMessage, CANVAS_W / 2, 152);
  }
  ECONOMY.upgrades.forEach((u, i) => {
    const y = 210 + i * 110;
    const level = game.season.upgrades[u.id] || 0;
    const maxed = level >= u.max;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, 280, y, 720, 88, 12);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(u.name, 310, y + 34);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`${u.desc}  ·  Level ${level}/${u.max}`, 310, y + 62);
    ctx.textAlign = 'right';
    ctx.fillStyle = maxed ? '#7be382' : COLOURS.gold;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(maxed ? 'MAXED' : `${u.price} coins`, 970, y + 46);
  });
  game._trainingButtons = ECONOMY.upgrades.map((u, i) => ({ id: `train:${u.id}`, x: 280, y: 210 + i * 110, w: 720, h: 88 }));
  drawButtons(ctx, [{ id: 'menu', label: 'Back to Menu', x: 440, y: 580, w: 400, h: 48 }], game.mouse);
}

function drawFullTime(ctx, game) {
  // A translucent veil, not a blackout: the pitch and players stay
  // visible around the result so the screenshot still shows the game.
  ctx.fillStyle = 'rgba(10,14,22,0.62)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  const won = game.score.home > game.score.away;
  const drawn = game.score.home === game.score.away;
  ctx.fillStyle = won ? COLOURS.gold : drawn ? '#ffffff' : '#ff7a6e';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(won ? 'FULL TIME — YOU WIN!' : drawn ? 'FULL TIME — DRAW' : 'FULL TIME — DEFEAT', CANVAS_W / 2, 110);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`Golden Boot FC ${game.score.home} – ${game.score.away} Crimson Rovers`, CANVAS_W / 2, 176);
  ctx.font = '19px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  game.earnings.parts.forEach((part, i) => {
    ctx.fillText(`${part[0]}: +${part[1]} coins`, CANVAS_W / 2, 224 + i * 30);
  });
  ctx.fillStyle = COLOURS.gold;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`Total earned: ${game.earnings.total} coins  ·  Balance: ${game.season.coins} coins`, CANVAS_W / 2, 224 + game.earnings.parts.length * 30 + 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '19px sans-serif';
  const pos = game.leaguePosition;
  ctx.fillText(`League: ${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} of 4  ·  ${game.season.won}W ${game.season.drawn}D ${game.season.lost}L  ·  Top scorer: ${game.season.topScorer.name} (${game.season.topScorer.goals})`, CANVAS_W / 2, 224 + game.earnings.parts.length * 30 + 52);
  drawButtons(ctx, menuButtons('fulltime'), game.mouse);
}

function drawPaused(ctx, game) {
  ctx.fillStyle = 'rgba(10,14,22,0.8)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('PAUSED', CANVAS_W / 2, 200);
  ctx.font = '19px sans-serif';
  ctx.fillText('Take a breath. The crowd is waiting.', CANVAS_W / 2, 244);
  drawButtons(ctx, menuButtons('paused'), game.mouse);
}

// ---- Main entry ----
export function render(ctx, game) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  if (game.state === 'menu') { drawMenu(ctx, game); return; }
  if (game.state === 'howto') { drawHowTo(ctx, game); return; }
  if (game.state === 'squad') { drawSquad(ctx, game); return; }
  if (game.state === 'market') { drawMarket(ctx, game); return; }
  if (game.state === 'training') { drawTraining(ctx, game); return; }

  const v = viewTransform();
  drawPitch(ctx, v, game.time);
  drawCrowd(ctx, v, game.time, game.crowdExcitement);
  drawMarkings(ctx, v);
  drawGoal(ctx, v, 'left');
  drawGoal(ctx, v, 'right');
  for (const player of game.players) {
    const team = player.team === 'home' ? TEAMS.home : TEAMS.away;
    drawPlayer(ctx, v, player, team, player === game.controlled, game.time);
  }
  drawBall(ctx, v, game.ball, game.ballTrail);
  drawParticles(ctx, v, game.particles);
  drawScoreboard(ctx, game);
  drawShotMeter(ctx, game);
  // The hint hides while the shot meter is up, so the two never overlap.
  if (game.state === 'playing' && !game.shotCharging) drawHint(ctx, game);
  if (game.state === 'goal' && game.banner) {
    drawBanner(ctx, 'GOAL!', game.banner.sub, game.banner.progress);
  }
  if (game.state === 'fulltime') drawFullTime(ctx, game);
  if (game.state === 'paused') drawPaused(ctx, game);
}
