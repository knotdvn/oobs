import { RULE_WORDS } from "./rules.js";

const categories = {
  "settle-away": "movement",
  "recall-food": "movement", "stay-home": "storage",
  "build-home": "storage", "return-home": "movement",
  "deposit-home": "storage", "withdraw-home": "storage",
  "eat-fresh": "eating",
  "eat-stored": "eating",
  "store-food": "storage",
  fight: "fighting",
  offspring: "offspring",
  "seek-food": "movement",
  "approach-oob": "movement",
  explore: "movement",
};

const idsByWord = new Map(Object.entries(RULE_WORDS).map(([id, word]) => [word, id]));

export function styleRule(element, id) {
  if (categories[id]) element.dataset.ruleCategory = categories[id];
  else delete element.dataset.ruleCategory;
}

export function ruleLabel(word, interactive = false) {
  const label = document.createElement(interactive ? "button" : "span");
  if (interactive) {
    label.type = "button";
    label.className = "rule-trigger";
    label.dataset.ruleInfo = idsByWord.get(word);
    label.setAttribute("aria-haspopup", "dialog");
  }
  label.textContent = word;
  styleRule(label, idsByWord.get(word));
  return label;
}

export function renderOrderKey(element, words, interactive = false) {
  const key = words.join(" > ");
  if (element.dataset.orderKey === key) return;
  element.dataset.orderKey = key;
  element.replaceChildren();
  words.forEach((word, index) => {
    if (index) element.append(" > ");
    element.append(ruleLabel(word, interactive));
  });
}
