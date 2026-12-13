import { describeRule, RULE_WORDS } from "./rules.js";
import { renderOrderKey, styleRule } from "./rule-labels.js";
import { createStatCenter } from "./stat-center.js";
import { summarizeWorld } from "./session-stats.js";
import { OobCharts } from "./charts.js";
import { GraphicsSystem } from "./graphics.js";
import { allowsEndCondition, OobWorld } from "./simulation.js";

const MAX_LOG_ENTRIES = 120;

const elements = {
  endCondition: document.querySelector("#end-condition"),
  speed: document.querySelector("#cycle-speed"),
  canvas: document.querySelector("#world-canvas"),
  eventLog: document.querySelector("#event-log"),
  livingCount: document.querySelector("#living-count"),
  cycleCount: document.querySelector("#cycle-count"),
  foodCount: document.querySelector("#food-count"),
  status: document.querySelector("#world-status"),
  toggleRun: document.querySelector("#toggle-run"),
  stepCycle: document.querySelector("#step-cycle"),
  resetWorld: document.querySelector("#reset-world"),
  clearLog: document.querySelector("#clear-log"),
  inspector: document.querySelector("#oob-inspector"),
  closeInspector: document.querySelector("#close-inspector"),
  inspectorFace: document.querySelector("#inspector-face"),
  inspectorSoul: document.querySelector("#inspector-soul"),
  inspectorOrderKey: document.querySelector("#inspector-order-key"),
  inspectorRuleCounts: document.querySelectorAll("[data-inspector-rule]"),
  inspectorName: document.querySelector("#inspector-name"),
  inspectorStartingVitality: document.querySelector("#inspector-starting-vitality"),
  inspectorHealth: document.querySelector("#inspector-health"),
  inspectorHungerPoint: document.querySelector("#inspector-hunger-point"),
  inspectorAttack: document.querySelector("#inspector-attack"),
  inspectorDefense: document.querySelector("#inspector-defense"),
  inspectorMovement: document.querySelector("#inspector-movement"),
  inspectorPerception: document.querySelector("#inspector-perception"),
  inspectorFood: document.querySelector("#inspector-food"),
  inspectorOffspringCost: document.querySelector("#inspector-offspring-cost"),
  inspectorKills: document.querySelector("#inspector-kills"),
  inspectorOffspringCount: document.querySelector("#inspector-offspring-count"),
  inspectorAge: document.querySelector("#inspector-age"),
  inspectorMass: document.querySelector("#inspector-mass"),
  inspectorLifetimeDistance: document.querySelector("#inspector-lifetime-distance"),
  inspectorColor: document.querySelector("#inspector-color"),
  inspectorColorSwatch: document.querySelector("#inspector-color-swatch"),
  inspectorAction: document.querySelector("#inspector-action"),
  worldRuleCounts: document.querySelectorAll("[data-world-rule]"),
};

for (const badge of elements.inspectorRuleCounts) {
  styleRule(badge.previousElementSibling, badge.dataset.inspectorRule);
}
for (const badge of elements.worldRuleCounts) {
  styleRule(badge.previousElementSibling, badge.dataset.worldRule);
}

const world = new OobWorld();
const graphics = new GraphicsSystem(elements.canvas, world.bounds, document.querySelector("#family-key"));
const charts = new OobCharts(world, selectOob);
const statCenter = createStatCenter(world, selectOob, refreshReadyWorld);
const pendingEvents = [];
let fastForwarding = false;
let selectedSoul = null;
let inspectedOob = null;
let autoCycleTimer = null;

function addTextElement(parent, className, text) {
  const element = document.createElement("span");
  element.className = className;
  element.textContent = text;
  parent.append(element);
}

function logEvent(message, type = "system", cycle = world.cycle) {
  const item = document.createElement("li");
  item.className = "event event--" + type;
  addTextElement(item, "event__cycle", "C" + cycle);
  addTextElement(item, "event__message", message);
  elements.eventLog.prepend(item);

  while (elements.eventLog.children.length > MAX_LOG_ENTRIES) {
    elements.eventLog.lastElementChild.remove();
  }
}

