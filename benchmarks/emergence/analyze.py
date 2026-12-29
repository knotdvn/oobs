"""Summarize action observations, rule coverage, matched worlds and independent series."""
from pathlib import Path
from collections import Counter
from statistics import mean,median,stdev
from math import sqrt,perm
import json,csv,gzip,sys
root=Path(__file__).resolve().parent
preview='--preview' in sys.argv
def read(name):
    path=root/(name+'.jsonl')
    if path.exists():
        return list(map(json.loads,path.read_text().splitlines()))
    with gzip.open(str(path)+'.gz','rt') as f: return list(map(json.loads,f))
def writecsv(name,rows):
    if preview:return
    with (root/(name+'.csv')).open('w',newline='') as f:
        c=csv.DictWriter(f,fieldnames=list(rows[0]))
        c.writeheader();c.writerows(rows)
def ci(x,critical=1.96):
    avg=mean(x)
    half=critical*stdev(x)/sqrt(len(x)) if len(x)>1 else 0
    return [avg,avg-half,avg+half]
worlds=sorted(read('worlds'),key=lambda x:x['seed'])
pilot=sorted(read('pilot'),key=lambda x:x['seed'])
series=sorted(read('series'),key=lambda x:x['line'])
if not preview:
    assert {x['seed'] for x in worlds}=={n*10000+i for n in (12,120,1200) for i in range(1,1001)}
    assert [x['seed'] for x in pilot]==list(range(1200001,1200501))
    assert [x['line'] for x in series]==list(range(1,21))
    assert len(worlds)==3000 and all(len(x['runs'])==25 for x in series)
byseed={x['seed']:x for x in worlds}
nums=[k for k in worlds[0] if k not in ('orders','winners','n','seed')]
writecsv('worlds',[{k:x[k] for k in ['n','seed']+nums} for x in worlds])
code=['Settle Away','Recall Food','Stay Home','Build Home','Return Home','Deposit at Home','Withdraw from Home','Feed from Storage','Forage and Storage','Create Offspring','Fight','Seek Food','Seek Oob']
total_orders=sum(perm(13,d) for d in range(1,14))
summary={'sizes':{},'orders':total_orders,'codes':code}
allorders=Counter()
# Compare initial order presence with final qualification, one entry per distinct order per world.
# Compare orientations only within worlds where both rules occur in an order.
def properties(s):
    yield 'all'
    yield 'first:'+s[0]
    for k in 'ABCDEFGHIJKLM':
        yield ('has:' if k in s else 'no:')+k
    for a,b in ['KJ','HJ','EL','LI','IH','LJ','DJ','FL','IM']:
        if a in s and b in s: yield a+b if s.index(a)<s.index(b) else b+a
    if all(k in s for k in 'DEFI'):
        yield 'kit'
        if 'G' in s and 'H' in s:yield 'full'
    else:yield 'noKit'
def coverage(orders):
    hist=Counter(orders.values())
    depth=Counter(len(o) for o in orders)
    draws=Counter()
    for k,v in orders.items():draws[len(k)]+=v
    return dict(unique=len(orders),single=hist[1],ten=sum(v for k,v in hist.items() if k>=10),at100=sum(v for k,v in hist.items() if k>=100),depth=[[d,draws[d],depth[d],perm(13,d)] for d in range(1,14)])
features=[]
for n in [12,120,1200]:
    sample=[x for x in worlds if x['n']==n]
    agg={k:sum(x[k] for x in sample) for k in nums}
    occ={k:sum(x[k]>0 for x in sample) for k in nums}
    a={'sums':agg,'worlds':occ,'count':len(sample),'median':median(x['cycles'] for x in sample)}
    orders=Counter()
    selected=Counter()
    sets=Counter()
    for x in sample:
        start=x['orders'].split()
        wins=x['winners'].split()
        assert len(start)==n and len(wins)==len(set(wins))=={12:1,120:12,1200:120}[n]
        assert set(wins)<=set(start) and x['stock']==x['deposit']-x['withdrawn']
        orders.update(start)
        sets.update(set(start))
        selected.update(wins)
    allorders.update(orders)
    a.update(coverage(orders))
    a['slots']=sum(sets.values())
    a['rates']={}
    for group,subset in [('early',sample[:500]),('late',sample[500:])]:
        if not subset:continue
        hits=Counter();entries=Counter()
        for x in subset:
            for k in set(x['orders'].split()):entries.update(properties(k))
            for k in x['winners'].split():hits.update(properties(k))
        a['rates'][group]={k:[entries[k],hits[k]] for k in sorted(entries)}
        for k,(e,h) in a['rates'][group].items():
            features.append(dict(size=n,half=group,feature=k,entered=e,qualified=h,rate=h/e))
    summary['sizes'][n]=a
    print(n,len(sample),a['unique'],a['median'],agg['trips'],agg['paid'],agg['shared'])
