import { createReplay } from "./replay.js";
import { OobWorld } from "./simulation.js";
import { summarizeWorld } from "./session-stats.js";

const world = new OobWorld();
const channel = new MessageChannel();
let paused = false, queued = false, running = false;
let pending, nextReport, replay;

// Yield between cycle groups so control messages can interrupt a long world.
function schedule() {
  if (paused || queued || (!pending && !running)) return;
  queued = true;
  channel.port2.postMessage(null);
}

self.onmessage = ({ data }) => {
  if (data.type === "pause") paused = true;
  else if (data.type === "resume") paused = false;
  else pending = data;
  schedule();
};

channel.port1.onmessage = () => {
  queued = false;
  if (paused) return;
  if (pending) {
    const data = pending;
    pending = null;
    world.cornerFoodEnabled = data.cornerFoodEnabled;
    replay = createReplay(data.replaySeed);
    replay(() => world.reset(data.population, data));
    running = true;
    nextReport = performance.now() + 250;
  }
  const deadline = performance.now() + 24;
  replay(() => {
    while (!world.finished && performance.now() < deadline) {
      world.runCycle(false);
    }
  });
  if (world.finished) {
    running = false;
    self.postMessage({ type: "complete", cycles: world.cycle, result: summarizeWorld(world, { includeInQuants: false }) });
    return;
  }
  if (performance.now() >= nextReport) {
    self.postMessage({ type: "progress", cycles: world.cycle });
    nextReport = performance.now() + 250;
  }
  schedule();
};