function setStatus(message) {
  elements.status.textContent = message;
}

function renderSummary() {
  elements.livingCount.textContent =
    world.livingOobs.length + "/" + world.oobs.length;
  elements.cycleCount.textContent = String(world.cycle);
  elements.foodCount.textContent = String(world.food.length);
  for (const badge of elements.worldRuleCounts) {
    const key = badge.dataset.worldRule;
    badge.textContent = String(world.oobs.reduce((sum, oob) => sum + (oob.ruleCounts[key] ?? 0), 0));
  }
  elements.canvas.setAttribute(
    "aria-label",
    "Oob environment at cycle " +
      world.cycle +
      " with " +
      world.livingOobs.length +
      " living oobs and " +
      world.food.length +
      " food particles.",
  );
}

const ruleInfo = document.querySelector("#rule-info");
function openRuleInfo(event) {
  const id = (event.target.closest("[data-rule-info]") ??
    event.target.closest("li")?.querySelector("[data-rule-info]"))?.dataset.ruleInfo;
  if (!id) return;
  const oob = event.currentTarget === elements.inspector ? inspectedOob : null;
  const [condition, effect] = describeRule(id, oob);
  document.querySelector("#rule-info-title").textContent = RULE_WORDS[id];
  document.querySelector("#rule-info-position").textContent = oob
    ? oob.name + " · Priority " + (oob.ruleOrder.indexOf(id) + 1) + " of " + oob.ruleOrder.length +
      ". On its turn, this Oob uses the first applicable rule."
    : "Each Oob uses the first applicable rule in its own order.";
  document.querySelector("#rule-info-condition").textContent = condition;
  document.querySelector("#rule-info-effect").textContent = effect;
  ruleInfo.showModal();
}
elements.inspector.addEventListener("click", openRuleInfo);
document.querySelector(".world-rules").addEventListener("click", openRuleInfo);

function renderInspector() {
  const oob = inspectedOob;
  if (!oob) return;

  elements.inspectorFace.textContent = oob.health > 0 ? oob.face : "(×_×)";
  elements.inspectorFace.style.setProperty(
    "--oob-color",
    oob.backgroundColor,
  );
  elements.inspectorFace.style.setProperty(
    "--oob-ink",
    oob.foregroundColor,
  );
  elements.inspectorSoul.textContent =
    (oob.run ? "Run " + oob.run + " · " : "") + "Oob #" + oob.soul + (oob.health > 0 ? "" : " · Dormant");
  elements.inspectorName.textContent = oob.name;
  renderOrderKey(elements.inspectorOrderKey, oob.ruleOrderKey.split(" > "), true);
  for (const badge of elements.inspectorRuleCounts) {
    badge.textContent = String(oob.ruleCounts[badge.dataset.inspectorRule] ?? 0);
  }
  elements.inspectorHealth.textContent = oob.health + "/" + oob.maxHealth;
  elements.inspectorStartingVitality.textContent = String(oob.startingVitality);
  document.querySelector("#inspector-rule-depth").textContent = String(oob.ruleDepth);
  elements.inspectorHungerPoint.textContent = oob.hungerPoint + "% empty";
  elements.inspectorAttack.textContent = String(oob.attack);
  elements.inspectorDefense.textContent = String(oob.defense);
  elements.inspectorMovement.textContent = oob.movement + " px";
  elements.inspectorPerception.textContent =
    oob.perception + " · " + oob.perceptionRadius + " px";
  elements.inspectorFood.textContent =
    oob.storedFood + "/" + oob.storageCapacity;
  elements.inspectorOffspringCost.textContent = oob.offspringCost + "% of maximum vitality";
  elements.inspectorKills.textContent = String(oob.kills);
  elements.inspectorOffspringCount.textContent = String(oob.offspringCount);
  elements.inspectorAge.textContent = oob.age + " cycles";
  elements.inspectorMass.textContent = oob.body.mass.toFixed(2);
  elements.inspectorLifetimeDistance.textContent =
    oob.lifetimeDistance.toFixed(1) + " px";
  elements.inspectorColor.textContent =
    oob.colorLabel +
    " · " +
    (oob.colorHue === null
      ? oob.backgroundColor.toUpperCase()
      : "hue " + oob.colorHue + "°");
  elements.inspectorColorSwatch.style.setProperty(
    "--oob-color",
    oob.backgroundColor,
  );
  elements.inspectorAction.textContent = oob.lastAction;
  styleRule(elements.inspectorAction, oob.lastRule);
}

