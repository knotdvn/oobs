import { PhysicsSystem } from "./physics.js";
import { RuleSystem, orderKey, BODY_FOOD_VITALITY, STORED_FOOD_VITALITY } from "./rules.js";

export const WORLD_BOUNDS = Object.freeze({ width: 1200, height: 700 });
export const INITIAL_OOB_COUNT = 12;
export const INITIAL_FOOD_COUNT = 100;
export const PERCEPTION_PIXELS_PER_POINT = 60;
export const MAX_VITALITY = 1000;
export const TIME_VITALITY_COST = 1;

const FOOD_DROP_INTERVAL = 100;

const FOOD_CORNERS = ["top left", "top right", "bottom right", "bottom left"];

const VITALITY_SCALE = MAX_VITALITY / 10;
const EXPLORATION_CANDIDATES = 10;
const EXPLORATION_GRACE_CYCLES = 30;

const SPECTRUM_COLOR_COUNT = INITIAL_OOB_COUNT - 2;
const spectrumColors = Array.from(
  { length: SPECTRUM_COLOR_COUNT },
  (_, index) => {
    const hue = index * (360 / SPECTRUM_COLOR_COUNT);
    const usesLightFace = hue >= 234 && hue <= 270;

    return Object.freeze({
      label: "Spectrum " + String(index + 1).padStart(2, "0"),
      hue,
      value: "hsl(" + hue + " 82% 58%)",
      foreground: usesLightFace ? "#fffdf6" : "#171713",
    });
  },
);

export const OOB_COLORS = Object.freeze([
  Object.freeze({
    label: "White",
    hue: null,
    value: "#fff",
    foreground: "#171713",
  }),
  ...spectrumColors,
  Object.freeze({
    label: "Black",
    hue: null,
    value: "#000",
    foreground: "#fffdf6",
  }),
]);

export const OOB_FACES = Object.freeze([
  "(0_o)",
  "(o_0)",
  "(•_•)",
  "(^_^)",
  "(¬_¬)",
  "(◉_◉)",
  "(•‿•)",
  "(>_<)",
  "(°_°)",
  "(ಠ_ಠ)",
  "(⊙_⊙)",
  "(ᵔᴗᵔ)",
]);

const consonants = "bcdfghjklmnprstvwxyz".split("");
const vowels = "aeiouy".split("");
const endings = ["ck", "rs", "rz", "lm", "lk", "lp", "rt", "ff", "tz", "sh"];

function randomInteger(minimum, maximum) {
  return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

function choose(list) {
  return list[randomInteger(0, list.length - 1)];
}

function shuffle(list) {
  const result = [...list];

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInteger(0, index);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }

  return result;
}

function createName() {
  const pairCount = randomInteger(1, 3);
  let name = choose(consonants).toUpperCase();

  for (let index = 0; index < pairCount; index += 1) {
    name += choose(vowels);
    name += choose(consonants);
  }

  if (Math.random() < 0.3) {
    name += choose(endings);
  }

  return name;
}

const PERIMETER_MARGIN = 46;
const MINIMUM_STARTING_DISTANCE = 62;
const STARTING_FOOD_DISTANCE = MINIMUM_STARTING_DISTANCE / 2 - 1;

function perimeterPositionAt(distance) {
  const horizontalLength = WORLD_BOUNDS.width - PERIMETER_MARGIN * 2;
  const verticalLength = WORLD_BOUNDS.height - PERIMETER_MARGIN * 2;
  const perimeter = 2 * (horizontalLength + verticalLength);
  let perimeterDistance = ((distance % perimeter) + perimeter) % perimeter;

  if (perimeterDistance <= horizontalLength) {
    return {
      x: PERIMETER_MARGIN + perimeterDistance,
      y: PERIMETER_MARGIN,
    };
  }

  perimeterDistance -= horizontalLength;
  if (perimeterDistance <= verticalLength) {
    return {
      x: WORLD_BOUNDS.width - PERIMETER_MARGIN,
      y: PERIMETER_MARGIN + perimeterDistance,
    };
  }

  perimeterDistance -= verticalLength;
  if (perimeterDistance <= horizontalLength) {
    return {
      x: WORLD_BOUNDS.width - PERIMETER_MARGIN - perimeterDistance,
      y: WORLD_BOUNDS.height - PERIMETER_MARGIN,
    };
  }

  perimeterDistance -= horizontalLength;
  return {
    x: PERIMETER_MARGIN,
    y: WORLD_BOUNDS.height - PERIMETER_MARGIN - perimeterDistance,
  };
}

