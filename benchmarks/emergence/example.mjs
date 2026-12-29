// Replay an observed transfer with per-portion provenance for the report.
import {OobWorld} from '../../js/simulation.js';
import {circlesTouch,distanceBetween} from '../../js/physics.js';
const seed=Number(process.argv[2]||1200004);
let s=seed;
Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
const w=new OobWorld();w.reset('120');
const logs=[],queues=new Map();
for(const id of ['store-food','return-home','deposit-home','withdraw-home','eat-stored']){
 const rule=w.rules.byId.get(id),exec=rule.execute;
 rule.execute=ctx=>{
  const o=ctx.oob,h=o.home,before=o.storedFood,health=o.health;
  const msg=exec(ctx),t=w.cycle;
  if(id==='store-food'&&o.storedFood>before){
   (o.tags??=[]).push({pickup:t,home:h,food:ctx.perception.forageTarget.id,
    away:h&&!circlesTouch(o.body,h),distance:h&&Math.round(distanceBetween(o.body,h)),by:o});
  }
  if(id==='return-home'&&before)for(const item of o.tags)if(h===item.home)item.back??=t;
  if(id==='deposit-home'){
   if(!queues.has(h))queues.set(h,[]);
   for(const item of o.tags.splice(0,before-o.storedFood)){
    item.deposit=t;item.by=o;queues.get(h).push(item)
   }
  }
  if(id==='withdraw-home'){
   o.tags=queues.get(h).splice(0,o.storedFood);
   for(const item of o.tags)item.withdraw=t;
  }
  if(id==='eat-stored'){
   const item=o.tags.shift();
   if(item.away&&item.back&&item.by!==o&&item.withdraw&&item.home===h&&item.pickup<item.back&&item.back<item.deposit){
    logs.push({food:item.food,by:item.by.name,sourceID:item.by.soul,home:h.builder,actor:o.name,id:o.soul,generation:o.generation,
     pickup:item.pickup,distance:item.distance,back:item.back,deposit:item.deposit,withdraw:item.withdraw,eat:t,health,gain:o.health-health});
   }
  }
  return msg;
 }
}
while(!w.finished)w.runCycle(false);
console.log(JSON.stringify({seed,cycles:w.cycle,logs},null,2));
