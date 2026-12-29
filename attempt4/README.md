# Oobs

This folder preserves Attempt 4. [Previous attempt](../attempt3/) · [Next attempt](../index.html)

Oobs is a dependency-free browser simulation of small autonomous beings living
inside a shared 2D environment. Each Oob perceives, explores, moves, collides,
forages, stores food, eats, and fights using an individual rule order drawn from eight possible rules.

![The complete Oobs simulation interface](assets/screenshots/oobs-overview.png)

## Simulation

- Choose a population in **Batch Simulations**. Changing modes resets the displayed
  world. New batches use the settings selected at launch. Random populations
  draw a rule depth uniformly from 1 through 6 and select that many distinct optional rules in random order. Every order ends with Forage and Feed and then Explore.

  | Population | Starting food | Map area relative to 12 founders |
  | --- | ---: | ---: |
  | 12 | 100 | 1× |
  | 120 | 1,000 | 10× |
  | 1,200 | 10,000 | 100× |

  The 12-founder population starts around the perimeter. Larger populations
  occupy randomly assigned, non-overlapping positions in outer rows of the
  field. The map keeps its aspect ratio. Each founder starts 30 pixels from its nearest food particle, measured
  center to center. The remaining particles are scattered across a rectangular
  grid with the map’s aspect ratio.
- Oobs use 12 face and color combinations. The palette includes
  white, black, and ten evenly spaced spectrum colors.
- Movement is randomly assigned from 1–10 pixels per cycle.
- Perception is randomly assigned from 1–10, with each point representing a
  60-pixel sensing radius.
- An Oob that cannot perceive food or another Oob explores using persistent,
  distant waypoints and selects a new route after arriving or becoming stuck.
- Vitality uses a 1000-point scale. Oobs begin with 600–1000 vitality and lose
  exactly 1 point to time at the start of every cycle.
- Circular collision physics keep Oobs inside the environment and prevent
  living bodies from passing through one another. At death, the body disappears and leaves food that living Oobs can collect on contact.

## Inspecting an Oob

Oob details remain hidden until an Oob is selected. Click a body in the
environment, or focus the environment and use the left and right arrow keys.
The dashed circle shows the selected Oob's current perception radius.

![A selected Oob with its perception radius and statistics](assets/screenshots/oobs-perception-detail.png)

The inspector reports current and starting vitality, Hunger Point, attack, defense, movement, perception, stored
food, age, body mass, lifetime distance, body color, and last action. Press Escape
or use the close button to dismiss it. Lifetime distance sums the movement
recorded on each active turn, in simulation pixels.

The simulation opens with 1,200 founders, **Seed mode**, and a **Top 12** finish. Its **End simulation at** selector applies to manual steps and all playback speeds. **Top 120** requires at least 1,200 founders. **Top 12** requires at least 120. Both count distinct living rule orders. Switching to a world too small for the selected threshold selects Top 12 at size 120 or Lone survivor at size 12. **Lone survivor** stops when only one distinct rule order remains alive. Any number of Oobs can share that order, including unrelated founders and their clones. If a new world already meets the selected threshold, Run or Step finishes it at cycle zero. After a Top 120 finish, select Top 12 or Lone survivor and press Continue simulation or Step. A Top 12 finish can also continue to Lone survivor. The cycle counter and timeline carry forward, and the session counts the world once. Batch runs always use their world default.

## Rules and cycles

Each living Oob loses 1 vitality to time, then takes a turn if it survives.
The first applicable rule in its own order determines what it does. The
inspector lists that order. Explore always applies and occupies the final slot. The eight available rules are:

