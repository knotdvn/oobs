import { OobWorld } from "./simulation.js";
import { summarizeWorld } from "./session-stats.js";

const world = new OobWorld();
self.onmessage = ({ data }) => {
  world.cornerFoodEnabled = data.cornerFoodEnabled;
  world.reset(data.population, data);
  while (!world.finished) world.runCycle();
  self.postMessage(summarizeWorld(world));
};
