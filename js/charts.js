import { efficiencyMetrics, formatPercent, rateKeys } from "./efficiency.js";
const populationColor = "#244ba2";
const storageColor = "#785212";

const metrics = {
  health: ["Vitality", o => o.health],
  storedFood: ["Food storage", o => o.storedFood],
  hungerPoint: ["Hunger Point (%)", o => o.hungerPoint],
  settlementDistance: ["Settlement distance (px)", o => o.settlementDistance],
  returnLoad: ["Return load", o => o.returnLoad],
  travelReserve: ["Travel reserve", o => o.travelReserve],
  ruleDepth: ["Rule depth", o => o.ruleDepth],
  offspringCost: ["Offspring cost (%)", o => o.offspringCost],
  kills: ["Oobs killed", o => o.kills],
  offspringCount: ["Offspring created", o => o.offspringCount],
  attack: ["Attack", o => o.attack],
  defense: ["Defense", o => o.defense],
  movement: ["Movement (px/cycle)", o => o.movement],
  perception: ["Perception", o => o.perception],
  perceptionRadius: ["Sensing radius (px)", o => o.perceptionRadius],
  age: ["Age (cycles)", o => o.age],
  mass: ["Body mass", o => o.body.mass],
  lifetimeDistance: ["Lifetime distance (px)", o => o.lifetimeDistance],
  storageCapacity: ["Storage capacity", o => o.storageCapacity],
};

// Keep endpoints of straight runs, preserving every cycle's value exactly.
function addPoint(points, cycle, value) {
  const end = points.at(-1);
  const previous = points.at(-2);
  if (previous && (end[1] - previous[1]) * (cycle - end[0]) ===
      (value - end[1]) * (end[0] - previous[0])) {
    points.pop();
  }
  points.push([cycle, value]);
}

function newSeries(oob) {
  return { oob, health: [], storedFood: [], lastFood: 0 };
}

export class OobCharts {
  constructor(world, selectOob) {
    this.selectOob = selectOob;
    this.hitTargets = [];
    this.world = world;
    this.canvas = document.querySelector("#history-chart");
    this.plot = this.canvas.parentElement;
    this.canvas.addEventListener("click", event => {
      const bounds = this.canvas.getBoundingClientRect();
      const ctx = this.canvas.getContext("2d");
      ctx.save();
      ctx.resetTransform();
      ctx.lineWidth = 12;
      const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
      const target = this.hitTargets.findLast(({ path, filled }) =>
        filled ? ctx.isPointInPath(path, x, y) : ctx.isPointInStroke(path, x, y));
      ctx.restore();
      if (target) this.selectOob(target.oob);
    });
    this.view = document.querySelector("#chart-view");
    this.stat = document.querySelector("#chart-stat");
    this.viewControls = this.view.closest("header");
    this.markers = document.querySelector("#death-markers");
    this.legend = document.querySelector("#chart-legend");
    this.detail = document.querySelector("#death-detail");
    this.selectedStats = { timeline: "health", bars: "health" };
    this.liveLists = document.querySelectorAll("[data-live-rank]");
    for (const list of this.liveLists) {
      list.addEventListener("click", event => {
        const button = event.target.closest("button[data-soul]");
        if (button) this.selectOob(this.world.oobs[Number(button.dataset.soul) - 1]);
      });
    }
    this.summary = document.querySelector("#timeline-summary");
    this.timeline = document.querySelector("#timeline-content");
    const tabs = [...document.querySelectorAll(".timeline-tabs [role=tab]")];
    const activate = tab => {
      for (const item of tabs) {
        const active = item === tab;
        item.setAttribute("aria-selected", String(active));
        item.tabIndex = active ? 0 : -1;
        document.getElementById(item.getAttribute("aria-controls")).hidden = !active;
      }
      this.summary.hidden = tab.id === "quants-tab";
      this.draw();
    };
    for (const [index, tab] of tabs.entries()) {
      tab.addEventListener("click", () => activate(tab));
      tab.addEventListener("keydown", event => {
        let next;
        if (["ArrowRight", "ArrowDown"].includes(event.key)) next = tabs[(index + 1) % tabs.length];
        if (["ArrowLeft", "ArrowUp"].includes(event.key)) next = tabs[(index + tabs.length - 1) % tabs.length];
        if (event.key === "Home") next = tabs[0];
        if (event.key === "End") next = tabs.at(-1);
        if (!next) return;
        event.preventDefault();
        activate(next);
        next.focus();
      });
    }
    this.view.addEventListener("change", () => {
      this.setOptions();
      this.showGroup();
    });
    this.stat.addEventListener("change", () => {
      this.selectedStats[this.view.value] = this.stat.value;
      this.draw();
    });
    this.panel = this.canvas.closest("details");
    this.panel.addEventListener("toggle", () => this.draw());
    this.setOptions();
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(this.plot);
  }

