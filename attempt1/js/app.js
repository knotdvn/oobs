import { renderOrderKey, styleRule } from "./rule-labels.js";
import { createStatCenter } from "./stat-center.js";
import { summarizeWorld } from "./session-stats.js";
import { OobCharts } from "./charts.js";
import { GraphicsSystem } from "./graphics.js";
import { OobWorld } from "./simulation.js";

const MAX_LOG_ENTRIES = 120;

const elements = {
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
  styleRule(badge.previousElementSibling.querySelector("strong"), badge.dataset.worldRule);
}

const world = new OobWorld();
const graphics = new GraphicsSystem(elements.canvas, world.bounds);
const charts = new OobCharts(world, selectOob);
const cornerFood = document.querySelector("#corner-food");
cornerFood.checked = world.cornerFoodEnabled;
cornerFood.addEventListener("change", () => {
  world.cornerFoodEnabled = cornerFood.checked;
});
const statCenter = createStatCenter(world, oob => {
  selectOob(oob);
  elements.closeInspector.focus({ preventScroll: true });
  elements.inspector.scrollIntoView({ block: "start" });
});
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
    badge.textContent = String(world.oobs.reduce((sum, oob) => sum + oob.ruleCounts[key], 0));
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

function renderInspector() {
  const oob = inspectedOob;
  elements.inspector.hidden = !oob;
  if (!oob) return;

  elements.inspectorFace.textContent = oob.isAlive ? oob.face : "(×_×)";
  elements.inspectorFace.style.setProperty(
    "--oob-color",
    oob.backgroundColor,
  );
  elements.inspectorFace.style.setProperty(
    "--oob-ink",
    oob.foregroundColor,
  );
  elements.inspectorSoul.textContent =
    (oob.run ? "Run " + oob.run + " · " : "") + "Oob #" + oob.soul + (oob.isAlive ? "" : " · Dormant");
  elements.inspectorName.textContent = oob.name;
  renderOrderKey(elements.inspectorOrderKey, oob.ruleOrderKey.split(" > "));
  for (const badge of elements.inspectorRuleCounts) {
    badge.textContent = String(oob.ruleCounts[badge.dataset.inspectorRule]);
  }
  elements.inspectorHealth.textContent = oob.health + "/" + oob.maxHealth;
  elements.inspectorStartingVitality.textContent = String(oob.startingVitality);
  elements.inspectorHungerPoint.textContent = oob.hungerPoint + "% empty";
  elements.inspectorAttack.textContent = String(oob.attack);
  elements.inspectorDefense.textContent = String(oob.defense);
  elements.inspectorMovement.textContent = oob.movement + " px";
  elements.inspectorPerception.textContent =
    oob.perception + " · " + oob.perceptionRadius + " px";
  elements.inspectorFood.textContent =
    oob.storedFood + "/" + oob.storageCapacity;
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
  if (oob) expandPanel(sidebarToggle, true);
  const worldList = document.querySelector(".world-rules");
  worldList.classList.toggle("individual-order", Boolean(oob));
  const order = oob?.ruleOrder ?? [...world.rules.byId.keys()];
  for (const rule of order) {
    for (const badge of document.querySelectorAll('[data-inspector-rule="' + rule + '"], [data-world-rule="' + rule + '"]')) {
      const row = badge.closest("li");
      row.parentElement.append(row);
    }
  }
  inspectedOob = oob;
  selectedSoul = oob && !oob.run ? oob.soul : null;
  graphics.setSelected(selectedSoul);
  renderInspector();
}

function advance() {
  const result = world.runCycle();
  if (result.completed) charts.record();
  for (const event of result.events) {
    pendingEvents.push({ ...event, cycle: world.cycle });
  }
  if (pendingEvents.length > MAX_LOG_ENTRIES) {
    pendingEvents.splice(0, pendingEvents.length - MAX_LOG_ENTRIES);
  }
  const stillAlive = world.livingOobs.length > 0;
  if (result.completed && !stillAlive) statCenter.record(summarizeWorld(world));
  return result.completed && stillAlive;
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
      setStatus("Simulation complete at cycle " + world.cycle);
      return;
    }
  } while (fastForwarding && performance.now() < deadline);

  if (!fastForwarding) {
    showProgress();
    setStatus("Cycle " + world.cycle + " complete");
  }
}

function startAutoRun() {
  if (!world.livingOobs.length) return;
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
  elements.toggleRun.disabled = !world.livingOobs.length;
  elements.stepCycle.disabled = elements.toggleRun.disabled;
}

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
  world.reset(mode);
  charts.reset();
  elements.toggleRun.disabled = false;
  elements.stepCycle.disabled = false;
  selectOob(null);
  elements.eventLog.replaceChildren();
  renderInterface();
  logEvent(world.oobs.length + " Oobs start around " + world.initialFoodCount + " food particles.");
  setStatus("World reset");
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

elements.closeInspector.addEventListener("click", () => {
  selectOob(null);
  elements.canvas.focus();
});

elements.canvas.addEventListener("click", (event) => {
  const point = graphics.eventToWorld(event);
  selectOob(graphics.pickOob(point, world.oobs));
});

elements.canvas.addEventListener("pointermove", (event) => {
  const point = graphics.eventToWorld(event);
  elements.canvas.style.cursor = graphics.pickOob(point, world.oobs)
    ? "pointer"
    : "crosshair";
});

elements.canvas.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight") {
    event.preventDefault();
    cycleSelection(1);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    cycleSelection(-1);
  } else if (event.key === "Escape") {
    selectOob(null);
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && autoCycleTimer !== null && !fastForwarding) {
    stopAutoRun();
    setStatus("Simulation paused while hidden");
  }
});

resetWorld();
setStatus("World ready");
graphics.start(() => world);
