# Oobs

The homepage runs Attempt 5. [Attempt 4](attempt4/) contains the previous simulation, assets and benchmarks. Earlier versions include [Attempt 3](attempt3/), [Attempt 2](attempt2/), [Attempt 1](attempt1/) and [Attempt 0](attempt0/). See the [iteration checklist](ITERATION.md) and [browser and Node maintenance guide](MAINTENANCE.md).

Oobs is a dependency-free browser simulation of small autonomous beings living
inside a shared 2D environment. Each Oob perceives, explores, moves, collides,
forages, stores food, eats, and fights using an individual rule order drawn from fifteen possible rules.

![The complete Oobs simulation interface](assets/screenshots/oobs-overview.png)

## Headless Node runner

Run `node node/cli.mjs --size 120 --runs 100 --mode fresh --seed 1234` from this folder. See the [CLI and JavaScript API](node/README.md) for parallel batches, seed carryover, cycle limits and JSON Lines output.

## Simulation

- Choose a population in **Batch Simulations**. Changing modes resets the displayed
  world. New batches use the settings selected at launch. Random populations
  draw a rule depth uniformly from 1 through 13 and select that many distinct optional rules in random order. Every order ends with Forage and Feed and then Explore.

  | Population | Starting food | Map area relative to 12 founders |
  | --- | ---: | ---: |
  | 12 | 50 | 1× |
  | 120 | 500 | 10× |
  | 1,200 | 5,000 | 100× |

  Food covers the entire field in evenly spaced rows. Each founder gets a
  separate cell on a coarser grid and starts 30 pixels from its nearest food
  particle, measured center to center. Founder assignments are shuffled.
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
inspector lists that order. Explore always applies and occupies the final slot. The fifteen available rules are:

1. Forage and Feed when hungry. Forage and Feed first, or move up to half a step to a perceived particle and eat only on contact.
2. Feed from Storage when hungry and not touching an external food source.
3. Forage and Storage takes touching food when storage is available, or move up to half a step to reach and store the nearest eligible perceived particle in the same turn.
4. Fight the lowest-vitality living Oob from another founder within perception and reach. Reach includes existing contact or an edge-to-edge gap of at most half the attacker’s movement. The attacker closes the gap using collision physics and attacks on the same turn if contact is reached. A successful strike deals 200 damage. A block or tie costs the attacker 100 vitality in recoil. A combat kill restores 400 vitality to the survivor, capped at its maximum. The survivor earns one **Oobs killed** credit for a lethal strike or fatal recoil. Each founder and offspring starts its own count at zero.
5. Move toward the nearest food source in range only if no food is touching and no perceived particle is within half a movement step of contact.
6. Move toward the nearest living Oob in range if the turn starts clear of all other living Oobs.
7. Explore toward a waypoint.
8. Create Offspring when the parent can afford its inherited offspring cost.
9. Build Home spends 100 vitality at the current position when more than 100 remains and the Oob has no home.
10. Return Home moves toward the known home when its return load is reached for a deposit or an empty-pack withdrawal if the corresponding transfer rule is present and the transfer would be useful.
11. Deposit at Home moves up to five surplus portions into the home on contact while the Oob is not hungry.
12. Withdraw from Home takes the travel reserve when the pack is empty and the Oob touches a stocked home. Hungry Oobs with zero reserve take one. Feed from Storage consumes one portion on a later turn.
13. Recall Food remembers the closest seen food outside immediate pickup, even beyond perception. If the Oob sees no food and is hungry or has gathering capacity, it can retrace its steps toward the location. It forgets a depleted spot only when it can see it again.
14. Stay Home waits in contact with a home holding five or more portions until hungry or supplies run low. Each turn still costs one vitality.
15. Settle Away lets a clone move away from its inherited home. Founders draw a minimum distance uniformly from 80 through 400 pixels in 40-pixel increments. Clones inherit that distance. Each selection requires more than 100 vitality. Below that distance the clone takes one step toward a fixed site. At or beyond it, the next selection spends 100 vitality to build an empty home. The old home and stock stay with the other residents, including any earlier offspring. Future offspring inherit the new home.

