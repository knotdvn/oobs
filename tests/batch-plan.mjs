import test from "node:test";
import assert from "node:assert/strict";
import { batchRuns, createWorkerPool } from "../js/batch-plan.js";

test("Sequence scales intermediate sizes and rounds only the largest batch", () => {
  const base = [1, 10, 100, 1000, 10000];
  const totals = (size, sequence = true) => base.map(n => batchRuns(n, size, sequence));
  assert.deepEqual(totals("12"), base);
  assert.deepEqual(totals("120"), [1, 20, 200, 2000, 10000]);
  assert.deepEqual(totals("1200"), [1, 15, 150, 1500, 10002]);
  assert.deepEqual(totals("1200", false), base);
});

test("playback limits active streams and lets queued streams finish", () => {
  let counts;
  const pool = createWorkerPool((...args) => counts = args);
  const workers = Array.from({length: 8}, () => ({
    events: [],
    postMessage({type}) { this.events.push(type); },
    terminate() { this.events.push("end"); }
  }));
  workers.forEach(pool.add);
  pool.setPlaying(true);
  assert.deepEqual(counts, [4, 4]);
  pool.remove(workers[1]);
  assert.deepEqual(counts, [4, 3]);
  assert.deepEqual(workers[4].events, ["pause", "resume"]);
  pool.setPlaying(false);
  assert.deepEqual(counts, [7, 0]);
  pool.clear();
  assert.deepEqual(counts, [0, 0]);
  assert.deepEqual(workers[7].events, ["pause", "resume", "end"]);
});

test("a paused worker continues the same world at its next cycle", async t => {
  const { OobWorld } = await import("../js/simulation.js");
  const messages = [];
  let port;
  t.mock.method(OobWorld.prototype, "runCycle", function () { this.cycle++; });
  let now = 0;
  t.mock.method(performance, "now", () => now += 10);
  const original = globalThis.MessageChannel;
  globalThis.MessageChannel = class {
    port1 = port = {};
    port2 = { postMessage() { messages.push(() => port.onmessage()); } };
  };
  globalThis.self = { postMessage() {} };
  t.after(() => { globalThis.MessageChannel = original; delete globalThis.self; });
  await import("../js/batch-worker.js");
  const send = data => self.onmessage({data});
  send({population:"12"});
  messages.shift()();
  const calls = OobWorld.prototype.runCycle.mock;
  const cycle = calls.callCount();
  assert.ok(cycle > 0);
  send({type:"pause"});
  messages.shift()();
  assert.equal(messages.length, 0);
  assert.equal(calls.callCount(), cycle);
  send({type:"resume"});
  messages.shift()();
  assert.ok(calls.callCount() > cycle);
  assert.equal(calls.calls[0].this.cycle, calls.callCount());
});
