import { batchRuns, sequenceWorkers, createWorkerPool } from "./batch-plan.js";
import { rateKeys } from "./efficiency.js";
import { OobWorld, OOB_COLORS } from "./simulation.js";
import { renderOrderKey } from "./rule-labels.js";
import { distributionInsight, addResult, emptySession, rankRules, updateSurvivorBoard, variables } from "./session-stats.js";



export function createStatCenter(world, inspectOob, refreshReadyWorld, terminal, applyWorldSetup) {
  const session = emptySession();
  const selector = document.querySelector("#seed-mode");
  let mode = "series";
  selector.value = mode;
  let latestSeeds = [];
  let latestSimulationSeeds = [];
  function rankedSeeds(selectedMode, board) {
    return board.slice(0, selectedMode === "survivors12" ? 12 : 120);
  }

  function seedSettings() {
    const seeds = mode === "series" ? latestSeeds : rankedSeeds(mode, session.returningSurvivors);
    return { seedSeries: true, seeds };
  }
  function renderSeedProjection() {
    const limit = mode === "survivors12" ? Math.min(12, world.seedLimit) : world.seedLimit;
    const available = Math.min(seedSettings().seeds.length, limit);
    const seeded = available * world.foundersPerSeed;
    const random = world.startingPopulation - seeded;
    const source = mode === "series" ? "the last qualifying run" : "the survivor leaderboard";
    document.querySelector("#seed-projection").textContent =
      `Next world · ${seeded.toLocaleString()} seeded / ${random.toLocaleString()} random founders`;
    document.querySelector("#seed-source-detail").textContent =
      `Using ${available} of up to ${limit} seeds from ${source}, with ${world.foundersPerSeed} founder${world.foundersPerSeed === 1 ? "" : "s"} per seed.`;
  }

  const panel = document.querySelector("#distribution-panel");
  const groupTabs = [...document.querySelectorAll("[data-distribution]")];
  let group = groupTabs[0];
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
    const survivors = session.returningSurvivors.slice(0, Number(group.dataset.distribution));
    const [, readValue, binSize] = variables[variable.value];
    const isRate = rateKeys.has(variable.value);
    const frequencies = new Map();
    for (const survivor of survivors) {
      const raw = readValue(survivor);
      if (raw === null) continue;
      const value = String(isRate ? Math.floor(raw / 10) * 10 : raw);
      frequencies.set(value, (frequencies.get(value) ?? 0) + 1);
    }
    let counts = [...frequencies];
    let bin = binSize;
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
    counts.sort(([a], [b]) => variable.value === "color" ? a.localeCompare(b) : Number(a) - Number(b));
    const peak = Math.max(1, ...counts.map(([, n]) => n));
    const samples = counts.reduce((sum, [,n]) => sum + n, 0);
    const coverage = samples + " of " + survivors.length + " ranked survivors with a measurement";
    document.querySelector("#distribution-samples").textContent = !survivors.length
      ? "Oobs enter the leaderboard after surviving two qualifying runs."
      : samples < survivors.length ? coverage
      : samples + (samples === 1 ? " ranked survivor" : " ranked survivors") + " · current leaderboard";
    const label = variables[variable.value][0];
    const chartCounts = counts.map(([value,n]) => {
      if (isRate) return [value === "100" ? "100%" : value + "–<" + (Number(value) + 10) + "%", n];
      return [bin ? value + "–" + (Number(value) + bin - 1) : value, n];
    });
    document.querySelector("#analyze-distribution").onclick = () => {
      const summary = survivors.length && !samples ? "No ranked survivor has a value for this metric yet."
        : distributionInsight(label, chartCounts);
      terminal.reportDistribution(group.textContent + " · " + label, summary);
    };
    histogram.replaceChildren(...chartCounts.map(([value, n]) => {
      const row = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = value;
      if (variable.value === "color") {
        const color = OOB_COLORS.find(item => item.label === value);
        if (color) {
          name.className = "distribution-color";
          name.style.backgroundColor = color.value;
          name.textContent = "";
          name.setAttribute("role", "img");
          name.setAttribute("aria-label", color.label);
          name.title = color.label;
        }
      }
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

  function renderQuants() {
    const showSeeds = latestSimulationSeeds.length > 0;
    document.querySelector("#seed-source").textContent = showSeeds
      ? "Seed representatives from run " + latestSimulationSeeds[0].run : "";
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
      const oobs = side === "top" && showSeeds ? latestSimulationSeeds : session[side];
      document.getElementById(side + "-oobs").replaceChildren(...oobs.map(oob => {
        const detail = "Run " + oob.run + " · " + oob.age.toLocaleString() + " cycles";
        return inspectorRow(oob, detail, true);
      }));
    }
  }

  function renderSurvivors() {
    document.getElementById("returning-survivors").replaceChildren(...session.returningSurvivors.slice(0, 12).map(oob => {
      const { cycles, runs } = oob.survivalRecord;
      return inspectorRow(oob, runs.toLocaleString() + " runs survived · " + cycles.toLocaleString() + " cycles");
    }));
    const unlocked = session.returningSurvivors.length > 0;
    document.getElementById("survivor-empty").hidden = unlocked;
    document.getElementById("seed-unlock").hidden = unlocked;
    for (const option of selector.options) {
      if (option.value !== "series") option.disabled = !unlocked;
    }
  }

  function inspectorRow(oob, detail, showStory = false) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "text-button";
    button.textContent = oob.name + " #" + oob.soul + " · " + detail;
    button.onclick = () => inspectOob(oob, showStory);
    row.append(button);
    return row;
  }

  // Only foreground runs contribute to Quants. Rebuild their latest finish
  // from the pre-run totals while retaining batch completions and seed history.
  let foreground;
  function record(result, { fromBatch = false, stream } = {}) {
    let existingRun;
    if (!fromBatch) {
      if (foreground?.firstFounder === world.oobs[0]) {
        existingRun = foreground.run;
      } else {
        foreground = { firstFounder: world.oobs[0], run: session.completed + 1,
          ruleCycles: session.ruleCycles, top: session.top, bottom: session.bottom };
      }
      session.ruleCycles = { ...foreground.ruleCycles };
      session.top = foreground.top.slice();
      session.bottom = foreground.bottom.slice();
    }
    const seeds = addResult(session, result, { includeInQuants: !fromBatch, existingRun });
    terminal.record(existingRun ?? session.completed, result.entrants, seeds, session.returningSurvivors, stream);
    if (seeds.length >= 12 || (fromBatch && seeds.length)) latestSeeds = seeds;
    if (!fromBatch) {
      latestSimulationSeeds = seeds.slice(0, 12);
      renderQuants();
    }
    renderSurvivors();
    renderSeedProjection();
    render();
    return seeds;
  }

  const progressBox = document.querySelector("#batch-progress");
  const disclosure = document.querySelector("#batch-disclosure");
  disclosure.addEventListener("click", () => {
    const expand = disclosure.getAttribute("aria-expanded") !== "true";
    disclosure.setAttribute("aria-expanded", String(expand));
    disclosure.title = expand ? "Collapse batch progress" : "Expand batch progress";
    progressBox.hidden = !expand;
  });
  const cycleBar = document.querySelector("#batch-cycle-bar");
  const cycleCount = document.querySelector("#batch-cycle-count");
  const spinner = document.querySelector("#batch-spinner");
  const batchDetails = document.querySelector("#batch-details");
  function reportBatch(message) {
    status.textContent = message;
    status.title = message;
    batchDetails.textContent = message + (progressBox.hidden && disclosure.hidden ? "" : " · " + cycleCount.textContent);
  }
  const cycleHistory = new Map();
  const workerStatus = document.querySelector("#worker-status");
  const workers = createWorkerPool((active, paused) => {
    workerStatus.hidden = !active;
    workerStatus.textContent = active + (active === 1 ? " worker" : " workers") + " active" +
      (paused ? " · " + paused + " paused during playback" : "");
  });
  const sequenceBox = document.querySelector("#batch-sequence");
  const baseRuns = buttons.map(button => Number(button.dataset.batch));
  function renderBatchPlan() {
    buttons.forEach((button, i) => {
      const runs = batchRuns(baseRuns[i], world.populationMode, sequenceBox.checked);
      button.dataset.batch = runs;
      button.textContent = "Run " + runs.toLocaleString("en-US");
    });
  }
  sequenceBox.addEventListener("change", renderBatchPlan);
  renderBatchPlan();
  let seedsAtBatchStart;
  function finish(message, complete = false) {
    spinner.hidden = true;
    if (!complete) disclosure.hidden = progressBox.hidden = true;
    workers.clear();
    buttons.forEach(button => { button.disabled = false; });
    stop.hidden = true;
    reportBatch(message);
    terminal.endBatch();
    if (latestSeeds !== seedsAtBatchStart) refreshReadyWorld();
  }

  function start(size) {
    terminal.startBatch();
    const batchMode = mode;
    const sequence = sequenceBox.checked;
    seedsAtBatchStart = latestSeeds;
    const settings = { ...seedSettings(), population: world.populationMode, cornerFoodEnabled: world.cornerFoodEnabled };
    let dispatched = 0, completed = 0, finishedCycles = 0;
    const activeCycles = new Map();
    const historyKey = [settings.population, batchMode, settings.cornerFoodEnabled, settings.seeds.length].join("/");
    if (!cycleHistory.has(historyKey)) cycleHistory.set(historyKey, { runs: 0, cycles: 0 });
    const history = cycleHistory.get(historyKey);

    function updateCycles() {
      let processed = finishedCycles;
      const average = history.runs ? history.cycles / history.runs : 0;
      let remaining = (size - completed) * average;
      for (const cycles of activeCycles.values()) {
        processed += cycles;
        remaining -= Math.min(cycles, average);
      }
      const done = completed === size;
      remaining = Math.ceil(Math.max(0, remaining));
      const estimated = remaining > 0 && history.runs > 0;
      if (done || estimated) {
        cycleBar.max = Math.max(1, processed + remaining);
        cycleBar.value = done ? cycleBar.max : processed;
      } else {
        cycleBar.removeAttribute("value");
      }
      const label = done ? "0 cycles left" : estimated
        ? "about " + remaining.toLocaleString() + " cycles left" : "estimating cycles left…";
      cycleCount.textContent = processed.toLocaleString() + " cycles processed · " + label;
      cycleCount.title = cycleCount.textContent;
      batchDetails.textContent = status.textContent + " · " + cycleCount.textContent;
    }
    disclosure.hidden = false;
    progressBox.hidden = disclosure.getAttribute("aria-expanded") === "false";
    spinner.hidden = false;
    updateCycles();
    const progress = () => completed.toLocaleString() + " of " + size.toLocaleString();
    buttons.forEach(button => { button.disabled = true; });
    stop.hidden = false;
    stop.onclick = () => finish("Batch stopped · " + progress() + " completed");
    reportBatch(progress());
    const poolSize = sequence ? Math.min(sequenceWorkers(settings.population), size) : 1;
    try {
      let startingState;
      if (sequence && poolSize > 1) {
        const initialWorld = new OobWorld();
        initialWorld.reset(settings.population, settings);
        startingState = { oobs: initialWorld.oobs, food: initialWorld.food };
      }
      for (let i = 0; i < poolSize; i++) {
        const streamSettings = sequence ? { ...settings } : settings;
        const survivors = session.returningSurvivors.slice();
        const quota = Math.floor(size / poolSize) + (i < size % poolSize ? 1 : 0);
        let streamCompleted = 0;
        const worker = new Worker(new URL("./batch-worker.js", import.meta.url), { type: "module" });
        workers.add(worker);
        worker.onerror = () => {
          if (workers.has(worker)) finish("Batch interrupted · " + progress() + " completed");
        };
        worker.onmessage = ({ data }) => {
          if (!workers.has(worker)) return;
          if (data.type === "progress") {
            activeCycles.set(worker, data.cycles);
            updateCycles();
            return;
          }
          activeCycles.delete(worker);
          finishedCycles += data.cycles;
          history.runs++;
          history.cycles += data.cycles;
          const seeds = record(data.result, { fromBatch: true, stream: i + 1 });
          if (batchMode !== "series") {
            if (sequence) {
              for (const seed of seeds) updateSurvivorBoard(survivors, seed);
              streamSettings.seeds = rankedSeeds(batchMode, survivors);
            } else {
              streamSettings.seeds = rankedSeeds(batchMode, session.returningSurvivors);
            }
          } else if (seeds.length) {
            streamSettings.seeds = seeds;
          }
          streamCompleted++;
          completed++;
          updateCycles();
          reportBatch(progress());
          if (completed === size) {
            finish("Batch complete · " + progress(), true);
          } else if (sequence ? streamCompleted < quota : dispatched < size) {
            dispatched++;
            worker.postMessage(streamSettings);
          } else {
            workers.remove(worker);
          }
        };
        dispatched++;
        worker.postMessage({ ...streamSettings, startingState });
      }
    } catch {
      finish("Batch could not start. Serve the project over HTTP to enable background simulations.");
    }
  }

  buttons.forEach(button => button.onclick = () => start(Number(button.dataset.batch)));
  panel.addEventListener("toggle", render);
  for (const tab of groupTabs) {
    tab.addEventListener("click", () => {
      group = tab;
      for (const item of groupTabs) {
        item.tabIndex = item === tab ? 0 : -1;
        item.setAttribute("aria-selected", String(item === tab));
      }
      document.querySelector("#distribution-chart").setAttribute("aria-labelledby", tab.id);
      render();
    });
    tab.addEventListener("keydown", event => {
      let next;
      if (event.key === "Home") next = groupTabs[0];
      else if (event.key === "End") next = groupTabs[groupTabs.length - 1];
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = groupTabs.find(item => item !== tab);
      else return;
      event.preventDefault();
      next.focus();
      next.click();
    });
  }
  variable.addEventListener("change", render);
  render();
  selector.addEventListener("change", () => {
    if (!session.returningSurvivors.length) selector.value = "series";
    if (selector.value === mode) return;
    mode = selector.value;
    applyWorldSetup();
  });
  return { record, seedSettings, renderSeedProjection, renderBatchPlan, setSimulationRunning: workers.setPlaying };
}
