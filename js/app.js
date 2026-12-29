import { setupRuleWindow } from "./rule-window.js";
import { efficiencyMetrics, formatPercent, rateKeys } from "./efficiency.js";
import { createTerminal } from "./terminal.js";
import { lifeStory } from "./life-story.js";
import { HOME_CAPACITY } from "./homes.js";
import { describeRule, RULE_WORDS } from "./rules.js";
import { renderOrderKey, styleRule } from "./rule-labels.js";
import { createStatCenter } from "./stat-center.js";
import { summarizeWorld } from "./session-stats.js";
import { OobCharts } from "./charts.js";
import { GraphicsSystem } from "./graphics.js";
import { allowsEndCondition, familyCode, OobWorld } from "./simulation.js";

const MAX_LOG_ENTRIES = 120;

const elements = {
  endCondition: document.querySelector("#end-condition"),
  generations: document.querySelector("#generational-run"),
  speed: document.querySelector("#cycle-speed"),
  canvas: document.querySelector("#world-canvas"),
  livingCount: document.querySelector("#living-count"),
  cycleCount: document.querySelector("#cycle-count"),
  foodCount: document.querySelector("#food-count"),
  status: document.querySelector("#world-status"),
  toggleRun: document.querySelector("#toggle-run"),
  stepCycle: document.querySelector("#step-cycle"),
  resetWorld: document.querySelector("#reset-world"),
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
world.eventLog = [];
const cornerFood = document.querySelector("#corner-food");
cornerFood.checked = world.cornerFoodEnabled;
cornerFood.addEventListener("change", () => {
  world.cornerFoodEnabled = cornerFood.checked;
});

const graphics = new GraphicsSystem(elements.canvas, world.bounds, document.querySelector("#family-key"));
const charts = new OobCharts(world, selectOob);
const terminal = createTerminal(world);
const statCenter = createStatCenter(world, selectOob, refreshReadyWorld, terminal, applyWorldSetup);
const pendingEvents = [];
let fastForwarding = false;
let warp = false;
let runNumber = 1;
let selectedSoul = null;
let inspectedOob = null;
let autoCycleTimer = null;

function logEvent(message, type = "system", cycle = world.cycle) {
  world.eventLog.unshift({cycle, type, message});
  if (world.eventLog.length > MAX_LOG_ENTRIES) world.eventLog.length = MAX_LOG_ENTRIES;
}

function setStatus(message) {
  elements.status.textContent = (runNumber > 1 ? "Run " + runNumber + " · " : "") + message;
}

function renderSummary() {
  elements.livingCount.textContent =
    world.livingOobs.length + "/" + world.oobs.length;
  elements.cycleCount.textContent = String(world.cycle);
  document.querySelector("#home-count").textContent = world.homes.length + " · " + world.homeFood + " stored";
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
  document.querySelector("#inspector-home-deposits").textContent = oob.homeDeposits;
  document.querySelector("#inspector-home-meals").textContent = oob.homeMeals;
  document.querySelector("#inspector-return").textContent = oob.returnLoad + "/5";
  document.querySelector("#inspector-reserve").textContent = String(oob.travelReserve);
  const memory = oob.foodMemory;
  document.querySelector("#inspector-memory").textContent = memory
    ? Math.round(memory.x) + ", " + Math.round(memory.y) + " px" : "None";
  const home = oob.home;
  document.querySelector("#inspector-settlement-distance").textContent = oob.settlementDistance + " px";
  document.querySelector("#inspector-settlement").textContent = !home ? "No home"
    : home.builderSoul !== oob.soul ? "Shared with " + home.builder
    : home.origin ? "Built " + Math.round(Math.hypot(home.x - home.origin.x, home.y - home.origin.y)) +
      " px from " + home.origin.builder + "’s home" : "Original builder";
  document.querySelector("#inspector-home").textContent = home
    ? home.builder + " · " + home.portions.length + "/" + HOME_CAPACITY + " · " +
      home.portions.reduce((sum, value) => sum + value, 0).toLocaleString() + " vitality"
    : "None";
  elements.inspectorFood.textContent =
    oob.storedFood + "/" + oob.storageCapacity;
  elements.inspectorOffspringCost.textContent = oob.offspringCost + "% of maximum vitality";
  elements.inspectorKills.textContent = String(oob.kills);
  for (const [key, [, read]] of Object.entries(efficiencyMetrics)) {
    const value = read(oob);
    document.getElementById("inspector-" + key).textContent =
      rateKeys.has(key) ? formatPercent(value) : value.toLocaleString();
  }
  document.querySelector("#inspector-meals").textContent =
    (oob.foragedMeals + (oob.ruleCounts["eat-stored"] ?? 0)).toLocaleString();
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
  // Ranked Oobs are snapshots, rendered once when the user selects them.
  if (!inspectedOob?.run) renderInspector();
}

const animationPane = elements.canvas.parentElement;
const simulationBody = document.querySelector("#simulation-body");
const simulationToggle = document.querySelector("#simulation-toggle");
const simulationTools = document.querySelector(".simulation-tools");
function setSimulationOpen(open) {
  simulationBody.hidden = !open;
  simulationToggle.setAttribute("aria-expanded", String(open));
}
simulationToggle.addEventListener("click", () => setSimulationOpen(simulationBody.hidden));
const controlBar = document.querySelector(".control-bar");
const settingToast = document.querySelector("#setting-toast");
let toastTimer;
document.addEventListener("change", event => {
  const input = event.target;
  if (!input.matches('.control-bar input[type="checkbox"], .simulation-tools input[type="checkbox"]')) return;
  const label = input.getAttribute("aria-label") || input.labels[0].textContent.trim();
  settingToast.textContent = label + (input.checked ? " on" : " off");
  if (!settingToast.matches(":popover-open")) settingToast.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => settingToast.hidePopover(), 1800);
});
const fullscreenButton = document.querySelector("#simulation-fullscreen");
const main = controlBar.parentElement;
const afterCanvas = animationPane.nextElementSibling;
let panelWasOpen = false;
let menuTimer;
let revealTap = false;

