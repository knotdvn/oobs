# Oobs

This folder contains Attempt 2. Open [its index](index.html) through a static HTTP server.

Oobs is a dependency-free browser simulation of small autonomous beings living
inside a shared 2D environment. Each Oob perceives, explores, moves, collides,
forages, stores food, eats, and fights using eight shared rules in an order assigned to each individual.

![The complete Oobs simulation interface](assets/screenshots/oobs-overview.png)

## Simulation

- Choose a population in **Stats tracker**. Changing modes resets the displayed
  world. New batches use the settings selected at launch. Random populations
  independently shuffle all eight rules for each Oob. **Permutes** starts with one Oob per ordering when there are no inherited seeds.

  | Population | Starting food | Map area relative to default |
  | --- | ---: | ---: |
  | 12 | 100 | 1× |
  | 120 | 1,000 | 10× |
  | 1,200 | 10,000 | 100× |
  | Permutes (40,320) | 336,000 | 3,360× |

  The default population starts around the perimeter. Larger populations
  occupy randomly assigned, non-overlapping positions in outer rows of the
  field. The map keeps its aspect ratio. The starting food patch expands across
  a larger fraction of the field, with wider spacing between particles.
  Optional corner deposits also spread across a larger area.
- Oobs use 12 face and color combinations. The palette includes
  white, black, and ten evenly spaced spectrum colors.
- Food particles begin near the center. With **Corner food deposits** enabled, every
  100 cycles another 10%
  of that starting supply scatters near one corner before Oobs act. Deposits
  rotate clockwise from the top left and restart there after a world reset.
  Deposits default to off. Each batch uses the setting selected when it starts.
- Movement is randomly assigned from 1–10 pixels per cycle.
- Perception is randomly assigned from 1–10, with each point representing a
  60-pixel sensing radius.
- An Oob that cannot perceive food or another Oob explores using persistent,
  distant waypoints and selects a new route after arriving or becoming stuck.
- Vitality uses a 1000-point scale. Oobs begin with 600–1000 vitality and lose
  exactly 1 point to time at the start of every cycle.
- Circular collision physics keep Oobs inside the environment and prevent
  living bodies from passing through one another. Dormant Oobs stay where
  they fell. Living Oobs can pass through them and collect food on contact.

## Inspecting an Oob

Oob details remain hidden until an Oob is selected. Click a body in the
environment, or focus the environment and use the left and right arrow keys.
The dashed circle shows the selected Oob's current perception radius.

![A selected Oob with its perception radius and statistics](assets/screenshots/oobs-perception-detail.png)

The inspector reports current and starting vitality, Hunger Point, attack, defense, movement, perception, stored
food, age, body mass, lifetime distance, body color, and last action. Press Escape
or use the close button to dismiss it. Lifetime distance sums the movement
recorded on each active turn, in simulation pixels.

## Rules and cycles

Each living Oob loses 1 vitality to time, then takes a turn if it survives.
The first applicable rule in its own order determines what it does. The
inspector lists that order. Explore always applies, so rules placed after it
are never selected on an ordinary turn. The eight available rules are:

1. Eat touching food when hungry.
2. Eat stored food when hungry and not touching an external food source.
3. Store touching food when storage is available.
4. Fight a colliding Oob.
5. Move toward the nearest food source in range.
6. Move toward the nearest living Oob in range.
7. Explore toward a waypoint.
8. Create offspring when the parent can afford its inherited offspring cost.

Founders draw an integer offspring cost from 10% through 50% of maximum
vitality. A parent pays that cost and the newborn receives 75% of the
remaining vitality. Exact payment leaves both dormant. Direct offspring
are named, for example, Pip1 and Pip2; Pip1’s children are Pip1c1 and
Pip1c2. Children inherit the parent’s traits, appearance and rule order.
They start beside the parent with empty storage and fresh lifetime counters,
and can take their first turn on the next cycle.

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

The timeline starts at cycle zero. In a 12-Oob world it plots individual
vitality or stored food. Larger worlds show two lines together: the living
population and all stored food, including reserves on dormant Oobs. The
timeline’s rule order explorer filters the history back to cycle zero and
shows the selected count, living count, and mean vitality over all selected
Oobs (dormant Oobs contribute zero). Select a death marker or its matching legend button to see the cause,
cycle, and food held at death. Storage continues to update as survivors loot
dormant Oobs. In a 12-Oob world, switch to **Compare Oobs** and select a stat to compare current
values for the entire population, including dormant Oobs. Reset starts a new
history. The comparison chart labels each Oob with its death rank or Alive.
Deaths on the same cycle share a rank.

## Stats tracker

Every Oob has a plain-text rule order key, such as
`Explore > Fight > Create offspring > Eat stored food > Seek food > Store > Approach Oob > Eat touching food`.
Identical sequences share a key. Use the **Rule order explorer** tab beside
**Timeline** to filter the current world. The tabs stack on small screens.

**Top Rules** and **Bottom Rules** rank observed orders by the sum of all
member lifespans across completed simulations this session. **Top Oobs** and
**Bottom Oobs** rank individual lifespans, with at most 12 entries on each
board. Tied rule totals use alphabetical order. Tied Oobs use run completion
order, then Oob number. Select an individual to inspect its final stats and
rule order, including individuals from batch runs.

Run 1, 10, 100, 1,000, or 10,000 simulations in the background.
**12 seed series** is on by default. Worlds starting with at least 120 Oobs
stop when exactly 12 rule orders still have living members. Each order's oldest
survivor (lowest Oob number on a tie) appears in **Top Oobs** and becomes a
seed for the next world. These twelve replace the previous seeds for this page
session. Qualifying batch runs advance one at a time.

**Top survivors** ranks up to 12 returning seed representatives by runs survived.
Ties are ranked by cumulative cycles lived in qualifying finishes. An Oob enters the board on its
second finish and keeps its best total for the session. Multiple founder copies
share one history and only the selected representative contributes its age.
New offspring start their own history if selected.

Each seed supplies one founder at size 120, ten at 1,200, or 336 at 40,320.
Remaining founders use other orders. At size 12, each seed supplies one founder
and the world runs to extinction, preserving the last qualifying seed set.
Seed founders inherit the representative's starting traits and begin with zero
age, stored food, and rule counts. Choose **Random** for the original population generation and extinction rules.
**Top survivors** unlocks when the cumulative leaderboard has 12 entries. It
uses those 12 Oobs as founders in the same proportions as **12 seed series**
and reads the updated leaderboard before each subsequent batch run.
Each finished world, including the visible world, contributes once to the
session total. Stopping a batch retains all its completed results. The Stats tracker shows counts and percentages for the selected trait among the first
Oobs to die or the longest survivors. Each Oob tied on the first or final
death cycle contributes one sample. Results accumulate across world resets on the current page.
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

Autonomous Oobs start around the edge of a field with food near its
center. Each follows the same rules, but its speed, senses, combat traits,
and Hunger Point affect what happens. An Oob can store food it reaches before
it is hungry and eat from its reserves later. Step through the world one cycle
at a time and select an Oob to see what it can sense and which action it took.

## Performance history

[Batch measurements and repeat instructions](PERFORMANCE.md)
