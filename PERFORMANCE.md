# Attempt 5 · Node runner

In a local Node 24.13.1 test of 48 fresh worlds with 120 founders, starting seed 1234, one worker took 11.39 s and eight took 1.81 s (6.3× throughput). Both processed 51,284 cycles and recorded the same aggregate counts. Run with `node node/cli.mjs --size 120 --runs 48 --seed 1234 --mode fresh --workers 8` and repeat with one worker.

The browser comparison used the same replay settings and fresh founders. All 37 full JSON summaries matched. Each row is a single timing sample, including worker creation and result collection. Chrome launch and rendering are excluded. The browser batch engine was slightly faster in this run. Node is useful for automation, unattended runs and file output. Recheck using `node benchmarks/node-browser.mjs`.

| Founders | Runs | Workers | Node seconds | Chrome seconds |
| ---: | ---: | ---: | ---: | ---: |
| 12 (seasonal) | 12 | 4 | 0.942 | 0.933 |
| 120 | 24 | 8 | 0.968 | 0.931 |
| 1,200 | 1 | 1 | 3.941 | 3.529 |

# Attempt 5 · Worker scaling

Keep the main thread free. On this 12-CPU machine, try six workers for large independent worlds and eight for smaller ones. In the 1,200-founder test, foreground assistance doubled the typical high-end timer gap from 16.9 to 35.3 ms without saving time. Keep four Sequence streams by default to preserve seed histories. With ten streams and ten runs, no stream reaches a second generation.

## 120 founders · 32 independent worlds

| Workers | Median ms | Time saved | P95 gap ms | Worst gap ms | Long tasks | Trials ms |
|---|---:|---:|---:|---:|---:|---|
| 4 | 3,625 | — | 16.9 | 19.4 | 0 | 3625/3743/3525 |
| 4 + main | 2,877 | 20.6% | 20.1 | 26.9 | 0 | 2877/2859/2877 |
| 5 | 2,827 | 22.0% | 16.9 | 17.7 | 0 | 2827/2810/2890 |
| 6 | 2,566 | 29.2% | 16.8 | 18.1 | 0 | 2535/2676/2566 |
| 8 | 2,077 | 42.7% | 17 | 17.8 | 0 | 2121/2065/2077 |
| 11 | 2,033 | 43.9% | 17 | 18 | 0 | 2102/1991/2033 |

## 1,200 founders · 12 worlds, 100 cycles each

| Workers | Median ms | Time saved | P95 gap ms | Worst gap ms | Long tasks | Trials ms |
|---|---:|---:|---:|---:|---:|---|
| 4 | 2,695 | — | 16.9 | 23 | 0 | 2700/2695/2665 |
| 4 + main | 2,713 | -0.7% | 35.3 | 57.4 | 0 | 2781/2713/2693 |
| 5 | 2,654 | 1.5% | 17 | 26.4 | 0 | 2709/2647/2654 |
| 6 | 1,899 | 29.5% | 16.9 | 29.8 | 0 | 1899/1914/1892 |
| 8 | 1,980 | 26.5% | 16.9 | 36.7 | 0 | 2008/1971/1980 |
| 11 | 2,297 | 14.8% | 16.9 | 46.2 | 0 | 2297/2337/2223 |

## 120 founders · Run 10 with Sequence

| Workers | Median ms | Time saved | P95 gap ms | Worst gap ms | Long tasks | Trials ms |
|---|---:|---:|---:|---:|---:|---|
| 4 | 1,242 | — | 17 | 17.8 | 0 | 1242/1439/1231 |
| 5 | 985 | 20.7% | 17.2 | 17.7 | 0 | 985/847/1026 |
| 6 | 893 | 28.1% | 17 | 18 | 0 | 893/1711/787 |
| 8 | 976 | 21.4% | 16.8 | 17.1 | 0 | 871/1518/976 |
| 10 | 647 | 47.9% | 17 | 17.4 | 0 | 647/551/649 |

## Test design

Measured on December 24, 2026 using headless Chrome 159 on an arm64 Mac reporting 12 logical CPUs. The visible world stayed idle. Each row summarizes three fresh pages in rotating order. Time includes batch setup, worker startup, simulation, worker messages and the normal UI processing of results. Check elapsed time against the four-worker median within the same workload only. The fastest result is specific to this device and job count.

- **120 founders** — 32 independent worlds through their default finish. All jobs start from the same generated state, with distinct, repeatable random streams. The scheduler assigns the next available job to the first free worker.
- **1,200 founders** — 12 independent worlds capped at 100 cycles each to measure early heavy cycles. This does not predict the cost of a full seeded batch. A partially filled final wave can leave workers idle.
- **Sequence** — The normal Run 10 workflow with 120 founders. Only the stream cap changes. Each stream evolves independently after its shared start. Random worlds, different numbers of generations per history and changing cycle totals make this an operational comparison. The requested 11-worker configuration uses only 10 workers for 10 jobs.
- **4 + main** — Four dedicated workers plus one foreground executor. It yields through MessageChannel after roughly 6 ms of work. A single simulation cycle cannot be split. This tests a cooperative main-thread implementation while the simulation is idle. It does not measure handoff when the user resumes playback.
- **Responsiveness** — A 16 ms timer on the browser main thread measures gaps between callbacks. P95 is the median of each trial’s 95th percentile. Worst is the largest individual interval over three trials. These are scheduling measurements, not input latency or animation frame rates. Long tasks count browser-reported tasks of 50 ms or more across the three trials.
- **Checks** — Each page checks the completed run count. Controlled comparisons use a per-job fingerprint of cycles, living count and food vitality recovered. Only the corrected trials are included. Preliminary trials had stale worker progress in their cycle totals.

## Repeat

From the Oobs root, run `node benchmarks/workers.mjs 120 1200 sequence`. Set CHROME to an executable path outside the default macOS installation if needed. The harness serves the local page on loopback and instruments module responses in memory. Each fresh page has a 90-second timeout. The first two configurations compare independent jobs. The final configuration uses the production Sequence logic with the specified worker caps.

[Harness](benchmarks/workers.mjs) · [Raw measurements](benchmarks/workers.jsonl) · [Performance explorer](performance.html) · [Attempt 4 baseline](attempt4/PERFORMANCE.md)
