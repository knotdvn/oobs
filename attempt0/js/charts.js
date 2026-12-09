const metrics = {
  health: ["Vitality", o => o.health],
  storedFood: ["Food storage", o => o.storedFood],
  hungerPoint: ["Hunger Point (%)", o => o.hungerPoint],
  attack: ["Attack", o => o.attack],
  defense: ["Defense", o => o.defense],
  movement: ["Movement (px/cycle)", o => o.movement],
  perception: ["Perception", o => o.perception],
  perceptionRadius: ["Sensing radius (px)", o => o.perceptionRadius],
  age: ["Age (cycles)", o => o.age],
  mass: ["Body mass", o => o.body.mass],
  lastMovement: ["Last move (px)", o => o.lastMovement],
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

export class OobCharts {
  constructor(world) {
    this.world = world;
    this.canvas = document.querySelector("#history-chart");
    this.plot = this.canvas.parentElement;
    this.view = document.querySelector("#chart-view");
    this.stat = document.querySelector("#chart-stat");
    this.markers = document.querySelector("#death-markers");
    this.legend = document.querySelector("#chart-legend");
    this.detail = document.querySelector("#death-detail");
    this.selectedStats = { timeline: "health", bars: "health" };
    this.view.addEventListener("change", () => {
      this.setOptions();
      this.draw();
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
    const timeline = this.view.value === "timeline";
    document.querySelector("#chart-title").textContent = timeline ? "Oob timeline" : "Compare Oobs";
    const keys = timeline ? ["health", "storedFood"] : Object.keys(metrics);
    this.stat.replaceChildren(...keys.map(key => new Option(metrics[key][0], key)));
    this.stat.value = this.selectedStats[this.view.value];
  }

  reset() {
    this.detail.hidden = true;
    this.legend.replaceChildren();
    this.markers.replaceChildren();
    this.series = this.world.oobs.map(oob => {
      const item = document.createElement("span");
      item.className = "legend-item";
      const dot = document.createElement("i");
      dot.className = "chart-dot";
      dot.style.background = oob.backgroundColor;
      item.append(dot, "#" + oob.soul + " " + oob.name);
      this.legend.append(item);
      return { oob, item, health: [], storedFood: [], marker: null };
    });
    this.record();
  }

  record() {
    for (const series of this.series) {
      const { oob } = series;
      if (!oob.death || oob.death.cycle === this.world.cycle) {
        addPoint(series.health, this.world.cycle, oob.health);
      }
      // Other Oobs can collect reserves after the carrier dies.
      addPoint(series.storedFood, this.world.cycle, oob.storedFood);
      if (oob.death?.cycle === this.world.cycle) series.foodAtCycleEnd = oob.storedFood;
    }
  }

  addMarker(series) {
    const { oob } = series;
    const label = oob.name + " died on cycle " + oob.death.cycle;
    const show = () => {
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
    const [label, read] = metrics[key];
    const timeline = this.view.value === "timeline";
    const values = this.series.map(({oob}) => read(oob));
    const ranks = timeline ? [] : this.series.map(({ oob }) => {
      if (!oob.death) return "Alive";
      const earlier = this.series.filter(({ oob: other }) => other.death?.cycle < oob.death.cycle);
      return "#" + (earlier.length + 1);
    });
    const max = timeline ? (key === "health" ? this.world.oobs[0].maxHealth : this.world.oobs[0].storageCapacity)
      : Math.max(1, Math.ceil(Math.max(...values)));
    const left = 57, right = width - 28, top = 32, bottom = height - (timeline ? 47 : 68);
    const y = value => bottom - (bottom - top) * value / max;
    const cycles = Math.max(1, this.world.cycle);
    const x = cycle => left + (right - left) * cycle / cycles;
    ctx.font = "12px system-ui";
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
    this.markers.hidden = !timeline;
    this.series.forEach((series, index) => {
      const { oob } = series;
      const color = oob.colorLabel === "White" ? "#88867f" : oob.backgroundColor;
      const slot = (right - left) / this.series.length;
      if (timeline) {
        ctx.beginPath();
        for (const [cycle, value] of series[key]) ctx.lineTo(x(cycle), y(value));
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.stroke();
        if (!this.world.cycle) {
          ctx.fillStyle = color;
          ctx.fillRect(left - 2, y(values[index]) - 2, 4, 4);
        }
      } else {
        const center = left + slot * (index + 0.5);
        const barTop = y(values[index]);
        ctx.fillStyle = color;
        ctx.fillRect(center - slot * .3, barTop, slot * .6, bottom - barTop);
        ctx.fillStyle = "#171713";
        ctx.fillText(String(Number(values[index].toFixed(1))), center, barTop - 4);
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
    canvas.setAttribute("aria-label", timeline ? label + " through cycle " + this.world.cycle :
      label + " per Oob. " + this.series.map(({oob}, i) => oob.name + " " + Number(values[i].toFixed(1)) + " · death rank " + ranks[i]).join(", "));
  }
}
