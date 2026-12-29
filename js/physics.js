import { motionMath } from "./replay.js";
const CONTACT_TOLERANCE = 1.5;
const COLLISION_ELASTICITY = 0.45;

export function distanceBetween(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

export function circlesTouch(first, second, tolerance = CONTACT_TOLERANCE) {
  return distanceBetween(first, second) <= first.radius + second.radius + tolerance;
}

function limitVector(vector, maximumLength) {
  const length = Math.hypot(vector.x, vector.y);

  if (length === 0 || length <= maximumLength) {
    return { x: vector.x, y: vector.y, length };
  }

  const scale = maximumLength / length;
  return {
    x: vector.x * scale,
    y: vector.y * scale,
    length: maximumLength,
  };
}

// Store each center once. Moving bodies change buckets immediately, so later
// turns in the same cycle see collisions and food pickups at their new positions.
class SpatialGrid {
  constructor(bounds, cellSize) {
    this.size = cellSize;
    this.columns = Math.floor(bounds.width / cellSize) + 1;
    this.rows = Math.floor(bounds.height / cellSize) + 1;
    this.cells = new Map();
    this.keys = new Map();
  }

  update(item, point) {
    const key = Math.floor(point.y / this.size) * this.columns + Math.floor(point.x / this.size);
    if (this.keys.get(item) === key) return;
    this.remove(item);
    if (!this.cells.has(key)) this.cells.set(key, new Set());
    this.cells.get(key).add(item);
    this.keys.set(item, key);
  }

  remove(item) {
    const key = this.keys.get(item);
    if (key === undefined) return;
    const cell = this.cells.get(key);
    cell.delete(item);
    if (!cell.size) this.cells.delete(key);
    this.keys.delete(item);
  }

  nearby(point, radius) {
    const result = [];
    const left = Math.max(0, Math.floor((point.x - radius) / this.size));
    const right = Math.min(this.columns - 1, Math.floor((point.x + radius) / this.size));
    const top = Math.max(0, Math.floor((point.y - radius) / this.size));
    const bottom = Math.min(this.rows - 1, Math.floor((point.y + radius) / this.size));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const bucket = this.cells.get(y * this.columns + x);
        if (bucket) for (const item of bucket) result.push(item);
      }
    }
    return result;
  }
}

export class PhysicsSystem {
  constructor(bounds) {
    this.bounds = bounds;
  }

  indexWorld(oobs, food) {
    this.bodyGrid = null;
    this.foodGrid = null;
    this.maxRadius = Math.max(...oobs.map(o => o.body.radius));
    if (oobs.length <= 12) return;
    this.bodyGrid = new SpatialGrid(this.bounds, 128);
    this.foodGrid = new SpatialGrid(this.bounds, 256);
    for (const o of oobs) if (o.isAlive) this.bodyGrid.update(o, o.body);
    for (const particle of food) this.foodGrid.update(particle, particle);
  }

  perceive(oob, oobs, foodParticles) {
    const body = oob.body;
    const sight = oob.perceptionRadius;
    const remembers = oob.ruleOrder.includes("recall-food");
    const foodRange = remembers || oob.ruleOrder.includes("seek-food") ? sight : 0;
    let nextFood = null, nextDistance = Infinity;
    const oobRange = oob.ruleOrder.includes("approach-oob") ? sight : 0;
    const touchingFood = [];
    let fightTarget = null, forageTarget = null;
    let touchingOob = false;
    const reach = Math.max(CONTACT_TOLERANCE, oob.movement / 2) + 1e-9;
    let forageDistance = Infinity;
    let nearestFood = null, nearestOob = null;
    let foodDistance = Infinity, oobDistance = Infinity;

    const foodSearch = Math.max(foodRange, body.radius + 5 + reach);
    for (const food of this.foodGrid?.nearby(body, foodSearch) ?? foodParticles) {
      const dx = food.x - body.x, dy = food.y - body.y;
      const contact = body.radius + food.radius + CONTACT_TOLERANCE;
      const forageRange = Math.min(sight, body.radius + food.radius + reach);
      const range = Math.max(contact, foodRange, forageRange);
      if (Math.abs(dx) > range || Math.abs(dy) > range) continue;
      const distance = Math.hypot(dx, dy);
      if (distance <= contact) touchingFood.push(food);
      if (distance <= forageRange && distance < forageDistance) {
        forageTarget = food;
        forageDistance = distance;
      }
      if (distance <= foodRange && distance < foodDistance) {
        nextDistance = foodDistance;
        nextFood = nearestFood;
        foodDistance = distance;
        nearestFood = food;
      } else if (remembers && distance <= sight && distance < nextDistance) {
        nextDistance = distance;
        nextFood = food;
      }
    }

    if (remembers) {
      // Remember coordinates only. A distant meal disappearing cannot notify the Oob.
      const target = nearestFood === (touchingFood[0] ?? forageTarget) ? nextFood : nearestFood;
      const memory = oob.foodMemory;
      if (target) {
        if (memory?.id !== target.id) oob.foodMemory = {id: target.id, x: target.x, y: target.y};
      } else if (memory && distanceBetween(body, memory) <= sight) {
        oob.foodMemory = null;
      }
    }
    const canFight = oob.ruleOrder.includes("fight");
    if (oobRange || canFight) {
      // Allow coordinate roundoff at the inclusive edge of attack reach.
      const bodySearch = Math.min(sight, Math.max(oobRange, body.radius + this.maxRadius + reach));
      for (const other of this.bodyGrid?.nearby(body, bodySearch) ?? oobs) {
        if (other === oob || !other.isAlive) continue;
        const dx = other.body.x - body.x, dy = other.body.y - body.y;
        const fightRange = Math.min(sight, body.radius + other.body.radius + reach);
        const range = Math.max(fightRange, oobRange);
        if (Math.abs(dx) > range || Math.abs(dy) > range) continue;
        const distance = Math.hypot(dx, dy);
        if (distance <= body.radius + other.body.radius + CONTACT_TOLERANCE) touchingOob = true;
        if (canFight && distance <= fightRange && other.founderSoul !== oob.founderSoul &&
            (!fightTarget || other.health < fightTarget.health)) {
          fightTarget = other;
        }
        if (distance <= oobRange && distance < oobDistance) {
          oobDistance = distance;
          nearestOob = other;
        }
      }
    }
    return { touchingFood, forageTarget: touchingFood[0] ?? forageTarget, fightTarget, nearestFood, nearestOob, touchingOob };
  }