  setOptions() {
    this.viewControls.hidden = this.aggregate;
    if (this.aggregate) this.view.value = "timeline";
    const timeline = this.view.value === "timeline";
    const keys = timeline ? ["health", "storedFood"] : Object.keys(metrics);
    this.stat.replaceChildren(...keys.map(key => new Option(metrics[key][0], key)));
    this.stat.value = this.selectedStats[this.view.value];
    this.stat.parentElement.hidden = this.aggregate;
  }

  get aggregate() {
    return this.world.oobs.length > 12;
  }

  reset() {
    this.series = this.world.oobs.map(newSeries);
    this.recording = new Set(this.series);
    this.populationLine = [[0, this.world.livingOobs.length]];
    this.lastHomeFood = 0;
    this.foodLine = [[0, 0]];
    this.lastRankCycle = -1;
    this.setOptions();
    this.showGroup();
    this.record();
  }

  drawLiveRankings() {
    if (!this.panel.open || !this.timeline.hidden || this.lastRankCycle === this.world.cycle) return;
    this.lastRankCycle = this.world.cycle;
    const ranks = Object.fromEntries([...this.liveLists].map(list => [list.dataset.liveRank, []]));
    const families = new Map();
    const homeCounts = new Map();
    for (const {founderSoul} of this.world.homes) {
      homeCounts.set(founderSoul, (homeCounts.get(founderSoul) ?? 0) + 1);
    }
    // Equal rates favor more measured vitality, then the lower soul number.
    function rank(board, oob, value, exposure = 0) {
      if (value === null || (!value && !exposure)) return;
      const index = board.findIndex(entry => value > entry.value ||
        (value === entry.value && (exposure > entry.exposure ||
          (exposure === entry.exposure && oob.soul < entry.oob.soul))));
      if (index < 0 && board.length === 3) return;
      board.splice(index < 0 ? board.length : index, 0, { oob, value, exposure });
      if (board.length > 3) board.pop();
    }
    for (const oob of this.world.oobs) {
      rank(ranks.kills, oob, oob.kills);
      rank(ranks.homeDeposits, oob, oob.homeDeposits);
      rank(ranks.homeMeals, oob, oob.homeMeals);
      rank(ranks.storedMeals, oob, oob.ruleCounts["eat-stored"] ?? 0);
      if (oob.mealValue) {
        rank(ranks.nutrition, oob, efficiencyMetrics.nutrition[1](oob), oob.mealValue);
        rank(ranks.foodWaste, oob, efficiencyMetrics.foodWaste[1](oob));
      }
      if (oob.storageInput) {
        rank(ranks.retention, oob, efficiencyMetrics.retention[1](oob), oob.storageInput);
        rank(ranks.storageLoss, oob, oob.storageLoss);
      }
      if (oob.kills) rank(ranks.combatEfficiency, oob, efficiencyMetrics.combatEfficiency[1](oob), oob.kills);
      if (oob.parentSoul === null) continue;
      let family = families.get(oob.founderSoul);
      if (!family) families.set(oob.founderSoul, family = { living: 0, total: 0 });
      family.total++;
      if (oob.isAlive) family.living++;
    }
    for (const founder of this.world.oobs.slice(0, this.world.startingPopulation)) {
      rank(ranks.familyHomes, founder, homeCounts.get(founder.soul) ?? 0);
      const family = families.get(founder.soul);
      if (!family) continue;
      rank(ranks.living, founder, family.living);
      rank(ranks.total, founder, family.total);
    }
    for (const list of this.liveLists) {
      const entries = ranks[list.dataset.liveRank];
      const signature = entries.map(({oob, value}) => oob.soul + "/" + value + "/" + oob.name).join("|");
      if (list.dataset.signature === signature) continue;
      list.dataset.signature = signature;
      list.replaceChildren(...entries.map(({oob, value}) => {
        const row = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.soul = oob.soul;
        button.textContent = oob.name + " #" + oob.soul;
        const count = document.createElement("b");
        count.textContent = rateKeys.has(list.dataset.liveRank) ? formatPercent(value) : value.toLocaleString();
        row.append(button, count);
        return row;
      }));
      if (!entries.length) {
        const empty = document.createElement("li");
        empty.textContent = "None yet";
        list.append(empty);
      }
    }
  }