function createRandomPerimeterPositions(total) {
  const horizontalLength = WORLD_BOUNDS.width - PERIMETER_MARGIN * 2;
  const verticalLength = WORLD_BOUNDS.height - PERIMETER_MARGIN * 2;
  const perimeter = 2 * (horizontalLength + verticalLength);
  const positions = [];
  let attempts = 0;

  while (positions.length < total && attempts < 5000) {
    attempts += 1;
    const candidate = perimeterPositionAt(Math.random() * perimeter);
    const hasClearance = positions.every(
      (position) =>
        Math.hypot(candidate.x - position.x, candidate.y - position.y) >=
        MINIMUM_STARTING_DISTANCE,
    );

    if (hasClearance) {
      positions.push(candidate);
    }
  }

  if (positions.length === total) {
    return positions;
  }

  const randomOffset = Math.random() * perimeter;
  return Array.from({ length: total }, (_, index) =>
    perimeterPositionAt(randomOffset + (index / total) * perimeter),
  );
}

// A single perimeter cannot fit thousands of non-overlapping bodies.
function scaledStartingPositions(total, bounds) {
  if (total === INITIAL_OOB_COUNT) return createRandomPerimeterPositions(total);
  const columns = Math.floor(bounds.width / MINIMUM_STARTING_DISTANCE);
  const rows = Math.floor(bounds.height / MINIMUM_STARTING_DISTANCE);
  const positions = [];
  for (let layer = 0; positions.length < total; layer++) {
    const ring = [];
    for (let y = layer; y < rows - layer; y++) {
      for (let x = layer; x < columns - layer; x++) {
        if (y !== layer && y !== rows - layer - 1 && x !== layer && x !== columns - layer - 1) continue;
        ring.push({ x: (x + 0.5) * bounds.width / columns, y: (y + 0.5) * bounds.height / rows });
      }
    }
    positions.push(...shuffle(ring).slice(0, total - positions.length));
  }
  return shuffle(positions);
}

const defaultRules = ["eat-fresh", "explore"];

function randomRuleOrder(optionalRules) {
  const depth = randomInteger(1, optionalRules.length);
  return [...shuffle(optionalRules).slice(0, depth), ...defaultRules];
}

function* permutations(remaining, prefix = []) {
  if (prefix.length) yield [...prefix, ...defaultRules];
  for (const rule of remaining) {
    yield* permutations(remaining.filter(id => id !== rule), [...prefix, rule]);
  }
}

// Letters keep the parent ID distinct from a multi-digit birth number.
export function familyCode(soul) {
  let code = "";
  while (soul > 0) {
    soul--;
    code = String.fromCharCode(65 + soul % 26) + code;
    soul = Math.floor(soul / 26);
  }
  return code;
}