function setToolLabel(button, label) {
  button.title = label;
  button.setAttribute("aria-label", label);
}

// Native popovers stay above the canvas, including in fullscreen.
for (const trigger of document.querySelectorAll(".control-bar [popovertarget], .simulation-tools [popovertarget]")) {
  const popup = trigger.popoverTargetElement;
  function positionPopup() {
    if (!popup.matches(":popover-open")) return;
    const rect = trigger.getBoundingClientRect();
    const left = Math.min(rect.left, innerWidth - popup.offsetWidth - 8);
    const below = rect.bottom + 6;
    const above = rect.top - popup.offsetHeight - 6;
    const top = below + popup.offsetHeight <= innerHeight - 8 ? below : above;
    popup.style.left = Math.max(8, left) + "px";
    popup.style.top = Math.max(8, top) + "px";
  }
  popup.addEventListener("toggle", positionPopup);
  window.addEventListener("resize", positionPopup);
  window.addEventListener("scroll", positionPopup);
  popup.addEventListener("click", event => {
    if (event.target.closest("[data-population], [data-batch]")) popup.hidePopover();
  });
}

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
  document.body.append(document.querySelector("#rule-panel"));
  simulationBody.before(simulationTools);
  simulationBody.insertBefore(animationPane, afterCanvas);
  setSimulationOpen(panelWasOpen);
  setToolLabel(fullscreenButton, "Full screen");
  fullscreenButton.setAttribute("aria-pressed", "false");
  fullscreenButton.focus({ preventScroll: true });
}

