import {parseArgs} from "node:util";
import {openSync, writeFileSync, closeSync} from "node:fs";
import {runBatch} from "./batch.mjs";

const help = `node node/cli.mjs [options]
  --size 12|120|1200       Founders (default 1200)
  --runs N                 Exact number of worlds (default 1)
  --mode sequence|series|fresh
  --workers N              Parallel streams (defaults 4/8/6 by size, 1 for series)
  --seed N                 Reproducible unsigned 32-bit starting seed
  --end auto|lone|top12|top120
  --seasonal               Enable seasonal food
  --max-cycles N           Stop each world after N cycles (0 means unlimited)
  --output FILE            New JSON Lines file with one record per world
  --full                   Include web batch summaries and seed data in file`;

let fd;
try {
  const string = {type:"string"}, flag = {type:"boolean"};
  const {values:v} = parseArgs({options:{size:string,runs:string,mode:string,workers:string,
    seed:string,end:string,seasonal:flag,"max-cycles":string,output:string,full:flag,help:flag}});
  if (v.help) console.log(help);
  else {
    const number = key => v[key] === undefined ? undefined : /^\d+$/.test(v[key]) ? Number(v[key]) : NaN;
    if (v.full && !v.output) throw Error("--full requires --output");
    let done = 0, last = performance.now();
    const summary = await runBatch({
      size:number("size"), runs:number("runs"), mode:v.mode, workers:number("workers"),
      seed:number("seed"), end:v.end, seasonal:v.seasonal, maxCycles:number("max-cycles"), full:v.full,
      onResult(row) {
        if (v.output) {
          fd ??= openSync(v.output,"wx");
          writeFileSync(fd,JSON.stringify(row)+"\n");
        }
        done++;
        if (performance.now()-last >= 2000) {
          console.error(done+" / "+(v.runs??1)+" worlds processed");
          last=performance.now();
        }
      }
    });
    console.log(JSON.stringify(summary,null,2));
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  if (fd !== undefined) closeSync(fd);
}
