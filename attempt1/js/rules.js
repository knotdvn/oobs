export const RULE_WORDS = Object.freeze({
  "eat-fresh": "Eat touching food", "eat-stored": "Eat stored food", "store-food": "Store",
  fight: "Fight", "seek-food": "Seek food", "approach-oob": "Approach Oob", explore: "Explore",
});

export function orderKey(order) {
  return order.map(id => RULE_WORDS[id]).join(" > ");
}

export const ACTION_TYPES = Object.freeze({
  EAT: "eat",
  STORE: "store",
  FIGHT: "fight",
  MOVE: "move",
});

const STORED_FOOD_VITALITY = 200;
const FIGHT_DAMAGE = 200;
const FIGHT_RECOIL = 100;

function randomInteger(minimum, maximum) {
  return Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
}

function takeTouchingFood({ oob, perception, world }, eat) {
  const food = perception.touchingFood[0];
  const source = food.owner ? "food from " + food.owner.name : "touching food";
  if (food.owner) {
    food.owner.storedFood -= 1;
  } else {
    world.removeFood(food.id);
  }

  if (eat) {
    const nutrition = food.owner ? STORED_FOOD_VITALITY : food.nutrition;
    const restored = Math.min(nutrition, oob.maxHealth - oob.health);
    oob.health += restored;
    return oob.name + " eats " + source + " and restores " + restored + " vitality.";
  }
  oob.storedFood += 1;
  return oob.name + " stores " + source + " (" + oob.storedFood + "/" + oob.storageCapacity + ").";
}

function finishFight(winner, defeated, world, message) {
  defeated.death = { cycle: world.cycle, cause: message, food: defeated.storedFood };
  if (defeated.storedFood === 0 || (!winner.isHungry && winner.storedFood >= winner.storageCapacity)) {
    return message;
  }
  // Resolve the winner's first pickup before another Oob can take a turn.
  const pickup = world.rules.execute({
    oob: winner,
    perception: { touchingFood: [{ owner: defeated }], touchingOobs: [] },
    world,
  }, ["eat-fresh", "store-food"]);
  return pickup ? message + " " + pickup.message : message;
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
          STORED_FOOD_VITALITY,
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
        perception.touchingFood.length > 0,
      execute: (context) => takeTouchingFood(context, false),
    },
    {
      id: "fight",
      action: ACTION_TYPES.FIGHT,
      label: "Fought an oob",
      applies: ({ perception }) => perception.touchingOobs.length > 0,
      execute: ({ oob, perception, world }) => {
        const target = perception.touchingOobs.reduce((weakest, candidate) =>
          candidate.health < weakest.health ? candidate : weakest,
        );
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
      id: "seek-food",
      action: ACTION_TYPES.MOVE,
      label: "Sought food",
      applies: ({ perception }) => Boolean(perception.nearestFood),
      execute: ({ oob, perception, world }) => world.move(oob, perception.nearestFood),
    },
    {
      id: "approach-oob",
      action: ACTION_TYPES.MOVE,
      label: "Approached an Oob",
      applies: ({ perception }) => Boolean(perception.nearestOob),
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
