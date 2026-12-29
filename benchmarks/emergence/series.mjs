// Twenty independent lineages of 25 worlds. Each has its own seed history.
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import {OobWorld} from '../../js/simulation.js';
import {emptySession,addResult,summarizeWorld} from '../../js/session-stats.js';
const path=new URL('series.jsonl',import.meta.url);
const done=new Set(existsSync(path)?readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x).line):[]);
for(let line=1;line<=20;line++){
 if(done.has(line))continue;
 const session=emptySession(),runs=[];
 let seeds=[],s=54000000+line;
 Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
 for(let t=1;t<=25;t++){
  const w=new OobWorld();
  w.reset("120",{seeds});
  while(!w.finished)w.runCycle(false);
  const win=w.seedWinners;
  if(win.length!==12)throw Error("incomplete");
  const sum=(key,items=win)=>items.reduce((a,x)=>a+Number(key(x)),0);
  runs.push({t,cycles:w.cycle,carry:sum(o=>!!w.oobs[o.founderSoul-1].survivalRecord),
    returning:sum(o=>!!o.survivalRecord),kills:sum(o=>o.kills>0),noFightKill:sum(o=>o.kills>0&&!o.ruleOrder.includes('fight')),
    fight:sum(o=>o.ruleOrder.includes('fight')),seek:sum(o=>o.ruleOrder.includes('seek-food')),
    reproduce:sum(o=>o.ruleOrder.includes('offspring')),home:sum(o=>!!o.home),ate:sum(o=>o.homeMeals>0),
    depositors:sum(o=>o.homeDeposits>0),defense:sum(o=>o.defense),attack:sum(o=>o.attack),depth:sum(o=>o.ruleDepth),
    homes:w.homes.length,meals:sum(o=>o.homeMeals,w.oobs),deposits:sum(o=>o.homeDeposits,w.oobs)});
  seeds=addResult(session,summarizeWorld(w,{includeInQuants:false}),{includeInQuants:false});
 }
 appendFileSync(path,JSON.stringify({line,runs})+'\n');
}