function renderInterface() {
  charts.draw();
  renderSummary();
  renderInspector();
}

const animationPane = elements.canvas.parentElement;
const environmentPanel = animationPane.closest("details");
const controlBar = document.querySelector(".control-bar");
const fullscreenButton = document.querySelector("#simulation-fullscreen");
const main = controlBar.parentElement;
const afterCanvas = animationPane.nextElementSibling;
let panelWasOpen = false;
let menuTimer;
let revealTap = false;

function showFullscreenMenu() {
  animationPane.classList.remove("menu-idle");
  clearTimeout(menuTimer);
  menuTimer = setTimeout(() => animationPane.classList.add("menu-idle"), 2500);
}

function leaveFullscreenLayout() {
  if (!animationPane.classList.contains("animation-fullscreen")) return;
  clearTimeout(menuTimer);
  revealTap = false;
  main.inert = false;
  animationPane.classList.remove("animation-fullscreen", "menu-idle");
  main.prepend(controlBar);
  environmentPanel.insertBefore(animationPane, afterCanvas);
  environmentPanel.open = panelWasOpen;
  fullscreenButton.textContent = "Full screen";
  fullscreenButton.setAttribute("aria-pressed", "false");
  fullscreenButton.focus({ preventScroll: true });
}

fullscreenButton.addEventListener("click", async () => {
  if (document.fullscreenElement === animationPane) {
    await document.exitFullscreen();
  } else if (animationPane.classList.contains("animation-fullscreen")) {
    leaveFullscreenLayout();
  } else {
    panelWasOpen = environmentPanel.open;
    environmentPanel.open = true;
    document.body.append(animationPane);
    animationPane.prepend(controlBar);
    main.inert = true;
    animationPane.classList.add("animation-fullscreen");
    fullscreenButton.textContent = "Exit full screen";
    fullscreenButton.setAttribute("aria-pressed", "true");
    elements.canvas.focus({ preventScroll: true });
    showFullscreenMenu();
    if (document.fullscreenEnabled) {
      try {
        await animationPane.requestFullscreen();
      } catch {
        // Keep the viewport layout in browsers that restrict native fullscreen.
      }
    }
  }
});
animationPane.addEventListener("pointerdown", event => {
  if (!animationPane.classList.contains("animation-fullscreen")) return;
  revealTap = event.pointerType === "touch" && animationPane.classList.contains("menu-idle") &&
    !controlBar.contains(event.target);
  showFullscreenMenu();
});
animationPane.addEventListener("pointermove", event => {
  if (event.pointerType !== "touch" && animationPane.classList.contains("animation-fullscreen")) showFullscreenMenu();
});
animationPane.addEventListener("click", event => {
  if (revealTap) {
    revealTap = false;
    event.stopPropagation();
  }
}, true);
animationPane.addEventListener("focusin", () => {
  if (animationPane.classList.contains("animation-fullscreen")) showFullscreenMenu();
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) leaveFullscreenLayout();
});
document.addEventListener("keydown", event => {
  if (!animationPane.classList.contains("animation-fullscreen") || document.querySelector("dialog[open]")) return;
  if (event.key === "Escape" && !document.fullscreenElement) leaveFullscreenLayout();
  else showFullscreenMenu();
});

const sidebarToggle = document.querySelector("#sidebar-toggle");

function expandPanel(button, expanded) {
  document.getElementById(button.getAttribute("aria-controls")).hidden = !expanded;
  button.setAttribute("aria-expanded", String(expanded));
  button.textContent = button === sidebarToggle
    ? (expanded ? "Hide sidebar" : "Show sidebar")
    : (expanded ? "−" : "+");
}

