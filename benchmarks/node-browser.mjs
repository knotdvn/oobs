// Compare the actual browser batch worker to Node on identical fresh seeds.
// Run locally with Node 24 and Chrome. CHROME can override the executable.
import {runBatch} from "../node/batch.mjs";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {isDeepStrictEqual} from "node:util";
const cases = [{size:12,runs:12,workers:4,seasonal:true},{size:120,runs:24,workers:8},{size:1200,runs:1,workers:1}];
const profile=mkdtempSync(join(tmpdir(),"oobs-parity-"));
async function browserRun(config){
 const {size,runs,workers,seasonal}=config;
 const results=[];
 const start=performance.now();
 await Promise.all(Array.from({length:workers},(_,lane)=>new Promise((resolve,reject)=>{
   const w=new Worker('/js/batch-worker.js',{type:'module'});
   let i=lane;
   const send=()=>w.postMessage({replaySeed:1234+i,population:String(size),cornerFoodEnabled:!!seasonal});
   w.onerror=e=>reject(Error(e.message));
   w.onmessage=({data})=>{
     if(data.type!=='complete')return;
     results[i]=data.result;
     i+=workers;
     if(i<runs)send();
     else{w.terminate();resolve()}
   };
   send();
 })));
 return {results,seconds:(performance.now()-start)/1000};
}
let receive;
const server=createServer((req,res)=>{
 if(req.url==='/result' && req.method==='POST'){
  let body='';req.on('data',x=>body+=x);req.on('end',()=>{res.end('ok');receive(JSON.parse(body))});return;
 }
 if(req.url.startsWith('/?')){
  const config=cases[Number(req.url.slice(2))];
  res.setHeader('Content-Type','text/html');
  res.end(`<script type="module">(${browserRun})(${JSON.stringify(config)}).catch(e=>({error:e.message})).then(x=>fetch('/result',{method:'POST',body:JSON.stringify(x)}))</script>`);return;
 }
 res.setHeader('Content-Type','text/javascript');
 if(/^\/(js\/[a-z-]+\.js|node\/engine\.mjs)$/.test(req.url))return res.end(readFileSync(new URL('..'+req.url,import.meta.url)));
 res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try {
 for(const [i,c] of cases.entries()){
  const results=[];
  const stats=await runBatch({...c,mode:'fresh',seed:1234,full:true,onResult:r=>results[r.run-1]=r.result});
  let timer;
  const output=new Promise((resolve,reject)=>{
   receive=resolve;timer=setTimeout(()=>reject(Error('Browser timeout')),120000);
  });
  const browser=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
   ['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--user-data-dir='+join(profile,String(i)),'http://127.0.0.1:'+server.address().port+'/?'+i],{stdio:'ignore'});
  browser.on('error',e=>receive({error:e.message}));
  try {
   const web=await output;
   if(web.error)throw Error(web.error);
   const match=results.filter((r,j)=>isDeepStrictEqual(JSON.parse(JSON.stringify(r)),web.results[j])).length;
   console.log({...c,match,nodeSeconds:stats.seconds,chromeSeconds:web.seconds,
    sameCycles:results.filter((r,j)=>r.entrants.cycles===web.results[j].entrants.cycles).length});
   if(match!==c.runs)process.exitCode=1;
  }finally{
   clearTimeout(timer);
   if(browser.pid && browser.exitCode===null)await new Promise(resolve=>{browser.once('exit',resolve);browser.kill()});
   rmSync(join(profile,String(i)),{recursive:true,force:true,maxRetries:3});
  }
 }
}finally{server.close();server.closeAllConnections();rmSync(profile,{recursive:true,force:true})}
