import {availableParallelism} from "node:os";
import {Worker} from "node:worker_threads";
import {randomBytes} from "node:crypto";
import {sequenceWorkers} from "../js/batch-plan.js";
import {validate} from "./engine.mjs";
export {simulate} from "./engine.mjs";

export async function runBatch({
  runs = 1, size = 1200, mode = "sequence", seed = randomBytes(4).readUInt32LE(),
  workers = mode === "series" ? 1 : sequenceWorkers(size),
  seasonal = false, maxCycles = 0, end = "auto", seeds = [], full = false,
  onResult = () => {}, signal
} = {}) {
  validate({size, seed, end, maxCycles});
  if (!Number.isSafeInteger(runs) || runs < 1 || runs > 2 ** 32) throw Error("Invalid run count");
  if (!["fresh","series","sequence"].includes(mode)) throw Error("Use fresh, series or sequence");
  if (!Number.isSafeInteger(workers) || workers < 1 || workers > Math.max(8, availableParallelism()))
    throw Error("Invalid worker count");
  if (mode === "series" && workers !== 1) throw Error("Series needs a single worker for dependent runs");
  if (!Array.isArray(seeds)) throw Error("Expected a seed array");
  signal?.throwIfAborted();
  const started = performance.now();
  const count = Math.min(workers, runs);
  const options = {size, seed, seasonal, end, maxCycles, seeds};
  const sharedStart = mode === "sequence" && count > 1;
  const pool = [];
  const totals = {runs, size, mode, seed, workers:count, seasonal, end, maxCycles,
    completed:0, capped:0, cycles:0, births:0, kills:0, homes:0, deposits:0, homeMeals:0};
  const jobs = [];
  try {
    for (let lane = 0; lane < count; lane++) {
      const worker = new Worker(new URL("./worker.mjs", import.meta.url), {
        workerData:{options, mode, runs, lane, count, sharedStart, full},
        execArgv:[]
      });
      pool.push(worker);
      jobs.push(new Promise((resolve, reject) => {
        worker.on("error", reject);
        worker.on("exit", code => code ? reject(Error("Worker exited with code " + code)) : resolve());
        worker.on("message", row => {
          if (signal?.aborted) return;
          if (row.finished) totals.completed++;
          else totals.capped++;
          for (const key of ["cycles","births","kills","homes","deposits","homeMeals"]) totals[key]+=row[key];
          try { onResult(row); } catch (error) { reject(error); }
        });
      }));
    }
    const abort = () => pool.forEach(w => w.terminate());
    signal?.addEventListener("abort",abort,{once:true});
    try { await Promise.all(jobs); }
    finally {
      signal?.removeEventListener("abort",abort);
      signal?.throwIfAborted();
    }
    if (totals.completed + totals.capped !== runs) throw Error("Incomplete batch");
    const seconds = (performance.now() - started)/1000;
    return {...totals, seconds, runsPerSecond:runs/seconds};
  } finally {
    await Promise.all(pool.map(w => w.terminate()));
  }
}
