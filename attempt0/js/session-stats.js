// Histogram values are categorical labels or the lower edge of a numeric bin.
export const variables = {
  attack: ["Attack", o => o.attack],
  defense: ["Defense", o => o.defense],
  movement: ["Movement (px/cycle)", o => o.movement],
  perception: ["Perception", o => o.perception],
  hunger: ["Hunger Point (%)", o => o.hungerPoint],
  vitality: ["Starting vitality", o => o.startingVitality],
  food: ["Food held at death", o => o.death.food],
  age: ["Lifespan (cycles)", o => Math.floor(o.age / 100) * 100, 100],
  mass: ["Body mass", o => o.body.mass.toFixed(4)],
  radius: ["Sensing radius (px)", o => o.perceptionRadius],
  lastMove: ["Last movement (whole px)", o => Math.floor(o.lastMovement)],
  capacity: ["Storage capacity", o => o.storageCapacity],
  color: ["Body color", o => o.colorLabel],
};

export function summarizeWorld(world) {
  const cycles = world.oobs.map(o => o.death.cycle);
  function samplesAt(cycle) {
    return world.oobs.filter(o => o.death.cycle === cycle).map(o =>
      Object.fromEntries(Object.entries(variables).map(([key, [, read]]) => [key, read(o)])));
  }
  return { longest: samplesAt(Math.max(...cycles)), first: samplesAt(Math.min(...cycles)) };
}

export function emptySession() {
  return { completed: 0, longest: {}, first: {} };
}

export function addResult(session, result) {
  for (const group of ["longest", "first"]) {
    for (const sample of result[group]) {
      for (const [key, value] of Object.entries(sample)) {
        const counts = session[group][key] ??= {};
        counts[value] = (counts[value] ?? 0) + 1;
      }
    }
  }
  session.completed++;
}
