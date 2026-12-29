// Counterfactual only. No production files or rule priorities are modified.
import {Worker,isMainThread,parentPort} from 'node:worker_threads';
import {readFileSync,appendFileSync,existsSync} from 'node:fs';
import {OobWorld} from '../../js/simulation.js';
import {circlesTouch} from '../../js/physics.js';
import {HOME_CAPACITY} from '../../js/homes.js';
const priority=process.argv.includes('--priority');
const path=new URL(priority?'priority-test.jsonl':'pilot.jsonl',import.meta.url);
if(isMainThread){
 const done=new Set(existsSync(path)?readFileSync(path,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x).seed):[]);
 const jobs=Array.from({length:500},(_,i)=>1200001+i).filter(seed=>!done.has(seed)&&(!priority||seed>1200250));
 for(let i=0;i<(priority?1:2);i++){
  const w=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2)});
  function send(){if(jobs.length)w.postMessage(jobs.shift());else w.terminate()}
  w.on('message',r=>{appendFileSync(path,JSON.stringify(r)+'\n');send()});
  send();
 }
}else parentPort.on('message',seed=>parentPort.postMessage(priority?{seed,priority:run(seed,false)}:{seed,base:run(seed,false),sequence:run(seed,true)}));

function run(seed,enable){
 let s=seed;
 Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
 const w=new OobWorld();w.reset('120');
 const r={cycles:0,starts:0,success:0,trips:0,deliveredEaten:0,shared:0,homeMeals:0,deposit:0,kills:0,mealGain:0,winnersKit:0,repeat:0,changed:0,overrides:{},paths:{}};
 const queues=new Map(), select=w.rules.select.bind(w.rules);
 const transport=w.rules.byId.get('return-home'),deposit=w.rules.byId.get('deposit-home');
 const add=(map,k)=>map[k]=(map[k]??0)+1;
 const hasKit=o=>['store-food','return-home','deposit-home','build-home'].every(id=>id in o.ruleCounts);
 w.rules.select=ctx=>{
  const o=ctx.oob,normal=select(ctx);
  // A stateless alternative derived from the first 250 pairs. Only replace competing seeks.
  if(priority && (normal.id==='seek-food'||normal.id==='approach-oob') && o.home &&
     o.storedFood>=o.returnLoad && hasKit(o) && !o.isHungry){
    const pick=deposit.applies(ctx)?deposit:transport.applies(ctx)?transport:null;
    if(pick){r.changed++;add(r.overrides,normal.id);return pick}
  }
  if(enable && o.task){
   if(o.task.home!==o.home||w.cycle>o.task.until||o.isHungry||o.home.portions.length>=HOME_CAPACITY||normal.id==='fight')o.task=null;
   else{
    const preferred=deposit.applies(ctx)?deposit:transport.applies(ctx)?transport:null;
    if(preferred){
     if(preferred!==normal){r.changed++;add(r.overrides,normal.id)}
     return preferred;
    }
    o.task=null;
   }
  }
  return normal;
 };
 for(const rule of w.rules.rules){
  const exec=rule.execute,id=rule.id;
  rule.execute=ctx=>{
   const o=ctx.oob,h=o.home,before=o.storedFood,old=o.homeMeals;
   const msg=exec(ctx);
   // Each pack position has metadata parallel to storedNutrition, in FIFO order.
   if(id==='store-food'&&o.storedFood>before){
    const away=h && !circlesTouch(o.body,h);
    (o.tags??=[]).push({pickup:away?h:null});
    if(away&&hasKit(o)&&before<o.returnLoad&&o.storedFood>=o.returnLoad&&!o.isHungry&&h.portions.length<HOME_CAPACITY){
     r.starts++;
     if(enable)o.task={home:h,until:w.cycle+60};
    }
   }
   if(id==='return-home'&&before){
    for(const t of o.tags)if(t.pickup===h)t.returned=true;
   }
   if(id==='deposit-home'){
    const items=o.tags.splice(0,before-o.storedFood);
    if(!queues.has(h))queues.set(h,[]);
    let trip=false;
    for(const t of items){
     const delivered=!!(t.pickup===h&&t.returned);
     if(delivered)trip=true;
     queues.get(h).push({delivered,by:o.soul});
    }
    if(trip){r.trips++;o.deliveries=(o.deliveries??0)+1}
    if(o.task){r.success++;o.task=null}
   }
   if(id==='withdraw-home')o.tags=queues.get(h).splice(0,o.storedFood);
   if(id==='eat-stored'){
    const t=o.tags.shift();
    if(old<o.homeMeals){
     r.homeMeals++;
     if(t.delivered)r.deliveredEaten++;
     if(t.by!==o.soul)r.shared++;
    }
   }
   if(o.lastRule!==id){
    if(id==='deposit-home'&&o.penultimate)add(r.paths,[o.penultimate,o.lastRule,id].join('/'));
    o.penultimate=o.lastRule;
   }
   return msg;
  }
 }
 while(!w.finished)w.runCycle(false);
 r.cycles=w.cycle;
 for(const o of w.oobs){
  r.deposit+=o.homeDeposits;r.kills+=o.kills;r.mealGain+=o.recovery.forage+o.recovery.storage;
  if(o.deliveries>1)r.repeat++;
  if((o.tags?.length??0)!==o.storedFood&&o.isAlive)throw Error('pack');
 }
 r.winnersKit=w.seedWinners.filter(hasKit).length;
 return r;
}