writecsv('priority',features)
summary['coverage']=coverage(allorders)
summary['prefix']=[]
for d in range(1,6):
    pref=Counter()
    for k,v in allorders.items():
        if len(k)>=d:pref[k[:d]]+=v
    summary['prefix'].append([d,perm(13,d),len(pref),sum(x>=30 for x in pref.values()),median(pref.values())])
for row in pilot:
    for arm in ['base','sequence']:
        vals=row[arm]
        vals['mealPerCycle']=vals['mealGain']/vals['cycles']
metrics=[k for k in pilot[0]['base'] if k not in ['paths','overrides']]
for p in pilot:
    if p['seed'] not in byseed and preview:continue
    obs=byseed[p['seed']]
    for k in ('cycles','kills','deposit','shared','homeMeals'):
        assert p['base'][k]==obs['paid' if k=='homeMeals' else k],(p['seed'],k)
    if not p['sequence']['changed']:
        assert p['base']['cycles']==p['sequence']['cycles']
summary['pilot']={}
for k in metrics:
    old=[p['base'][k] for p in pilot]
    new=[p['sequence'][k] for p in pilot]
    summary['pilot'][k]=[sum(old),sum(new),*ci([b-a for a,b in zip(old,new)])]
summary['changed']=sum(p['sequence']['changed']>0 for p in pilot)
writecsv('paired',[dict(seed=p['seed'],**{arm+'_'+k:p[arm][k] for arm in ('base','sequence') for k in metrics}) for p in pilot])
for name,arm in [('paths','base'),('overrides','sequence')]:
    parts=[]
    for sub in (pilot[:250],pilot[250:]):
        ct=Counter()
        for p in sub:ct.update(p[arm][name])
        parts.append(ct)
    summary[name]=[[k,v,parts[1][k]] for k,v in parts[0].most_common()]
def block(x,k,lo,hi):
    return mean(r[k] for r in x['runs'][lo:hi])
summary['series']={}
for k in series[0]['runs'][0]:
    start=[block(x,k,0,5) for x in series]
    end=[block(x,k,20,25) for x in series]
    summary['series'][k]=[mean(start),mean(end),*ci([b-a for a,b in zip(start,end)],2.093)]
writecsv('lineages',[dict(line=x['line'],**r) for x in series for r in x['runs']])
priority={r['seed']:r['priority'] for r in read('priority-test')}
for vals in priority.values():
    vals['mealPerCycle']=vals['mealGain']/vals['cycles']
holdout=[p for p in pilot if p['seed'] in priority]
if not preview:assert [p['seed'] for p in holdout]==list(range(1200251,1200501))
summary['holdout']={}
for k in metrics:
    a=[p['base'][k] for p in holdout]
    b=[p['sequence'][k] for p in holdout]
    c=[priority[p['seed']][k] for p in holdout]
    delta=lambda x,y:ci([v-u for u,v in zip(x,y)])
    summary['holdout'][k]=[sum(a),sum(b),sum(c),*delta(a,b),*delta(a,c),*delta(c,b)]
writecsv('priority-control',[dict(seed=seed,**{k:priority[seed][k] for k in metrics}) for seed in sorted(priority)])
summary['generation']=[{k:mean(x['runs'][t][k] for x in series) for k in series[0]['runs'][0]} for t in range(25)]
(root/('preview.json' if preview else 'summary.json')).write_text(json.dumps(summary,indent=1))
