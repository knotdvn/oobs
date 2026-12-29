import { motionMath } from "./replay.js";
import { homeNames, homeDescriptions, homeRules } from "./homes.js";
import { circlesTouch } from "./physics.js";

export const RULE_WORDS = Object.freeze({
  ...homeNames,
  "eat-fresh": "Forage and Feed", "eat-stored": "Feed from Storage", "store-food": "Forage and Storage",
  offspring: "Create Offspring", fight: "Fight", "seek-food": "Seek Food", "approach-oob": "Seek Oob", explore: "Explore",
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
export const KILL_VITALITY_REWARD = 400;
const FIGHT_RECOIL = 100;

export function describeRule(id, oob) {
  if (id === "settle-away" && oob) return [
    "Must share an inherited home and have more than 100 vitality. This Oob settles at least " + oob.settlementDistance + " pixels from that home.",
    homeDescriptions[id][1]
  ];
  if (homeDescriptions[id]) return homeDescriptions[id];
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
      return [`${hungry} The Oob touches food or perceives a particle within ${halfStep}.`,
        `Eats touching food first. Otherwise it moves up to half a step toward the nearest eligible particle and eats it only if contact is reached. Fresh field food restores up to 300 vitality. Body food from a noncombat death restores up to ${BODY_FOOD_VITALITY}, including after storage. Other spilled food restores up to ${STORED_FOOD_VITALITY}. Vitality is capped at ${maximum}.`];
    case "eat-stored":
      return [`${hungry} The Oob needs at least one stored item and must be clear of all touching food, including dropped food.`,
        `Consumes its oldest stored item and restores up to ${BODY_FOOD_VITALITY} vitality for body food or ${STORED_FOOD_VITALITY} for other food, capped at ${maximum}.`];
    case "store-food":
      return [`The Oob touches food or perceives a particle within ${halfStep}. It has room in storage${oob ? ` (capacity ${oob.storageCapacity})` : ""}. Any hunger level qualifies.`,
        `Stores the first touching particle found. Otherwise it moves up to half a step toward the nearest eligible particle and stores it only if contact is reached. One portion is worth ${BODY_FOOD_VITALITY} vitality for body food or ${STORED_FOOD_VITALITY} for other food when eaten later.`];
    case "fight":
      return [`An opponent from a different founder family must be alive and within the attacker’s ${sight}, measured center to center. The bodies must touch or be within ${halfStep}.`,
        `Targets the eligible Oob with the lowest vitality. If needed, it moves straight toward that Oob and attacks on the same turn if contact is reached. Contact allows a 1.5-pixel gap. This Oob adds a random 1–4 to its attack${oob ? ` of ${oob.attack}` : ""}. The target independently adds 1–4 to its defense. A higher attack total deals ${FIGHT_DAMAGE} damage. A tie or higher defense costs the attacker ${FIGHT_RECOIL} vitality. If the strike kills the target, the attacker earns one kill. If recoil kills the attacker, the defender earns it. In either case the survivor gains up to ${KILL_VITALITY_REWARD} vitality, capped at its maximum. Combat deaths drop no food.`];
    case "offspring":
      return [oob ? `Current vitality must cover ${oob.offspringCost}% of maximum vitality, a cost of ${oob.maxHealth * oob.offspringCost / 100} for this Oob.` : "Current vitality must cover the offspring cost, an inherited 25–50% of maximum vitality.",
        "Pays the cost, then creates a nearby clone with 75% of the parent’s remaining vitality, rounded down to a multiple of 100 with no minimum. A share below 100 produces a dormant newborn that drops one piece of body food. A living clone inherits the parent’s traits and rule order, starts with empty storage and fresh lifetime counters, and first acts next cycle. Spending exactly the remaining vitality leaves both parent and offspring dormant."];
    case "seek-food":
      return [`The center of ${food} is within its ${sight}. Skip this rule if any food is touching or any perceived particle is within ${halfStep}. Hunger and available storage do not affect eligibility.`,
        `Clears its exploration waypoint, aims at the nearest such source and attempts ${step} with slight random variation. Eating or storing the food requires a separate rule selection.`];
    case "approach-oob":
      return [`The Oob starts its turn clear of all living Oobs, and another living Oob’s center is within this Oob’s ${sight}.`,
        `Clears its exploration waypoint, aims at the nearest living Oob (including family) and attempts ${step} with slight random variation. Attacking requires contact and a separate Fight selection.`];
    case "explore":
      return ["Always applies when reached. Any rule below Explore is skipped on a normal turn.",
        `When it needs a waypoint, it picks the farthest of 10 random points inside the map. It attempts ${step} toward the waypoint with slight variation in direction. It picks again within one body radius plus one step of arrival, after three consecutive low-movement checks, or after its estimated travel time plus 30 exploration turns.`];
  }
}

function randomInteger(minimum, maximum) {
  return Math.floor(motionMath.random() * (maximum - minimum + 1)) + minimum;
}

function reachContact(world, oob, target) {
  if (circlesTouch(oob.body, target)) return true;
  const dx = target.x - oob.body.x, dy = target.y - oob.body.y;
  const distance = Math.hypot(dx, dy);
  const step = Math.min(oob.movement / 2, distance - oob.body.radius - target.radius);
  oob.heading = motionMath.atan2(dy, dx);
  oob.lastMovement = world.physics.moveOob(oob, { x: dx / distance * step, y: dy / distance * step }, world.activeOobs);
  oob.lifetimeDistance += oob.lastMovement;
  return circlesTouch(oob.body, target);
}

function forage({ oob, perception, world }, eat) {
  const food = perception.forageTarget;
  if (!reachContact(world, oob, food)) return oob.name + " cannot reach the food.";

  world.removeFood(food.id);

  if (eat) {
    oob.mealValue += food.nutrition;
    const restored = oob.restoreVitality(food.nutrition, "forage", world.cycle);
    oob.foragedMeals++;
    return oob.name + " eats touching food and restores " + restored + " vitality.";
  }
  const stored = food.fromBody ? BODY_FOOD_VITALITY : STORED_FOOD_VITALITY;
  oob.storageInput += food.nutrition;
  oob.storageLoss += food.nutrition - stored;
  oob.storedNutrition.push(stored);
  oob.storedFood += 1;
  return oob.name + " stores touching food (" + oob.storedFood + "/" + oob.storageCapacity + ").";
}

function finishFight(winner, defeated, world, message, recoil = false) {
  winner.kills++;
  winner.restoreVitality(KILL_VITALITY_REWARD, "combat", world.cycle);
  world.recordDeath(defeated, message, { dropFood: false, opponent: winner.name, recoil });
  return message;
}

function createRules() {
  return [
    ...homeRules.map(rule => ({
      ...rule, label: homeNames[rule.id],
      action: ["return-home", "recall-food", "settle-away"].includes(rule.id) ? ACTION_TYPES.MOVE : ACTION_TYPES.STORE,
    })),
    {
      id: "eat-fresh",
      action: ACTION_TYPES.EAT,
      label: RULE_WORDS["eat-fresh"],
      applies: ({ oob, perception }) =>
        oob.isHungry && Boolean(perception.forageTarget),
      execute: (context) => forage(context, true),
    },
    {
      id: "eat-stored",
      action: ACTION_TYPES.EAT,
      label: RULE_WORDS["eat-stored"],
      applies: ({ oob, perception }) =>
        perception.touchingFood.length === 0 &&
        oob.storedFood > 0 &&
        oob.isHungry,
      execute: ({ oob, world }) => {
        if (oob.homeRations > 0) {
          oob.homeMeals++;
          oob.homeRations--;
        }
        oob.storedFood -= 1;
        const nutrition = oob.storedNutrition.shift() ?? STORED_FOOD_VITALITY;
        oob.mealValue += nutrition;
        const restored = oob.restoreVitality(nutrition, "storage", world.cycle);
        return oob.name + " eats from storage and restores " + restored + " vitality.";
      },
    },
    {
      id: "store-food",
      action: ACTION_TYPES.STORE,
      label: RULE_WORDS["store-food"],
      applies: ({ oob, perception }) =>
        oob.storedFood < oob.storageCapacity &&
        Boolean(perception.forageTarget),
      execute: context => forage(context, false),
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
          target.takeCombatDamage(FIGHT_DAMAGE);
          return target.isAlive
            ? oob.name +
                " strikes " +
                target.name +
                " for " +
                FIGHT_DAMAGE +
                " vitality."
            : finishFight(oob, target, world, oob.name + " sends " + target.name + " dormant.");
        }

        oob.takeCombatDamage(FIGHT_RECOIL);
        return oob.isAlive
          ? target.name +
              " blocks " +
              oob.name +
              "; recoil costs " +
              FIGHT_RECOIL +
              " vitality."
          : finishFight(target, oob, world,
              target.name + " blocks the attack. " + oob.name + " goes dormant from recoil.", true);
      },
    },
    {
      id: "offspring",
      action: ACTION_TYPES.OFFSPRING,
      label: RULE_WORDS.offspring,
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
      applies: ({ perception }) => !perception.forageTarget && Boolean(perception.nearestFood),
      execute: ({ oob, perception, world }) => world.move(oob, perception.nearestFood),
    },
    {
      id: "approach-oob",
      action: ACTION_TYPES.MOVE,
      label: RULE_WORDS["approach-oob"],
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
