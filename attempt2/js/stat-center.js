import { renderOrderKey } from "./rule-labels.js";
import { addResult, emptySession, rankRules, variables } from "./session-stats.js";



export function createStatCenter(world, inspectOob, refreshReadyWorld, setBatchActive) {
  const session = emptySession();
  const selector = document.querySelector("#seed-mode");
  const modeError = document.querySelector("#seed-mode-error");
  let mode = "series";
  selector.value = mode;
  let latestSeeds = [];
  function seedSettings() {
    if (mode === "random") return { seedSeries: false, seeds: [] };
    const seeds = mode === "survivors" ? session.returningSurvivors.slice() : latestSeeds;
    return { seedSeries: true, seeds };
  }
  const panel = document.querySelector("#distribution-panel");
  const group = document.querySelector("#distribution-group");
  const variable = document.querySelector("#distribution-variable");
  const histogram = document.querySelector("#distribution");
  const total = document.querySelector("#session-total");
  const status = document.querySelector("#batch-status");
  const stop = document.querySelector("#batch-stop");
  const buttons = [...document.querySelectorAll("[data-batch]")];
  variable.replaceChildren(...Object.entries(variables).map(([key, [label]]) => new Option(label, key)));

  function render() {
    total.textContent = session.completed.toLocaleString() + " completed simulations this session";
    if (!panel.open) return;
    let counts = Object.entries(session[group.value][variable.value] ?? {});
    let bin = variables[variable.value][2];
    if (counts.length >= 12 && counts.every(([value]) => Number.isInteger(Number(value)))) {
      const values = counts.map(([value]) => Number(value));
      const unit = bin || 1;
      const low = Math.min(...values);
      const high = Math.max(...values) + unit;
      bin = Math.ceil((high - low) / (10 * unit)) * unit;
      const ranges = new Map();
      for (const [value, n] of counts) {
        const start = low + Math.floor((Number(value) - low) / bin) * bin;
        ranges.set(start, (ranges.get(start) ?? 0) + n);
      }
      counts = [...ranges].map(([start, n]) => [String(start), n]);
    }
    counts.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    const peak = Math.max(1, ...counts.map(([, n]) => n));
    const samples = counts.reduce((sum, [, n]) => sum + n, 0);
    document.querySelector("#distribution-samples").textContent = samples
      ? samples.toLocaleString() + " Oobs · same-cycle ties included"
      : "Complete a simulation to see its distribution.";
    histogram.replaceChildren(...counts.map(([value, n]) => {
      const row = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = bin ? value + "–" + (Number(value) + bin - 1) : value;
      const track = document.createElement("span");
      const bar = document.createElement("i");
      bar.style.width = (100 * n / peak) + "%";
      track.append(bar);
      const count = document.createElement("span");
      count.textContent = n.toLocaleString() + " (" + (100 * n / samples).toFixed(1) + "%)";
      row.append(name, track, count);
      return row;
    }));
  }

  function renderBoards() {
    const showSeeds = mode !== "random" && latestSeeds.length > 0;
    document.querySelector("#seed-source").textContent = showSeeds
      ? "Seed representatives from run " + latestSeeds[0].run : "";
    const rules = rankRules(session.ruleCycles);
    for (const side of ["top", "bottom"]) {
      const ruleList = document.getElementById(side + "-rules");
      ruleList.replaceChildren(...rules[side].map(([key, cycles]) => {
        const row = document.createElement("li");
        const label = document.createElement("span");
        renderOrderKey(label, key.split(" > "));
        row.append(label, " · " + cycles.toLocaleString() + " cycles");
        return row;
      }));
      const oobs = side === "top" && showSeeds ? latestSeeds : session[side];
      document.getElementById(side + "-oobs").replaceChildren(...oobs.map(oob => {
        const detail = "Run " + oob.run + " · " + oob.age.toLocaleString() + " cycles";
        return inspectorRow(oob, detail);
      }));
    }
    document.getElementById("returning-survivors").replaceChildren(...session.returningSurvivors.map(oob => {
      const { cycles, runs } = oob.survivalRecord;
      return inspectorRow(oob, runs.toLocaleString() + " runs survived · " + cycles.toLocaleString() + " cycles");
    }));
    document.getElementById("survivor-empty").hidden = session.returningSurvivors.length > 0;
  }

  function inspectorRow(oob, detail) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "text-button";
    button.textContent = oob.name + " #" + oob.soul + " · " + detail;
    button.onclick = () => inspectOob(oob);
    row.append(button);
    return row;
  }

  function record(result) {
    const seeds = addResult(session, result);
    if (seeds.length === 12) latestSeeds = seeds;
    if (session.returningSurvivors.length === 12) modeError.textContent = "";
    renderBoards();
    render();
    return seeds;
  }

  let workers = [];
  let seedsAtBatchStart;
  function finish(message) {
    workers.forEach(worker => worker.terminate());
    workers = [];
    buttons.forEach(button => { button.disabled = false; });
    stop.hidden = true;
    status.textContent = message;
    setBatchActive(false);
    if (mode !== "random" && latestSeeds !== seedsAtBatchStart) refreshReadyWorld();
  }

  function start(size) {
    setBatchActive(true);
    const batchMode = mode;
    seedsAtBatchStart = latestSeeds;
    const settings = { ...seedSettings(), population: world.populationMode, cornerFoodEnabled: world.cornerFoodEnabled };
    let dispatched = 0, completed = 0;
    const progress = () => completed.toLocaleString() + " of " + size.toLocaleString();
    buttons.forEach(button => { button.disabled = true; });
    stop.hidden = false;
    stop.onclick = () => finish("Batch stopped · " + progress() + " completed");
    status.textContent = "Running · " + progress();
    const poolSize = Math.min(size, settings.seedSeries && settings.population !== "12" ? 1 : 4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    try {
      for (let i = 0; i < poolSize; i++) {
        const worker = new Worker(new URL("./batch-worker.js", import.meta.url), { type: "module" });
        workers.push(worker);
        worker.onerror = () => {
          if (workers.includes(worker)) finish("Batch interrupted · " + progress() + " completed");
        };
        worker.onmessage = ({ data }) => {
          if (!workers.includes(worker)) return;
          const seeds = record(data);
          if (batchMode === "survivors") settings.seeds = session.returningSurvivors.slice();
          else if (batchMode === "series" && seeds.length === 12) settings.seeds = seeds;
          completed++;
          status.textContent = "Running · " + progress();
          if (completed === size) {
            finish("Batch complete · " + progress());
          } else if (dispatched < size) {
            dispatched++;
            worker.postMessage(settings);
          }
        };
        dispatched++;
        worker.postMessage(settings);
      }
    } catch {
      finish("Batch could not start. Serve the project over HTTP to enable background simulations.");
    }
  }

  buttons.forEach(button => button.onclick = () => start(Number(button.dataset.batch)));
  panel.addEventListener("toggle", render);
  group.addEventListener("change", render);
  variable.addEventListener("change", render);
  render();
  selector.addEventListener("change", () => {
    if (selector.value === "survivors" && session.returningSurvivors.length < 12) {
      selector.value = mode;
      modeError.textContent = "Top survivors needs 12 ranked Oobs. Run more cycles in 12 seed series with at least 120 founders first.";
      return;
    }
    mode = selector.value;
    modeError.textContent = "";
    renderBoards();
    refreshReadyWorld();
  });
  return { record, seedSettings };
}
