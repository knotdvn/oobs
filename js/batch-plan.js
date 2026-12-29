export function sequenceWorkers(population) {
  return Number(population) >= 1200 ? 6 : Number(population) === 120 ? 8 : 4;
}

export function batchRuns(base, population, sequence) {
  if (!sequence || base === 1) return base;
  const count = sequenceWorkers(population);
  return base === 10000 ? Math.ceil(base / count) * count : base * count / 4;
}

// Keep each stream's world and seed history intact while playback has priority.
export function createWorkerPool(report) {
  const workers = new Set();
  const paused = new Set();
  let playing = false;

  function balance() {
    let index = 0;
    for (const worker of workers) {
      const pause = playing && index++ >= 4;
      if (pause === paused.has(worker)) continue;
      if (pause) paused.add(worker);
      else paused.delete(worker);
      worker.postMessage({ type: pause ? "pause" : "resume" });
    }
    report(workers.size - paused.size, paused.size);
  }

  return {
    add(worker) { workers.add(worker); balance(); },
    has(worker) { return workers.has(worker); },
    remove(worker) {
      workers.delete(worker);
      paused.delete(worker);
      worker.terminate();
      balance();
    },
    clear() {
      for (const worker of workers) worker.terminate();
      workers.clear();
      paused.clear();
      balance();
    },
    setPlaying(value) {
      if (playing === value) return;
      playing = value;
      balance();
    }
  };
}
