import test from "node:test";
import assert from "node:assert/strict";
import { OobWorld } from "../js/simulation.js";
import { OobWorld as PreviousWorld } from "../attempt4/js/simulation.js";
import { efficiencyMetrics, efficiencyTotals, efficiencyStory, formatPercent } from "../js/efficiency.js";
import { summarizeWorld } from "../js/session-stats.js";

const read = (oob, key) => efficiencyMetrics[key][1](oob);

function fixture() {
  const w = new OobWorld();
  w.reset("12");
  const [a,b] = w.oobs;
  for (const o of [a,b]) {
    o.hungerPoint = 0;
    o.ruleCounts = { "eat-fresh": 0, "eat-stored": 0, "store-food": 0, fight: 0 };
  }
  function act(oob, rule, target) {
    if (target) Object.assign(target.body ?? target, { x: oob.body.x, y: oob.body.y });
    const perception = { touchingFood: [], forageTarget: target, fightTarget: target };
    return w.rules.execute({ world:w, oob, perception }, [rule]);
  }
  return { w, a, b, act };
}

test("no opportunity is distinct from a zero gain", () => {
  const { w,a,act } = fixture();
  for (const key of ["nutrition","retention","combatEfficiency"]) assert.equal(read(a,key), null);
  a.health = 1000;
  act(a,"eat-fresh",w.food[0]);
  assert.equal(read(a,"nutrition"),0);
  assert.equal(read(a,"foodWaste"),300);
});

test("weighted meals and conversion losses stay separate in snapshots", () => {
  const { w,a,act } = fixture();
  a.health = 950;
  act(a,"eat-fresh",w.food[0]);
  act(a,"store-food",w.food[0]);
  a.health = 800;
  act(a,"eat-stored");
  const snap = summarizeWorld(w).top.find(o=>o.soul===a.soul);
  assert.equal(read(snap,"nutrition"),50);
  assert.equal(read(snap,"foodWaste"),250);
  assert.equal(read(snap,"storageLoss"),100);
  assert.equal(formatPercent(read(snap,"retention")),"66.7%");
  assert.match(efficiencyStory([efficiencyTotals([snap])]),/250 of 500/);
  const child = w.createOffspring(a);
  assert.equal(child.mealValue + child.storageInput + child.storageLoss,0);
  w.reset("12",{seeds:[snap]});
  const seeded = w.oobs.find(o=>o.name===snap.name);
  assert.equal(seeded.mealValue + seeded.storageInput + seeded.storageLoss,0);
});

test("restoring spilled food and storing body food incur no new loss", () => {
  const { w,a,b,act } = fixture();
  act(a,"store-food",w.food[0]);
  a.health=0;
  w.recordDeath(a,"Vitality exhausted by time");
  const [spilled,body] = w.food.slice(-2);
  act(b,"store-food",spilled);
  act(b,"store-food",body);
  assert.deepEqual(b.storedNutrition,[200,150]);
  assert.equal(read(b,"retention"),100);
  b.health=600;
  act(b,"eat-stored");
  act(b,"eat-stored");
  assert.equal(read(b,"nutrition"),100);
  assert.equal(b.health,950);
  assert.equal(efficiencyTotals(w.oobs).storageLoss,100);
});

test("successful and blocked attacks only credit the killer", () => {
  for (const recoil of [false,true]) {
    const { a,b,act } = fixture();
    const winner=recoil?b:a, loser=recoil?a:b;
    winner.health=900;
    loser.health=50;
    a.attack=recoil?1:10;
    b.defense=recoil?10:1;
    act(a,"fight",b);
    assert.equal(read(winner,"combatEfficiency"),25);
    assert.equal(read(loser,"combatEfficiency"),null);
    assert.equal(read(winner,"nutrition"),null);
  }
});

test("same fixed-seed simulation outcomes with Attempt 4 food layout", () => {
  const random = Math.random;
  function replay(World) {
    let state=123456789;
    Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const world = new World();
    // Feed both engines the same legacy founders. New traits consume extra random draws.
    const original = new PreviousWorld();
    original.reset("120");
    world.reset("120", {startingState: structuredClone({oobs: original.oobs, food: original.food})});
    for (const o of world.oobs) Object.assign(o, {returnLoad:5, travelReserve:0, settlementDistance:80});
    world.nextFoodId = original.nextFoodId;
    while (!world.finished && world.cycle < 175) world.runCycle(false);
    return [state,structuredClone(world.food),world.oobs.map(o=>[o.health,o.storedNutrition,o.ruleCounts,o.recovery,o.death,o.body])];
  }
  try { assert.deepEqual(replay(OobWorld),replay(PreviousWorld)); }
  finally { Math.random=random; }
});

test("full-map starting grids with equal food access at every size", () => {
  for (const [size, count] of [[12,50],[120,500],[1200,5000]]) {
    const world = new OobWorld();
    world.reset(String(size));
    assert.equal(world.food.length, count);
    const {width, height} = world.bounds;
    const rowCount = Math.round(Math.sqrt(size * height / width));
    const occupied = new Set();
    for (const {body} of world.oobs) {
      const row = Math.floor(body.y * rowCount / height);
      const cols = Math.round((row+1)*size/rowCount) - Math.round(row*size/rowCount);
      occupied.add([row,Math.floor(body.x * cols / width)].join("/"));
      const closest = Math.min(...world.food.map(food =>
        (body.x-food.x)**2 + (body.y-food.y)**2));
      assert.ok(Math.abs(closest-30**2)<1e-6);
    }
    assert.equal(occupied.size,size);
    const rows = Map.groupBy(world.food, food => food.y);
    assert.equal(rows.size, Math.round(Math.sqrt(count * height / width)));
    const lengths = [...rows.values()].map(row => row.length);
    assert.ok(Math.max(...lengths)-Math.min(...lengths)<=1);
    for (const row of rows.values()) {
      const step = row[1].x-row[0].x;
      assert.ok(Math.abs(step*row.length-width)<1e-6);
      assert.ok(Math.abs(row[0].x-step/2)<1e-6);
      row.forEach((food,i) => assert.ok(Math.abs(food.x-row[0].x-i*step)<1e-6));
    }
  }
});
