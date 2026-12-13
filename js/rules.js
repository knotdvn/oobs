import { circlesTouch } from "./physics.js";

export const RULE_WORDS = Object.freeze({
  "eat-fresh": "Eat touching food", "eat-stored": "Eat stored food", "store-food": "Store",
  offspring: "Create offspring", fight: "Fight", "seek-food": "Seek food", "approach-oob": "Approach Oob", explore: "Explore",
});

export function orderKey(order) {
  return order.map(id => RULE_WORDS[id]).join(" > ");
}

export const ACTION_TYPES = Object.freeze({
  EAT: "eat",
  STORE: "store",
  FIGHT: "fight",
  MOVE: "move",
  OFFSPRING: "offspring",
});

export const BODY_FOOD_VITALITY = 150;
export const STORED_FOOD_VITALITY = 200;
const FIGHT_DAMAGE = 200;
const KILL_VITALITY_REWARD = 250;
const FIGHT_RECOIL = 100;

export function describeRule(id, oob) {
  const hungry = oob
    ? `At least ${oob.hungerPoint}% of maximum vitality must be empty (${oob.maxHealth * (100 - oob.hungerPoint) / 100} vitality or less).`
    : "The percentage of missing vitality must reach the Oob’s Hunger Point.";
  const maximum = oob?.maxHealth ?? "the Oob’s maximum vitality";
  const halfStep = oob ? `a ${oob.movement / 2}-pixel edge gap` : "an edge gap of at most half its movement";
  const sight = oob ? `${oob.perceptionRadius}-pixel perception radius` : "perception radius";
  const step = oob ? `a ${oob.movement}-pixel step` : "a step based on its movement";
  const food = "a food particle on the ground";
  switch (id) {
    case "eat-fresh":
      return [`${hungry} The Oob must also be touching ${food}.`,
        `Consumes one item. Fresh field food restores up to 300 vitality. The single piece formed from a dead Oob restores up to ${BODY_FOOD_VITALITY}, including after storage. Other spilled food restores up to ${STORED_FOOD_VITALITY}. Vitality is capped at ${maximum}.`];
    case "eat-stored":
      return [`${hungry} The Oob needs at least one stored item and must be clear of all touching food, including dropped food.`,
        `Consumes its oldest stored item and restores up to ${BODY_FOOD_VITALITY} vitality for body food or ${STORED_FOOD_VITALITY} for other food, capped at ${maximum}.`];
    case "store-food":
      return [`The Oob touches food or perceives a particle within ${halfStep}. It has room in storage${oob ? ` (capacity ${oob.storageCapacity})` : ""}. Any hunger level qualifies.`,
        "Takes touching food first. Otherwise it moves up to half a step toward reachable food and stores one item if it reaches contact. Vitality stays the same."];
    case "fight":
      return [`A living Oob from another founder must be within its ${sight}, measured between centers. Its body must already touch or be within ${halfStep}.`,
        `Targets the eligible Oob with the lowest vitality. If needed, it moves straight toward that Oob and attacks on the same turn if contact is reached. Contact allows a 1.5-pixel gap. This Oob adds a random 1–4 to its attack${oob ? ` of ${oob.attack}` : ""}. The target independently adds 1–4 to its defense. A higher attack total deals ${FIGHT_DAMAGE} damage. A tie or higher defense costs the attacker ${FIGHT_RECOIL} vitality. If damage or recoil kills an Oob, the survivor gains ${KILL_VITALITY_REWARD} vitality, capped at its maximum. The defeated Oob’s body and stored food disappear.`];
    case "offspring":
      return [oob ? `Current vitality must cover ${oob.offspringCost}% of maximum vitality, a cost of ${oob.maxHealth * oob.offspringCost / 100} for this Oob.` : "Current vitality must cover the offspring cost, an inherited 25–50% of maximum vitality.",
        "Pays the cost, then creates a nearby clone with 75% of the parent’s remaining vitality, rounded down to a multiple of 100. A share below 100 produces a dormant offspring. The clone inherits the parent’s traits and rule order, starts with empty storage, and first acts next cycle. Spending exactly the remaining vitality leaves both dormant."];
    case "seek-food":
      return [`The Oob starts its turn clear of all food, and the center of ${food} is within its ${sight}. Hunger and available storage do not affect eligibility.`,
        `Aims at the nearest such source and attempts ${step} with slight random variation. Eating or storing the food requires a separate rule selection.`];
    case "approach-oob":
      return [`The Oob starts its turn clear of all living Oobs, and another living Oob’s center is within this Oob’s ${sight}.`,
        `Aims at the nearest living Oob and attempts ${step} with slight random variation. Attacking requires contact and a separate Fight selection.`];
    case "explore":
      return ["Always applies when reached. Any rule below Explore is skipped on a normal turn.",
        `Chooses the farthest of 10 random map points and attempts ${step} toward it. It keeps the destination until it gets within one body radius plus one step, the travel allowance expires, or it makes little progress three times in succession.`];
  }
}