1. Forage and Feed when hungry. Forage and Feed first, or move up to half a step to a perceived particle and eat only on contact.
2. Feed from Storage when hungry and not touching an external food source.
3. Forage and Storage takes touching food when storage is available, or move up to half a step to reach and store the nearest eligible perceived particle in the same turn.
4. Fight the lowest-vitality living Oob from another founder within perception and reach. Reach includes existing contact or an edge-to-edge gap of at most half the attacker’s movement. The attacker closes the gap using collision physics and attacks on the same turn if contact is reached. A successful strike deals 200 damage. A block or tie costs the attacker 100 vitality in recoil. A combat kill restores 400 vitality to the survivor, capped at its maximum. The survivor earns one **Oobs killed** credit for a lethal strike or fatal recoil. Each founder and offspring starts its own count at zero.
5. Move toward the nearest food source in range only if no food is touching and no perceived particle is within half a movement step of contact.
6. Move toward the nearest living Oob in range if the turn starts clear of all other living Oobs.
7. Explore toward a waypoint.
8. Create Offspring when the parent can afford its inherited offspring cost.

Founders draw an integer offspring cost from 25% through 50% of maximum
vitality. A parent pays that cost and the newborn receives 75% of the parent’s
remaining vitality, rounded down to a multiple of 100 with no minimum. A share below
100 produces a dormant newborn that drops one piece of body food. Bottom Oobs
excludes Oobs born dormant. Exact payment leaves both parent and offspring dormant.

Names use founder · generation · parent code and birth number. For example,
Pip·2·AA1 and Pip·2·AA2 are siblings born to Oob #27. Parent codes follow
the run’s soul numbers (A through Z, then AA, AB, …). A seeded founder
starts a new family at generation zero using its original founder name.

Children inherit the parent’s traits, appearance and rule order.
They start beside the parent with empty storage and fresh lifetime counters,
and can take their first turn on the next cycle.

Each Oob starts with a random Hunger Point from 0% to 100%. It is hungry
when its percentage of missing vitality reaches or exceeds that point. For
example, a 30% Hunger Point enables eating at 700/1000 vitality or below.
At 0% it can always eat on its turn. At 100% it goes dormant before it can eat.

Combat deaths remove the defeated Oob and its stored food from the field. Deaths from other causes produce one green-and-black body-food particle worth 150 vitality and release each stored portion at its stored value (150 for body food, 200 for other portions). The world retains the Oob’s death record for inspection.

Picking up loose food and fighting require physical contact. Perception only determines what
an Oob can sense and move toward; it does not bypass collision requirements.

## Controls

- **Run simulation** starts or pauses automatic cycles.
- **Cycle speed** changes playback from ¼× to 10×. **Warp Speed** advances as many cycles as fit in a short work window per animation frame. **Fastest** skips intermediate animation and calculates to the selected finish. Both preserve chart history.
- **Generational Run** is off by default. While playing, it starts the next world at the selected finish using the oldest living representative of each surviving rule order, including Lone survivor. The first world uses the selected seed mode. Later worlds use the previous simulation’s winners independently of batches, with one founder per winner at sizes 12 and 120, or two at 1,200 and above. Remaining slots are randomized. Turn the switch off to stop at the next finish. Manual steps never restart the world.
- **Step one cycle** advances the world once while paused.
- **Reset world** creates a fresh population and food field.
- **Clear** removes entries from the world log.
- **Click an Oob** opens its inspector and perception visualization.
- **Left/Right Arrow** changes the selected Oob while the environment is
  focused.
- **Escape** closes the inspector.

## Charts

The timeline starts at cycle zero. In a 12-Oob world it plots individual
vitality or stored food. Larger worlds show two lines together: the living
population and total food still in storage. Select a death marker or its matching legend button to see the cause,
cycle, and food held at death. Dropped food immediately leaves the storage total. In a 12-Oob world, switch to **Compare Oobs** and select a stat to compare current
values for the entire population, including dormant Oobs. Reset starts a new
history. The comparison chart labels each Oob with its death rank or Alive.
Deaths on the same cycle share a rank.

## Batch Simulations

Every Oob has a plain-text rule order key, such as
`Fight > Create Offspring > Seek Food > Forage and Feed > Explore`.
Identical sequences share a key. Quants shows the current world’s top three individuals by kills and portions eaten from storage, and its top three founder families by living and total descendants. Clone counts exclude the founder and include all generations. Ties favor the lower Oob number. Select a name to inspect that Oob or founder.

