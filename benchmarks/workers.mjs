// Run from the Oobs root with Node 24. Set CHROME to override the Chrome path.
// Only the in-memory HTTP responses are instrumented. No app files are changed.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const chromePath=process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const trials=[];
for(const arg of process.argv.slice(2)) {
  const sequence=arg==='sequence';
  const size=sequence?120:Number(arg);
  for(const order of [[4,6,8,11,-5,5],[8,-5,5,11,4,6],[11,5,8,6,-5,4]]) {
    for(const count of order) {
      if(sequence && count<0)continue;
      trials.push({size, sequence, lanes:Math.abs(count), assist:count<0, jobs:sequence?10:size===120?32:12, cap:size===120?0:100});
    }
  }
}
if(!trials.length) throw Error('Usage: node benchmarks/workers.mjs 120 1200 sequence');
let next=0, timer, chrome;
function done(){clearTimeout(timer);chrome.kill();server.closeAllConnections();server.close()}
function random(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function instrumentStat(s,c) {
  if(c.sequence)return s.replace('start(Number(button.dataset.batch))','start('+c.jobs+')').replace('Math.min(sequenceWorkers(settings.population), size)', 'Math.min('+c.lanes+', size)');
  // Same starting state, independent per-job random streams, real summary and UI work.
  const start=s.indexOf('    const poolSize =');
  const end=s.indexOf('    } catch {',start);
  if(start<0||end<0) throw Error('Unknown batch implementation');
  return s.slice(0,start).replace("import { distributionInsight,", "import { summarizeWorld, distributionInsight,")+`
    const config=${JSON.stringify(c)};
    const rng=${random.toString()};
    const results=[];
    const original=Math.random;
    Math.random=rng(123456789);
    const initial=new OobWorld();
    initial.reset(settings.population,settings);
    Math.random=original;
    const startingState={oobs:initial.oobs,food:initial.food};
    let cursor=0;
    try {
      for(let i=0;i<config.lanes;i++) {
        const local=config.assist && i===4;
        const worker=local ? {terminate(){}} : new Worker(new URL('./batch-worker.js',import.meta.url),{type:'module'});
        workers.add(worker);
        let job;
        function dispatch(){
          if(cursor>=config.jobs)return;
          job=cursor++;
          const input={...settings,startingState,seed:20261213+job*7919,cap:config.cap};
          if(!local){worker.postMessage(input);return}
          window.assisted++;
          const generator=rng(input.seed);
          const model=new OobWorld();
          const channel=new MessageChannel();
          let first=true;
          channel.port1.onmessage=()=>{
            const limit=performance.now()+6;
            Math.random=generator;
            if(first){model.reset(input.population,structuredClone(input));first=false}
            do { model.runCycle(false) } while(!model.finished && (!config.cap || model.cycle<config.cap) && performance.now()<limit);
            Math.random=original;
            if(!model.finished && (!config.cap||model.cycle<config.cap)){channel.port2.postMessage(0);return}
            channel.port1.close();channel.port2.close();
            complete({cycles:model.cycle,result:summarizeWorld(model,{includeInQuants:false}),alive:model.livingCount});
          };
          channel.port2.postMessage(0);
        }
        function complete(data){
          activeCycles.delete(worker);
          results[job]=[data.cycles,data.alive,data.result.entrants.efficiency.foodGain];
          finishedCycles+=data.cycles;
          record(data.result,{fromBatch:true,stream:i+1});
          completed++;updateCycles();reportBatch(progress());
          if(completed===config.jobs) {
            window.signature=results.flat().reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261);
            finish('Batch complete · '+progress(),true);
          }else dispatch();
        }
        worker.onerror=()=>finish('Worker failed');
        worker.onmessage=({data})=>{if(data.type==='complete')complete(data);else{activeCycles.set(worker,data.cycles);updateCycles()}};
        dispatch();
      }
`+s.slice(end).replace('start(Number(button.dataset.batch))','start('+c.jobs+')');
}
function client(c){
 const q=s=>document.querySelector(s);
 async function report(r){await fetch('/result?r='+encodeURIComponent(JSON.stringify(r)));location.replace('/index.html?next='+Date.now())}
 try{
  q('[data-population="'+c.size+'"]').click();
  const status=q('#batch-status'),gaps=[],longs=[];
  window.assisted=0;
  const observer=new PerformanceObserver(list=>longs.push(...list.getEntries().map(e=>e.duration)));
  observer.observe({type:'longtask'});
  const watch=new MutationObserver(()=>{
    if(!q('#batch-stop').hidden)return;
    const end=performance.now();
    watch.disconnect();
    if(!status.textContent.startsWith('Batch complete')||parseInt(q('#session-total').textContent)!==c.jobs)return report({error:status.textContent});
    gaps.push(end-last);
    clearInterval(heartbeat);
    setTimeout(()=>{
      gaps.sort((a,b)=>a-b);
      report({ms:Math.round(end-start),cycles:parseInt(q('#batch-cycle-count').textContent.replaceAll(',','')),signature:window.signature,
       assisted:window.assisted,p95:+gaps[Math.ceil(.95*gaps.length)-1].toFixed(1),max:+gaps.at(-1).toFixed(1),long:longs.length,cpus:navigator.hardwareConcurrency});
    },50);
  });
  watch.observe(status,{childList:true});
  let last=performance.now();
  const heartbeat=setInterval(()=>{const now=performance.now();gaps.push(now-last);last=now},16);
  const start=performance.now();
  document.querySelectorAll("[data-batch]")[1].click();
 }catch(e){report({error:e.message})}
}
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/result'){
  const payload=JSON.parse(url.searchParams.get('r'));
  console.log(JSON.stringify({...trials[next],...payload}));
  res.end('ok');
  if(payload.error || ++next===trials.length)done();
  return;
 }
 const path=url.pathname.slice(1);
 if(!/^(index.html|(js|css|assets)\/[a-z0-9.-]+)$/.test(path)){res.writeHead(404);res.end();return}
 const c=trials[next];
 try{
 let data=readFileSync(path,'utf8');
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Type',({js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml'})[path.split('.').at(-1)]);
 if(path==='js/stat-center.js')data=instrumentStat(data,c);
 if(!c.sequence && path==='js/batch-worker.js')data=data.replace('replay = createReplay(', 'self.testCap=data.cap;Math.random=('+random.toString()+')(data.seed);replay = createReplay(').replace('world.runCycle(false);','world.runCycle(false);if(self.testCap && world.cycle>=self.testCap)world.endReached=true;').replace('type: "complete",','type: "complete", alive:world.livingCount,');
 if(path==='index.html'){
 clearTimeout(timer);timer=setTimeout(()=>{console.error('guard',next);done()},90000);
 data=data.replace('</body>','<script type="module">('+client.toString()+')('+JSON.stringify(c)+')</script></body>');
 }
 res.end(data);
 }catch(e){console.error(e.message);res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
chrome=spawn(chromePath,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+mkdtempSync(join(tmpdir(),'oobs-perf-')),'http://127.0.0.1:'+server.address().port+'/index.html'],{stdio:'ignore'});
