// Same reproducible stream as the Attempt 5.4 study.
export function randomStream(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Different JS runtimes can disagree in the last bits of trig functions.
// Only explicit replays use float32 trig results. Body state stays double.
// The binding is local to the current module graph, never global Math.
export let motionMath = Math;

export function createReplay(seed) {
  if (seed === undefined) return fn => fn();
  const replay = {
    random: randomStream(seed),
    sin: x => Math.fround(Math.sin(x)),
    cos: x => Math.fround(Math.cos(x)),
    atan2: (y,x) => Math.fround(Math.atan2(y,x)),
  };
  // Scope to a synchronous reset or run of cycles, including each worker slice.
  return fn => {
    const previous = motionMath;
    motionMath = replay;
    try { return fn(); }
    finally { motionMath = previous; }
  };
}
