import test from "node:test";
import assert from "node:assert/strict";
import {runBatch, simulate} from "../node/batch.mjs";
import {OobWorld} from "../js/simulation.js";
import {createReplay, motionMath} from "../js/replay.js";
import {addResult, emptySession, summarizeWorld} from "../js/session-stats.js";

test("headless results match the web engine split across seeded worker slices", () => {
  const {result,stats} = simulate({size:12, seed:1234, seasonal:true});
  const world = new OobWorld();
  const replay = createReplay(1234);
  world.cornerFoodEnabled = true;
  replay(() => world.reset("12"));
  while (!world.finished) replay(() => {
    for(let i=0;i<17 && !world.finished;i++) world.runCycle(false);
  });
  assert.equal(stats.cycles, world.cycle);
  assert.deepEqual(result,summarizeWorld(world,{includeInQuants:false}));
  assert.throws(() => replay(() => {throw Error("failed")}));
  assert.equal(motionMath,Math);
});

test("fresh runs retain outcomes across thread counts and cap unfinished worlds", async () => {
  const options = {size:120, runs:5, seed:5, mode:"fresh",maxCycles:10};
  const rows=[];
  for(const workers of [1,3]){
    const results=[];
    const summary=await runBatch({...options,workers,onResult:({stream,...r})=>results[r.run-1]=r});
    assert.equal(summary.capped,5);
    assert.equal(summary.cycles,50);
    assert.equal(summary.completed,0);
    rows.push(results);
  }
  assert.deepEqual(rows[0],rows[1]);
  assert.ok(rows[0].every(x=>!x.finished&&!x.qualifiers));
});

test("series passes the same representatives as the browser session", async () => {
  const rows=[];
  await runBatch({size:12, runs:2, mode:"series", seed:910, full:true,onResult:r=>rows.push(r)});
  const seeds=addResult(emptySession(),rows[0].result,{includeInQuants:false});
  assert.equal(seeds.length,1);
  assert.deepEqual(rows[1].result,simulate({size:12,seed:911,seeds}).result);
});

test("sequence uses the same original board, then separate random streams", async () => {
  const rows=[];
  await runBatch({size:120,runs:5,workers:2,seed:22,maxCycles:1,full:true,
    onResult:r=>rows[r.run-1]=r});
  assert.deepEqual(rows.map(r=>r.stream),[1,2,1,2,1]);
  assert.deepEqual(rows[0].result.entrants.rules,rows[1].result.entrants.rules);
  assert.notDeepEqual(rows[0].result.entrants.rules,rows[2].result.entrants.rules);
});

test("rejects invalid settings and supports cancellation", async () => {
  assert.throws(()=>simulate({size:12,end:"top12"}));
  await assert.rejects(runBatch({runs:0}));
  await assert.rejects(runBatch({mode:"series",workers:2}));
  const control=new AbortController();
  await assert.rejects(runBatch({size:12,runs:20,workers:1,signal:control.signal,
    onResult:()=>control.abort()}),{name:"AbortError"});
});
