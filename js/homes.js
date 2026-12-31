import { motionMath } from "./replay.js";
import { circlesTouch, distanceBetween } from "./physics.js";

export const HOME_COST = 100;
export const HOME_CAPACITY = 100;

export const homeNames = {
  "settle-away": "Settle Away",
  "recall-food": "Recall Food",
  "stay-home": "Stay Home",
  "build-home": "Build Home",
  "return-home": "Return Home",
  "deposit-home": "Deposit at Home",
  "withdraw-home": "Withdraw from Home",
};

export const homeDescriptions = {
  "settle-away": [
    "A clone sharing an inherited home needs more than 100 vitality. Its minimum distance from that home is inherited, from 80 to 400 pixels in 40-pixel steps.",
    "Moves one step toward a site beyond that distance. When selected at or beyond the minimum, spends 100 vitality to build an empty private home here instead of moving. The old home keeps its stock and other residents. Only future offspring inherit access to the new home."
  ],
  "recall-food": [
    "No loose food is visible. The Oob remembers a food location and is hungry or has room to gather below its return load.",
    "Moves one step toward the last observed food outside pickup reach. The closest visible candidate replaces the memory. When the location comes into view, the Oob must use its usual rules to seek or collect food. An empty location is forgotten."
  ],
  "stay-home": [
    "Touching its own home, below the hunger threshold, with at least five portions at home.",
    "Spends one turn at home without moving. The usual vitality tick still applies. Hunger or low stock makes this rule ineligible."
  ],
  "build-home": [
    "Needs no existing home and more than " + HOME_COST + " vitality after the cycle tick.",
    "Spends " + HOME_COST + " vitality to build a private, nonblocking store here. It holds " + HOME_CAPACITY + " portions. New offspring inherit access. Stocked homes survive the builder. An empty home survives while a living clone has deposited or withdrawn food there. A withdrawal counts immediately, even before eating. Homes reset each world."
  ],
  "return-home": [
    "Outside home contact, at or above its inherited return load (1–5 portions) and room to deposit while not hungry, or hungry with an empty pack and food at home. The corresponding transfer rule must be present.",
    "Moves one step toward the known home, even beyond perception. Transfer requires contact and another turn."
  ],
  "deposit-home": [
    "Touching its own home, carrying more than its travel reserve, below the hunger threshold and with space at home.",
    "Keeps its travel reserve and deposits as many surplus portions as fit, oldest first. Stored values stay unchanged."
  ],
  "withdraw-home": [
    "Touching its own stocked home with an empty pack and either hungry or assigned a positive travel reserve.",
    "Takes the oldest portions up to its travel reserve, or one when hungry with a zero reserve. This withdrawal immediately qualifies a living clone to keep the home alive. Feed from Storage is a separate rule and turn."
  ],
};

function buildHome(oob, world, origin = null) {
  oob.takeDamage(HOME_COST);
  oob.home = {
    x: oob.body.x, y: oob.body.y, radius: 20, builder: oob.name,
    builderSoul: oob.soul, founderSoul: oob.founderSoul, portions: [],
    origin: origin && {x: origin.x, y: origin.y, builder: origin.builder},
  };
  oob.settlementTarget = null;
  world.homes.push(oob.home);
  world.homeResidents.set(oob.home, [oob]);
  const counts = world.familyHomesBuilt;
  counts.set(oob.founderSoul, (counts.get(oob.founderSoul) ?? 0) + 1);
  return oob.name + " builds a home for " + HOME_COST + " vitality.";
}

function settlementTarget(oob, bounds) {
  const {home, body} = oob;
  const angle = motionMath.atan2(body.y - home.y, body.x - home.x);
  const radius = oob.settlementDistance + oob.movement;
  // Try the outward bearing first, then either side of it near map edges.
  for (let i = 0; i < 16; i++) {
    const bearing = angle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8;
    const x = home.x + radius * motionMath.cos(bearing);
    const y = home.y + radius * motionMath.sin(bearing);
    if (x >= body.radius && x <= bounds.width - body.radius &&
        y >= body.radius && y <= bounds.height - body.radius) return {x, y};
  }
  return {x: home.x < bounds.width / 2 ? bounds.width - body.radius : body.radius, y: home.y};
}

function canDeposit(o) {
  return !o.isHungry && o.storedFood > o.travelReserve && o.home.portions.length < HOME_CAPACITY;
}

function canWithdraw(o) {
  return (o.isHungry || o.travelReserve > 0) && !o.storedFood && o.home.portions.length > 0;
}

export const homeRules = [
  {
    id: "settle-away",
    applies: ({oob}) => Boolean(oob.parentSoul && oob.home && oob.home.builderSoul !== oob.soul &&
      oob.health > HOME_COST),
    execute({oob, world}) {
      if (distanceBetween(oob.body, oob.home) >= oob.settlementDistance) {
        return buildHome(oob, world, oob.home);
      }
      oob.settlementTarget ??= settlementTarget(oob, world.bounds);
      world.move(oob, oob.settlementTarget);
    }
  },
  {
    id: "recall-food",
    applies: ({oob, perception}) => Boolean(oob.foodMemory && !perception.nearestFood &&
      !perception.forageTarget && (oob.isHungry || oob.storedFood < (oob.home ? oob.returnLoad : oob.storageCapacity))),
    execute: ({oob, world}) => world.move(oob, oob.foodMemory)
  },
  {
    id: "stay-home",
    applies: ({oob}) => Boolean(oob.home && !oob.isHungry && oob.home.portions.length >= 5 &&
      circlesTouch(oob.body, oob.home)),
    execute: ({oob}) => oob.name + " stays home."
  },
  {
    id: "build-home",
    applies: ({oob}) => !oob.home && oob.health > HOME_COST,
    execute: ({oob, world}) => buildHome(oob, world)
  },
  {
    id: "return-home",
    applies: ({oob}) => Boolean(oob.home &&
      ((oob.storedFood >= oob.returnLoad && canDeposit(oob) && oob.ruleOrder.includes("deposit-home")) ||
       (oob.isHungry && canWithdraw(oob) && oob.ruleOrder.includes("withdraw-home"))) &&
      !circlesTouch(oob.body, oob.home)),
    execute: ({oob, world}) => world.move(oob, oob.home)
  },
  {
    id: "deposit-home",
    applies: ({oob}) => Boolean(oob.home && canDeposit(oob) && circlesTouch(oob.body, oob.home)),
    execute({oob, world}) {
      const count = Math.min(oob.storedFood - oob.travelReserve, HOME_CAPACITY - oob.home.portions.length);
      oob.home.portions.push(...oob.storedNutrition.splice(0, count));
      oob.storedFood -= count;
      oob.homeDeposits += count;
      world.recordHomeUse(oob, oob.home);
      oob.homeRations = Math.max(0, oob.homeRations - count);
      world.homeFood += count;
      return oob.name + " deposits " + count + " at home.";
    }
  },
  {
    id: "withdraw-home",
    applies: ({oob}) => Boolean(oob.home && canWithdraw(oob) && circlesTouch(oob.body, oob.home)),
    execute({oob, world}) {
      // Withdrawal requires an empty pack. Any later pickups queue behind this portion.
      const count = Math.min(oob.home.portions.length, Math.max(1, oob.travelReserve));
      oob.homeRations = count;
      world.recordHomeUse(oob, oob.home);
      oob.storedNutrition.push(...oob.home.portions.splice(0, count));
      oob.storedFood = count;
      world.homeFood -= count;
      return oob.name + " withdraws " + count + " from home.";
    }
  }
];
