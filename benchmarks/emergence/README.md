# Oobs · Attempt 5.4 behavior study

Open **report.html** in a browser. Everything in the report works offline. The tables can scroll horizontally and the two disclosure rows expand to show extra counts. **summary.json** contains the displayed aggregates. No change to the running game is required.

## Design

The ordinary batch engine runs without rendering, seasonal food or cycle truncation. The main sample covers 3,000 fresh worlds with independent pseudorandom starting seeds. The paired tests reuse 500 of those starting states. Twenty additional seed histories contain 500 worlds. A replay of a world does not add an independent observation. The two interventions were implemented in the experiment harness only.

| Script | Unit | Random stream |
| --- | --- | --- |
| run.mjs | 1,000 worlds at each size | 10,000 × founder count + 1 through 1,000 |
| pilot.mjs | 500 pairs at size 120 | 1,200,001 through 1,200,500 |
| pilot.mjs --priority | 250 priority variants at size 120 | 1,200,251 through 1,200,500 |
| series.mjs | 20 separate histories of 25 worlds at size 120 | 54,000,001 through 54,000,020, continuous within each history |
| example.mjs | Single replay of the observed handoff | 1,200,004 |

Run the following from the benchmarks/emergence directory in the archive. Node 24.13.1 and Python 3.9.6 were used on macOS. No packages are required. The compressed JSON Lines files contain the observed runs so you can rebuild the report immediately.

```sh
python3 analyze.py
python3 report.py
```

To repeat the simulations in a fresh extraction without any uncompressed JSON Lines files, use the following commands before the analysis. Scripts resume any uncompressed files already present, using the seed or history number. An uncompressed file takes precedence over the compressed version.

```sh
node run.mjs
node pilot.mjs
node pilot.mjs --priority
node series.mjs
node example.mjs
python3 analyze.py
python3 report.py
```

## Reading the files

* **worlds.csv** contains one row per fresh world. The raw worlds file additionally includes all starting and qualifying orders. An order is one word, a space separates words and the fixed final two rules are omitted. A–M correspond in order to the codes array in summary.json.
* **priority.csv** counts order features in the first and last 500 seeds per size. Entered counts an order once per world even if several founders share it. Qualified counts the surviving orders. Two letters mean both rules occur in that order, even when other rules intervene. The kit group requires Build Home, Forage and Storage, Return Home and Deposit at Home. The full group also requires Withdraw from Home and Feed from Storage.
* **paired.csv** lists 500 baseline replays and their 60-cycle variants. **priority-control.csv** contains only the additional 250 matched variants. Join on seed. The raw pilot files also contain the per-world counts of triples and displaced rules. Count actions only after collapsing consecutive repeats of the same rule in the same individual's history. Triple counts do not imply successful pickups.
* **lineages.csv** gives one row per generation and history. Trait totals such as defense and depth are sums across the 12 representatives. Carry counts qualifying Oobs whose founding ancestor was seeded. Returning counts actual qualifying Oobs with a prior survival record. The first world in each history starts fresh.
* **example.json** records the observed cross-generation handoff. Times are world cycles and distances are center to center.

## Measurement notes

For fresh worlds, born includes dormant offspring. Alive includes surviving clones. Branches counts homes built after an inherited home. Recall, stay and returning count Oobs that ever selected the relevant rule. Gather counts Oobs that ended with a home reference and recorded storage input at some point. Stored counts Oobs that stored any ground food. Neither implies a completed delivery.

Fresh-world trips are behavioral observations of pickup, return and deposit in that order, with a nonempty pack and a common home. Couriers counts distinct actors with a trip. Repeat requires two or more trips by one actor. Chain means the same Oob both delivered and ate from home at some point, regardless of order. Paid counts meals from home and shared requires a depositor other than the eater. Users and repeatEat count Oobs with at least one and at least two home meals. Won fields count representatives at the cutoff. The same order can be represented by a descendant of the original founder.

Paired trips use stricter item provenance and require pickup away from home. One deposit action can deliver more than one traced portion. DeliveredEaten counts such portions eaten. HomeMeals includes all home meals. Starts counts load-threshold crossings eligible to initiate a plan, success counts deposits while committed, and changed counts priority overrides. These diagnostics are specific to the respective intervention. MealGain includes actual vitality from ground and stored meals, excluding combat. WinnersKit counts representatives with all four delivery rules, even if never executed. All simulation outcomes include ordinary competitors and clones.

Rerunning analysis checks seed coverage, terminal order counts, winner membership, food conservation and consistency of paired controls. Changes to the engine, JavaScript runtime or random number consumption can change trajectories. The archive includes the relevant engine modules.
