import { efficiencyTotals } from "./efficiency.js";
import { patterns } from "./survivor-patterns.js";
import { RULE_WORDS } from "./rules.js";

const fmt = n => n.toLocaleString();
const traits = { attack: "attack", defense: "defense", movement: "movement", perception: "perception", ruleDepth: "rule depth", hungerPoint: "hunger point", offspringCost: "offspring cost" };
const traitRange = key => ({hungerPoint:100, offspringCost:25, ruleDepth:12}[key] ?? 9);
const count = (map, key) => map[key] = (map[key] ?? 0) + 1;
const top = rows => rows.sort((a, b) => b[1] - a[1])[0];

// Workers send one histogram and the IDs of returning families, never a full population.
export function entrants(world) {
  const rules = {}, families = new Set();
  for (let i = 0; i < world.startingPopulation; i++) {
    const founder = world.oobs[i];
    count(rules, founder.ruleOrder[0]);
    if (founder.dynasty) families.add(founder.dynasty);
  }
  return { rules, families: [...families], cycles: world.cycle, efficiency: efficiencyTotals(world.oobs) };
}

export function observation(run, start, winners) {
  const rules = {}, families = new Map(), means = {};
  for (const o of winners) {
    count(rules, o.ruleOrder[0]);
    families.set(o.dynasty, o.founderName);
    for (const key of Object.keys(traits)) means[key] = (means[key] ?? 0) + o[key] / winners.length;
  }
  return { run, start, rules, families, means, patterns: patterns(winners) };
}

export function lift(history, narrative = false) {
  const rows = {};
  for (const { start, rules } of history) {
    const slots = Object.values(rules).reduce((a,b) => a+b, 0);
    if (!slots) continue;
    const total = Object.values(start.rules).reduce((a,b) => a+b, 0);
    for (const [key, n] of Object.entries(start.rules)) {
      const row = rows[key] ??= { key, expected: 0, wins: 0 };
      row.expected += slots * n / total;
      row.wins += rules[key] ?? 0;
    }
  }
  const best = Object.values(rows).filter(r => r.expected >= 1 && r.wins)
    .sort((a,b) => b.wins / b.expected - a.wins / a.expected)[0];
  if (!best) return narrative ? "" : "Waiting for enough qualifying places to compare first rules.";
  if (narrative) return "Oobs prioritizing " + RULE_WORDS[best.key] + " claimed " + fmt(best.wins) +
    " qualifying places, compared with " + best.expected.toFixed(1) + " expected from their share of founders.";
  return RULE_WORDS[best.key] + " first took " + fmt(best.wins) + " places against " +
    best.expected.toFixed(1) + " expected from its share of founders in each world (" +
    (best.wins / best.expected).toFixed(2) + "×). This measures representation, not causation.";
}

function familyLeaders(history) {
  const board = new Map();
  for (const { start, families } of history) {
    for (const id of new Set([...start.families, ...families.keys()])) {
      const row = board.get(id) ?? { id, appearances: 0, wins: 0 };
      row.appearances++;
      if (families.has(id)) {
        row.name = families.get(id);
        row.wins++;
      }
      board.set(id, row);
    }
  }
  return [...board.values()].filter(row => row.wins > 1)
    .sort((a,b) => b.wins - a.wins || a.appearances - b.appearances).slice(0,3);
}

export function dynasties(history) {
  const leaders = familyLeaders(history);
  if (!leaders.length) return "No family has qualified in two worlds yet.";
  return "Returning families by qualifying worlds / worlds entered, counting clones together. " +
    leaders.map(r => r.name + " [" + r.id + "] " + r.wins + "/" + r.appearances).join(" · ");
}

function traitChanges(history) {
  const runs = history.filter(r => r.families.size);
  const size = Math.min(10, Math.floor(runs.length / 2));
  if (!size) return { size, changes: [] };
  const mean = (set, key) => set.reduce((sum, r) => sum + r.means[key], 0) / size;
  const changes = Object.entries(traits).map(([key,label]) => {
    const before = mean(runs.slice(0,size), key), after = mean(runs.slice(-size), key);
    return { label, before, after, delta: Math.abs(after-before) / traitRange(key) };
  }).sort((a,b) => b.delta - a.delta);
  return { size, changes };
}

export function trend(history) {
  const { size, changes } = traitChanges(history);
  if (!size) return "Trait comparisons need two worlds with qualifying survivors.";
  if (changes[0].delta < .0001) return "The seven average survivor traits were unchanged between the two groups.";
  const strongest = changes[0];
  return "Average " + strongest.label + (strongest.after > strongest.before ? " rose" : " fell") +
    " the most relative to its range. First vs latest " + size + (size === 1 ? " qualifying world. " : " qualifying worlds. ") +
    changes.slice(0,3).map(c => c.label + " " + c.before.toFixed(1) + " → " + c.after.toFixed(1)).join(" · ") + ".";
}