  showGroup() {
    for (const series of this.visible ?? []) {
      series.marker = null;
      series.item = null;
    }
    this.detail.hidden = true;
    this.legend.replaceChildren();
    this.markers.replaceChildren();
    this.visible = this.aggregate ? [] : this.series.slice();
    if (this.aggregate) {
      for (const [label, color] of [["Living population", populationColor], ["Total stored food", storageColor]]) {
        const item = document.createElement("span");
        item.className = "legend-item";
        const dot = document.createElement("i");
        dot.className = "chart-dot";
        dot.style.background = color;
        item.append(dot, label);
        this.legend.append(item);
      }
    }
    for (const series of this.visible) {
      const { oob } = series;
      const item = document.createElement("span");
      item.className = "legend-item";
      const dot = document.createElement("i");
      dot.className = "chart-dot";
      dot.style.background = oob.backgroundColor;
      const select = document.createElement("button");
      select.type = "button";
      select.className = "legend-select";
      select.append(dot, "#" + oob.soul + " " + oob.name);
      select.addEventListener("click", () => this.selectOob(oob));
      item.append(select);
      this.legend.append(item);
      series.item = item;
      series.marker = null;
    }
    this.draw();
  }

  record() {
    let foodDelta = this.world.homeFood - this.lastHomeFood, populationDelta = 0;
    this.lastHomeFood = this.world.homeFood;
    for (let i = this.series.length; i < this.world.oobs.length; i++) {
      const oob = this.world.oobs[i];
      const series = newSeries(oob);
      this.series.push(series);
      this.recording.add(series);
      populationDelta++;
      if (this.series.length <= 13) this.groupDirty = true;
    }
    for (const series of this.recording) {
      const { oob } = series;
      const delta = oob.storedFood - series.lastFood;
      series.lastFood = oob.storedFood;
      foodDelta += delta;
      if (oob.death?.cycle === this.world.cycle) populationDelta--;
      if (!this.aggregate) {
        if (!oob.death || oob.death.cycle === this.world.cycle) {
          addPoint(series.health, this.world.cycle, oob.health);
        }
        addPoint(series.storedFood, this.world.cycle, oob.storedFood);
      }
      if (oob.death?.cycle === this.world.cycle) {
        series.foodAtCycleEnd = oob.storedFood;
      }
      if (oob.death && !oob.storedFood) this.recording.delete(series);
    }
    if (populationDelta) this.populationLine.push([this.world.cycle, this.populationLine.at(-1)[1] + populationDelta]);
    if (foodDelta) this.foodLine.push([this.world.cycle, this.foodLine.at(-1)[1] + foodDelta]);
  }

  addMarker(series) {
    const { oob } = series;
    const label = oob.name + " died on cycle " + oob.death.cycle;
    const show = () => {
      this.selectOob(oob);
      this.detail.textContent = label + ". " + oob.death.cause.replace(/[.]$/, "") +
        ". Stored food at death: " + oob.death.food + ".";
      this.detail.hidden = false;
    };
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = "death-marker";
    marker.style.setProperty("--oob-color", oob.backgroundColor);
    marker.title = label;
    marker.setAttribute("aria-label", label + ". Show death details");
    marker.addEventListener("click", show);
    this.markers.append(marker);
    series.marker = marker;
    // The legend also reaches individual deaths when markers overlap.
    const link = document.createElement("button");
    link.type = "button";
    link.className = "text-button";
    link.textContent = "Death · C" + oob.death.cycle;
    link.setAttribute("aria-label", marker.getAttribute("aria-label"));
    link.addEventListener("click", show);
    series.item.append(link);
  }