function randomInteger(minimum, maximum) {
  return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

function reachContact(world, oob, target) {
  if (circlesTouch(oob.body, target)) return true;
  const dx = target.x - oob.body.x, dy = target.y - oob.body.y;
  const distance = Math.hypot(dx, dy);
  const step = Math.min(oob.movement / 2, distance - oob.body.radius - target.radius);
  oob.heading = Math.atan2(dy, dx);
  oob.lastMovement = world.physics.moveOob(oob, { x: dx / distance * step, y: dy / distance * step }, world.activeOobs);
  oob.lifetimeDistance += oob.lastMovement;
  return circlesTouch(oob.body, target);
}

function takeTouchingFood({ oob, perception, world }, eat, food = perception.touchingFood[0]) {
  world.removeFood(food.id);

  if (eat) {
    const restored = Math.min(food.nutrition, oob.maxHealth - oob.health);
    oob.health += restored;
    return oob.name + " eats touching food and restores " + restored + " vitality.";
  }
  oob.storedNutrition.push(food.fromBody ? BODY_FOOD_VITALITY : STORED_FOOD_VITALITY);
  oob.storedFood += 1;
  return oob.name + " stores touching food (" + oob.storedFood + "/" + oob.storageCapacity + ").";
}

function finishFight(winner, defeated, world, message) {
  winner.kills++;
  winner.health = Math.min(winner.maxHealth, winner.health + KILL_VITALITY_REWARD);
  world.recordDeath(defeated, message, { dropFood: false });
  return message;
}

function createRules() {
  return [
    {
      id: "eat-fresh",
      action: ACTION_TYPES.EAT,
      label: "Ate touching food",
      applies: ({ oob, perception }) =>
        oob.isHungry && perception.touchingFood.length > 0,
      execute: (context) => takeTouchingFood(context, true),
    },
    {
      id: "eat-stored",
      action: ACTION_TYPES.EAT,
      label: "Ate stored food",
      applies: ({ oob, perception }) =>
        perception.touchingFood.length === 0 &&
        oob.storedFood > 0 &&
        oob.isHungry,
      execute: ({ oob }) => {
        oob.storedFood -= 1;
        const restored = Math.min(
          oob.storedNutrition.shift() ?? STORED_FOOD_VITALITY,
          oob.maxHealth - oob.health,
        );
        oob.health += restored;
        return oob.name + " eats from storage and restores " + restored + " vitality.";
      },
    },
    {
      id: "store-food",
      action: ACTION_TYPES.STORE,
      label: "Stored food",
      applies: ({ oob, perception }) =>
        oob.storedFood < oob.storageCapacity &&
        (perception.touchingFood.length > 0 || Boolean(perception.storeTarget)),
      execute: context => {
        if (context.perception.touchingFood.length) return takeTouchingFood(context, false);
        const food = context.perception.storeTarget;
        if (!reachContact(context.world, context.oob, food)) return context.oob.name + " cannot reach food to store.";
        return takeTouchingFood(context, false, food);
      },
    },
    {
      id: "fight",
      action: ACTION_TYPES.FIGHT,
      label: "Fought an oob",
      applies: ({ perception }) => Boolean(perception.fightTarget),
      execute: ({ oob, perception, world }) => {
        const target = perception.fightTarget;
        if (!reachContact(world, oob, target.body)) {
          return oob.name + " moves to fight " + target.name + " but cannot reach contact.";
        }
        const strike = oob.attack + randomInteger(1, 4);
        const block = target.defense + randomInteger(1, 4);

        if (strike > block) {
          target.takeDamage(FIGHT_DAMAGE);
          return target.isAlive
            ? oob.name +
                " strikes " +
                target.name +
                " for " +
                FIGHT_DAMAGE +
                " vitality."
            : finishFight(oob, target, world, oob.name + " sends " + target.name + " dormant.");
        }

        oob.takeDamage(FIGHT_RECOIL);
        return oob.isAlive
          ? target.name +
              " blocks " +
              oob.name +
              "; recoil costs " +
              FIGHT_RECOIL +
              " vitality."
          : finishFight(target, oob, world,
              target.name + " blocks the attack. " + oob.name + " goes dormant from recoil.");
      },
    },
    {
      id: "offspring",
      action: ACTION_TYPES.OFFSPRING,
      label: "Created offspring",
      applies: ({ oob }) => oob.health >= oob.offspringVitalityCost,
      execute: ({ oob, world }) => {
        const child = world.createOffspring(oob);
        return oob.name + " spends " + oob.offspringVitalityCost + " vitality to create " + child.name + ".";
      },
    },
    {
      id: "seek-food",
      action: ACTION_TYPES.MOVE,
      label: "Sought food",
      applies: ({ perception }) => perception.touchingFood.length === 0 && Boolean(perception.nearestFood),
      execute: ({ oob, perception, world }) => world.move(oob, perception.nearestFood),
    },
    {
      id: "approach-oob",
      action: ACTION_TYPES.MOVE,
      label: "Approached an Oob",
      applies: ({ perception }) => Boolean(perception.nearestOob) && !perception.touchingOob,
      execute: ({ oob, perception, world }) => world.move(oob, perception.nearestOob.body),
    },
    {
      id: "explore",
      action: ACTION_TYPES.MOVE,
      label: "Explored",
      applies: () => true,
      execute: ({ oob, world }) => world.move(oob),
    },
  ];
}

export class RuleSystem {
  constructor() {
    this.rules = createRules();
    this.byId = new Map(this.rules.map(rule => [rule.id, rule]));
    this.actionCounts = new Map(
      Object.values(ACTION_TYPES).map((action) => [action, 0]),
    );
  }

  resetStatistics() {
    for (const action of this.actionCounts.keys()) {
      this.actionCounts.set(action, 0);
    }
  }

  select(context, order = context.oob.ruleOrder) {
    for (const id of order) {
      const rule = this.byId.get(id);
      if (rule.applies(context)) return rule;
    }
    return null;
  }

  execute(context, order) {
    const selectedRule = this.select(context, order);

    if (!selectedRule) {
      context.oob.lastAction = "No action";
      return null;
    }

    const message = selectedRule.execute(context);
    context.oob.lastAction = selectedRule.label;
    context.oob.lastRule = selectedRule.id;
    context.oob.ruleCounts[selectedRule.id]++;
    this.actionCounts.set(
      selectedRule.action,
      this.getActionCount(selectedRule.action) + 1,
    );

    return {
      action: selectedRule.action,
      rule: selectedRule.id,
      message,
    };
  }

  getActionCount(action) {
    return this.actionCounts.get(action) ?? 0;
  }
}