  moveOob(oob, desiredMovement, allOobs) {
    if (!oob.isAlive) return 0;

    const body = oob.body;
    const movement = limitVector(desiredMovement, oob.movement);
    const start = { x: body.x, y: body.y };

    body.velocity.x = movement.x;
    body.velocity.y = movement.y;

    if (movement.length === 0) {
      return 0;
    }

    const steps = Math.max(1, Math.ceil(movement.length));
    const stepX = movement.x / steps;
    const stepY = movement.y / steps;

    for (let step = 0; step < steps; step += 1) {
      body.x += stepX;
      body.y += stepY;
      this.resolveWallCollision(body);

      const neighbors = this.bodyGrid?.nearby(body, body.radius + this.maxRadius) ?? allOobs;
      for (const other of neighbors) {
        if (other === oob || !other.isAlive) {
          continue;
        }
        if (this.resolveBodyCollision(body, other.body)) this.bodyGrid?.update(other, other.body);
      }
    }

    this.bodyGrid?.update(oob, body);
    const actualDistance = Math.hypot(body.x - start.x, body.y - start.y);
    return Math.min(oob.movement, actualDistance);
  }

  settleBodies(allOobs, passes = 10) {
    const oobs = allOobs.filter(oob => oob.isAlive);
    for (let pass = 0; pass < passes; pass += 1) {
      let collided = false;
      for (let i = 0; i < oobs.length; i++) {
        const oob = oobs[i];
        const body = oob.body;
        this.resolveWallCollision(body);
        const neighbors = this.bodyGrid?.nearby(body, body.radius + this.maxRadius) ?? oobs;
        for (let j = this.bodyGrid ? 0 : i + 1; j < neighbors.length; j++) {
          const other = neighbors[j];
          if (!other.isAlive || other.soul <= oob.soul) continue;
          if (this.resolveBodyCollision(body, other.body)) {
            collided = true;
            this.bodyGrid?.update(other, other.body);
          }
        }
        this.bodyGrid?.update(oob, body);
      }
      if (!collided) break;
    }
  }

  resolveWallCollision(body) {
    const left = body.radius;
    const right = this.bounds.width - body.radius;
    const top = body.radius;
    const bottom = this.bounds.height - body.radius;

    if (body.x < left) {
      body.x = left;
      body.velocity.x = Math.abs(body.velocity.x) * COLLISION_ELASTICITY;
    } else if (body.x > right) {
      body.x = right;
      body.velocity.x = -Math.abs(body.velocity.x) * COLLISION_ELASTICITY;
    }

    if (body.y < top) {
      body.y = top;
      body.velocity.y = Math.abs(body.velocity.y) * COLLISION_ELASTICITY;
    } else if (body.y > bottom) {
      body.y = bottom;
      body.velocity.y = -Math.abs(body.velocity.y) * COLLISION_ELASTICITY;
    }
  }

  resolveBodyCollision(first, second) {
    let deltaX = second.x - first.x;
    let deltaY = second.y - first.y;
    const minimumDistance = first.radius + second.radius;
    if (Math.abs(deltaX) >= minimumDistance || Math.abs(deltaY) >= minimumDistance) return false;
    const distance = Math.hypot(deltaX, deltaY);

    if (distance >= minimumDistance) {
      return false;
    }

    let normalX;
    let normalY;

    if (distance === 0) {
      const angle = ((first.id + second.id) % 12) * (Math.PI / 6);
      normalX = motionMath.cos(angle);
      normalY = motionMath.sin(angle);
    } else {
      normalX = deltaX / distance;
      normalY = deltaY / distance;
    }

    const overlap = minimumDistance - distance;
    const firstInverseMass = 1 / first.mass;
    const secondInverseMass = 1 / second.mass;
    const inverseMassTotal = firstInverseMass + secondInverseMass;

    first.x -= normalX * overlap * (firstInverseMass / inverseMassTotal);
    first.y -= normalY * overlap * (firstInverseMass / inverseMassTotal);
    second.x += normalX * overlap * (secondInverseMass / inverseMassTotal);
    second.y += normalY * overlap * (secondInverseMass / inverseMassTotal);

    const relativeVelocityX = second.velocity.x - first.velocity.x;
    const relativeVelocityY = second.velocity.y - first.velocity.y;
    const normalVelocity =
      relativeVelocityX * normalX + relativeVelocityY * normalY;

    if (normalVelocity < 0) {
      const impulse =
        (-(1 + COLLISION_ELASTICITY) * normalVelocity) / inverseMassTotal;
      const impulseX = impulse * normalX;
      const impulseY = impulse * normalY;

      first.velocity.x -= impulseX * firstInverseMass;
      first.velocity.y -= impulseY * firstInverseMass;
      second.velocity.x += impulseX * secondInverseMass;
      second.velocity.y += impulseY * secondInverseMass;
    }

    this.resolveWallCollision(first);
    this.resolveWallCollision(second);
    return true;
  }
}
