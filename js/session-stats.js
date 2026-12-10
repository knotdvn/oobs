// Histogram values are categorical labels or the lower edge of a numeric bin.
export const variables = {
  attack: ["Attack", o => o.attack],
  defense: ["Defense", o => o.defense],
  movement: ["Movement (px/cycle)", o => o.movement],
  perception: ["Perception", o => o.perception],
  hunger: ["Hunger Point (%)", o => o.hungerPoint],
  vitality: ["Starting vitality", o => o.startingVitality],
  food: ["Food held at death", o => o.death.food],
  storedMeals: ["Stored food eaten", o => o.ruleCounts["eat-stored"]],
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
function consider(list, candidate, compare) {
  if (list.length === LIMIT && compare(candidate, list[LIMIT - 1]) >= 0) return;
  const index = list.findIndex(item => compare(candidate, item) < 0);
  if (index < 0) list.push(candidate);
  else list.splice(index, 0, candidate);
  if (list.length > LIMIT) list.pop();
}

function survivalRank(a, b, direction) {
  return direction * (a.age - b.age) || (a.run ?? 0) - (b.run ?? 0) || a.soul - b.soul;
}

export function summarizeWorld(world) {
  const cycles = world.oobs.map(o => o.death.cycle);
  function samples(oobs) {
    return oobs.map(o => Object.fromEntries(
      Object.entries(variables).map(([key, [, read]]) => [key, read(o)])));
  }
  const firstCycle = Math.min(...cycles), lastCycle = Math.max(...cycles);
  const ruleCycles = {}, top = [], bottom = [];
  for (const oob of world.oobs) {
    ruleCycles[oob.ruleOrderKey] = (ruleCycles[oob.ruleOrderKey] ?? 0) + oob.age;
    consider(top, oob, (a, b) => survivalRank(a, b, -1));
    consider(bottom, oob, (a, b) => survivalRank(a, b, 1));
  }
  return {
    first: samples(world.oobs.filter(o => o.death.cycle === firstCycle)),
    longest: samples(world.oobs.filter(o => o.death.cycle === lastCycle)),
    ruleCycles, top: structuredClone(top), bottom: structuredClone(bottom),
  };
}

export function emptySession() {
  return { completed: 0, longest: {}, first: {}, ruleCycles: {}, top: [], bottom: [] };
}

export function addResult(session, result) {
  session.completed++;
  for (const group of ["longest", "first"]) {
    for (const sample of result[group]) {
      for (const [key, value] of Object.entries(sample)) {
        const counts = session[group][key] ??= {};
        counts[value] = (counts[value] ?? 0) + 1;
      }
    }
  }
  for (const [key, cycles] of Object.entries(result.ruleCycles)) {
    session.ruleCycles[key] = (session.ruleCycles[key] ?? 0) + cycles;
  }
  for (const [group, direction] of [["top", -1], ["bottom", 1]]) {
    for (const oob of result[group]) {
      consider(session[group], { ...oob, run: session.completed }, (a, b) => survivalRank(a, b, direction));
    }
  }
}

export function rankRules(totals) {
  const top = [], bottom = [];
  for (const entry of Object.entries(totals)) {
    consider(top, entry, (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    consider(bottom, entry, (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  }
  return { top, bottom };
}
