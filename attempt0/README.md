# Oobs

Oobs is a dependency-free browser simulation of small autonomous beings living
inside a shared 2D environment. Each Oob perceives, explores, moves, collides,
forages, stores food, eats, and fights according to the same ordered rule
system.

![The complete Oobs simulation interface](assets/screenshots/oobs-overview.png)

## Simulation

- 12 Oobs begin at random, non-overlapping positions around the perimeter.
- Every Oob has a unique face and one color from a 12-color palette containing
  white, black, and ten evenly spaced spectrum colors.
- 100 food particles begin near the center of the environment.
- Movement is randomly assigned from 1–10 pixels per cycle.
- Perception is randomly assigned from 1–10, with each point representing a
  60-pixel sensing radius.
- An Oob that cannot perceive food or another Oob explores using persistent,
  distant waypoints and selects a new route after arriving or becoming stuck.
- Vitality uses a 1000-point scale. Oobs begin with 600–1000 vitality and lose
  exactly 1 point to time at the start of every cycle.
- Circular collision physics keep Oobs inside the environment and prevent
  bodies from passing through one another.

## Inspecting an Oob

Oob details remain hidden until an Oob is selected. Click a body in the
environment, or focus the environment and use the left and right arrow keys.
The dashed circle shows the selected Oob's current perception radius.

![A selected Oob with its perception radius and statistics](assets/screenshots/oobs-perception-detail.png)

The inspector reports vitality, Hunger Point, attack, defense, movement, perception, stored
food, age, body mass, last movement, body color, and last action. Press Escape
or use the close button to dismiss it.

## Rules and cycles

Each living Oob loses 1 vitality to time, then receives one turn per cycle. A
turn can contain one action and movement up to that Oob's movement limit.
Actions are selected in this order:

1. Eat touching food when hungry.
2. Eat stored food when hungry and not touching an external food source.
3. Store touching food when storage is available.
4. Fight a colliding Oob.

Each Oob starts with a random Hunger Point from 0% to 100%. It is hungry
when its percentage of missing vitality reaches or exceeds that point. For
example, a 30% Hunger Point enables eating at 700/1000 vitality or below.
At 0% it can always eat on its turn. At 100% it goes dormant before it can eat.

Touching a dormant Oob with stored food counts as touching food. A combat
winner gets first chance to eat or store one portion as part of the fight,
including when a blocked attack sends the attacker dormant. Any remaining
portions stay on the body for other Oobs to find and collect.

Eating from the field or a dormant Oob and fighting require physical contact. Perception only determines what
an Oob can sense and move toward; it does not bypass collision requirements.

## Controls

- **Run simulation** starts or pauses automatic cycles.
- **Cycle speed** changes playback from ¼× to 4×. Choosing **Fastest** immediately calculates through the final death, skipping intermediate animation and preserving chart history.
- **Step one cycle** advances the world once while paused.
- **Reset world** creates a fresh population and food field.
- **Clear** removes entries from the world log.
- **Click an Oob** opens its inspector and perception visualization.
- **Left/Right Arrow** changes the selected Oob while the environment is
  focused.
- **Escape** closes the inspector.

## Charts

The timeline starts at cycle zero and plots vitality or stored food after each
cycle. Select a death marker or its matching legend button to see the cause,
cycle, and food held at death. Storage continues to update as survivors loot
dormant Oobs. Switch to **Compare Oobs** and select a stat to compare current
values for the entire population, including dormant Oobs. Reset starts a new
history. The comparison chart labels each Oob with its death rank or Alive.
Deaths on the same cycle share a rank.

## Session statistics

Run 10, 100, 1,000, or 10,000 independent simulations in the background.
Each finished world, including the visible world, contributes once to the
session total. Stopping a batch retains all its completed results. The stat
center shows counts and percentages for the selected trait among the first
Oobs to die or the longest survivors. Each Oob tied on the first or final
death cycle contributes one sample. Results survive world resets and reloads
in the same browser tab. Graphs start collapsed and continue collecting data.

## Run locally

No build process or package installation is required. From the project folder,
start any static HTTP server. For example:

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Then open [http://127.0.0.1:8765/](http://127.0.0.1:8765/).

## Project structure

```text
oobs/
├── index.html
├── css/
│   └── styles.css
├── js/
│   ├── app.js          Interface controls and rendering updates
│   ├── graphics.js     Canvas graphics and perception visualization
│   ├── physics.js      Movement, collision, and perception queries
│   ├── rules.js        Ordered action rules
│   └── simulation.js   World, Oobs, food, cycles, and exploration
└── assets/
    ├── oob-mark.svg
    └── screenshots/
```

## Technology

The project uses semantic HTML, modern CSS, native JavaScript modules, and the
Canvas 2D API. It has no runtime libraries, frameworks, package manager, or
generated build artifacts.

## Project summary

Twelve autonomous Oobs start around the edge of a field with food near its
center. Each follows the same rules, but its speed, senses, combat traits,
and Hunger Point affect what happens. An Oob can store food it reaches before
it is hungry and eat from its reserves later. Step through the world one cycle
at a time and select an Oob to see what it can sense and which action it took.

## Performance history

[Batch measurements and repeat instructions](PERFORMANCE.md)
