import { efficiencyStory, efficiencyTotals } from "./efficiency.js";
import { patterns, ruleStory } from "./survivor-patterns.js";
import { boardInsight, recentInsight, Chronicle, observation, lift, dynasties, trend, retrospective } from "./chronicle.js";

export function createTerminal(world) {
  const root = document.querySelector("#terminal");
  const log = root.querySelector("[role=log]");
  const form = root.querySelector("form");
  const input = form.querySelector("input");
  const filters = root.querySelector(".notice-filters");
  const badge = root.querySelector("output");
  const jump = root.querySelector(".jump-live");
  const muted = new Set();
  let unread = 0;
  const bottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 32;
  function follow() {
    log.scrollTop = log.scrollHeight;
    jump.hidden = true;
    unread = 0;
    badge.textContent = "";
  }
  function post(type, tag, text) {
    const pinned = bottom();
    const row = document.createElement("p");
    row.dataset.type = type;
    row.hidden = muted.has(type);
    const label = document.createElement("b");
    label.textContent = tag + " / " + type;
    row.append(label, document.createTextNode(text));
    log.append(row);
    if (log.children.length > 250) log.firstElementChild.remove();
    if (row.hidden) return;
    if (root.open && pinned) follow();
    else {
      badge.textContent = ++unread + " new";
      jump.hidden = false;
    }
  }
  for (const type of ["world","batch","rules","evolution","dynasty"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = type;
    button.setAttribute("aria-pressed","true");
    button.onclick = () => {
      if (muted.has(type)) muted.delete(type);
      else muted.add(type);
      button.setAttribute("aria-pressed", String(!muted.has(type)));
      for (const row of log.children) row.hidden = muted.has(row.dataset.type);
      follow();
    };
    filters.append(button);
  }
  jump.onclick = follow;
  root.addEventListener("toggle", () => { if (root.open) follow(); });
  log.addEventListener("scroll", () => { if (bottom() && unread) follow(); });

  const live = new Chronicle(world);
  const history = [], streams = new Map();
  let batch = 0, batchRuns = 0, board = [], foregroundRuns = 0;
  let shortest, longest;
  const recentBatch = [];
  const previous = {};
  function reflect(rows, tag) {
    const stories = retrospective(rows);
    const samples = rows.map(row => row.patterns);
    if (samples.reduce((sum, sample) => sum + sample.sampled, 0) >= 3)
      stories.rules = ruleStory(samples);
    for (const [type, story] of Object.entries(stories)) {
      if (story === previous[type]) continue;
      post(type, tag, story);
      previous[type] = story;
    }
  }
  function remember(list, row) {
    const index = list.findIndex(item => item.run === row.run);
    if (index >= 0) list.splice(index, 1);
    list.push(row);
    if (list.length > 100) list.shift();
  }
  function record(run, start, seeds, survivors, stream) {
    const row = observation(run, start, seeds);
    remember(history, row);
    board = survivors;
    if (stream) {
      if (!streams.has(stream)) streams.set(stream, []);
      remember(streams.get(stream), row);
      remember(recentBatch, row);
      batchRuns++;
      shortest = Math.min(shortest, start.cycles);
      longest = Math.max(longest, start.cycles);
    } else {
      post("world", "W" + live.number + " C" + world.cycle, live.summary());
      if (++foregroundRuns % 10 === 0) reflect(history, "Last " + history.length + " worlds");
      else if (row.patterns.sampled >= 3) post("rules", "W" + live.number, ruleStory([row.patterns]));
    }
  }
  function leaders() {
    return board.slice(0,3).map(o => o.name + " · " + o.survivalRecord.runs + " runs · " +
      o.survivalRecord.cycles.toLocaleString() + " cycles").join(" / ") || "No returning qualifiers yet.";
  }
  function ask(text) {
    const [cmd, arg] = text.trim().toLowerCase().replace(/^\//,"").split(/\s+/);
    if (!cmd) return;
    if (cmd === "clear") { log.replaceChildren(); follow(); return; }
    post("query", "you", text);
    if (cmd === "insights") {
      if (arg && arg !== "batch") {
        post("reply", "OOB", "Use /insights for the session or /insights batch for the latest batch.");
      } else {
        const rows = arg ? recentBatch : history;
        if (!arg && history.length) post("reply", "Session board", boardInsight(board));
        const scope = arg ? "Batch " + batch : "Session";
        post("reply", scope + " · last " + rows.length + (rows.length === 1 ? " world" : " worlds"), recentInsight(rows));
      }
      follow();
      return;
    }
    const commands = {
      world: () => live.summary(),
      food: () => live.details().food,
      efficiency: () => {
        if (!arg) return "Current world. " + efficiencyStory([efficiencyTotals(world.oobs)]);
        if (arg === "leaders") return board.length
          ? "Latest ranked lives of " + board.length + " returning survivors. " + efficiencyStory([efficiencyTotals(board)])
          : "No returning survivors yet.";
        if (arg !== "batch") return "Use /efficiency, /efficiency batch or /efficiency leaders.";
        if (!recentBatch.length) return "No completed worlds in the latest batch yet.";
        return "Latest batch, " + recentBatch.length + " recent worlds. " +
          efficiencyStory(recentBatch.map(row => row.start.efficiency));
      },
      roles: () => live.details().roles,
      honors: () => live.details().honors,
      rules: () => ruleStory(history.map(row => row.patterns)) || "No qualifying survivors have recorded decisions yet.",
      leaders: () => [leaders(), ruleStory([patterns(board.slice(0,12))])].filter(Boolean).join(" "),
      lift: () => lift(history), dynasties: () => dynasties(history),
      evolution: () => trend(history),
      stream: () => {
        const rows = streams.get(Number(arg));
        return rows ? rows.length + " recent worlds. " + trend(rows) + " " + lift(rows) + " " + dynasties(rows) + " " + ruleStory(rows.map(row => row.patterns))
          : "Use /stream 1 through /stream 8 after that worker finishes a world in the latest batch.";
      },
      help: () => "Use /efficiency for the current world, /efficiency batch or /efficiency leaders. Reanalyze aggregates with /insights or /insights batch. Current world: /world /food /roles /honors. Session: /leaders /rules /lift /dynasties /evolution. Latest batch: /stream 1–8. /clear empties the feed only. Select notification types to hide or restore them."
    };
    const tag = ["lift","evolution","dynasties","rules"].includes(cmd) ? "Last " + history.length + " worlds" : "OOB";
    post("reply", tag, Object.hasOwn(commands,cmd) ? commands[cmd]() : "Unknown command. Try /help.");
    follow();
  }
  form.onsubmit = event => { event.preventDefault(); ask(input.value); input.value = ""; };
  for (const button of root.querySelectorAll("[data-command]")) button.onclick = () => ask(button.textContent);
  return {
    live, record,
    reportDistribution(label, text) {
      root.open = true;
      post("reply", label, text);
      follow();
      log.focus({ preventScroll: true });
      log.scrollIntoView({ block: "center" });
    },
    startBatch() {
      batch++;
      batchRuns = longest = 0;
      shortest = Infinity;
      recentBatch.length = 0;
      streams.clear();
    },
    endBatch() {
      if (!batchRuns) return;
      const tag = "B" + batch;
      const duration = batchRuns === 1 ? "The world lasted " + longest + " cycles." :
        shortest === longest ? "All " + batchRuns + " worlds reached their finish in " + longest + " cycles." :
        "Across " + batchRuns + " worlds, the shortest run lasted " + shortest +
          " cycles and the longest stretched to " + longest + ".";
      const scope = batchRuns > recentBatch.length ? " In the latest " + recentBatch.length + " worlds, " : " ";
      const insight = lift(recentBatch, true);
      if (insight) post("batch", tag, duration + scope + insight);
      reflect(recentBatch, tag + " · " + recentBatch.length + " worlds");
    }
  };
}