Founders draw a return load from 1–5 and a travel reserve from zero to one less than that load. Both draws are uniform over their eligible integers. Clones and seeded founders inherit these traits but start without remembered locations. Deposits keep the reserve in the pack. All trip rules compete in normal priority order.

Each home holds 100 portions, up to 20,000 vitality. Transfers preserve stored values in arrival order. New clones share the parent’s existing home. When the builder dies, a stocked home stays. An empty home survives while a living descendant has deposited or withdrawn food there. A withdrawal counts immediately, even before eating. When the last qualifying user dies, an empty home disappears and its remaining residents can build again. Other Oobs can cross a home freely but cannot use it. New worlds start without homes.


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
- **Rule book** opens a floating window. Drag its title or focus it and use arrow keys. The current world keeps the latest 120 log entries in memory.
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
Identical sequences share a key. Quants shows the current world’s top three individuals by kills, portions eaten from storage, total portions deposited at home and meals eaten from home, and its top three founder families by living descendants, total descendants and homes built. Clone counts exclude the founder and include all generations. Ties favor the lower Oob number. Select a name to inspect that Oob or founder.

**Top Rules** and **Bottom Rules** rank observed orders by the sum of all
member lifespans across runs completed in the simulation pane this session. **Top Oobs** and
**Bottom Oobs** rank individual lifespans, with at most 12 entries on each
board. Tied rule totals use alphabetical order. Tied Oobs use run completion
order, then Oob number. Select an individual to inspect its final stats and
rule order. All four Quants rankings use simulation-pane runs only.

Run 1, 10, 100, 1,000, or 10,000 simulations in the background.
**Seed mode** uses representatives from the last qualifying run. Seeded worlds of 120 founders stop at 12 surviving rule orders. At 1,200 founders or more they stop at 120. The oldest living member of each remaining order becomes its seed representative, with lower Oob number breaking ties. The qualifying set replaces the previous seed list. With Sequence enabled (the default), workers start from copies of one world. The pool uses 4 workers at 12 Oobs, 8 at 120 and 6 at 1,200. During playback up to 4 streams advance at once. Paused worlds resume when a slot opens or playback stops. Run 1 stays single. Intermediate totals scale with the pool size. The largest batch rounds 10,000 up to the nearest multiple of the worker count (10,002 for 6 workers). Runs are divided evenly, with any remainder assigned one per worker. Each stream independently advances its seed list and survivor ranking for the duration of that batch. All completed runs contribute to session statistics. Turning Sequence off uses the shared seed history and runs dependent worlds one at a time.

**Top survivors** displays the first 12 of up to 120 returning seed representatives by runs survived.
Ties are ranked by cumulative cycles lived in qualifying finishes. An Oob enters the board on its
second finish and keeps its best total for the session. Multiple founder copies
share one history and only the selected representative contributes its age.
New offspring start their own history if selected.

At size 120, each of up to 12 seeds supplies one founder. At size 1,200 or larger, each of up to 120 available seeds supplies two founders.
Remaining founders use other orders. At size 12, each of up to 12 seeds supplies one founder
and batches stop at one living rule order. Its oldest living Oob qualifies. Seed mode carries that winner into the next run with 11 random founders. Both Top survivors modes use the highest-ranked 12 available entries and randomize empty slots. With Sequence off, each batch run waits for its predecessor at every size.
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


## Attempt 5 · Nutritional efficiency

The [calculation guide](stats.html#efficiency) explains nutritional efficiency, food waste, storage efficiency, storage loss and combat recovery. Inspect an Oob, open Quants or choose a metric in Survival distributions. The terminal supports `/efficiency`, `/efficiency batch` and `/efficiency leaders`. Run `node --test tests/efficiency.mjs` from the project root to check accounting and compare with Attempt 4.

Attempt 5 includes homes, spatial memory, foraging trips and independent family settlements. Select an Oob to see its current home in mint, other family homes in purple, and dashed links back to inherited homes.
