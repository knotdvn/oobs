import { OobWorld } from "./simulation.js";
import { summarizeWorld } from "./session-stats.js";

const world = new OobWorld();
self.onmessage = ({ data }) => {
  world.cornerFoodEnabled = data.cornerFoodEnabled;
  world.reset(data.population, data);
  let nextReport = performance.now() + 250;
  while (!world.finished) {
    world.runCycle(false);
    if (performance.now() >= nextReport && !world.finished) {
      self.postMessage({ type: "progress", cycles: world.cycle });
      nextReport = performance.now() + 250;
    }
  }
  self.postMessage({ type: "complete", cycles: world.cycle, result: summarizeWorld(world, { includeInQuants: false }) });
};