export class Oob {
  constructor(soul, color, face, position, ruleOrder, parent = null, birthCycle = 0, seed = null) {
    const traits = parent ?? seed;
    if (seed?.survivalRecord) this.survivalRecord = { ...seed.survivalRecord };
    this.soul = soul;
    this.ruleOrder = ruleOrder;
    this.ruleDepth = ruleOrder.length - defaultRules.length;
    this.ruleOrderKey = orderKey(ruleOrder);
    this.birthCycle = birthCycle;
    this.parentSoul = parent?.soul ?? null;
    this.founderSoul = parent ? parent.founderSoul : soul;
    this.generation = parent ? parent.generation + 1 : 0;
    this.offspringCount = 0;
    this.kills = 0;
    this.dynasty = traits?.dynasty ?? null;
    this.founderName = traits?.founderName ?? seed?.name ?? createName();
    this.parentName = parent?.name ?? null;
    this.name = parent
      ? this.founderName + "·" + this.generation + "·" + familyCode(parent.soul) + parent.offspringCount
      : this.founderName;
    this.face = face;
    this.backgroundColor = color.value;
    this.foregroundColor = color.foreground;
    this.colorLabel = color.label;
    this.colorHue = color.hue;
    this.age = 0;
    this.attack = traits?.attack ?? randomInteger(1, 10);
    this.defense = traits?.defense ?? randomInteger(1, 10);
    this.movement = traits?.movement ?? randomInteger(1, 10);
    this.perception = traits?.perception ?? randomInteger(1, 10);
    this.perceptionRadius = this.perception * PERCEPTION_PIXELS_PER_POINT;
    this.health = parent
      ? Math.floor(parent.health * 0.75 / VITALITY_SCALE) * VITALITY_SCALE
      : (seed?.startingVitality ?? randomInteger(6, 10) * VITALITY_SCALE);
    this.startingVitality = this.health;
    this.maxHealth = traits?.maxHealth ?? MAX_VITALITY;
    this.hungerPoint = traits?.hungerPoint ?? randomInteger(0, 100);
    this.offspringCost = traits?.offspringCost ?? randomInteger(25, 50);
    this.death = null;
    this.storedFood = 0;
    this.foragedMeals = 0;
    this.recovery = { forage: 0, storage: 0, combat: 0 };
    this.closestRecovery = null;
    this.combatLoss = 0;
    this.storedNutrition = [];
    this.storageCapacity = traits?.storageCapacity ?? 5;
    this.lastAction = "None yet";
    this.lastRule = null;
    this.ruleCounts = Object.fromEntries(ruleOrder.map(id => [id, 0]));
    this.lastMovement = 0;
    this.lifetimeDistance = 0;
    this.heading = Math.random() * Math.PI * 2;
    this.explorationTarget = null;
    this.explorationCyclesRemaining = 0;
    this.stalledCycles = 0;

    const radius = 18 + this.defense * 0.35;
    this.body = {
      id: soul,
      x: position.x,
      y: position.y,
      radius,
      mass: 1 + radius / 20,
      velocity: { x: 0, y: 0 },
    };
  }

  get isAlive() {
    return this.health > 0;
  }

  get offspringVitalityCost() {
    return this.maxHealth * this.offspringCost / 100;
  }

  get isHungry() {
    return (this.maxHealth - this.health) * 100 >= this.maxHealth * this.hungerPoint;
  }

  restoreVitality(amount, source, cycle) {
    const restored = Math.min(amount, this.maxHealth - this.health);
    if (restored > 0) {
      this.recovery[source] += restored;
      if (!this.closestRecovery || this.health < this.closestRecovery.before) {
        this.closestRecovery = { cycle, source, before: this.health, restored };
      }
      this.health += restored;
    }
    return restored;
  }

  takeCombatDamage(amount) {
    this.combatLoss += Math.min(this.health, amount);
    this.takeDamage(amount);
  }

  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
  }
}

export class FoodParticle {
  constructor(id, x, y) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.radius = randomInteger(3, 5);
    this.nutrition = 3 * VITALITY_SCALE;
  }
}

export function allowsEndCondition(condition, worldSize) {
  if (condition === "top120") return worldSize >= 1200;
  if (condition === "top12") return worldSize >= 120;
  return condition === "auto" || condition === "lone";
}

export class OobWorld {
  constructor() {
    this.bounds = { ...WORLD_BOUNDS };
    this.populationMode = "12";
    this.livingOrders = null;
    this.seedWinners = null;
    this.cornerFoodEnabled = false;
    this.foodDrops = 0;
    this.backgroundColor = "#dcebd2";
    this.physics = new PhysicsSystem(this.bounds);
    this.rules = new RuleSystem();
    this.oobs = [];
    this.activeOobs = [];
    this.food = [];
    this.cycle = 0;
  }

  get livingOobs() {
    return this.activeOobs;
  }

  get finished() {
    return !this.activeOobs.length || this.endReached;
  }

