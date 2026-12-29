import { efficiencyMetrics } from "./efficiency.js";
import { entrants } from "./chronicle.js";

// Histogram values are categorical labels or the lower edge of a numeric bin.
export const variables = {
  settlementDistance: ["Settlement distance (px)", o => o.settlementDistance],
  returnLoad: ["Return load", o => o.returnLoad],
  travelReserve: ["Travel reserve", o => o.travelReserve],
  ruleDepth: ["Rule depth", o => o.ruleDepth],
  offspringCost: ["Offspring cost (%)", o => o.offspringCost],
  kills: ["Oobs killed", o => o.kills],
  offspringCount: ["Offspring created", o => o.offspringCount],
  attack: ["Attack", o => o.attack],
  defense: ["Defense", o => o.defense],
  movement: ["Movement (px/cycle)", o => o.movement],
  perception: ["Perception", o => o.perception],
  hunger: ["Hunger Point (%)", o => o.hungerPoint],
  vitality: ["Starting vitality", o => o.startingVitality],
  food: ["Food at death or finish", o => o.death?.food ?? o.storedFood],
  storedMeals: ["Stored food eaten", o => o.ruleCounts["eat-stored"] ?? 0],
  foragedMeals: ["Foraged food eaten", o => o.foragedMeals],
  age: ["Lifespan (cycles)", o => Math.floor(o.age / 100) * 100, 100],
  mass: ["Body mass", o => o.body.mass.toFixed(4)],
  radius: ["Sensing radius (px)", o => o.perceptionRadius],
  lifetimeDistance: ["Lifetime distance (px)", o => Math.floor(o.lifetimeDistance / 100) * 100, 100],
  capacity: ["Storage capacity", o => o.storageCapacity],
  color: ["Body color", o => o.colorLabel],
  ...efficiencyMetrics,
};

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
  const ruleCycles = {}, top = [], bottom = [];
  if (includeInQuants) {
    for (const oob of world.oobs) {
      ruleCycles[oob.ruleOrderKey] = (ruleCycles[oob.ruleOrderKey] ?? 0) + oob.age;
      consider(top, oob, (a, b) => survivalRank(a, b, -1));
      if (oob.death && oob.startingVitality > 0) consider(bottom, oob, (a, b) => survivalRank(a, b, 1));
    }
  }
  const seeds = world.seedWinners ? structuredClone(world.seedWinners) : null;
  return {
    entrants: entrants(world), ruleCycles, top: structuredClone(top), bottom: structuredClone(bottom), seeds,
  };
}

export function emptySession() {
  return { completed: 0, ruleCycles: {}, top: [], bottom: [], returningSurvivors: [] };
}

function rankSurvivors(a, b) {
  return b.survivalRecord.runs - a.survivalRecord.runs ||
    b.survivalRecord.cycles - a.survivalRecord.cycles || a.run - b.run || a.soul - b.soul;
}

function recordSeed(session, winner, run) {
  const previous = winner.survivalRecord;
  const survivalRecord = {
    id: previous?.id ?? run + "/" + winner.soul,
    runs: (previous?.runs ?? 0) + 1,
    cycles: (previous?.cycles ?? 0) + winner.age,
  };
  const seed = { ...winner, run, survivalRecord, dynasty: winner.dynasty ?? run + "/" + winner.founderSoul };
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

export function addResult(session, result, { includeInQuants = true, existingRun } = {}) {
  const run = existingRun ?? ++session.completed;
  if (includeInQuants) {
    for (const [key, cycles] of Object.entries(result.ruleCycles)) {
      session.ruleCycles[key] = (session.ruleCycles[key] ?? 0) + cycles;
    }
    for (const [group, direction] of [["top", -1], ["bottom", 1]]) {
      for (const oob of result[group]) {
        consider(session[group], { ...oob, run }, (a, b) => survivalRank(a, b, direction));
      }
    }
  }
  return result.seeds?.map(winner => recordSeed(session, winner, run)) ?? [];
}

export function rankRules(totals) {
  const top = [], bottom = [];
  for (const entry of Object.entries(totals)) {
    consider(top, entry, (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    consider(bottom, entry, (a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  }
  return { top, bottom };
}

// Use the same bins as the chart, including its adaptive numeric ranges.
export function distributionInsight(label, counts) {
  if (!counts.length) return "No ranked survivors yet. An Oob must qualify twice to enter this distribution.";
  const total = counts.reduce((sum, [,n]) => sum + n, 0);
  const peak = Math.max(...counts.map(([,n]) => n));
  const modes = counts.filter(([,n]) => n === peak).map(([value]) => value);
  const share = (100 * peak / total).toFixed(1) + "%";
  if (total === 1) return "Only one survivor is ranked. Its " + label.toLowerCase() + " value is " + modes[0] + ".";
  if (counts.length === 1) return "All " + total + " ranked survivors in this group share the same " + label.toLowerCase() + " category (" + modes[0] + ").";
  if (modes.length === counts.length) return label + " is evenly distributed across " + counts.length + " categories, with " + peak + " in each.";
  const top = modes.length === 1 ? modes[0] + " was most common" :
    modes.slice(0,3).join(", ") + (modes.length > 3 ? " and " + (modes.length-3) + " others" : "") + " tied for first";
  const lines = [top + " with " + peak + " of " + total + " survivors (" + share + (modes.length > 1 ? " each)." : ").")];
  if (counts.length > 2 && counts.every(([value]) => /^\d+(?:\.\d+)?(?:–\d+)?$/.test(value))) {
    let cumulative = 0;
    const middle = [];
    for (const [value,n] of counts) {
      if (cumulative < Math.floor(total/2)+1 && cumulative+n >= Math.ceil(total/2)) middle.push(value);
      cumulative += n;
    }
    lines.push(middle.length === 1 ? "The middle of the distribution falls at " + middle[0] + "." :
      "The two middle observations fall at " + middle.join(" and ") + ".");
  }
  return lines.join(" ");
}
