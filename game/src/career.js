// Golden Boot FC — career.js
// The season around the matches: coins, the transfer market, training
// upgrades and the league table. Everything persists in localStorage, so
// a squad built over several matches carries over — the season is the
// game's carry-over system, and a match is never just one game.

import { ECONOMY, LEAGUE_TEAMS, MARKET_PLAYERS, HOME_SQUAD } from './config.js';
import { mulberry32, range } from './random.js';

const SAVE_KEY = 'golden-boot-fc-season-v1';

export function defaultSeason() {
  return {
    coins: 250,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    // Squad holds player specs; the match builds players from these.
    squad: HOME_SQUAD.map((p) => ({ ...p })),
    ownedMarket: [],
    upgrades: { boots: 0, finishing: 0, vision: 0 },
    formation: 'balanced',
    // League table: points, played, goals for/against per team.
    table: LEAGUE_TEAMS.map((name) => ({ name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 })),
    topScorer: { name: 'Nia Solberg', goals: 0 },
  };
}

export function loadSeason() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSeason();
    const saved = JSON.parse(raw);
    if (!isValidSeason(saved)) return defaultSeason();
    const fresh = defaultSeason();
    return { ...fresh, ...saved, upgrades: { ...fresh.upgrades, ...(saved.upgrades || {}) } };
  } catch {
    return defaultSeason();
  }
}

// A saved season is only trusted when its shape is whole: a known
// formation, a squad of at least five players with numeric ratings, and
// a table holding all four league teams. Anything else is a corrupt or
// stale save, and the game starts a fresh season instead of freezing.
function isValidSeason(saved) {
  if (!saved || typeof saved !== 'object') return false;
  if (saved.formation && !['balanced', 'attacking', 'defensive'].includes(saved.formation)) return false;
  if (!Array.isArray(saved.squad) || saved.squad.length < 5) return false;
  for (const p of saved.squad) {
    if (!p || typeof p.name !== 'string' || typeof p.role !== 'string') return false;
    if (![p.pace, p.shot, p.pass].every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
  }
  if (!Array.isArray(saved.table) || saved.table.length !== 4) return false;
  for (const name of LEAGUE_TEAMS) {
    if (!saved.table.some((t) => t && t.name === name)) return false;
  }
  return true;
}

export function saveSeason(season) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(season));
  } catch {
    // Private mode or a full store: the season still plays, it just
    // does not persist.
  }
}

export function resetSeason() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch { /* ignore */ }
  return defaultSeason();
}

// Coins earned from a finished match, with the reason for each part so
// the full-time screen can show the breakdown.
export function matchEarnings(homeGoals, awayGoals) {
  const parts = [];
  if (homeGoals > awayGoals) parts.push(['Win', ECONOMY.winCoins]);
  else if (homeGoals === awayGoals) parts.push(['Draw', ECONOMY.drawCoins]);
  else parts.push(['Played', ECONOMY.lossCoins]);
  if (homeGoals > 0) parts.push([`${homeGoals} goal${homeGoals > 1 ? 's' : ''}`, homeGoals * ECONOMY.goalCoins]);
  if (awayGoals === 0) parts.push(['Clean sheet', ECONOMY.cleanSheetCoins]);
  const total = parts.reduce((sum, [, coins]) => sum + coins, 0);
  return { parts, total };
}

// Apply a finished match to the season: record, table, coins, scorer.
export function applyMatchResult(season, homeGoals, awayGoals, scorerName) {
  const earnings = matchEarnings(homeGoals, awayGoals);
  season.coins += earnings.total;
  season.played += 1;
  season.goalsFor += homeGoals;
  season.goalsAgainst += awayGoals;
  if (homeGoals > awayGoals) season.won += 1;
  else if (homeGoals === awayGoals) season.drawn += 1;
  else season.lost += 1;
  if (scorerName && homeGoals > 0) {
    if (season.topScorer.name === scorerName) season.topScorer.goals += homeGoals;
    else if (homeGoals > season.topScorer.goals) season.topScorer = { name: scorerName, goals: homeGoals };
  }
  const homeRow = season.table.find((t) => t.name === 'Golden Boot FC');
  const awayRow = season.table.find((t) => t.name === 'Crimson Rovers');
  recordTableResult(homeRow, awayRow, homeGoals, awayGoals);
  // Simulate the other fixture of the round so the table moves.
  simulateOtherFixture(season);
  saveSeason(season);
  return earnings;
}