for (const button of document.querySelectorAll(".pane-toggle, #sidebar-toggle")) {
  button.addEventListener("click", () => {
    const expanding = button.getAttribute("aria-expanded") === "false";
    expandPanel(button, expanding);
  });
}

function selectOob(oob) {
  const order = oob?.ruleOrder ?? [];
  for (const badge of elements.inspectorRuleCounts) {
    badge.closest("li").hidden = !order.includes(badge.dataset.inspectorRule);
  }
  for (const rule of order) {
    const badge = document.querySelector('[data-inspector-rule="' + rule + '"]');
    const row = badge.closest("li");
    row.parentElement.append(row);
  }
  inspectedOob = oob;
  selectedSoul = oob && !oob.run ? oob.soul : null;
  graphics.setSelected(selectedSoul);
  renderInspector();
  if (oob && !elements.inspector.open) {
    elements.inspector.showModal();
    elements.inspector.scrollTop = 0;
  } else if (!oob && elements.inspector.open) {
    if (ruleInfo.open) ruleInfo.close();
    elements.inspector.close();
  }
}

function advance() {
  if (world.finished) return false;
  const result = world.runCycle();
  if (result.completed) charts.record();
  for (const event of result.events) {
    pendingEvents.push({ ...event, cycle: world.cycle });
  }
  if (pendingEvents.length > MAX_LOG_ENTRIES) {
    pendingEvents.splice(0, pendingEvents.length - MAX_LOG_ENTRIES);
  }
  const finished = world.finished;
  if (finished) statCenter.record(summarizeWorld(world));
  return result.completed && !finished;
}

function showProgress() {
  for (const event of pendingEvents) logEvent(event.message, event.action, event.cycle);
  pendingEvents.length = 0;
  renderInterface();
}

function tick() {
  // Yield between batches so pause, reset and speed changes stay responsive.
  const deadline = performance.now() + 14;
  do {
    if (!advance()) {
      stopAutoRun();
      const outcome = world.livingOrders ? " · " + world.livingOrders.size + " living rule orders"
        : " · " + world.livingOobs.length + (world.livingOobs.length === 1 ? " survivor" : " survivors");
      const message = "Simulation complete at cycle " + world.cycle + outcome;
      logEvent(message, "system", world.cycle);
      setStatus(message);
      return;
    }
  } while (fastForwarding && performance.now() < deadline);

  if (!fastForwarding) {
    showProgress();
    setStatus("Cycle " + world.cycle + " complete");
  }
}

function startAutoRun() {
  if (world.finished) return;
  fastForwarding = elements.speed.value === "fastest";
  if (fastForwarding) graphics.stop();
  elements.toggleRun.textContent = "Pause simulation";
  elements.toggleRun.setAttribute("aria-pressed", "true");
  elements.stepCycle.disabled = true;
  setStatus(fastForwarding ? "Calculating remaining cycles…" : "Simulation running");
  autoCycleTimer = window.setInterval(tick, fastForwarding ? 0 : Number(elements.speed.value));
}

function stopAutoRun() {
  window.clearInterval(autoCycleTimer);
  autoCycleTimer = null;
  if (fastForwarding) graphics.start(() => world);
  fastForwarding = false;
  showProgress();
  elements.toggleRun.textContent = "Run simulation";
  elements.toggleRun.setAttribute("aria-pressed", "false");
  elements.toggleRun.disabled = world.finished;
  elements.stepCycle.disabled = world.finished;
}

elements.endCondition.addEventListener("change", () => {
  if (world.finished) {
    if (world.continueTo(elements.endCondition.value)) {
      elements.toggleRun.disabled = false;
      elements.stepCycle.disabled = false;
      elements.toggleRun.textContent = "Continue simulation";
      setStatus("Ready to continue from cycle " + world.cycle);
    } else {
      setStatus("New end condition selected for the next world");
    }
    return;
  }
  world.setEndCondition(elements.endCondition.value);
  if (world.cycle > 0 && world.reachedEndCondition) tick();
});