// Automatic stories require a material change or a returning family.
// Commands can still show exact figures for small or quiet samples.
export function retrospective(history) {
  const { size, changes } = traitChanges(history);
  const lead = changes[0];
  const family = familyLeaders(history)[0];
  const stories = {};
  if (size >= 5 && lead.delta >= .1) {
    const unit = ["hunger point", "offspring cost"].includes(lead.label) ? "%" : "";
    stories.evolution = "The early and recent survivors differed most in " + lead.label +
      " relative to its range. Among qualifiers, the average " + (lead.after > lead.before ? "rose" : "fell") +
      " from " + lead.before.toFixed(1) + unit + " in the first " + size +
      " qualifying worlds to " + lead.after.toFixed(1) + unit + " in the latest " + size + ".";
  }
  if (family?.wins >= 3) {
    const missed = family.appearances - family.wins;
    stories.dynasty = family.name + "’s family qualified in " +
      (missed ? family.wins + " of the " : "all ") + family.appearances +
      " worlds it entered. " + (missed ? "It missed qualification " + (missed === 1 ? "once." : missed + " times.") :
      "Every time the family returned, at least one member earned another seed.");
  }
  return stories;
}

// Compare disjoint ranks. Normalize differences so a percentage scale
// doesn't automatically outweigh a trait measured on a 1–10 scale.
export function boardInsight(board) {
  if (!board.length) return "No Oob has qualified twice yet. Use Seed mode or Generational Run to carry winners forward.";
  const leaders = board.slice(0,12), rest = board.slice(12);
  const best = leaders[0], record = best.survivalRecord;
  const lines = [best.name + " leads " + board.length + " ranked " + (board.length === 1 ? "survivor" : "survivors") +
    " with " + record.runs + " qualifying runs and " + fmt(record.cycles) + " cycles."];
  if (rest.length >= 3) {
    const mean = (group, key) => group.reduce((sum,o) => sum + o[key],0) / group.length;
    const gap = Object.entries(traits).map(([key,label]) => {
      const a = mean(leaders,key), b = mean(rest,key);
      return { key, label, a, b, delta: Math.abs(a-b) / traitRange(key) };
    }).sort((a,b) => b.delta - a.delta)[0];
    if (gap.delta >= .05) {
      const unit = ["hungerPoint","offspringCost"].includes(gap.key) ? "%" : "";
      lines.push("The largest difference relative to trait range was " + gap.label + ". The Top 12 averaged " +
        gap.a.toFixed(1) + unit + " versus " + gap.b.toFixed(1) + unit + " among the other " + rest.length + ".");
    } else lines.push("The Top 12 and the other " + rest.length + " differed by less than 5% of each trait’s range on average.");
  }
  const usage = patterns(leaders);
  if (usage.sampled) {
    const sum = map => Object.values(map).reduce((a,b) => a+b,0);
    lines.push("Of the top " + usage.sampled + " with recorded turns, " + sum(usage.dominant) +
      " spent at least 60% of turns on one rule and " + sum(usage.balanced) + " split most turns evenly across two to four rules.");
  }
  return lines.join(" ");
}

export function recentInsight(rows) {
  if (!rows.length) return "No completed worlds to analyze yet.";
  const qualified = rows.filter(r => r.families.size);
  if (!qualified.length) return "None of these worlds produced seed representatives. Try a batch in Seed mode at any world size.";
  const stories = retrospective(rows);
  const places = qualified.reduce((sum,row) => sum + Object.values(row.rules).reduce((a,b) => a+b,0),0);
  const finding = lift(rows,true);
  return [fmt(places) + " qualifying places came from " + qualified.length +
    (qualified.length === 1 ? " world." : " worlds."), finding, stories.evolution || stories.dynasty]
    .filter(Boolean).join(" ");
}

export class Chronicle {
  constructor(world) {
    this.world = world;
    this.number = 0;
    world.onDeath = (o, combat) => {
      if (combat) this.kills++;
      if (o.parentSoul === null) this.lost++;
    };
  }

  reset() {
    this.number++;
    this.lost = this.kills = this.peakCycle = this.drop = this.dropCycle = 0;
    this.previous = this.peak = this.world.startingPopulation;
    this.lowFoodCycle = null;
  }

  cycle() {
    const w = this.world, n = w.livingCount;
    if (n > this.peak) {
      this.peak = n;
      this.peakCycle = w.cycle;
    }
    if (this.previous - n > this.drop) {
      this.drop = this.previous - n;
      this.dropCycle = w.cycle;
    }
    this.previous = n;
    if (this.lowFoodCycle === null && w.food.length <= w.initialFoodCount * .1)
      this.lowFoodCycle = w.cycle;
  }