function recordTableResult(a, b, goalsA, goalsB) {
  a.played += 1;
  b.played += 1;
  a.gf += goalsA;
  a.ga += goalsB;
  b.gf += goalsB;
  b.ga += goalsA;
  if (goalsA > goalsB) {
    a.won += 1;
    b.lost += 1;
    a.points += 3;
  } else if (goalsA === goalsB) {
    a.drawn += 1;
    b.drawn += 1;
    a.points += 1;
    b.points += 1;
  } else {
    a.lost += 1;
    b.won += 1;
    b.points += 3;
  }
}

// Harbour Lights vs Northgate United, simulated with a seeded draw so a
// season replays the same way from the same start.
export function simulateOtherFixture(season) {
  const rng = mulberry32(1000 + season.played * 77);
  const a = season.table.find((t) => t.name === 'Harbour Lights');
  const b = season.table.find((t) => t.name === 'Northgate United');
  const goalsA = Math.floor(range(rng, 0, 3.99));
  const goalsB = Math.floor(range(rng, 0, 3.99));
  recordTableResult(a, b, goalsA, goalsB);
}

export function sortedTable(season) {
  return [...season.table].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
}

export function leaguePosition(season) {
  return sortedTable(season).findIndex((t) => t.name === 'Golden Boot FC') + 1;
}

// Market: players not yet owned, with their price and rating.
export function marketList(season) {
  return MARKET_PLAYERS.filter((p) => !season.ownedMarket.includes(p.name));
}

export function buyPlayer(season, name) {
  const player = MARKET_PLAYERS.find((p) => p.name === name);
  if (!player) return { ok: false, reason: 'No such player.' };
  if (season.ownedMarket.includes(name)) return { ok: false, reason: 'Already in your squad.' };
  if (season.coins < player.price) return { ok: false, reason: 'Not enough coins — win matches to earn more.' };
  if (season.squad.length >= 8) return { ok: false, reason: 'Squad is full (8 players). Sell one first.' };
  season.coins -= player.price;
  season.ownedMarket.push(name);
  season.squad.push({ ...player });
  saveSeason(season);
  return { ok: true, reason: `${player.name} joined Golden Boot FC.` };
}

export function sellPlayer(season, name) {
  const index = season.squad.findIndex((p) => p.name === name);
  if (index < 0) return { ok: false, reason: 'Not in your squad.' };
  const player = season.squad[index];
  if (season.squad.length <= 5) return { ok: false, reason: 'You need five players to field a team.' };
  const market = MARKET_PLAYERS.find((p) => p.name === name);
  const refund = market ? Math.floor(market.price / 2) : 100;
  season.coins += refund;
  season.squad.splice(index, 1);
  season.ownedMarket = season.ownedMarket.filter((n) => n !== name);
  saveSeason(season);
  return { ok: true, reason: `${name} sold for ${refund} coins.` };
}

export function buyUpgrade(season, id) {
  const upgrade = ECONOMY.upgrades.find((u) => u.id === id);
  if (!upgrade) return { ok: false, reason: 'No such training.' };
  if ((season.upgrades[id] || 0) >= upgrade.max) return { ok: false, reason: 'Already at the top level.' };
  if (season.coins < upgrade.price) return { ok: false, reason: 'Not enough coins — win matches to earn more.' };
  season.coins -= upgrade.price;
  season.upgrades[id] = (season.upgrades[id] || 0) + 1;
  for (const player of season.squad) {
    player[upgrade.stat] = Math.min(99, player[upgrade.stat] + upgrade.amount);
  }
  saveSeason(season);
  return { ok: true, reason: `${upgrade.name} level ${season.upgrades[id]}: ${upgrade.desc}.` };
}

// Squad ratings with upgrades applied, for the team sheet.
export function squadRatings(season) {
  return season.squad.map((p) => ({
    ...p,
    overall: Math.round((p.pace + p.shot + p.pass) / 3),
  }));
}