elements.speed.addEventListener("change", () => {
  const wasRunning = autoCycleTimer !== null;
  if (wasRunning) stopAutoRun();
  if (wasRunning || elements.speed.value === "fastest") startAutoRun();
});

function cycleSelection(direction) {
  const oobs = world.oobs;
  if (oobs.length === 0) {
    return;
  }

  const currentIndex = oobs.findIndex((oob) => oob.soul === selectedSoul);
  const nextIndex =
    currentIndex < 0
      ? 0
      : (currentIndex + direction + oobs.length) % oobs.length;
  selectOob(oobs[nextIndex]);
}

elements.toggleRun.addEventListener("click", () => {
  if (autoCycleTimer === null) {
    startAutoRun();
  } else {
    stopAutoRun();
    setStatus("Simulation paused at cycle " + world.cycle);
  }
});

elements.stepCycle.addEventListener("click", tick);

function resetWorld(mode = world.populationMode) {
  stopAutoRun();
  world.reset(mode, { ...statCenter.seedSettings(), endCondition: elements.endCondition.value });
  for (const option of elements.endCondition.options) {
    option.disabled = !allowsEndCondition(option.value, world.startingPopulation);
  }
  statCenter.renderSeedProjection();
  elements.endCondition.value = world.endCondition;
  charts.reset();
  elements.toggleRun.disabled = false;
  elements.stepCycle.disabled = false;
  selectOob(null);
  elements.eventLog.replaceChildren();
  renderInterface();
  logEvent(world.oobs.length + " Oobs start around " + world.initialFoodCount + " food particles.");
  setStatus("World reset");
}

function refreshReadyWorld() {
  if (world.cycle === 0 && autoCycleTimer === null) resetWorld();
}
elements.resetWorld.addEventListener("click", () => resetWorld());
const populationButtons = document.querySelectorAll("[data-population]");
for (const button of populationButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.population === world.populationMode) return;
    resetWorld(button.dataset.population);
    for (const option of populationButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
  });
}

elements.clearLog.addEventListener("click", () => {
  elements.eventLog.replaceChildren();
  setStatus("Log cleared");
});

function dismissInspector() {
  inspectedOob = null;
  elements.inspector.close();
}
elements.closeInspector.addEventListener("click", dismissInspector);
elements.inspector.addEventListener("cancel", event => {
  event.preventDefault();
  dismissInspector();
});

function onInspectorBackdrop(event) {
  if (event.target !== elements.inspector) return false;
  const rect = elements.inspector.getBoundingClientRect();
  return event.clientX < rect.left || event.clientX > rect.right ||
    event.clientY < rect.top || event.clientY > rect.bottom;
}

let pressedBackdrop = false;
elements.inspector.addEventListener("pointerdown", event => {
  pressedBackdrop = onInspectorBackdrop(event);
});
elements.inspector.addEventListener("click", event => {
  if (pressedBackdrop && onInspectorBackdrop(event)) dismissInspector();
  pressedBackdrop = false;
});

elements.canvas.addEventListener("click", (event) => {
  const point = graphics.eventToWorld(event);
  selectOob(graphics.pickOob(point, world.livingOobs));
});

elements.canvas.addEventListener("pointermove", (event) => {
  const point = graphics.eventToWorld(event);
  elements.canvas.style.cursor = graphics.pickOob(point, world.livingOobs)
    ? "pointer"
    : "crosshair";
});

function navigateOobs(event) {
  if (inspectedOob?.run) return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    cycleSelection(1);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    cycleSelection(-1);
  } else if (event.key === "Escape" && !elements.inspector.open) {
    selectOob(null);
  }
}
elements.canvas.addEventListener("keydown", navigateOobs);
elements.inspector.addEventListener("keydown", navigateOobs);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && autoCycleTimer !== null && !fastForwarding) {
    stopAutoRun();
    setStatus("Simulation paused while hidden");
  }
});

resetWorld();
setStatus("World ready");
graphics.start(() => world);
