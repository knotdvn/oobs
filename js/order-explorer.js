import { ruleLabel } from "./rule-labels.js";
import { orderCounts } from "./session-stats.js";

const PAGE_SIZE = 12;

// Operate on distinct keys with their frequencies, including repeated keys
// from successive worlds. At each level there can be at most seven branches.
export function groupOrders(counts, prefix) {
  const branches = new Map();
  let total = 0;
  for (const [key, n] of Object.entries(counts)) {
    const words = key.split(" > ");
    if (!prefix.every((word, index) => word === words[index])) continue;
    total += n;
    const next = words[prefix.length];
    if (next) branches.set(next, (branches.get(next) ?? 0) + n);
  }
  return { total, branches: [...branches].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)) };
}

function button(label, click) {
  const element = document.createElement("button");
  element.type = "button";
  element.append(label);
  element.onclick = click;
  return element;
}

export function renderRulePrefix(counts, prefix, filter, crumbs, choices, summary, living = false) {
  const { total, branches } = groupOrders(counts, prefix);
  crumbs.replaceChildren(button("All orders", () => filter([])));
  prefix.forEach((word, i) => crumbs.append(" › ", button(ruleLabel(word), () => filter(prefix.slice(0, i + 1)))));
  summary.textContent = living
    ? total.toLocaleString() + " living · " + (branches.length ? "Choose rule " + (prefix.length + 1) : "Complete order")
    : total
    ? total.toLocaleString() + (total === 1 ? " matching Oob" : " matching Oobs") +
      (branches.length ? " · Choose rule " + (prefix.length + 1) : " · Complete order")
    : "No matching Oobs in this population.";
  choices.replaceChildren(...branches.map(([word, n]) => {
    const choice = button(ruleLabel(word), () => filter([...prefix, word]));
    const percent = total ? 100 * n / total : 0;
    choice.append(" · " + n.toLocaleString() + (living ? " living" : "") + " (" + percent.toFixed(1) + "%)");
    return choice;
  }));
  return total;
}

export function createOrderExplorer(world, session, inspect, onFilter) {
  const byId = id => document.getElementById(id);
  const panel = byId("order-panel"), cohort = byId("order-cohort");
  const crumbs = byId("order-prefix"), choices = byId("order-branches");
  const members = byId("order-members"), matches = byId("order-matches");
  const previous = byId("order-prev"), next = byId("order-next");
  let currentCounts = {}, prefix = [], page = 0;

  function filter(words) {
    prefix = words;
    page = 0;
    onFilter(prefix);
    render();
  }

  function render() {
    if (!panel.open) return;
    const current = cohort.value === "current";
    const counts = current ? currentCounts : session.orders[cohort.value];
    const total = renderRulePrefix(counts, prefix, filter, crumbs, choices, byId("order-summary"));
    matches.hidden = !current || !total;
    if (matches.hidden || !matches.open) return;
    const key = prefix.join(" > ");
    const filtered = world.oobs.filter(o => !key || o.ruleOrderKey === key || o.ruleOrderKey.startsWith(key + " > "));
    const start = page * PAGE_SIZE;
    members.replaceChildren(...filtered.slice(start, start + PAGE_SIZE).map(o =>
      button("#" + o.soul + " " + o.name, () => inspect(o))));
    byId("order-page").textContent = (start + 1) + "–" + Math.min(start + PAGE_SIZE, total) + " of " + total;
    previous.disabled = page === 0;
    next.disabled = start + PAGE_SIZE >= total;
  }

  previous.onclick = () => { page--; render(); };
  next.onclick = () => { page++; render(); };
  cohort.onchange = () => filter([]);
  panel.addEventListener("toggle", render);
  matches.addEventListener("toggle", render);
  return {
    clear() { filter([]); },
    refresh() { if (cohort.value !== "current") render(); },
    worldChanged() {
      currentCounts = orderCounts(world.oobs);
      if (cohort.value === "current") filter([]);
    },
  };
}
