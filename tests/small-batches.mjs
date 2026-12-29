import test from "node:test";
import assert from "node:assert/strict";
import { OobWorld } from "../js/simulation.js";
import { summarizeWorld, emptySession, addResult } from "../js/session-stats.js";

test("a 12-Oob batch carries one winner and unlocks the board on its second win", () => {
  const session = emptySession();
  const world = new OobWorld();
  let seeds = [];
  for (let round = 1; round <= 2; round++) {
    world.reset("12", {seeds});
    assert.equal(world.orderLimit, 1);
    const returning = world.oobs.filter(o => o.survivalRecord);
    assert.equal(returning.length,round-1);
    const winner = returning[0] ?? world.oobs[0];
    winner.ruleOrderKey = "unique test winner";
    world.setEndCondition("auto");
    for (const o of world.oobs) if (o !== winner) o.health = 1;
    world.runCycle(false);
    assert.ok(world.finished);
    seeds = addResult(session, summarizeWorld(world,{includeInQuants:false}),{includeInQuants:false});
    assert.equal(seeds.length,1);
    assert.equal(seeds[0].soul,winner.soul);
    assert.equal(seeds[0].survivalRecord.runs,round);
  }
  assert.equal(session.returningSurvivors.length,1);
  assert.equal(session.top.length,0);
});

test("12-Oob worlds import up to 12 leaderboard entries without changing larger batch limits", () => {
  const w = new OobWorld();
  w.reset("120");
  assert.equal(w.orderLimit,12);
  const seeds = w.oobs.map((o,i)=>({...o,survivalRecord:{id:i,runs:2,cycles:20}}));
  w.reset("12",{seeds});
  assert.deepEqual(w.oobs.map(o=>o.survivalRecord.id).sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
  w.reset("12",{endCondition:"lone"});
  assert.equal(w.qualifiesForSeeds,false);
  w.reset("1200");
  assert.equal(w.orderLimit,120);
});
