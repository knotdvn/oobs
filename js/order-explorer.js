import { ruleLabel } from "./rule-labels.js";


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
