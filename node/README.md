# Oobs headless runner

Run from the Oobs directory with Node 24. No packages, browser, server or build step are required. The CLI and importable API run the browser's OobWorld, rules, physics, home behavior, end conditions and session summaries.

Before changing the engine or runner, read the [maintenance and parity guide](../MAINTENANCE.md).

## Command line

```sh
node node/cli.mjs --size 120 --runs 100 --mode fresh --seed 1234 --output worlds.jsonl
node node/cli.mjs --size 1200 --runs 12 --mode sequence --workers 6 --seed 42
node node/cli.mjs --size 12 --runs 25 --mode series --seasonal --max-cycles 10000
node node/cli.mjs --help
```

The CLI prints totals, elapsed time, seed and throughput as JSON. Progress goes to standard error. Output files are optional, created exclusively, and contain one line per processed world in completion order. Use a new filename for each batch. To avoid publishing research data, put output files outside the site's public directory. Add `--full` to include the web batch summary and qualifying Oob snapshots. Full results for large batches can be very large.

| Mode | History |
| --- | --- |
| sequence (default) | Workers start from identical founders and food and carry their winners forward independently. |
| series | One worker, one evolving chain of winners. |
| fresh | Each world starts independently. Changing thread count preserves the per-run seed and outcome. |

The run count is exact. Defaults are one run and 1,200 founders. The pool uses up to 4, 8 or 6 workers at sizes 12, 120 or 1,200, limited by run count. Series requires one worker. For sequence and fresh modes, worker 1 takes run 1, worker 2 takes run 2 and so on in round-robin order. Preserve the worker count to reproduce an evolutionary batch.

Auto ends at 1, 12 or 120 living rule orders respectively. Use `--end lone`, `--end top12` or `--end top120` for playback-style thresholds subject to world size. Use auto for seed carryover. The engine only replaces the stream's seed bank at qualifying finishes. A cycle cap of zero is unlimited. Particularly with seasonal food, worlds can run for a long time. Capped worlds have finished=false and never replace the winners. Totals include work from capped runs. Ctrl+C stops the CLI.

## Local JavaScript API

```js
import {simulate, runBatch} from "./node/batch.mjs";

const {world, stats, result} = simulate({size: 120, seed: 1234, quants: true});
console.log(stats, world.homes.length, result.top[0]?.name);

const totals = await runBatch({
  size: 120, runs: 100, workers: 8, mode: "sequence", seed: 55,
  seeds: result.seeds ?? [], maxCycles: 20000, seasonal: false,
  onResult(row) { console.log(row.run, row.stream, row.cycles, row.finished); }
});
console.log(totals);
```

`simulate` is synchronous and returns the final engine object, compact metrics and browser summary. Its default seed is 1. Pass `quants: true` for foreground rankings. `runBatch` returns a promise, uses worker threads, and generates a random starting seed if omitted. It accepts an AbortSignal via `signal`. Use a synchronous onResult callback and `full: true` to access row.result. A seed array is an optional initial bank of Oobs, separate from the numeric replay seed. Survivor leaderboards from a running browser session are not automatically connected to Node.

## Replay and verification

Run i uses the starting seed plus i − 1, wrapping at 32 bits. With multiple Sequence workers the shared initial board uses starting seed minus one. Reproduce a later series run by replaying its history. An arbitrary unseeded browser session cannot be reconstructed from its ending data.

For a seeded single-world comparison the browser worker accepts `{population: "120", replaySeed: 1234, cornerFoodEnabled: false}`. The shared replay module uses a seeded random stream and rounds trigonometric outputs to float32 to limit runtime-specific drift. Position and vitality state keep their ordinary precision. Unseeded web play continues to use native Math. Reproducibility is tested for specific versions and inputs, not guaranteed over all platforms or engine revisions.

```sh
node --test tests/*.mjs
node benchmarks/node-browser.mjs
```

The second command needs Chrome. Set CHROME to the executable path outside macOS. It launches a temporary local server and headless browser, compares full JSON batch summaries, and reports elapsed times for the same seeded fresh worlds.
