# Attempt 4 performance · 2026-12-24

Ten 120-founder worlds took 1.448 s with Sequence enabled and 3.703 s with one serial stream. Four streams delivered 2.56× the throughput, saving 2.255 s per measured batch. Use serial mode for a single dependent seed history.

## Browser batches

| Founders | Runs | Sequence | Workers | Times (ms) | Median (ms) | Cycles per trial | A3 median (ms) | Change in time |
| ---: | ---: | --- | ---: | --- | ---: | --- | ---: | ---: |
| 12 | 10 | on | 4 | 163 / 113 / 140 | 140 | 70008 / 32030 / 45956 | 138 | +1.4% |
| 120 | 10 | on | 4 | 1247 / 1903 / 1448 | 1448 | 10151 / 9413 / 8396 | 1599 | -9.4% |
| 120 | 10 | off | 1 | 3703 / 3904 / 3669 | 3703 | 9156 / 11542 / 9075 | 4488 | -17.5% |
| 1200 | 1 | on | 1 | 4407 / 3783 / 4466 | 4407 | 478 / 489 / 525 | 6039 | -27.0% |

All 12 trials finished with the expected session count. One 1,200-founder run had a median of 4.407 s. The median cycle count fell from 632 to 489, so the 27% drop in wall time includes shorter worlds. The 12-founder browser median increased 2 ms, within the observed trial spread.

### Repeat the browser check

Use local HTTP and a fresh page per trial. Select the size and Seed mode, leave seasonal food off and animation idle, and set Sequence as listed. Measure with performance.now() from the batch button click to the first completed status mutation. Verify the session total and read total cycles from the progress display. Include worker startup, messaging and result processing. Run three trials per row, with a 90-second guard per page. Fresh random worlds, starting rules and differing seed histories limit comparisons. The one-run Sequence case uses one worker.

Environment: macOS 26.7.3 arm64, 12 logical CPUs, headless Chrome 159.0.8154.113, Node v24.13.1. [Attempt 3 measurements](../attempt3/PERFORMANCE.md)

## Fixed-seed engine

| Founders | Times (ms) | Median (ms) | Cycles | Checksum | A3 median (ms) | Change in time |
| ---: | --- | ---: | ---: | --- | ---: | ---: |
| 12 | 79 / 75 / 75 | 75 | 1363 | `7330b5cfcc4bd846` | 51 | +47.1% |
| 120 | 493 / 481 / 481 | 481 | 1122 | `103edcecfc23ffea` | 515 | -6.6% |
| 1200 | 894 / 869 / 888 | 888 | 100 | `17db38bc48789085` | 921 | -3.6% |

Each size produced the same checksum in all three trials. The smaller worlds finished. The 1,200-founder case intentionally stops at 100 cycles. The 12-founder engine result increased 24 ms despite completing in fewer cycles. Profile this workload across more seeds before attributing the change to a specific subsystem. Timing includes serialization and checksum, and the snapshot schema has expanded.

### Growth stress check

Using the generator below with seed 20261213 and 120 founders, stop at cycle 175 or 3,000 living Oobs. The 400-vitality reward produced 111 living Oobs at cycle 166 and 114 at cycle 175. Peak population was 176 and the slowest cycle took 5.36 ms. The historical full-heal test recorded 3,197 living at cycle 166. Other rules have also changed. One bounded replay cannot establish a general population limit.

### Repeat the engine check

Run three times from the attempt directory. Exclude guarded trials that stop before completion or the intended 100-cycle cap.

```sh
node --input-type=module <<'JS'
import { createHash } from 'node:crypto';
import { OobWorld } from './js/simulation.js';
import { summarizeWorld } from './js/session-stats.js';

for (const [size, cap] of [['12', Infinity], ['120', Infinity], ['1200', 100]]) {
  let seed = 123456789;
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const start = performance.now();
  const world = new OobWorld();
  world.reset(size);
  while (!world.finished && world.cycle < Math.min(cap,200000) && world.oobs.length < 20000 && performance.now()-start < 30000) world.runCycle();
  const snapshot = JSON.stringify([seed, world.oobs, world.food, summarizeWorld(world)]);
  const hash = createHash('sha256').update(snapshot).digest('hex').slice(0, 16);
  console.log(world.finished,world.oobs.length,size, world.cycle, hash, Math.round(performance.now() - start));
}
JS
```
