// Histogram values are categorical labels or the lower edge of a numeric bin.
export const variables = {
  ruleDepth: ["Rule depth", o => o.ruleDepth],
  offspringCost: ["Offspring cost (%)", o => o.offspringCost],
  offspringCount: ["Offspring created", o => o.offspringCount],
  attack: ["Attack", o => o.attack],
  defense: ["Defense", o => o.defense],
  movement: ["Movement (px/cycle)", o => o.movement],
  perception: ["Perception", o => o.perception],
  hunger: ["Hunger Point (%)", o => o.hungerPoint],
  vitality: ["Starting vitality", o => o.startingVitality],
  food: ["Food at death or finish", o => o.death?.food ?? o.storedFood],
  storedMeals: ["Stored food eaten", o => o.ruleCounts["eat-stored"] ?? 0],
  foragedMeals: ["Foraged food eaten", o => o.ruleCounts["eat-fresh"]],
  age: ["Lifespan (cycles)", o => Math.floor(o.age / 100) * 100, 100],
  mass: ["Body mass", o => o.body.mass.toFixed(4)],
  radius: ["Sensing radius (px)", o => o.perceptionRadius],
  lifetimeDistance: ["Lifetime distance (px)", o => Math.floor(o.lifetimeDistance / 100) * 100, 100],
  capacity: ["Storage capacity", o => o.storageCapacity],
  color: ["Body color", o => o.colorLabel],
};

export function orderCounts(oobs) {
  const counts = {};
  for (const oob of oobs) {
    const key = oob.ruleOrderKey;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

const LIMIT = 12;

// Only the best twelve candidates for each end need to cross the worker boundary.
function consider(list, candidate, compare, limit = LIMIT) {
  if (list.length === limit && compare(candidate, list[limit - 1]) >= 0) return;
  const index = list.findIndex(item => compare(candidate, item) < 0);
  if (index < 0) list.push(candidate);
  else list.splice(index, 0, candidate);
  if (list.length > limit) list.pop();
}

function survivalRank(a, b, direction) {
  return direction * (a.age - b.age) || (a.run ?? 0) - (b.run ?? 0) || a.soul - b.soul;
}

export function summarizeWorld(world, { includeInQuants = true } = {}) {
  let firstCycle = Infinity, longestLife = 0;
  function samples(oobs) {
    return oobs.map(o => Object.fromEntries(
      Object.entries(variables).map(([key, [, read]]) => [key, read(o)])));
  }
  const ruleCycles = {}, top = [], bottom = [];
  for (const oob of world.oobs) {
    if (oob.death) firstCycle = Math.min(firstCycle, oob.death.cycle);
    longestLife = Math.max(longestLife, oob.age);
    if (includeInQuants) {
      ruleCycles[oob.ruleOrderKey] = (ruleCycles[oob.ruleOrderKey] ?? 0) + oob.age;
      consider(top, oob, (a, b) => survivalRank(a, b, -1));
      if (oob.death) consider(bottom, oob, (a, b) => survivalRank(a, b, 1));
    }
  }
  const seeds = world.seedWinners ? structuredClone(world.seedWinners) : null;
  return {
    first: samples(world.oobs.filter(o => o.death?.cycle === firstCycle)),
    longest: samples(world.oobs.filter(o => o.age === longestLife)),
    ruleCycles, top: structuredClone(top), bottom: structuredClone(bottom), seeds,
  };
}

export function emptySession() {
  return { completed: 0, longest: {}, first: {}, ruleCycles: {}, top: [], bottom: [], returningSurvivors: [] };
}

function rankSurvivors(a, b) {
  return b.survivalRecord.runs - a.survivalRecord.runs ||
    b.survivalRecord.cycles - a.survivalRecord.cycles || a.run - b.run || a.soul - b.soul;
}

function recordSeed(session, winner) {
  const previous = winner.survivalRecord;
  const survivalRecord = {
    id: previous?.id ?? session.completed + "/" + winner.soul,
    runs: (previous?.runs ?? 0) + 1,
    cycles: (previous?.cycles ?? 0) + winner.age,
  };
  const seed = { ...winner, run: session.completed, survivalRecord };
  updateSurvivorBoard(session.returningSurvivors, seed);
  return seed;
}

export function updateSurvivorBoard(board, seed) {
  if (seed.survivalRecord.runs < 2) return;
  const index = board.findIndex(oob => oob.survivalRecord.id === seed.survivalRecord.id);
  if (index >= 0) {
    if (rankSurvivors(seed, board[index]) >= 0) return;
    board.splice(index, 1);
  }
  consider(board, seed, rankSurvivors, 120);
}

export function addResult(session, result, { includeInQuants = true } = {}) {
  session.completed++;
  for (const group of ["longest", "first"]) {
    for (const sample of result[group]) {
      for (const [key, value] of Object.entries(sample)) {
        const counts = session[group][key] ??= {};
        counts[value] = (counts[value] ?? 0) + 1;
      }
    }
  }
  if (includeInQuants) {
    for (const [key, cycles] of Object.entries(result.ruleCycles)) {
      session.ruleCycles[key] = (session.ruleCycles[key] ?? 0) + cycles;
    }
    for (const [group, direction] of [["top", -1], ["bottom", 1]]) {
      for (const oob of result[group]) {
        consider(session[group], { ...oob, run: session.completed }, (a, b) => survivalRank(a, b, direction));
      }
    }
  }
  return result.seeds?.map(winner => recordSeed(session, winner)) ?? [];
}

export function rankRules(totals) {
  const top = [], bottom = [];
  for (const entry of Object.entries(totals)) {
    consider(top, entry, (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    consider(bottom, entry, (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  }
  return { top, bottom };
}