fullscreenButton.addEventListener("click", async () => {
  if (document.fullscreenElement === animationPane) {
    await document.exitFullscreen();
  } else if (animationPane.classList.contains("animation-fullscreen")) {
    leaveFullscreenLayout();
  } else {
    panelWasOpen = !simulationBody.hidden;
    setSimulationOpen(true);
    document.body.append(animationPane);
    controlBar.querySelector(".control-actions").after(simulationTools);
    animationPane.prepend(controlBar);
    animationPane.append(document.querySelector("#rule-panel"));
    main.inert = true;
    animationPane.classList.add("animation-fullscreen");
    setToolLabel(fullscreenButton, "Exit full screen");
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
    !controlBar.contains(event.target) && !event.target.closest("#rule-panel");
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
  if (event.key === "Escape" && controlBar.querySelector(".toolbar-popup:popover-open")) return;
  if (event.key === "Escape" && !document.fullscreenElement) leaveFullscreenLayout();
  else showFullscreenMenu();
});

setupRuleWindow();

function selectOob(oob, showStory = false) {
  const story = document.querySelector("#life-story");
  document.querySelector("#inspector-lineage").textContent = oob
    ? "ID " + familyCode(oob.soul) + (oob.parentSoul === null ? " · Founder" :
      " · Generation " + oob.generation + " · Parent " + oob.parentName + " (#" + oob.parentSoul + ")" +
      " · Founder " + oob.founderName + " (#" + oob.founderSoul + ")")
    : "";
  story.hidden = !showStory;
  story.querySelector("p").textContent = showStory ? lifeStory(oob) : "";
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
  const result = world.runCycle();
  if (result.completed) {
    charts.record();
    terminal.live.cycle();
  }
  for (const event of result.events.slice(-MAX_LOG_ENTRIES)) {
    pendingEvents.push({ ...event, cycle: world.cycle });
  }
  if (pendingEvents.length > MAX_LOG_ENTRIES) {
    pendingEvents.splice(0, pendingEvents.length - MAX_LOG_ENTRIES);
  }
  return result.completed && !world.finished;
}

function showProgress() {
  for (const event of pendingEvents) logEvent(event.message, event.action, event.cycle);
  pendingEvents.length = 0;
  renderInterface();
}

function tick() {
  if (world.finished) return;
  // Leave time for drawing in Warp Speed and for input during Fastest.
  const deadline = performance.now() + (warp ? 10 : 14);
  do {
    if (!advance()) {
      const loop = elements.generations.checked && autoCycleTimer !== null;
      // Lone Survivor and small worlds normally don't supply batch seeds.
      if (loop && !world.seedWinners) world.seedWinners = world.survivingRepresentatives();
      const winners = statCenter.record(summarizeWorld(world));
      if (loop && winners.length) {
        resetWorld(world.populationMode, winners);
        startAutoRun();
        return;
      }
      stopAutoRun();
      const outcome = world.livingOrders ? " · " + world.livingOrders.size + (world.livingOrders.size === 1 ? " living rule order" : " living rule orders")
        : " · " + world.livingOobs.length + (world.livingOobs.length === 1 ? " survivor" : " survivors");
      const message = "Simulation complete at cycle " + world.cycle + outcome;
      logEvent(message, "system", world.cycle);
      setStatus(message);
      return;
    }
  } while ((fastForwarding || warp) && performance.now() < deadline);

  if (fastForwarding) charts.drawLiveRankings();
  if (!fastForwarding) {
    showProgress();
    setStatus("Cycle " + world.cycle + " complete");
  }
}

function warpFrame() {
  // Schedule first so pause or a world transition inside tick can cancel it.
  autoCycleTimer = window.requestAnimationFrame(warpFrame);
  tick();
}

function startAutoRun() {
  if (world.finished) return;
  statCenter.setSimulationRunning(true);
  graphics.frozen = false;
  warp = elements.speed.value === "warp";
  fastForwarding = elements.speed.value === "fastest";
  if (fastForwarding) graphics.stop();
  setToolLabel(elements.toggleRun, "Pause simulation");
  elements.toggleRun.setAttribute("aria-pressed", "true");
  elements.stepCycle.disabled = true;
  setStatus(fastForwarding ? "Calculating remaining cycles…" : "Simulation running");
  autoCycleTimer = warp
    ? window.requestAnimationFrame(warpFrame)
    : window.setInterval(tick, fastForwarding ? 0 : Number(elements.speed.value));
}

function stopAutoRun() {
  if (warp) window.cancelAnimationFrame(autoCycleTimer);
  else window.clearInterval(autoCycleTimer);
  warp = false;
  autoCycleTimer = null;
  // Speed changes and generational transitions restart in the same task.
  queueMicrotask(() => statCenter.setSimulationRunning(autoCycleTimer !== null));
  if (fastForwarding) graphics.start(() => world);
  fastForwarding = false;
  showProgress();
  setToolLabel(elements.toggleRun, world.finished ? "Start new simulation" : "Run simulation");
  elements.toggleRun.setAttribute("aria-pressed", "false");
  elements.toggleRun.disabled = false;
  elements.stepCycle.disabled = world.finished;
}

function explainFinish() {
  const selection = elements.endCondition;
  const target = { top120: 120, top12: 12, lone: 1 }[selection.value];
  document.querySelector("#finish-title").textContent = "Simulation · " + selection.selectedOptions[0].textContent;
  const goal = target === 1
    ? "Stops when all living Oobs share one rule order. More than one Oob can survive."
    : "Stops when " + target + " or fewer distinct rule orders remain alive. Oobs with matching orders count together.";
  document.querySelector("#finish-detail").textContent = goal + (elements.generations.checked
    ? " Generational Run then seeds the next world with one representative per surviving order." : "");
  document.querySelector("#batch-finish-detail").textContent = world.batchFinishLimit === 1
    ? "12-Oob batches stop at one living rule order. Its oldest survivor qualifies. Seed mode carries that winner forward with 11 random founders. Both Top survivors modes use up to 12 ranked founders."
    : "Batches of " + world.startingPopulation.toLocaleString() + " Oobs stop at " + world.batchFinishLimit + " living rule orders.";
}
elements.generations.addEventListener("change", explainFinish);
elements.endCondition.addEventListener("change", () => {
  explainFinish();
  if (world.finished) {
    if (world.continueTo(elements.endCondition.value)) {
      elements.toggleRun.disabled = false;
      elements.stepCycle.disabled = false;
      setToolLabel(elements.toggleRun, "Continue simulation");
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
  if (wasRunning || (!graphics.frozen && elements.speed.value === "fastest")) startAutoRun();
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
    if (world.finished) resetWorld();
    startAutoRun();
  } else {
    stopAutoRun();
    setStatus("Simulation paused at cycle " + world.cycle);
  }
});

elements.stepCycle.addEventListener("click", tick);

function resetWorld(mode = world.populationMode, winners = null) {
  stopAutoRun();
  graphics.frozen = false;
  runNumber = winners ? runNumber + 1 : 1;
  const selectedEnd = elements.endCondition.value;
  const endCondition = allowsEndCondition(selectedEnd, Number(mode)) ? selectedEnd
    : Number(mode) >= 120 ? "top12" : "lone";
  const settings = winners ? { seedSeries: true, seeds: winners } : statCenter.seedSettings();
  world.reset(mode, { ...settings, endCondition });
  terminal.live.reset();
  const size = world.startingPopulation.toLocaleString();
  document.querySelector("#world-size").textContent = size;
  setToolLabel(document.querySelector("#world-menu"), "World size and seed mode · " + size + " Oobs");
  for (const option of elements.endCondition.options) {
    option.disabled = !allowsEndCondition(option.value, world.startingPopulation);
  }
  statCenter.renderSeedProjection();
  statCenter.renderBatchPlan();
  elements.endCondition.value = world.endCondition;
  explainFinish();
  charts.reset();
  setToolLabel(elements.toggleRun, "Run simulation");
  elements.toggleRun.disabled = false;
  elements.stepCycle.disabled = false;
  // A leaderboard snapshot belongs to its recorded run, independent of this world.
  if (!inspectedOob?.run) selectOob(null);
  world.eventLog.length = 0;
  renderInterface();
  logEvent(world.oobs.length + " Oobs start around " + world.initialFoodCount + " food particles.");
  if (winners) logEvent("Run " + runNumber + " seeded from " + winners.length +
    (winners.length === 1 ? " surviving rule order." : " surviving rule orders."));
  setStatus("World reset");
}

function applyWorldSetup(mode = world.populationMode) {
  resetWorld(mode);
  graphics.frozen = true;
  elements.stepCycle.disabled = true;
  setStatus("Setup changed · Press Play or Reset");
}

function refreshReadyWorld() {
  if (world.cycle !== 0 || autoCycleTimer !== null) return;
  if (graphics.frozen) applyWorldSetup();
  else resetWorld();
}
elements.resetWorld.addEventListener("click", () => resetWorld());
const populationButtons = document.querySelectorAll("[data-population]");
for (const button of populationButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.population === world.populationMode) return;
    applyWorldSetup(button.dataset.population);
    for (const option of populationButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
  });
}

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

resetWorld(document.querySelector('[data-population][aria-pressed="true"]').dataset.population);
setStatus("World ready");
graphics.start(() => world);
