import { RULE_WORDS } from "./rules.js";

const increment = (map, key) => map[key] = (map[key] ?? 0) + 1;
const ranked = map => Object.entries(map).sort((a,b) => b[1] - a[1]);

// Count each representative once regardless of age or family size.
export function patterns(oobs) {
  const result = { sampled: 0, dominant: {}, balanced: {}, first: {}, pairs: {}, used: {} };
  for (const o of oobs) {
    const actions = ranked(o.ruleCounts).filter(([,n]) => n > 0);
    if (!actions.length) continue;
    result.sampled++;
    increment(result.first, o.ruleOrder[0]);
    const total = actions.reduce((sum, [,n]) => sum + n, 0);
    if (actions[0][1] >= .6 * total) increment(result.dominant, actions[0][0]);
    else {
      let sum = 0;
      for (let i = 0; i < Math.min(4,actions.length); i++) {
        sum += actions[i][1];
        if (sum < .8 * total) continue;
        if (actions[0][1] - actions[i][1] <= .15 * total) increment(result.balanced, i+1);
        break;
      }
    }
    // Forage and Feed and Explore occupy fixed final positions in every order.
    const order = o.ruleOrder.slice(0,-2);
    for (let i=1; i<order.length; i++) {
      const a = order[i-1], b = order[i], pair = a + "/" + b;
      increment(result.pairs, pair);
      if (o.ruleCounts[a] && o.ruleCounts[b]) increment(result.used, pair);
    }
  }
  return result;
}

const hypotheses = {
  "fight/approach-oob": "Fight gets first chance at a nearby rival. Seek Oob could close the gap when no rival is within striking distance, though it can also lead toward relatives.",
  "approach-oob/fight": "Seek Oob could bring a rival into contact. Once touching, pursuit stops applying and Fight can take over on a later turn.",
  "store-food/eat-stored": "Taking nearby food first could build a reserve for hungry turns away from food, though it can also delay eating.",
  "eat-stored/store-food": "A hungry Oob can draw on reserves before collecting more, while touching food blocks that meal and lets storage take priority.",
  "seek-food/store-food": "Seeking could close the distance until food is within a half move. Seeking then stops applying, giving storage a chance to collect it.",
  "store-food/seek-food": "The Oob can collect food within reach and pursue distant food on other turns, though filling storage can leave it seeking food it cannot store.",
  "fight/offspring": "A kill could restore enough vitality to fund reproduction once nearby threats clear.",
  "offspring/fight": "Reproduction spends vitality first. When the next birth becomes unaffordable, a kill could rebuild that reserve.",
  "eat-stored/fight": "A stored meal could restore vitality before a risky attack on a later turn.",
  "fight/eat-stored": "Combat takes priority, while a stored meal could offset recoil once no rival is in range.",
  "eat-stored/offspring": "Feeding before reproduction could leave more vitality for the child after the parent pays the birth cost.",
  "offspring/eat-stored": "After reproduction lowers vitality, stored food could help a hungry parent recover once another birth is unaffordable.",
};
const opportunities = {
  "settle-away": "establish a separate home",
  "recall-food": "revisit food", "stay-home": "stay near a stocked home",
  "build-home": "build a home", "return-home": "return home",
  "deposit-home": "deposit food", "withdraw-home": "withdraw a portion",
  fight: "attack a nearby rival", offspring: "produce offspring", "eat-stored": "eat a stored meal",
  "store-food": "collect nearby food", "seek-food": "move toward food", "approach-oob": "move toward another Oob"
};

export function ruleStory(samples) {
  const totals = patterns([]);
  for (const sample of samples) {
    totals.sampled += sample.sampled;
    for (const key of ["dominant","balanced","first","pairs","used"]) {
      for (const [id,n] of Object.entries(sample[key])) totals[key][id] = (totals[key][id] ?? 0) + n;
    }
  }
  const n = totals.sampled;
  if (!n) return "";
  const sum = map => Object.values(map).reduce((a,b) => a+b,0);
  const single = sum(totals.dominant), even = sum(totals.balanced);
  const [first, count] = ranked(totals.first)[0];
  const [favorite, uses] = ranked(totals.dominant)[0] ?? [];
  const priorities = ranked(totals.first);
  const spread = count - priorities.at(-1)[1];
  const lines = [priorities.length > 1 && spread <= .15 * n
    ? "First priority was split fairly evenly among " + priorities.map(([key]) => RULE_WORDS[key]).join(", ") + "."
    : count + " of " + n + " survivor orders put " + RULE_WORDS[first] + " first."];
  if (single && even) lines.push(single + " favored one rule" + (uses === single ? " (" + RULE_WORDS[favorite] + ")" : "") +
    ", while " + even + " balanced two to four.");
  else if (single) lines.push(single + " relied on a single rule for at least 60% of decisions.");
  else if (even) lines.push(even + " spread most decisions evenly across two to four rules.");

  const runs = samples.filter(s => s.sampled);
  const size = Math.min(10, Math.floor(runs.length / 2));
  if (size >= 2) {
    const share = group => Math.round(100 * group.reduce((acc,s) => acc + sum(s.dominant),0) /
      group.reduce((acc,s) => acc + s.sampled,0));
    const early = share(runs.slice(0,size)), late = share(runs.slice(-size));
    if (Math.abs(early-late) >= 5) lines.push("The share relying on one rule " +
      (late > early ? "rose" : "fell") + " from " + early + "% in the first " + size + " sampled worlds to " + late + "% in the latest " + size + ".");
  }
  const candidate = ranked(totals.used).find(([,used]) => used >= 2);
  if (candidate) {
    const [pair, used] = candidate, [a,b] = pair.split("/");
    const reverse = totals.pairs[b + "/" + a] ?? 0;
    lines.push(used + " used both " + RULE_WORDS[a] + " and " + RULE_WORDS[b] + " with those rules adjacent in that order (" +
      totals.pairs[pair] + " orders overall, " + reverse + " reversed).");
    lines.push("One hypothesis — " +
      (hypotheses[pair] ?? ("When they cannot " + opportunities[a] + ", they can still try to " + opportunities[b] + " before lower priorities take over.")));
  }
  return lines.join(" ");
}