  draw() {
    if (!this.series || !this.panel.open) return;
    if (this.groupDirty) {
      this.groupDirty = false;
      this.setOptions();
      this.showGroup();
      return;
    }
    if (this.timeline.hidden) {
      this.drawLiveRankings();
      return;
    }
    const living = this.world.livingOobs;
    const vitality = living.reduce((sum, oob) => sum + oob.health, 0);
    const averageVitality = this.series.length ? (vitality / this.series.length).toFixed(1) : "—";
    this.summary.textContent = living.length.toLocaleString() + " living · Average vitality (all Oobs): " + averageVitality;
    const width = this.plot.clientWidth, height = this.plot.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = this.canvas;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const key = this.stat.value;
    const [metricLabel, read] = metrics[key];
    const label = this.aggregate ? "Count" : metricLabel;
    const timeline = this.view.value === "timeline";
    const values = this.visible.map(({oob}) => read(oob));
    const ranks = timeline ? [] : this.visible.map(({ oob }) => {
      if (!oob.death) return "Alive";
      const earlier = this.series.filter(({ oob: other }) => other.death?.cycle < oob.death.cycle);
      return "#" + (earlier.length + 1);
    });
    let max = timeline ? (key === "health" ? this.world.oobs[0].maxHealth : this.world.oobs[0].storageCapacity)
      : Math.max(1, Math.ceil(Math.max(...values)));
    if (this.aggregate) {
      max = 1;
      for (const [, population] of this.populationLine) max = Math.max(max, population);
      for (const [, food] of this.foodLine) max = Math.max(max, food);
    }
    const left = 57, right = width - 28, top = 32, bottom = height - (timeline ? 47 : 68);
    const y = value => bottom - (bottom - top) * value / max;
    const cycles = Math.max(1, this.world.cycle);
    const x = cycle => left + (right - left) * cycle / cycles;
    ctx.font = "14px system-ui";
    ctx.fillStyle = "#171713";
    ctx.textAlign = "left";
    ctx.fillText(label, left, 16);
    ctx.textAlign = "right";
    const tickCount = Math.min(5, max);
    for (let i = 0; i <= tickCount; i++) {
      const tick = Math.round(max * i / tickCount);
      ctx.fillText(String(tick), left - 8, y(tick) + 4);
      ctx.fillStyle = "#dedbd2";
      ctx.fillRect(left, y(tick), right - left, 1);
      ctx.fillStyle = "#171713";
    }
    ctx.textAlign = "center";
    if (timeline) {
      const steps = Math.min(6, cycles);
      for (let i = 0; i <= steps; i++) {
        const cycle = Math.round(i * cycles / steps);
        ctx.fillText(String(cycle), x(cycle), bottom + 18);
      }
    }
    this.markers.hidden = !timeline || this.aggregate;
    if (this.aggregate) {
      for (const [points, color] of [[this.populationLine, populationColor], [this.foodLine, storageColor]]) {
        ctx.beginPath();
        let previous = points[0][1];
        ctx.moveTo(x(0), y(previous));
        for (const [cycle, value] of points) {
          ctx.lineTo(x(cycle), y(previous));
          ctx.lineTo(x(cycle), y(value));
          previous = value;
        }
        ctx.lineTo(x(this.world.cycle), y(previous));
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillRect(x(this.world.cycle) - 2, y(previous) - 2, 4, 4);
      }
    }
    this.hitTargets = [];
    this.visible.forEach((series, index) => {
      const { oob } = series;
      const color = oob.colorLabel === "White" ? "#88867f" : oob.backgroundColor;
      const slot = (right - left) / this.visible.length;
      if (timeline) {
        const path = new Path2D();
        for (const [cycle, value] of series[key]) path.lineTo(x(cycle), y(value));
        if (key === "storedFood" && oob.death && !oob.storedFood) path.lineTo(x(this.world.cycle), y(0));
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.stroke(path);
        if (!this.world.cycle) {
          ctx.fillStyle = color;
          ctx.fillRect(left - 2, y(values[index]) - 2, 4, 4);
          path.rect(left - 5, y(values[index]) - 5, 10, 10);
        }
        this.hitTargets.push({ oob, path, filled: !this.world.cycle });
      } else {
        const center = left + slot * (index + 0.5);
        const barTop = y(values[index]);
        const path = new Path2D();
        path.rect(center - slot * .3, barTop, slot * .6, bottom - barTop);
        ctx.fillStyle = color;
        ctx.fill(path);
        this.hitTargets.push({ oob, path, filled: true });
        ctx.fillStyle = "#171713";
        ctx.fillText(String(Number(values[index].toFixed(1))), center, barTop - 4, slot - 2);
        ctx.fillText("#" + oob.soul, center, bottom + 18);
        ctx.fillText(ranks[index], center, bottom + 35);
      }
      if (oob.death) {
        if (!series.marker) this.addMarker(series);
        if (timeline) {
          series.marker.style.left = x(oob.death.cycle) + "px";
          series.marker.style.top = y(key === "health" ? 0 : series.foodAtCycleEnd) + "px";
        }
      }
    });
    ctx.fillStyle = "#171713";
    ctx.fillText(timeline ? "Cycle" : "Oob number / death rank (same-cycle ties share a rank)", (left + right) / 2, height - 8);
    if (this.aggregate) {
      canvas.setAttribute("aria-label", "Cycle " + this.world.cycle + ", living population " +
        living.length + ", total stored food " + this.foodLine.at(-1)[1] + ", average vitality " + averageVitality);
      return;
    }
    canvas.setAttribute("aria-label", timeline ? label + " through cycle " + this.world.cycle :
      label + " per Oob. " + this.visible.map(({oob}, i) => oob.name + " " + Number(values[i].toFixed(1)) + " · death rank " + ranks[i]).join(", "));
  }
}
