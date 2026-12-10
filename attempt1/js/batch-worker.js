import { OobWorld } from "./simulation.js";
import { summarizeWorld } from "./session-stats.js";

const world = new OobWorld();
self.onmessage = ({ data }) => {
  world.cornerFoodEnabled = data.cornerFoodEnabled;
  world.reset(data.population);
  while (world.livingOobs.length) world.runCycle();
  self.postMessage(summarizeWorld(world));
};
