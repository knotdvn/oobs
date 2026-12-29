import { KILL_VITALITY_REWARD } from "./rules.js";

const percent = (gain, possible) => possible ? 100 * gain / possible : null;
const absorbed = o => o.recovery.forage + o.recovery.storage;

// Compute from raw amounts so snapshots work without Oob prototypes and
// a large meal contributes more to the result than a small one.
export const efficiencyMetrics = {
  nutrition: ["Nutritional efficiency (%)", o => percent(absorbed(o), o.mealValue)],
  foodWaste: ["Food waste (vitality)", o => o.mealValue - absorbed(o)],
  retention: ["Storage efficiency (%)", o => percent(o.storageInput - o.storageLoss, o.storageInput)],
  storageLoss: ["Storage loss (vitality)", o => o.storageLoss],
  combatEfficiency: ["Combat recovery (%)", o => percent(o.recovery.combat, o.kills * KILL_VITALITY_REWARD)],
};

export const rateKeys = new Set(["nutrition", "retention", "combatEfficiency"]);
export function formatPercent(value) {
  if (value === null) return "—";
  if (value < 100 && value > 99.95) return "<100%";
  return Number(value.toFixed(1)) + "%";
}

export function efficiencyTotals(oobs) {
  const totals = { mealValue: 0, foodGain: 0, meals: 0, storageInput: 0, storageLoss: 0, kills: 0, combatGain: 0 };
  for (const o of oobs) {
    totals.mealValue += o.mealValue;
    totals.foodGain += absorbed(o);
    totals.meals += o.foragedMeals + (o.ruleCounts["eat-stored"] ?? 0);
    totals.storageInput += o.storageInput;
    totals.storageLoss += o.storageLoss;
    totals.kills += o.kills;
    totals.combatGain += o.recovery.combat;
  }
  return totals;
}

export function efficiencyStory(groups) {
  const t = efficiencyTotals([]);
  for (const group of groups) {
    for (const key in t) t[key] += group[key];
  }
  const fmt = n => n.toLocaleString();
  const lines = [];
  if (t.meals) {
    const waste = t.mealValue - t.foodGain;
    lines.push("Across " + fmt(t.meals) + (t.meals === 1 ? " meal" : " meals") +
      ", Oobs absorbed " + fmt(t.foodGain) + " of " + fmt(t.mealValue) + " available vitality (" +
      formatPercent(percent(t.foodGain,t.mealValue)) + "). " +
      (waste ? "The vitality cap cost them " + fmt(waste) + " at mealtime." : "Every meal delivered its full value."));
  }
  if (t.storageInput) lines.push("Storage retained " +
    formatPercent(percent(t.storageInput-t.storageLoss,t.storageInput)) + " of incoming vitality, losing " +
    fmt(t.storageLoss) + " during conversion.");
  if (t.kills) lines.push("Kills restored " + fmt(t.combatGain) + " of a possible " +
    fmt(t.kills * KILL_VITALITY_REWARD) + " vitality (" +
    formatPercent(percent(t.combatGain,t.kills * KILL_VITALITY_REWARD)) + ").");
  return lines.join(" ") || "No meals, storage transfers or kills to measure yet.";
}
