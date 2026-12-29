# Maintaining the browser and Node runner together

Read this before changing simulation behavior or archiving an attempt. See the [iteration checklist](ITERATION.md) for release steps and the [Node README](node/README.md) for runner options.

## Keep one simulation engine

Both runtimes create an [OobWorld](js/simulation.js), reset it and call `runCycle`. Implement mechanics in the shared modules under `js/`. Keep DOM, canvas, animation scheduling, browser storage and Node file operations outside those modules. Rendering and event collection must not change decisions or consume simulation randomness.

The browser and Node share mechanics but schedule runs separately. The [browser worker](js/batch-worker.js) yields between groups of cycles for pause and resume. The [Node runner](node/engine.mjs) runs synchronously inside each worker. Keep these differences in scheduling independent of world behavior.

## Where changes need follow-up

| Change | Shared source and follow-up checks |
| --- | --- |
| Traits, rules, homes or physics | Start in [simulation](js/simulation.js), [rules](js/rules.js), [homes](js/homes.js) or [physics](js/physics.js). Check random founders, offspring, seeded founders and worker-cloned starting states. Update rule descriptions, inspector and metrics where applicable. |
| World sizes, settings or finish conditions | Check engine validation, browser controls and defaults in [app.js](js/app.js), [CLI flags](node/cli.mjs), [API defaults](node/batch.mjs) and [runner validation](node/engine.mjs). Test invalid combinations and boundary sizes. |
| Worker counts, seed modes or survivor selection | Check [batch-plan.js](js/batch-plan.js), [stat-center.js](js/stat-center.js), [Node orchestration](node/batch.mjs) and [Node worker](node/worker.mjs). Verify stream quotas, winner carryover and whether histories are shared. |
| Statistics | Use [session-stats.js](js/session-stats.js) for shared summaries. Check compact Node rows, batch totals, full exports and [stat definitions](stats.html) separately. Keep batch data out of foreground Quants. |
| Presentation only | Exercise the changed browser controls. A visual change should leave seeded results unchanged. |

A shared settings module is a possible future refactor. Until then, check both interfaces when defaults change. The CLI takes an exact run count. Browser buttons scale totals by world size. Node can accept an initial seed bank but does not automatically follow a browser session’s Top Survivors leaderboard.

## Reproducibility

- Use [replay.js](js/replay.js) for simulation randomness and trigonometry. Route new random draws through `motionMath.random()`. Keep replay callbacks synchronous. A change in draw order can change every subsequent cycle.
- Distinguish the numeric replay seed from the bank of qualifying Oobs. Record both, along with the attempt, runtime versions, population, end condition, seasonal food, cycle limit, mode, run count and worker count.
- Compare fresh runs by run number, since workers can finish out of order. For Sequence, preserve the number of streams and replay the preceding runs. Changing worker count changes how winners propagate.
- Save raw results outside the public site. Keep capped and interrupted runs separate from qualifying finishes. A cap is a research safeguard and does not award a winner.

## Verification before archiving

Run from the live Oobs root with Node 24. The parity benchmark also needs Chrome. Set the `CHROME` environment variable if necessary.

```sh
node --test tests/*.mjs
node benchmarks/node-browser.mjs
node node/cli.mjs --size 120 --runs 48 --seed 1234 --mode fresh --workers 1
node node/cli.mjs --size 120 --runs 48 --seed 1234 --mode fresh --workers 8
```

1. Confirm all tests pass. Extend coverage for new mechanics and settings.
2. Check that every paired browser and Node summary matches. The benchmark tests seeded fresh worlds. Separately test changes to Sequence, series, leaderboard selection or pause behavior.
3. Compare outcome totals between worker counts before comparing speed. Record hardware, runtime versions, workload and repeated timings in [PERFORMANCE.md](PERFORMANCE.md). Compare equivalent workloads and separate browser playback from browser batch execution.
4. Follow [ITERATION.md](ITERATION.md). Run a small CLI batch from inside the archive to catch imports that accidentally point back to the live engine. Preserve the outgoing code with its matching tests and benchmark scripts.