  setEndCondition(condition) {
    if (!allowsEndCondition(condition, this.startingPopulation)) condition = "auto";
    this.endCondition = condition;
    const limit = condition === "auto" ? (this.qualifiesForSeeds ? this.seedLimit : 0)
      : condition === "top120" ? 120 : condition === "top12" ? 12 : 1;
    this.orderLimit = limit;
    this.livingOrders = limit ? new Map() : null;
    if (this.livingOrders) {
      for (const oob of this.activeOobs) {
        this.livingOrders.set(oob.ruleOrderKey, (this.livingOrders.get(oob.ruleOrderKey) ?? 0) + 1);
      }
    }
  }

  continueTo(condition) {
    if (!this.endReached || !this.orderLimit) return false;
    const toTop12 = condition === "top12" && this.orderLimit === 120 && this.livingOrders.size > 12;
    const toLone = condition === "lone" && this.livingOrders.size > 1;
    if (!toTop12 && !toLone) return false;
    this.setEndCondition(condition);
    this.endReached = false;
    this.seedWinners = null;
    return true;
  }

  get reachedEndCondition() {
    return this.livingOrders !== null && this.livingOrders.size <= this.orderLimit;
  }

  recordDeath(oob, cause, { dropFood = true, opponent, recoil } = {}) {
    this.livingCount--;
    const count = oob.storedFood;
    oob.death = { cycle: this.cycle, cause, food: count };
    if (opponent) Object.assign(oob.death, { opponent, recoil });
    oob.storedFood = 0;
    this.physics.bodyGrid?.remove(oob);
    if (this.livingOrders) {
      const remaining = this.livingOrders.get(oob.ruleOrderKey) - 1;
      if (remaining) this.livingOrders.set(oob.ruleOrderKey, remaining);
      else this.livingOrders.delete(oob.ruleOrderKey);
    }

    this.onDeath?.(oob, !dropFood);
    if (dropFood) this.dropDeathFood(oob, count);
    oob.storedNutrition.length = 0;
  }

