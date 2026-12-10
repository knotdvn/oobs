import { PhysicsSystem } from "./physics.js";
import { RuleSystem, orderKey } from "./rules.js";

export const WORLD_BOUNDS = Object.freeze({ width: 1200, height: 700 });
export const INITIAL_OOB_COUNT = 12;
export const INITIAL_FOOD_COUNT = 100;
export const PERCEPTION_PIXELS_PER_POINT = 60;
export const MAX_VITALITY = 1000;
export const TIME_VITALITY_COST = 1;

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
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

function* permutations(remaining, prefix = []) {
  if (!remaining.length) yield prefix;
  for (const rule of remaining) {
    yield* permutations(remaining.filter(id => id !== rule), [...prefix, rule]);
  }
}

export class Oob {
  constructor(soul, color, face, position, ruleOrder) {
    this.soul = soul;
    this.ruleOrder = ruleOrder;
    this.ruleOrderKey = orderKey(ruleOrder);
    this.name = createName();
    this.face = face;
    this.backgroundColor = color.value;
    this.foregroundColor = color.foreground;
    this.colorLabel = color.label;
    this.colorHue = color.hue;
    this.age = 0;
    this.attack = randomInteger(1, 10);
    this.defense = randomInteger(1, 10);
    this.movement = randomInteger(1, 10);
    this.perception = randomInteger(1, 10);
    this.perceptionRadius = this.perception * PERCEPTION_PIXELS_PER_POINT;
    this.health = randomInteger(6, 10) * VITALITY_SCALE;
    this.startingVitality = this.health;
    this.maxHealth = MAX_VITALITY;
    this.hungerPoint = randomInteger(0, 100);
    this.death = null;
    this.storedFood = 0;
    this.storageCapacity = 5;
    this.lastAction = "None yet";
    this.lastRule = null;
    this.ruleCounts = {
      "eat-fresh": 0, "eat-stored": 0, "store-food": 0, fight: 0,
      "seek-food": 0, "approach-oob": 0, explore: 0,
    };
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

  get isHungry() {
    return (this.maxHealth - this.health) * 100 >= this.maxHealth * this.hungerPoint;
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

export class OobWorld {
  constructor() {
    this.bounds = { ...WORLD_BOUNDS };
    this.populationMode = "12";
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

  reset(mode = this.populationMode) {
    const ruleIds = [...this.rules.byId.keys()];
    const exactOrders = mode === "permutes" ? shuffle([...permutations(ruleIds)]) : null;
    const total = exactOrders ? exactOrders.length : Number(mode);
    if (!exactOrders && ![12, 120, 1200].includes(total)) throw new Error("Unknown population size");
    this.populationMode = String(mode);
    this.scale = Math.sqrt(total / INITIAL_OOB_COUNT);
    this.initialFoodCount = Math.round(INITIAL_FOOD_COUNT * total / INITIAL_OOB_COUNT);
    this.bounds.width = WORLD_BOUNDS.width * this.scale;
    this.bounds.height = WORLD_BOUNDS.height * this.scale;
    // Food uses most of the added map extent; its density falls as the world grows.
    this.foodRadiusX = 118 + 0.45 * (this.bounds.width - WORLD_BOUNDS.width);
    this.foodRadiusY = 118 + 0.45 * (this.bounds.height - WORLD_BOUNDS.height);
    this.foodRotation = Math.random() * 2 * Math.PI;
    this.foodDrops = 0;
    this.cycle = 0;
    this.rules.resetStatistics();
    const startingPositions = scaledStartingPositions(total, this.bounds);
    this.oobs = startingPositions.map((position, index) => {
      return new Oob(
        index + 1,
        OOB_COLORS[index % OOB_COLORS.length],
        OOB_FACES[index % OOB_FACES.length],
        position,
        exactOrders ? exactOrders[index] : shuffle(ruleIds),
      );
    });
    this.activeOobs = this.oobs.slice();
    this.food = Array.from(
      { length: this.initialFoodCount },
      (_, index) => this.createFoodParticle(index + 1),
    );
    this.physics.indexWorld(this.oobs, this.food);
    this.physics.settleBodies(this.oobs);
  }

  createFoodParticle(id) {
    const centerX = this.bounds.width / 2;
    const centerY = this.bounds.height / 2;
    let angle, distance;
    if (this.scale === 1) {
      angle = Math.random() * Math.PI * 2;
      distance = Math.sqrt(Math.random());
    } else {
      // Equal-area radial bands and a rotated spiral keep large fields evenly spread.
      distance = Math.sqrt((id - 1 + Math.random()) / this.initialFoodCount);
      angle = this.foodRotation + id * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.4 / Math.sqrt(id);
    }
    return new FoodParticle(
      id,
      centerX + Math.cos(angle) * distance * this.foodRadiusX,
      centerY + Math.sin(angle) * distance * this.foodRadiusY,
    );
  }

  depositCornerFood() {
    const dropIndex = this.foodDrops++;
    const corner = FOOD_CORNERS[dropIndex % FOOD_CORNERS.length];
    const count = Math.round(this.initialFoodCount * 0.1);
    const firstId = this.initialFoodCount + dropIndex * count + 1;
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
      const particle = new FoodParticle(firstId + i, x, y);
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
    oob.lastMovement = this.physics.moveOob(oob, movement, this.oobs);
    oob.lifetimeDistance += oob.lastMovement;
  }

  runCycle() {
    const events = [];
    const activeOobs = this.livingOobs;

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

    this.cycle += 1;
    if (this.cornerFoodEnabled && this.cycle % FOOD_DROP_INTERVAL === 0) events.push(this.depositCornerFood());
    for (const oob of activeOobs) {
      oob.body.velocity.x = 0;
      oob.body.velocity.y = 0;
    }

    for (const oob of activeOobs) {
      oob.takeDamage(TIME_VITALITY_COST);
      oob.age += 1;

      if (!oob.isAlive) {
        oob.death = { cycle: this.cycle, cause: "Vitality exhausted by time", food: oob.storedFood };
        oob.lastAction = "Vitality exhausted by time";
        oob.lastRule = "time-vitality";
        events.push({
          action: "system",
          rule: "time-vitality",
          message: oob.name + " goes dormant as its vitality runs out.",
        });
      }
    }

    for (const oob of shuffle(activeOobs.filter((oob) => oob.isAlive))) {
      if (!oob.isAlive) {
        continue;
      }

      const perception = oob.ruleOrder[0] === "explore" ? null : this.physics.perceive(oob, this.oobs, this.food);
      const outcome = this.rules.execute({
        oob,
        perception,
        world: this,
      });

      if (outcome?.message) events.push(outcome);
    }

    this.activeOobs = activeOobs.filter(oob => oob.isAlive);
    this.physics.settleBodies(this.activeOobs);
    return { completed: true, events };
  }
}
