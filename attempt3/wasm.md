# WebAssembly considerations for Oobs

## How Attempt 3 runs batches

Each JavaScript Web Worker owns a world, advances it cycle by cycle without animation or playback delays, and sends one summary back when the run finishes. The visible simulation can run alongside the batch. [Batch worker](js/batch-worker.js)

Sequence mode divides the batch among up to four independent workers, each with its own seed history. With Sequence off, independent simulations can run on up to four workers, depending on batch size and the hardware concurrency reported by the browser. With Sequence off and 120 founders or more, **12 seed series** and **Top survivors** run one world at a time so each subsequent world can use the updated seeds. [Batch scheduling](js/stat-center.js)

## Where Wasm might help

A worker could call a WebAssembly module for part of each cycle while JavaScript continues to schedule worlds and report results. Two candidates for profiling are the search for nearby food and Oobs on each turn and the collision resolution that settles living bodies each cycle. Their share of batch runtime and the potential speedup are still unmeasured. [Simulation cycle](js/simulation.js) · [Physics implementation](js/physics.js) · [WebAssembly concepts](https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts)

## How to evaluate it

1. Profile a JavaScript batch with 1,200 founders. Measure time spent in perception and collision resolution, and record completed simulations per minute.
2. If either calculation accounts for a substantial share of runtime, prototype that calculation in Wasm inside the existing worker. Include the cost of moving data between JavaScript and Wasm.
3. Compare end-to-end throughput using the same browser, hardware, worker count, starting worlds, and reproducible random choices. Check that run outcomes agree before interpreting a change in completed simulations per minute.
