import test from "node:test";
import assert from "node:assert/strict";
import { OobWorld } from "../js/simulation.js";

function fixture() {
  const world = new OobWorld();
  world.reset("12");
  const [owner, stranger] = world.oobs;
  for (const o of [owner, stranger]) {
    o.returnLoad = 5;
    o.travelReserve = 0;
    o.health = 1000;
    o.hungerPoint = 50;
    o.ruleOrder = [...world.rules.byId.keys()];
    o.ruleCounts = Object.fromEntries(o.ruleOrder.map(id => [id, 0]));
  }
  const act = (oob, id) => world.rules.execute({oob, world, perception:{touchingFood:[]}}, [id]);
  return {world, owner, stranger, act};
}

test("only the builder and inheriting clones can draw from a home after the builder dies", () => {
  const {world, owner, stranger, act} = fixture();
  owner.health = 100;
  assert.equal(act(owner,"build-home"), null);
  owner.health = 1000;
  act(owner,"build-home");
  assert.equal(owner.health,900);
  assert.equal(act(owner,"build-home"),null);
  owner.storedFood = 2;
  owner.storedNutrition = [150,200];
  act(owner,"deposit-home");
  assert.equal(world.homeFood,2);
  assert.equal(owner.homeDeposits,2);
  const child = world.createOffspring(owner);
  owner.health = 0;
  world.recordDeath(owner,"test");
  for (const o of [child, stranger]) {
    Object.assign(o.body,{x:owner.body.x,y:owner.body.y});
    o.health = 200;
  }
  assert.equal(act(stranger,"withdraw-home"),null);
  assert.equal(act(child,"build-home"),null);
  act(child,"withdraw-home");
  assert.equal(act(child,"withdraw-home"),null);
  assert.equal(world.homeFood,1);
  assert.deepEqual(owner.home.portions,[200]);
  act(child,"eat-stored");
  assert.equal(child.health,350);
  assert.equal(child.homeMeals,1);
  assert.equal(child.homeDeposits,0);
  assert.equal(owner.homeMeals,0);
  assert.equal(child.storageLoss,0);
  world.reset("12",{seeds:[child]});
  assert.equal(world.homeFood,0);
  assert.equal(world.homes.length,0);
  assert.ok(world.oobs.every(o=>!o.home));
});

test("return requires a useful transfer and contact limits deposits to free space", () => {
  const {world, owner, act} = fixture();
  act(owner,"build-home");
  const {x,y} = owner.home;
  world.activeOobs = [owner];
  owner.body.x += x < 600 ? 250 : -250;
  assert.equal(act(owner,"return-home"),null);
  owner.storedNutrition = [150,200,200,200,150];
  owner.storedFood = 5;
  assert.equal(act(owner,"deposit-home"),null);
  const before = Math.abs(owner.body.x-x);
  act(owner,"return-home");
  assert.ok(Math.abs(owner.body.x-x)<before);
  Object.assign(owner.body,{x,y});
  assert.equal(act(owner,"return-home"),null);
  owner.home.portions = Array(98).fill(200);
  world.homeFood = 98;
  act(owner,"deposit-home");
  assert.equal(world.homeFood,100);
  assert.equal(owner.home.portions.length,100);
  assert.deepEqual(owner.storedNutrition,[200,200,150]);
  assert.equal(owner.storedFood,3);
  assert.equal(act(owner,"deposit-home"),null);
});

test("home meals count only when eaten, even with later pickups or redeposits", () => {
  const {owner, act} = fixture();
  act(owner,"build-home");
  owner.storedFood = 2;
  owner.storedNutrition = [150,200];
  act(owner,"deposit-home");
  owner.health = 100;
  act(owner,"withdraw-home");
  assert.equal(owner.homeMeals,0);
  owner.storedNutrition.push(200);
  owner.storedFood++;
  act(owner,"eat-stored");
  act(owner,"eat-stored");
  assert.equal(owner.homeMeals,1);
  act(owner,"withdraw-home");
  owner.health = 900;
  act(owner,"deposit-home");
  assert.equal(owner.homeDeposits,3);
  owner.health = 100;
  owner.storedNutrition.push(200);
  owner.storedFood++;
  act(owner,"eat-stored");
  assert.equal(owner.homeMeals,1);
});

test("return load, travel reserve, home meals and staying home", () => {
  const {world,owner,act} = fixture();
  owner.returnLoad = 4;
  owner.travelReserve = 2;
  act(owner,"build-home");
  owner.home.portions = [150,200,200,200,150];
  world.homeFood = 5;
  assert.ok(act(owner,"stay-home"));
  act(owner,"withdraw-home");
  assert.deepEqual(owner.storedNutrition,[150,200]);
  assert.equal(act(owner,"stay-home"),null);
  assert.equal(act(owner,"deposit-home"),null);
  const {x,y} = owner.home;
  owner.body.x += x < 600 ? 200 : -200;
  owner.storedNutrition.push(200);
  owner.storedFood++;
  assert.equal(act(owner,"return-home"),null);
  owner.storedNutrition.push(150);
  owner.storedFood++;
  assert.ok(act(owner,"return-home"));
  Object.assign(owner.body,{x,y});
  act(owner,"deposit-home");
  assert.equal(world.homeFood,5);
  assert.equal(owner.storedFood,2);
  assert.equal(owner.homeRations,0);
  owner.health = 100;
  assert.equal(act(owner,"stay-home"),null);
  act(owner,"eat-stored");
  assert.equal(owner.homeMeals,0);
  owner.health = 900;
  const child = world.createOffspring(owner);
  assert.equal(child.returnLoad,4);
  assert.equal(child.travelReserve,2);
  assert.equal(child.foodMemory,null);
});

