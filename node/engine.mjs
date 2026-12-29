// No DOM, animation or alternate simulation logic. Also used by the CLI and the programmatic API.
import { OobWorld, allowsEndCondition } from "../js/simulation.js";
import { summarizeWorld } from "../js/session-stats.js";
import { createReplay } from "../js/replay.js";

export function validate({size, seed, end, maxCycles}) {
  if (![12, 120, 1200].includes(size)) throw Error("Size must be 12, 120 or 1200");
  if (!allowsEndCondition(end, size)) throw Error("Invalid end condition for this size");
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error("Seed must be a 32-bit unsigned integer");
  if (!Number.isSafeInteger(maxCycles) || maxCycles < 0) throw Error("Invalid cycle limit");
}

export function simulate({size = 1200, seed = 1, end = "auto", seasonal = false,
  seeds = [], startingState, maxCycles = 0, quants = false} = {}) {
  validate({size, seed, end, maxCycles});
  const world = new OobWorld();
  createReplay(seed)(() => {
    world.cornerFoodEnabled = seasonal;
    world.reset(String(size), {seeds, endCondition: end,
      startingState: startingState && structuredClone(startingState)});
    while (!world.finished && (!maxCycles || world.cycle < maxCycles)) world.runCycle(false);
  });
  const result = summarizeWorld(world, {includeInQuants: quants});
  const stats = {
    seed, size, cycles: world.cycle, finished: world.finished,
    alive: world.livingCount, births: world.oobs.length - size, homes: world.homes.length,
    homeFood: world.homeFood, groundFood: world.food.length,
    homeMeals: world.oobs.reduce((sum, o) => sum + o.homeMeals, 0),
    deposits: world.oobs.reduce((sum, o) => sum + o.homeDeposits, 0),
    qualifiers: result.seeds?.length ?? 0, ...result.entrants.efficiency,
  };
  return {world, result, stats};
}
