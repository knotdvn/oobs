import { addResult, emptySession, variables } from "./session-stats.js";

export function createStatCenter() {
  const storageKey = "oobs-session-histograms-v1";
  let session;
  try { session = JSON.parse(sessionStorage.getItem(storageKey)); } catch {}
  session ??= emptySession();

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
    const counts = Object.entries(session[group.value][variable.value] ?? {});
    counts.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
    const peak = Math.max(1, ...counts.map(([, n]) => n));
    const samples = counts.reduce((sum, [, n]) => sum + n, 0);
    document.querySelector("#distribution-samples").textContent = samples
      ? samples.toLocaleString() + " Oobs · same-cycle ties included"
      : "Complete a simulation to see its distribution.";
    const bin = variables[variable.value][2];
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

  function record(result) {
    addResult(session, result);
    try { sessionStorage.setItem(storageKey, JSON.stringify(session)); } catch {}
    render();
  }

  let workers = [];
  function finish(message) {
    workers.forEach(worker => worker.terminate());
    workers = [];
    buttons.forEach(button => { button.disabled = false; });
    stop.hidden = true;
    status.textContent = message;
  }

  function start(size) {
    let dispatched = 0, completed = 0;
    const progress = () => completed.toLocaleString() + " of " + size.toLocaleString();
    buttons.forEach(button => { button.disabled = true; });
    stop.hidden = false;
    stop.onclick = () => finish("Batch stopped · " + progress() + " completed");
    status.textContent = "Running · " + progress();
    const poolSize = Math.min(size, 4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    try {
      for (let i = 0; i < poolSize; i++) {
        const worker = new Worker(new URL("./batch-worker.js", import.meta.url), { type: "module" });
        workers.push(worker);
        worker.onerror = () => {
          if (workers.includes(worker)) finish("Batch interrupted · " + progress() + " completed");
        };
        worker.onmessage = ({ data }) => {
          if (!workers.includes(worker)) return;
          record(data);
          completed++;
          status.textContent = "Running · " + progress();
          if (completed === size) {
            finish("Batch complete · " + progress());
          } else if (dispatched < size) {
            dispatched++;
            worker.postMessage(null);
          }
        };
        dispatched++;
        worker.postMessage(null);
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
  return { record };
}
