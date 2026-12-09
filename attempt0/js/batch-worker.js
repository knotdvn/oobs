import { OobWorld } from "./simulation.js";
import { summarizeWorld } from "./session-stats.js";

const world = new OobWorld();
self.onmessage = () => {
  world.reset();
  while (world.livingOobs.length) world.runCycle();
  self.postMessage(summarizeWorld(world));
};