test("recall uses an observation until the missing food spot comes back into view", () => {
  const {world,owner} = fixture();
  Object.assign(owner.body,{x:300,y:300});
  owner.perceptionRadius = 100;
  world.activeOobs = [owner];
  const food = [{id:1,x:300,y:300,radius:4},{id:2,x:380,y:300,radius:4}];
  const see = () => world.physics.perceive(owner,[owner],food);
  see();
  assert.equal(owner.foodMemory.id,2);
  owner.body.x = 120;
  food.length = 0;
  const perception = see();
  assert.ok(world.rules.execute({oob:owner,world,perception},["recall-food"]));
  assert.ok(owner.body.x > 120);
  owner.body.x = 310;
  see();
  assert.equal(owner.foodMemory,null);
});

test("settlement splits access without moving stock or changing existing offspring", () => {
  const {world, owner, act} = fixture();
  owner.settlementDistance = 160;
  owner.offspringCost = 25;
  Object.assign(owner.body,{x:300,y:300});
  act(owner,"build-home");
  assert.equal(act(owner,"settle-away"),null);
  owner.home.portions.push(150);
  world.homeFood++;
  const child = world.createOffspring(owner);
  const sibling = world.createOffspring(owner);
  child.health = 900;
  const earlier = world.createOffspring(child);
  assert.equal(child.settlementDistance,160);
  Object.assign(child.body,{x:460,y:300});
  child.health = 100;
  assert.equal(act(child,"settle-away"),null);
  child.health = 900;
  assert.ok(act(child,"settle-away"));
  assert.equal(child.health,800);
  assert.equal(world.homes.length,2);
  assert.equal(act(child,"settle-away"),null);
  assert.equal(earlier.home,owner.home);
  assert.equal(sibling.home,owner.home);
  assert.equal(world.createOffspring(child).home,child.home);
  assert.notEqual(child.home,owner.home);
  assert.deepEqual(child.home.portions,[]);
  assert.deepEqual(owner.home.portions,[150]);
  assert.equal(child.home.founderSoul,owner.soul);
  assert.equal(world.homeFood,1);
  Object.assign(child.body,{x:300,y:300});
  child.health = 100;
  assert.equal(act(child,"withdraw-home"),null);
});

test("a clone disperses from an edge by walking before paying for a home", () => {
  const {world, owner, act} = fixture();
  Object.assign(owner.body,{x:75,y:75});
  owner.settlementDistance = 400;
  owner.movement = 10;
  act(owner,"build-home");
  const child = world.createOffspring(owner);
  world.activeOobs = [child];
  Object.assign(child.body,{x:25,y:75});
  child.health = 500;
  act(child,"settle-away");
  assert.equal(child.health,500);
  assert.equal(child.home,owner.home);
  for (let i=0; i<75 && child.home===owner.home; i++) act(child,"settle-away");
  assert.ok(Math.hypot(child.home.x-75,child.home.y-75)>=400);
  assert.equal(child.health,400);
  assert.equal(child.settlementTarget,null);
  world.reset("12",{seeds:[child]});
  assert.equal(world.homes.length,0);
  assert.ok(world.oobs.every(o=>!o.home && !o.settlementTarget));
});

test("empty homes disappear only on builder death and residents can rebuild", () => {
  const {world,owner,act} = fixture();
  owner.offspringCost = 25;
  act(owner,"build-home");
  const child = world.createOffspring(owner);
  const sibling = world.createOffspring(owner);
  sibling.health = 0;
  world.recordDeath(sibling,"time");
  assert.equal(world.homes.length,1);
  child.settlementTarget = {x:500,y:300};
  owner.health = 0;
  world.recordDeath(owner,"combat",{dropFood:false});
  assert.equal(world.homes.length,0);
  assert.equal(owner.home,null);
  assert.equal(child.home,null);
  assert.equal(child.settlementTarget,null);
  assert.ok(act(child,"build-home"));
  assert.equal(world.familyHomesBuilt.get(owner.soul),2);
  assert.equal(world.homes.length,1);
});

test("builder spending its last vitality leaves no empty home on the newborn", () => {
  const {world,owner,act} = fixture();
  act(owner,"build-home");
  owner.health = owner.offspringVitalityCost;
  const child = world.createOffspring(owner);
  assert.equal(child.home,null);
  assert.equal(world.homes.length,0);
});

for (const action of ["deposit", "eat", "withdraw"]) {
  test("empty home after builder death with a clone that did " + action, () => {
    const {world,owner,act} = fixture();
    owner.offspringCost = 25;
    act(owner,"build-home");
    const child = world.createOffspring(owner);
    const home = owner.home;
    Object.assign(child.body,{x:home.x,y:home.y});
    const depositor = action === "deposit" ? child : owner;
    const eater = action === "deposit" ? owner : child;
    depositor.health = 900;
    depositor.storedFood = 1;
    depositor.storedNutrition = [200];
    act(depositor,"deposit-home");
    eater.health = 200;
    act(eater,"withdraw-home");
    if (action === "eat") act(eater,"eat-stored");
    assert.equal(home.portions.length,0);
    owner.health = 0;
    world.recordDeath(owner,"time");
    if (action === "withdraw") assert.equal(child.homeMeals,0);
    assert.equal(world.homes.length,1);
    assert.equal(child.home,home);
    child.health = 0;
    world.recordDeath(child,"time");
    assert.equal(world.homes.length,0);
  });
}
