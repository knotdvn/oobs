# Attempt 3 batch performance

## 2026-12-11 · Browser batches

With 120 founders, Run 10 took a median of **1.599 seconds** using four Sequence streams and **4.488 seconds** using one serial seed stream. The four-stream batch finished in about **36% of the serial time**. A single 1,200-founder seeded run stopped after 600–650 cycles and took a median of **6.039 seconds**.

| Founders | Runs | Sequence | Workers | Trials (ms) | Median (ms) | Total cycles by trial |
| ---: | ---: | --- | ---: | --- | ---: | --- |
| 12 | 10 | On | 4 | 117, 138, 142 | 138 | 21,288 / 28,416 / 37,660 |
| 120 | 10 | On | 4 | 1429, 1775, 1599 | 1,599 | 9,672 / 9,300 / 8,629 |
| 120 | 10 | Off | 1 | 4405, 4510, 4488 | 4,488 | 9,261 / 9,044 / 10,110 |
| 1,200 | 1 | On | 1 | 6039, 5938, 7253 | 6,039 | 650 / 632 / 600 |

### Same-day baseline before the storage, approach and large-world seed changes

| Founders | Runs | Sequence | Workers | Trials (ms) | Median (ms) | Total cycles by trial |
| ---: | ---: | --- | ---: | --- | ---: | --- |
| 12 | 10 | On | 4 | 191, 140, 147 | 147 | 108,560 / 91,398 / 67,437 |
| 120 | 10 | On | 4 | 1485, 1580, 1876 | 1,580 | 8,277 / 10,378 / 10,121 |
| 120 | 10 | Off | 1 | 3882, 6138, 4200 | 4,200 | 9,841 / 9,134 / 10,154 |

At 120 founders with Sequence on, the updated median increased 19 ms (1.2%). With Sequence off, it increased 288 ms (6.9%). Each trial generated a fresh random starting world, so these differences include variation in cycle counts and population histories. The earlier check did not time a full 1,200-founder browser batch.

### Browser method

Serve the Oobs directory over local HTTP. Use a fresh page per trial, select the listed world size, keep the default seed-series mode, set Sequence as listed and leave the visible simulation idle. Measure from the batch button click to the first completed-batch status update using the browser performance clock. Verify the session count advances by the batch size. These measurements include worker creation, first-world setup during batch dispatch, subsequent worlds, messaging and results processing. A one-run Sequence batch starts one worker. Recorded on macOS 26.7.3 arm64, headless Chrome 159, 12 logical CPUs.

For the same Run 10 workload at 12 founders, the archived medians were 309 ms in [Attempt 0](../attempt0/PERFORMANCE.md), 280 ms in [Attempt 1](../attempt1/PERFORMANCE.md) and 292 ms in [Attempt 2](../attempt2/PERFORMANCE.md). Versions have different simulation rules and stopping conditions.

## Fixed-seed engine check

Elapsed milliseconds include world construction, reset, cycle execution, summary and checksum in Node v24.13.1. Each size resets the random generator to 123456789. The 12- and 120-founder tests run to completion with default seed-series settings. The 1,200-founder test stops at 100 cycles.

| Founders | Dec 10 before optimization (ms) | Dec 10 after optimization (ms) | Dec 11 before rule changes (ms) | Dec 11 updated trials (ms) | Updated median (ms) | Updated cycles | Updated checksum |
| ---: | ---: | ---: | ---: | --- | ---: | ---: | --- |
| 12 | — | 63 | 55 | 53, 50, 51 | 51 | 23,800 | `6177d72efec89c92` |
| 120 | 3,782 | 1,169 | 572 | 515, 522, 514 | 515 | 900 | `f8acb6ccb5b2340f` |
| 1,200 | 6,706 | 3,339 | 1,037 | 921, 922, 920 | 921 | 100 | `7fa2a00f4ba99b4e` |

The 1,200-founder 100-cycle check took 72.4% less elapsed time than the December 10 post-optimization check. The 120-founder test took 55.9% less time and finished in 900 cycles, compared with 1,000 in the earlier check. Changes to behavior affect the work performed within each cycle.

### Repeat the engine check

From the archived attempt3 directory, run the following three times. Append the date, runtime version, cycles, checksums and timings. The checksum covers random state, Oobs, food and end-of-run statistics.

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
  while (!world.finished && world.cycle < cap) world.runCycle();
  const snapshot = JSON.stringify([seed, world.oobs, world.food, summarizeWorld(world)]);
  const hash = createHash('sha256').update(snapshot).digest('hex').slice(0, 16);
  console.log(size, world.cycle, hash, Math.round(performance.now() - start));
}
JS
```