**Top Rules** and **Bottom Rules** rank observed orders by the sum of all
member lifespans across runs completed in the simulation pane this session. **Top Oobs** and
**Bottom Oobs** rank individual lifespans, with at most 12 entries on each
board. Tied rule totals use alphabetical order. Tied Oobs use run completion
order, then Oob number. Select an individual to inspect its final stats and
rule order. All four Quants rankings use simulation-pane runs only.

Run 1, 10, 100, 1,000, or 10,000 simulations in the background.
**Seed mode** uses representatives from the last qualifying run. Seeded worlds of 120 founders stop at 12 surviving rule orders. At 1,200 founders or more they stop at 120. The oldest living member of each remaining order becomes its seed representative, with lower Oob number breaking ties. The qualifying set replaces the previous seed list. With Sequence enabled (the default), up to four workers start from copies of one world. Runs are divided evenly, with any remainder assigned one per worker. Each stream independently advances its seed list and survivor ranking for the duration of that batch. All completed runs contribute to session statistics. Turning Sequence off uses the shared seed history and runs dependent worlds one at a time.

**Top survivors** displays the first 12 of up to 120 returning seed representatives by runs survived.
Ties are ranked by cumulative cycles lived in qualifying finishes. An Oob enters the board on its
second finish and keeps its best total for the session. Multiple founder copies
share one history and only the selected representative contributes its age.
New offspring start their own history if selected.

At size 120, each of up to 12 seeds supplies one founder. At size 1,200 or larger, each of up to 120 available seeds supplies two founders.
Remaining founders use other orders. At size 12, each of up to 12 seeds supplies one founder
and the world runs to extinction, preserving the last qualifying seed set.
Seed founders inherit the representative's starting traits and begin with zero
age, stored food, and rule counts.
**Top survivors 12** and **Top survivors 120** take up to 12 or 120 entries respectively from the returning-survivor ranking. Both unlock when the first Oob qualifies twice and joins the leaderboard. Partial lists are accepted. Each missing founder slot is randomized. At size 1,200, a full Top survivors 12 list therefore produces 24 seeded and 1,176 random founders. The seed summary shows the next world’s seeded and random founder counts for the selected size, mode and available seed list.
Each finished world, including the visible world, contributes once to the
session total. Stopping a batch retains all its completed results. The **Top 12** and **Top 120** survival distribution tabs show the selected trait for the first 12 or 120 Oobs currently on the session’s returning-survivor leaderboard. Each ranked Oob contributes once. A partial list uses the available Oobs as its percentage denominator.
Each page load starts a fresh stat session. Graphs start collapsed and continue collecting data.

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

Autonomous Oobs start around the edge of a rectangular food field with equal starting
  distances to their nearest food. Each follows the same rules, but its speed, senses, combat traits,
and Hunger Point affect what happens. An Oob can store food it reaches before
it is hungry and eat from its reserves later. Step through the world one cycle
at a time and select an Oob to see what it can sense and which action it took.

## Performance history

[Batch measurements and repeat instructions](PERFORMANCE.md)


## Oob terminal and data model

Open the terminal between the world and Aggregates Over Time. Run `/insights` to review the current survivor board and recent results, or `/insights batch` for the latest batch only. Select **Analyze in terminal** under Survival distributions for a summary of the displayed group and variable. Automatic posts summarize finished worlds, batches and survivor trends. Select a story type to mute or restore it. The log holds 250 messages. Use `/help` for local commands, `/world` for a recap, `/rules` for survivor behavior and possible rule pairings, `/lift` for first-rule representation and `/stream 1` through `/stream 4` to isolate a worker in the latest batch. Session analysis retains up to 100 recent world observations and 100 per current worker. The Top Survivors board spans the full page session.

The [stats engine diagram and field guide](stats.html) maps sources, types, formulas and retention across the live simulation, workers, Quants and terminal.
