import {workerData, parentPort} from "node:worker_threads";
import {addResult, emptySession} from "../js/session-stats.js";
import {OobWorld} from "../js/simulation.js";
import {createReplay} from "../js/replay.js";
import {simulate} from "./engine.mjs";

const {options, mode, runs, lane, count, sharedStart, full} = workerData;
const history = emptySession();
let seeds = options.seeds;
let startingState;
if (sharedStart) {
  // Recreate the same initial board in each isolate. Separate action streams
  // start after setup, like the browser's cloned Sequence boards.
  const initial = new OobWorld();
  createReplay((options.seed - 1) >>> 0)(() => initial.reset(String(options.size), {seeds}));
  startingState = {oobs: initial.oobs, food: initial.food};
}
for (let index = lane; index < runs; index += count) {
  const seed = (options.seed + index) >>> 0;
  const {stats, result} = simulate({...options, seed, seeds, startingState});
  startingState = undefined;
  if (mode !== "fresh" && stats.finished) {
    const winners = addResult(history, result, {includeInQuants:false});
    if (winners.length) seeds = winners;
  }
  const row = {run:index+1, stream:lane+1, ...stats};
  if (full) row.result = result;
  parentPort.postMessage(row);
}
