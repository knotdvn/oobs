const bodyFoodGreen = "#54ef32";
const generationColors = ["#168343", "#1671ce", "#ec7915", "#a638c2", "#c83559", "#078c92"];

function generationColor(generation) {
  return generationColors[generation] ?? `hsl(${(generation * 137.508) % 360} 75% 40%)`;
}

export class GraphicsSystem {
  constructor(canvas, bounds, familyKey) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.bounds = bounds;
    this.familyKey = familyKey;
    this.selectedSoul = null;
    this.frozen = false;
    this.animationFrame = null;
    this.worldProvider = null;
    this.panel = canvas.closest("#simulation-body");
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();
  }

  resize() {
    const rectangle = this.canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rectangle.width * pixelRatio));
    const height = Math.max(1, Math.round(rectangle.height * pixelRatio));

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  start(worldProvider) {
    this.worldProvider = worldProvider;

    const drawFrame = (time) => {
      const world = this.worldProvider();
      if (!this.panel.hidden) {
        const frame = [world.oobs, world.cycle, this.selectedSoul, this.canvas.width, this.canvas.height];
        if ((!this.frozen && world.oobs.length <= 120) || frame.some((value, i) => value !== this.lastFrame?.[i])) {
          this.render(world, time);
          this.lastFrame = frame;
        }
      } else {
        this.lastFrame = null;
      }
      this.animationFrame = window.requestAnimationFrame(drawFrame);
    };

    this.animationFrame = window.requestAnimationFrame(drawFrame);
  }

  stop() {
    window.cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
  }

  setSelected(soul) {
    this.selectedSoul = soul;
    if (this.animationFrame === null && !this.panel.hidden && this.worldProvider) {
      this.render(this.worldProvider(), performance.now());
    }
  }

  eventToWorld(event) {
    const rectangle = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rectangle.left) / rectangle.width) * this.bounds.width,
      y: ((event.clientY - rectangle.top) / rectangle.height) * this.bounds.height,
    };
  }

  pickOob(point, oobs) {
    return (
      [...oobs].reverse().find((oob) => {
        const deltaX = point.x - oob.body.x;
        const deltaY = point.y - oob.body.y;
        return Math.hypot(deltaX, deltaY) <= oob.body.radius + 4;
      }) ?? null
    );
  }

  render(world, time) {
    const context = this.context;
    const scaleX = this.canvas.width / this.bounds.width;
    const scaleY = this.canvas.height / this.bounds.height;

    context.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    context.clearRect(0, 0, this.bounds.width, this.bounds.height);
    this.drawEnvironment(context, world);

    const selectedOob = world.findOob(this.selectedSoul);
    context.save();
    if (selectedOob) {
      context.strokeStyle = "#64469a";
      context.lineWidth = 3;
      context.setLineDash([8, 6]);
      context.beginPath();
      for (const home of world.homes) {
        if (home.founderSoul !== selectedOob.founderSoul || !home.origin) continue;
        context.moveTo(home.origin.x, home.origin.y);
        context.lineTo(home.x, home.y);
      }
      context.stroke();
      context.setLineDash([]);
    }
    for (const home of world.homes) {
      const selected = home === selectedOob?.home;
      const related = home.founderSoul === selectedOob?.founderSoul;
      context.fillStyle = selected ? "#72ffd2" : related ? "#ceb4ff" : "#89d6f9";
      context.strokeStyle = "#11283b";
      context.lineWidth = selected ? 5 : 2;
      const { x, y, radius: r } = home;
      context.beginPath();
      context.moveTo(x-r, y);
      context.lineTo(x, y-r);
      context.lineTo(x+r, y);
      context.lineTo(x+r, y+r);
      context.lineTo(x-r, y+r);
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = "#11283b";
      context.font = "bold 16px sans-serif";
      context.textAlign = "center";
      context.fillText(String(home.portions.length), x, y+14);
    }
    context.restore();
    if (selectedOob?.isAlive) {
      this.drawPerception(context, selectedOob);
    }

    if (world.oobs.length > 120) {
      context.strokeStyle = "#000";
      context.lineWidth = 1.6;
      for (const food of world.food) {
        const x = food.x - food.radius, y = food.y - food.radius, size = food.radius * 2;
        context.fillStyle = food.fromBody ? bodyFoodGreen : "#d49a00";
        context.fillRect(x, y, size, size);
        if (food.fromBody) context.strokeRect(x, y, size, size);
      }
      for (const oob of world.livingOobs) {
        context.fillStyle = oob.backgroundColor;
        context.beginPath();
        context.arc(oob.body.x, oob.body.y, oob.body.radius, 0, Math.PI * 2);
        context.fill();
        this.drawBirth(context, oob, world.cycle);
      }
      if (selectedOob?.isAlive) this.drawOob(context, selectedOob, true);
    } else {
      this.drawFood(context, world.food, this.frozen ? 0 : time);
      for (const oob of world.livingOobs) {
        this.drawOob(context, oob, oob.soul === this.selectedSoul);
        this.drawBirth(context, oob, world.cycle);
      }
    }
    this.drawFamily(context, world, selectedOob);
  }

  drawFamily(context, world, selected) {
    this.familyKey.hidden = !selected;
    if (!selected) return;
    const founder = world.oobs[selected.founderSoul - 1];
    let deepest = 0;
    // Keep rings legible even when a large world is scaled down to a phone screen.
    const pixel = this.bounds.width / Math.max(1, this.canvas.clientWidth);
    const width = Math.max(4, 2 * pixel);
    context.save();
    for (const oob of world.livingOobs) {
      if (oob.founderSoul !== selected.founderSoul) continue;
      deepest = Math.max(deepest, oob.generation);
      context.beginPath();
      context.arc(oob.body.x, oob.body.y, oob.body.radius + width / 2, 0, 2 * Math.PI);
      context.lineWidth = width + Math.max(2, pixel);
      context.strokeStyle = "#fffdf6";
      context.stroke();
      context.lineWidth = width;
      context.strokeStyle = generationColor(oob.generation);
      context.stroke();
    }
    context.restore();

    const key = founder.soul + "/" + founder.name + "/" + deepest;
    if (this.familyKey.dataset.family === key) return;
    this.familyKey.dataset.family = key;
    const labels = [];
    for (let generation = 0; generation <= deepest; generation++) {
      const label = document.createElement("span");
      const dot = document.createElement("i");
      dot.className = "key-dot";
      dot.style.backgroundColor = generationColor(generation);
      label.append(dot, generation ? "Generation " + generation : "Original · " + founder.name);
      labels.push(label);
    }
    for (const [color, name] of [["#72ffd2", "Selected home"], ["#ceb4ff", "Other family homes"]]) {
      const label = document.createElement("span");
      const dot = document.createElement("i");
      dot.className = "key-dot";
      dot.style.backgroundColor = color;
      label.append(dot, name);
      labels.push(label);
    }
    this.familyKey.replaceChildren(...labels);
  }

  drawBirth(context, oob, cycle) {
    const age = cycle - oob.birthCycle;
    if (oob.parentSoul === null || age >= 5) return;
    context.save();
    context.strokeStyle = "#77358b";
    context.globalAlpha = (5 - age) / 5;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(oob.body.x, oob.body.y, oob.body.radius + 4 + age * 2, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  drawEnvironment(context, world) {
    const centerX = this.bounds.width / 2;
    const centerY = this.bounds.height / 2;
    const gradient = context.createRadialGradient(
      centerX,
      centerY,
      30,
      centerX,
      centerY,
      620,
    );
    gradient.addColorStop(0, "#edf7df");
    gradient.addColorStop(1, world.backgroundColor);
    context.fillStyle = gradient;
    context.fillRect(0, 0, this.bounds.width, this.bounds.height);

    context.save();
    context.strokeStyle = "rgba(23, 23, 19, 0.09)";
    context.lineWidth = 1;
    for (let x = 50; x < this.bounds.width; x += 50) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, this.bounds.height);
      context.stroke();
    }
    for (let y = 50; y < this.bounds.height; y += 50) {
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(this.bounds.width, y);
      context.stroke();
    }

    context.restore();
  }

  drawPerception(context, oob) {
    const body = oob.body;

    context.save();
    context.fillStyle = "rgba(45, 85, 255, 0.035)";
    context.strokeStyle = "rgba(23, 23, 19, 0.32)";
    context.lineWidth = 1.5;
    context.setLineDash([7, 9]);
    context.beginPath();
    context.arc(
      body.x,
      body.y,
      oob.perceptionRadius,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.stroke();
    context.restore();
  }

  drawFood(context, foodParticles, time) {
    const pulse = Math.sin(time / 420) * 0.7;

    for (const food of foodParticles) {
      context.save();
      context.translate(food.x, food.y);
      context.fillStyle = "rgba(23, 23, 19, 0.16)";
      context.beginPath();
      context.ellipse(
        1.5,
        food.radius + 2,
        food.radius + 1,
        2.2,
        0,
        0,
        Math.PI * 2,
      );
      context.fill();

      context.fillStyle = food.fromBody ? bodyFoodGreen : "#ffd43b";
      context.strokeStyle = food.fromBody ? "#000" : "#171713";
      context.lineWidth = food.fromBody ? 1.6 : 1.2;
      context.beginPath();
      context.arc(0, 0, food.radius + pulse, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.restore();
    }
  }

  drawOob(context, oob, isSelected) {
    const body = oob.body;
    const speed = Math.hypot(body.velocity.x, body.velocity.y);

    context.save();
    if (speed > 0.1 && oob.isAlive) {
      context.strokeStyle = "rgba(23, 23, 19, 0.18)";
      context.lineWidth = Math.max(2, body.radius * 0.18);
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(body.x, body.y);
      context.lineTo(
        body.x - body.velocity.x * 2.2,
        body.y - body.velocity.y * 2.2,
      );
      context.stroke();
    }

    context.translate(body.x, body.y);

    if (isSelected) {
      context.strokeStyle = "#fffdf6";
      context.lineWidth = 8;
      context.beginPath();
      context.arc(0, 0, body.radius + 7, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = "#171713";
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(0, 0, body.radius + 7, 0, Math.PI * 2);
      context.stroke();
    }

    context.fillStyle = "rgba(23, 23, 19, 0.18)";
    context.beginPath();
    context.ellipse(
      3,
      body.radius + 5,
      body.radius * 0.82,
      body.radius * 0.28,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();

    context.globalAlpha = oob.isAlive ? 1 : 0.48;
    context.fillStyle = oob.isAlive ? oob.backgroundColor : "#8b8b84";
    context.strokeStyle = "#171713";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, body.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = oob.isAlive ? oob.foregroundColor : "#171713";
    context.font =
      "900 " +
      Math.max(10, body.radius * 0.53) +
      "px ui-monospace, SFMono-Regular, Consolas, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(oob.isAlive ? oob.face : "(×_×)", 0, 1);
    context.restore();
  }
}
