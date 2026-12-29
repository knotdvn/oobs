import {Worker,isMainThread,workerData,parentPort} from 'node:worker_threads';
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import {OobWorld} from '../../js/simulation.js';
import {RULE_WORDS} from '../../js/rules.js';
const path=new URL('worlds.jsonl',import.meta.url);
const codes=Object.keys(RULE_WORDS).filter(k=>!['eat-fresh','explore'].includes(k));
const key=o=>o.ruleOrder.slice(0,-2).map(k=>String.fromCharCode(65+codes.indexOf(k))).join('');
if(isMainThread){
 const done=new Set(existsSync(path)?readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x).seed):[]);
 const jobs=[];
 for(let i=0;i<1000;i++)for(const n of [1200,120,12]){
  const seed=n*10000+i+1;
  if(!done.has(seed))jobs.push({n,seed});
 }
 let finished=0;
 console.log(codes,jobs.length);
 for(let i=0;i<10;i++){
  const w=new Worker(new URL(import.meta.url),{workerData:i});
  function send(){if(jobs.length)w.postMessage(jobs.shift());else w.terminate()}
  w.on('message',r=>{
   appendFileSync(path,JSON.stringify(r)+'\n');
   if(++finished%100===0)console.log(finished,new Date().toISOString());
   send();
  });
  send();
 }
}else parentPort.on('message',({n,seed})=>{
 let s=seed;
 Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
 const w=new OobWorld();w.reset(String(n));
 const trips=new Map(),sources=new Map();
 let tripsDone=0,shared=0,withdrawn=0,paid=0;
 // Observe only successful transfers. Mirror each home's FIFO by depositor.
 for(const id of ['store-food','return-home','deposit-home','withdraw-home','eat-stored']){
  const rule=w.rules.byId.get(id),exec=rule.execute;
  rule.execute=ctx=>{
   const o=ctx.oob,home=o.home,before=o.storedFood,old=o.homeMeals;
   const result=exec(ctx);
   if(id==='store-food'&&o.storedFood>before&&home){o.pickHome=home;}
   if(id==='return-home'&&home===o.pickHome&&before>0)o.backHome=home;
   if(id==='deposit-home'){
    if(!sources.has(home))sources.set(home,[]);
    for(let i=o.storedFood;i<before;i++)sources.get(home).push(o.soul);
    if(o.backHome===home){tripsDone++;trips.set(o.soul,(trips.get(o.soul)||0)+1)}
    o.backHome=o.pickHome=null;
    if(o.from)o.from.splice(0,before-o.storedFood);
   }
   if(id==='withdraw-home'){withdrawn+=o.storedFood;o.from=sources.get(home).splice(0,o.storedFood)}
   if(id==='eat-stored'){
    if(old<o.homeMeals){if(o.from.shift()!==o.soul)shared++;paid++}
    if(!o.storedFood)o.backHome=o.pickHome=null;
   }
   return result;
  }
 }
 while(!w.finished)w.runCycle(false);
 const founders=w.oobs.slice(0,n),win=w.seedWinners??[];
 const r={n,seed,cycles:w.cycle,orders:founders.map(key).join(' '),winners:win.map(key).join(' '),alive:w.activeOobs.length,born:w.oobs.length-n,homes:w.homes.length,branches:w.homes.filter(h=>h.origin).length,stock:w.homeFood,trips:tripsDone,couriers:trips.size,repeat:[...trips.values()].filter(x=>x>1).length,shared,withdrawn,paid,deposit:0,meals:0,kills:0,recall:0,stay:0,returning:0,gather:0,capable:0,fullKit:0,stored:0,users:0,repeatEat:0,wonTrips:0,wonMeals:0,wonKills:0,wonHomes:0,wonSeed:win.length,chain:0};
 for(const o of w.oobs){
  const c=o.ruleCounts;
  r.deposit+=o.homeDeposits;r.meals+=o.foragedMeals+(c['eat-stored']||0);r.kills+=o.kills;r.recall+=+(c['recall-food']>0);r.stay+=+(c['stay-home']>0);r.returning+=+(c['return-home']>0);r.stored+=o.storageInput>0;r.users+=o.homeMeals>0;r.repeatEat+=o.homeMeals>1;
  if(o.home&&o.storageInput)r.gather++;
  if(o.parentSoul===null && ['build-home','store-food','return-home','deposit-home'].every(id=>id in c)){r.capable++;if('withdraw-home' in c&&'eat-stored' in c)r.fullKit++}
  if(trips.has(o.soul)&&o.homeMeals)r.chain++;
 }
 for(const o of win){r.wonTrips+=trips.has(o.soul);r.wonMeals+=o.homeMeals>0;r.wonKills+=o.kills>0;r.wonHomes+=!!o.home}
 if(r.deposit-r.withdrawn!==r.stock||paid!==w.oobs.reduce((t,o)=>t+o.homeMeals,0))throw Error('stock');
 parentPort.postMessage(r);
});