  dropDeathFood(oob, storedCount) {
    const count = storedCount + 1;
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count;
      const particle = new FoodParticle(this.nextFoodId++, oob.body.x, oob.body.y);
      const offset = oob.body.radius + particle.radius;
      particle.x = Math.max(particle.radius, Math.min(this.bounds.width - particle.radius, particle.x + Math.cos(angle) * offset));
      particle.y = Math.max(particle.radius, Math.min(this.bounds.height - particle.radius, particle.y + Math.sin(angle) * offset));
      particle.nutrition = i === storedCount ? BODY_FOOD_VITALITY : (oob.storedNutrition[i] ?? STORED_FOOD_VITALITY);
      if (particle.nutrition === BODY_FOOD_VITALITY) particle.fromBody = true;
      this.food.push(particle);
      this.physics.foodGrid?.update(particle, particle);
    }
  }

  reset(mode = this.populationMode, { seedSeries = true, seeds = [], startingState, endCondition = "auto" } = {}) {
    const optionalRules = [...this.rules.byId.keys()].filter(id => !defaultRules.includes(id));
    const exactOrders = !startingState && mode === "permutes" ? shuffle([...permutations(optionalRules)]) : null;
    const total = startingState?.oobs.length ?? exactOrders?.length ?? Number(mode);
    if (mode !== "permutes" && !(total === 12 || total === 120 || (Number.isSafeInteger(total) && total >= 1200))) throw new Error("Unknown population size");
    this.seedWinners = null;
    this.seedLimit = total >= 1200 ? 120 : 12;
    this.foundersPerSeed = total >= 1200 ? 2 : 1;
    this.qualifiesForSeeds = seedSeries && total >= 120;
    this.endReached = false;
    this.populationMode = String(mode);
    this.startingPopulation = total;
    this.scale = Math.sqrt(total / INITIAL_OOB_COUNT);
    this.initialFoodCount = Math.round(INITIAL_FOOD_COUNT * total / INITIAL_OOB_COUNT);
    this.bounds.width = WORLD_BOUNDS.width * this.scale;
    this.bounds.height = WORLD_BOUNDS.height * this.scale;
    this.foodDrops = 0;
    this.cycle = 0;
    this.rules.resetStatistics();
    if (startingState) {
      // Worker messages clone data but do not retain the Oob class getters.
      this.oobs = startingState.oobs.map(oob => Object.setPrototypeOf(oob, Oob.prototype));
      this.food = startingState.food;
    } else {
      const positions = scaledStartingPositions(total, this.bounds);
      this.oobs = this.createFounders(positions, optionalRules, exactOrders, seedSeries ? seeds : []);
      this.food = this.createStartingFood(positions);
    }
    this.activeOobs = this.oobs.slice();
    this.livingCount = this.activeOobs.length;
    this.setEndCondition(endCondition);
    this.nextFoodId = this.initialFoodCount + 1;
    this.physics.indexWorld(this.oobs, this.food);
    if (!startingState) this.physics.settleBodies(this.oobs);
  }

  createFounders(startingPositions, optionalRules, exactOrders, bank) {
    const total = startingPositions.length;
    bank = bank.slice(0, this.seedLimit);
    const founders = bank.length
      ? shuffle(Array.from({ length: total }, (_, index) => bank[Math.floor(index / this.foundersPerSeed)] ?? null))
      : [];
    const bankKeys = new Set(bank.map(o => o.ruleOrderKey));
    const otherOrders = bank.length ? exactOrders?.filter(order => !bankKeys.has(orderKey(order))) : exactOrders;
    return startingPositions.map((position, index) => {
      const seed = founders[index];
      let order = seed?.ruleOrder.slice() ?? otherOrders?.pop() ?? randomRuleOrder(optionalRules);
      while (!seed && bankKeys.size && bankKeys.has(orderKey(order))) order = randomRuleOrder(optionalRules);
      const color = seed ? { value: seed.backgroundColor, foreground: seed.foregroundColor,
        label: seed.colorLabel, hue: seed.colorHue } : OOB_COLORS[index % OOB_COLORS.length];
      const oob = new Oob(index + 1, color, seed?.face ?? OOB_FACES[index % OOB_FACES.length],
        position, order, null, 0, seed);
      return oob;
    });
  }

  createOffspring(parent) {
    parent.takeDamage(parent.offspringVitalityCost);
    parent.offspringCount++;
    const radius = parent.body.radius;
    const angle = Math.random() * Math.PI * 2;
    const dx = Math.cos(angle) * (2 * radius + 1);
    const dy = Math.sin(angle) * (2 * radius + 1);
    const x = parent.body.x + dx, y = parent.body.y + dy;
    const position = {
      x: x < radius || x > this.bounds.width - radius ? parent.body.x - dx : x,
      y: y < radius || y > this.bounds.height - radius ? parent.body.y - dy : y,
    };
    const color = { value: parent.backgroundColor, foreground: parent.foregroundColor,
      label: parent.colorLabel, hue: parent.colorHue };
    const child = new Oob(this.oobs.length + 1, color, parent.face, position,
      [...parent.ruleOrder], parent, this.cycle);
    if (!parent.isAlive) {
      this.recordDeath(parent, "Spent remaining vitality on offspring");
    }
    this.oobs.push(child);
    if (child.isAlive) {
      if (this.livingOrders) {
        const count = this.livingOrders.get(child.ruleOrderKey) ?? 0;
        this.livingOrders.set(child.ruleOrderKey, count + 1);
      }
      this.activeOobs.push(child);
      this.livingCount++;
    } else {
      child.death = { cycle: this.cycle, cause: "Born with zero vitality", food: 0 };
      this.dropDeathFood(child, 0);
    }
    if (!this.physics.bodyGrid && this.oobs.length > 12) this.physics.indexWorld(this.oobs, this.food);
    else if (child.isAlive) this.physics.bodyGrid?.update(child, child.body);
    return child;
  }

  createStartingFood(positions) {
    const { width, height } = this.bounds;
    let insetFraction = 0;
    const food = positions.map(({ x, y }, index) => {
      // Founders are at least two food distances apart, so another founder's
      // particle cannot be closer than the one placed directly inward here.
      const dx = width / 2 - x;
      const dy = height / 2 - y;
      const step = STARTING_FOOD_DISTANCE / Math.hypot(dx, dy);
      // Inset all four edges proportionally to preserve the map's aspect ratio.
      // For each founder, at least one edge must clear it by the food distance.
      const clearance = Math.min(
        (Math.min(x, width - x) + STARTING_FOOD_DISTANCE) / width,
        (Math.min(y, height - y) + STARTING_FOOD_DISTANCE) / height,
      );
      insetFraction = Math.max(insetFraction, clearance);
      return new FoodParticle(index + 1, x + dx * step, y + dy * step);
    });

    const remaining = this.initialFoodCount - food.length;
    const columns = Math.ceil(Math.sqrt(remaining * width / height));
    const rows = Math.ceil(remaining / columns);
    const fieldScale = 1 - 2 * insetFraction;
    for (let row = 0; row < rows; row++) {
      const inRow = Math.min(columns, remaining - row * columns);
      for (let col = 0; col < inRow; col++) {
        const u = (col + Math.random()) / inRow;
        const v = (row + Math.random()) / rows;
        food.push(new FoodParticle(food.length + 1,
          width * (insetFraction + u * fieldScale),
          height * (insetFraction + v * fieldScale)));
      }
    }
    return food;
  }

  depositCornerFood() {
    const dropIndex = this.foodDrops++;
    const corner = FOOD_CORNERS[dropIndex % FOOD_CORNERS.length];
    const count = Math.round(this.initialFoodCount * 0.025);
    const spanX = 108 + 0.3 * (this.bounds.width - WORLD_BOUNDS.width);
    const spanY = 108 + 0.3 * (this.bounds.height - WORLD_BOUNDS.height);
    const columns = Math.ceil(Math.sqrt(count * spanX / spanY));
    const rows = Math.ceil(count / columns);
    for (let i = 0; i < count; i++) {
      let xInset = randomInteger(12, 120), yInset = randomInteger(12, 120);
      if (this.scale > 1) {
        const row = Math.floor(i / columns);
        const inRow = Math.min(columns, count - row * columns);
        xInset = 12 + (i % columns + 0.2 + 0.6 * Math.random()) * spanX / inRow;
        yInset = 12 + (row + 0.2 + 0.6 * Math.random()) * spanY / rows;
      }
      const x = corner.endsWith("right") ? this.bounds.width - xInset : xInset;
      const y = corner.startsWith("bottom") ? this.bounds.height - yInset : yInset;
      const particle = new FoodParticle(this.nextFoodId++, x, y);
      this.food.push(particle);
      this.physics.foodGrid?.update(particle, particle);
    }
    return { action: "system", message: count + " food particles arrive near the " + corner + " corner." };
  }

  removeFood(id) {
    const index = this.food.findIndex((particle) => particle.id === id);
    if (index >= 0) {
      this.physics.foodGrid?.remove(this.food[index]);
      this.food.splice(index, 1);
      return true;
    }
    return false;
  }

  findOob(soul) {
    return this.oobs.find((oob) => oob.soul === soul) ?? null;
  }

  createExplorationTarget(oob) {
    const margin = oob.body.radius + 24;
    let farthestTarget = null;
    let farthestDistance = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < EXPLORATION_CANDIDATES; index += 1) {
      const candidate = {
        x: margin + Math.random() * (this.bounds.width - margin * 2),
        y: margin + Math.random() * (this.bounds.height - margin * 2),
      };
      const distance = Math.hypot(
        candidate.x - oob.body.x,
        candidate.y - oob.body.y,
      );

      if (distance > farthestDistance) {
        farthestTarget = candidate;
        farthestDistance = distance;
      }
    }

    return farthestTarget;
  }

  move(oob, target = null) {
    if (target) {
      oob.explorationTarget = null;
      oob.explorationCyclesRemaining = 0;
      oob.stalledCycles = 0;
      const baseAngle = Math.atan2(
        target.y - oob.body.y,
        target.x - oob.body.x,
      );
      const jitter = (Math.random() - 0.5) * 0.22;
      oob.heading = baseAngle + jitter;
    } else {
      const madeLittleProgress =
        oob.age > 1 &&
        oob.lastMovement < Math.max(0.5, oob.movement * 0.2);
      oob.stalledCycles = madeLittleProgress ? oob.stalledCycles + 1 : 0;

      const currentTarget = oob.explorationTarget;
      const distanceToTarget = currentTarget
        ? Math.hypot(
            currentTarget.x - oob.body.x,
            currentTarget.y - oob.body.y,
          )
        : 0;
      const needsNewTarget =
        currentTarget === null ||
        distanceToTarget <= oob.body.radius + oob.movement ||
        oob.explorationCyclesRemaining <= 0 ||
        oob.stalledCycles >= 3;

      if (needsNewTarget) {
        oob.explorationTarget = this.createExplorationTarget(oob);
        const newDistance = Math.hypot(
          oob.explorationTarget.x - oob.body.x,
          oob.explorationTarget.y - oob.body.y,
        );
        oob.explorationCyclesRemaining =
          Math.ceil(newDistance / Math.max(1, oob.movement)) +
          EXPLORATION_GRACE_CYCLES;
        oob.stalledCycles = 0;
      }

      oob.explorationCyclesRemaining -= 1;
      oob.heading =
        Math.atan2(
          oob.explorationTarget.y - oob.body.y,
          oob.explorationTarget.x - oob.body.x,
        ) +
        (Math.random() - 0.5) * 0.08;
    }

    const movement = {
      x: Math.cos(oob.heading) * oob.movement,
      y: Math.sin(oob.heading) * oob.movement,
    };
    oob.lastMovement = this.physics.moveOob(oob, movement, this.activeOobs);
    oob.lifetimeDistance += oob.lastMovement;
  }

  runCycle(collectEvents = true) {
    const events = [];
    const activeOobs = this.livingOobs;

    if (this.endReached) return { completed: false, events };
    if (activeOobs.length === 0) {
      return {
        completed: false,
        events: [
          {
            action: "system",
            message: "No living oobs remain. Reset the world to begin again.",
          },
        ],
      };
    }

    if (this.endCondition !== "auto" && this.reachedEndCondition) {
      this.finishAtThreshold();
      return { completed: false, events };
    }
    this.cycle += 1;
    if (this.cornerFoodEnabled && this.cycle % FOOD_DROP_INTERVAL === 0) {
      const drop = this.depositCornerFood();
      if (collectEvents) events.push(drop);
    }
    for (const oob of activeOobs) {
      oob.age += 1;
      oob.body.velocity.x = 0;
      oob.body.velocity.y = 0;
    }

    for (const oob of activeOobs) {
      oob.takeDamage(TIME_VITALITY_COST);

      if (!oob.isAlive) {
        this.recordDeath(oob, "Vitality exhausted by time");
        oob.lastAction = "Vitality exhausted by time";
        oob.lastRule = "time-vitality";
        if (collectEvents) events.push({
          action: "system",
          rule: "time-vitality",
          message: oob.name + " goes dormant as its vitality runs out.",
        });
        if (this.reachedEndCondition) break;
      }
    }

    for (const oob of shuffle(activeOobs.filter((oob) => oob.isAlive))) {
      if (this.reachedEndCondition) break;
      if (!oob.isAlive) {
        continue;
      }

      const perception = this.physics.perceive(oob, activeOobs, this.food);
      const outcome = this.rules.execute({
        oob,
        perception,
        world: this,
      });

      if (collectEvents && outcome?.message) events.push(outcome);
    }

    this.activeOobs = activeOobs.filter(oob => oob.isAlive);
    if (this.reachedEndCondition) this.finishAtThreshold();
    this.physics.settleBodies(this.activeOobs);
    return { completed: true, events };
  }

  finishAtThreshold() {
    this.endReached = true;
    if (!this.cycle || !this.qualifiesForSeeds || !this.livingOrders || this.livingOrders.size < 12) return;
    this.seedWinners = this.survivingRepresentatives();
  }

  survivingRepresentatives() {
    const winners = new Map();
    for (const oob of this.activeOobs) {
      const other = winners.get(oob.ruleOrderKey);
      if (!other || oob.age > other.age || (oob.age === other.age && oob.soul < other.soul)) {
        winners.set(oob.ruleOrderKey, oob);
      }
    }
    return [...winners.values()].sort((a, b) => b.age - a.age || a.soul - b.soul);
  }
}
