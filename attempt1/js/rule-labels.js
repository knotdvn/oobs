import { RULE_WORDS } from "./rules.js";

const categories = {
  "eat-fresh": "eating",
  "eat-stored": "eating",
  "store-food": "storage",
  fight: "fighting",
  "seek-food": "movement",
  "approach-oob": "movement",
  explore: "movement",
};

const idsByWord = new Map(Object.entries(RULE_WORDS).map(([id, word]) => [word, id]));

export function styleRule(element, id) {
  if (categories[id]) element.dataset.ruleCategory = categories[id];
  else delete element.dataset.ruleCategory;
}

export function ruleLabel(word) {
  const label = document.createElement("span");
  label.textContent = word;
  styleRule(label, idsByWord.get(word));
  return label;
}

export function renderOrderKey(element, words) {
  const key = words.join(" > ");
  if (element.dataset.orderKey === key) return;
  element.dataset.orderKey = key;
  element.replaceChildren();
  words.forEach((word, index) => {
    if (index) element.append(" > ");
    element.append(ruleLabel(word));
  });
}
