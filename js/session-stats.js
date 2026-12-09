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

export function summarizeWorld(world) {
  const cycles = world.oobs.map(o => o.death.cycle);
  function samples(oobs) {
    return oobs.map(o => ({
      orderKey: o.ruleOrderKey,
      values: Object.fromEntries(Object.entries(variables).map(([key, [, read]]) => [key, read(o)])),
    }));
  }
  const firstCycle = Math.min(...cycles), lastCycle = Math.max(...cycles);
  const first = world.oobs.filter(o => o.death.cycle === firstCycle);
  const longest = world.oobs.filter(o => o.death.cycle === lastCycle);
  return {
    first: samples(first), longest: samples(longest),
    orders: { all: orderCounts(world.oobs), first: orderCounts(first), longest: orderCounts(longest) },
  };
}

export function emptySession() {
  return { completed: 0, longest: {}, first: {}, orders: { all: {}, first: {}, longest: {} }, traitsByOrder: { longest: {}, first: {} } };
}

export function addResult(session, result) {
  for (const group of ["longest", "first"]) {
    for (const sample of result[group]) {
      const traits = session.traitsByOrder[group][sample.orderKey] ??= {};
      for (const [key, value] of Object.entries(sample.values)) {
        const counts = session[group][key] ??= {};
        counts[value] = (counts[value] ?? 0) + 1;
        const orderBin = traits[key] ??= {};
        orderBin[value] = (orderBin[value] ?? 0) + 1;
      }
    }
  }
  for (const [group, counts] of Object.entries(result.orders)) {
    const totals = session.orders[group];
    for (const [key, count] of Object.entries(counts)) totals[key] = (totals[key] ?? 0) + count;
  }
  session.completed++;
}

export function traitCounts(session, group, variable, prefix) {
  if (!prefix.length) return session[group][variable] ?? {};
  const filter = prefix.join(" > ");
  const result = {};
  for (const [order, traits] of Object.entries(session.traitsByOrder[group])) {
    if (order !== filter && !order.startsWith(filter + " > ")) continue;
    for (const [value, n] of Object.entries(traits[variable])) result[value] = (result[value] ?? 0) + n;
  }
  return result;
}
