const sources = { forage: "foraging", storage: "stored food", combat: "combat kills" };

// Age increments at cycle start, before the shuffled turn order is processed.
export function lifeStory(oob) {
  const { name, startingVitality, age, death, ruleCounts } = oob;
  const born = name + " was born with " + startingVitality.toLocaleString() + " vitality";
  if (!startingVitality) return born + " and never became active.";
  const acted = Object.values(ruleCounts).some(count => count > 0);
  const span = age.toLocaleString() + (age === 1 ? " cycle" : " cycles");
  const when = acted ? " after " + span : " before taking a turn";
  if (death) {
    if (death.recoil)
      return born + " and died from recoil when " + death.opponent + " blocked its attack" + when + ".";
    if (death.opponent)
      return born + " and was killed by " + death.opponent + when + ".";
    if (death.cause === "Spent remaining vitality on offspring")
      return born + " and spent its last vitality creating offspring" + when + ".";
    const unused = death.food ? " with " + death.food + (death.food === 1 ? " meal" : " meals") + " still in storage" : "";
    return born + " and ran out of vitality" + when + unused + ".";
  }
  if (!acted) return born + " and was still alive when the run ended before its first turn.";
  const [source, amount] = Object.entries(oob.recovery).sort((a,b) => b[1] - a[1])[0];
  const detail = amount ? ", recovering " + amount.toLocaleString() + " vitality from " + sources[source] : " without regaining vitality";
  return born + " and survived " + span + detail + ".";
}