  summary() {
    const w = this.world;
    const start = w.startingPopulation, alive = w.livingCount;
    const descendants = alive - (start - this.lost);
    const lines = [];
    if (this.peak > start) {
      lines.push("The population grew from " + fmt(start) + " to " + fmt(this.peak) +
        " by cycle " + this.peakCycle + ".");
    } else if (this.lost) {
      lines.push("Of the " + fmt(start) + " founders, " + fmt(this.lost) + " went dormant by cycle " + w.cycle + ".");
    } else {
      lines.push("All " + fmt(start) + " founders " + (w.finished ? "survived" : "are still alive after") +
        " " + fmt(w.cycle) + " cycles.");
    }
    if (this.lowFoodCycle && this.dropCycle > this.lowFoodCycle) {
      lines.push("Ground food fell to a tenth of its starting supply or less in cycle " + this.lowFoodCycle +
        ". The steepest decline came later, when the population fell by " + fmt(this.drop) + " in cycle " + this.dropCycle + ".");
    } else if (this.drop && this.drop >= this.peak * .1) {
      lines.push("The steepest decline came in cycle " + this.dropCycle + ", when the population fell by " + fmt(this.drop) + ".");
    } else if (this.kills) {
      lines.push("Fighting claimed " + fmt(this.kills) + (this.kills === 1 ? " life." : " lives."));
    }
    if (!alive) lines.push("No family survived.");
    else if (descendants) lines.push(descendants === alive
      ? "Descendants replaced every founder and account for all " + fmt(alive) + " survivors."
      : "Descendants made up " + fmt(descendants) + " of the " + fmt(alive) + " survivors.");
    const survivors = w.livingOobs;
    const comeback = survivors.reduce((best, o) =>
      (o.closestRecovery?.before ?? Infinity) < (best?.closestRecovery?.before ?? Infinity) ? o : best, null);
    if (comeback && comeback.closestRecovery.before <= 100) {
      const { source, cycle, before, restored } = comeback.closestRecovery;
      const event = { forage: "a foraged meal", storage: "a stored meal", combat: "a kill" }[source];
      lines.push(comeback.name + " came closest to death among survivors who recovered. In cycle " + cycle +
        ", " + event + " lifted " + comeback.name + " from " + before + " vitality to " + (before + restored) + ".");
    } else if (alive) {
      const families = {};
      for (const o of survivors) count(families, o.founderSoul);
      const [id, n] = top(Object.entries(families));
      if (n > 1) lines.push(w.oobs[id-1].name + "’s family held " + fmt(n) + " of the " + fmt(alive) + " surviving places.");
      else if (alive === 1) lines.push(survivors[0].name + " was the last Oob standing.");
      else if (w.finished) lines.push("Each of the " + fmt(alive) + " survivors came from a different founder.");
    }
    return lines.join(" ");
  }

  details() {
    const gains = { forage: 0, storage: 0, combat: 0 }, roles = {}, families = {};
    let killer, traveler, comeback, unused = 0;
    for (const o of this.world.oobs) {
      if (!o.startingVitality) continue;
      if (o.parentSoul !== null) count(families, o.founderSoul);
      unused += o.death?.food ?? 0;
      for (const key in gains) gains[key] += o.recovery[key];
      const [source, amount] = top(Object.entries(o.recovery));
      const role = amount === 0 ? "no recovery" : amount * 2 <= Object.values(o.recovery).reduce((a,b) => a+b,0)
        ? "mixed" : { forage: "foragers", combat: "predators", storage: "storage users" }[source];
      count(roles, role);
      if (o.kills > (killer?.kills ?? 0)) killer = o;
      if (o.lifetimeDistance > (traveler?.lifetimeDistance ?? 0)) traveler = o;
      if (o.closestRecovery && o.closestRecovery.before < (comeback?.closestRecovery.before ?? Infinity)) comeback = o;
    }
    const family = top(Object.entries(families));
    const total = gains.forage + gains.storage + gains.combat;
    const [best, amount] = top(Object.entries(gains));
    const source = { forage: "Ground meals", storage: "Stored meals", combat: "Combat kills" }[best];
    const recovery = total ? source + " supplied " + Math.round(100 * amount / total) +
      "% of all recovered vitality. " : "No Oob has recovered vitality yet. ";
    return {
      food: recovery + "Vitality restored by ground meals " + fmt(gains.forage) + ", storage " + fmt(gains.storage) +
        " and kills " + fmt(gains.combat) + ". " + fmt(unused) + " stored portions went unused at death.",
      roles: "By majority source of recovered vitality, excluding dormant births. " +
        Object.entries(roles).map(([role,n]) => fmt(n) + " " + role).join(" · "),
      honors: [
        killer && killer.name + " led with " + killer.kills + " kills.",
        family && this.world.oobs[family[0]-1].name + " had " + fmt(family[1]) + " descendants born alive.",
        traveler && traveler.name + " travelled furthest at " + fmt(Math.round(traveler.lifetimeDistance)) + " px.",
        comeback && comeback.name + " recovered from " + comeback.closestRecovery.before + " vitality in cycle " + comeback.closestRecovery.cycle + "."
      ].filter(Boolean).join(" ") || "No individual records yet."
    };
  }
}
