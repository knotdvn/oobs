"""Build a self-contained browser report with no external assets."""
import json,sys
from pathlib import Path
from html import escape
root=Path(__file__).resolve().parent
preview='--preview' in sys.argv
s=json.loads((root/('preview.json' if preview else 'summary.json')).read_text())
sizes=list(s['sizes'].values())
def f(v,p=0):return f'{v:,.{p}f}'
def pct(v,p=1):return f(v*100,p)+'%'
def diff(v,p=2):return ('+' if v>0 else '')+f(v,p)
def interval(t,p=2,scale=1):return f'{diff(t[0]*scale,p)} [{diff(t[1]*scale,p)}, {diff(t[2]*scale,p)}]'
def table(cols,rows):
    return '<div class="scroll"><table><thead><tr>'+''.join('<th>'+a+'</th>' for a in cols)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+str(v)+'</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table></div>'
def compare(rows):
    return table(['Founders','12','120','1,200'],[[label]+[fn(x,x['sums'],x['worlds'],x['count'],n) for n,x in zip([12,120,1200],sizes)] for label,fn in rows])
def bar(r):
    return f'<div class="bar"><i style="width:{100*r:.3f}%"></i></div>'+pct(r)
def get(a,k):return a['sums'][k]
def total(k):return sum(get(a,k) for a in sizes)
def rate(x,k,half):
    n,w=x['rates'][half][k]
    return w/n
p=s['pilot'];h=s['holdout'];g=s['series'];c=s['coverage']
def change(k):return diff(100*(p[k][1]/p[k][0]-1),1)+'%'
def pair(k):return pct(p[k][1]/p[k][0]-1)
def block(k):return [f(g[k][0]/12,2),f(g[k][1]/12,2),interval(g[k][2:],2,1/12)]
def pctblock(k):return [pct(g[k][0]/12),pct(g[k][1]/12),interval(g[k][2:],1,100/12)]
base=120*500
def handoff(k):return [f(x/250,3) for x in h[k][:3]]
def line(k,color):
    return '<polyline fill="none" stroke="'+color+'" stroke-width="3" stroke-linejoin="round" points="'+' '.join(f'{40+i*30},{200-r[k]*15:.2f}' for i,r in enumerate(s['generation']))+'"/>'
def patterns():
    names={'store-food':'Store','seek-food':'Seek Food','explore':'Explore','build-home':'Build','deposit-home':'Deposit','return-home':'Return','eat-stored':'Eat stored','approach-oob':'Seek Oob'}
    return table(['Three consecutive actions¹','First 250','Next 250'],[[' → '.join(names.get(t,t) for t in k.split('/')),f(a),f(b)] for k,a,b in s['paths'][:5]])
def outcomes(k,name,dec=2):
    v=p[k]
    return [name,f(v[0]/500,dec),f(v[1]/500,dec),change(k),interval(v[2:],dec)]
def simple(k,name,dec=2):
    v=h[k]
    return [name,*[f(q/250,dec) for q in v[:3]],interval(v[6:9],dec),interval(v[9:],dec)]
def nofight():
    return pct(g['noFightKill'][1]/g['kills'][1])
def rules():
    return table(['Order feature','12','120','1,200'],[[label]+[pct(rate(x,key,'late')) for x in sizes] for label,key in [
        ('All distinct orders','all'),('Seek Food first','first:L'),('Feed from Storage first','first:H'),('Create Offspring first','first:J'),
        ('Fight before Create Offspring','KJ'),('Create Offspring before Fight','JK'),
        ('Feed from Storage before Create Offspring','HJ'),('Create Offspring before Feed from Storage','JH'),
        ('All four delivery rules','kit'),('Missing a delivery rule','noKit')]])
def data():
    return compare([
        ('Completed worlds',lambda a,t,o,m,n:f(m)),
        ('Median cycles',lambda a,t,o,m,n:f(a['median'],1)),
        ('Living Oobs at finish, mean',lambda a,t,o,m,n:f(t['alive']/m,1)),
        ('Newborns, including dormant',lambda a,t,o,m,n:f(t['born'])),
        ('Homes built',lambda a,t,o,m,n:f(t['homes'])),
        ('Separate settlements',lambda a,t,o,m,n:f(t['branches'])),
        ('Oobs using Recall Food',lambda a,t,o,m,n:f(t['recall'])),
        ('Oobs using Stay Home',lambda a,t,o,m,n:f(t['stay'])),
        ('Founders with four delivery rules',lambda a,t,o,m,n:pct(t['capable']/m/n)),
        ('Founders with all six food-loop rules',lambda a,t,o,m,n:pct(t['fullKit']/m/n)),
        ('Deposit portions',lambda a,t,o,m,n:f(t['deposit'])),
        ('Withdrawn portions',lambda a,t,o,m,n:f(t['withdrawn'])),
        ('Still at home at finish',lambda a,t,o,m,n:pct(t['stock']/t['deposit'])),
        ('Home meals',lambda a,t,o,m,n:f(t['paid'])),
        ('Home meals from another Oob',lambda a,t,o,m,n:f(t['shared'])),
        ('All meals',lambda a,t,o,m,n:f(t['meals'])),
        ('Home share of all meals',lambda a,t,o,m,n:pct(t['paid']/t['meals'],2)),
        ('Couriers',lambda a,t,o,m,n:f(t['couriers'])),
        ('Repeat couriers',lambda a,t,o,m,n:f(t['repeat'])),
        ('Couriers who also ate from home',lambda a,t,o,m,n:f(t['chain'])),
        ('Qualifiers with a kill',lambda a,t,o,m,n:pct(t['wonKills']/t['wonSeed'])),
        ('Qualifiers who ate from home',lambda a,t,o,m,n:pct(t['wonMeals']/t['wonSeed']))])
style="""
*{box-sizing:border-box}body{margin:0;color:#192e2b;background:#f6f5ee;font:16px/1.52 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main,header>div{max-width:1010px;margin:auto;padding:26px 32px}header{background:#103d39;color:#f9f8ef;border-bottom:7px solid #f5cc58}
nav,.tag,small{font:700 12px/1.4 ui-monospace,monospace;letter-spacing:.09em;text-transform:uppercase}
nav{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;color:#a6ecce}h1,h2,h3{line-height:1.12;letter-spacing:-.035em}
h1{font-size:clamp(32px,5vw,54px);margin:28px 0 16px;max-width:800px}h2{font-size:clamp(25px,4vw,34px);margin:6px 0 12px}
h3{font-size:21px;margin:24px 0 10px}p{max-width:82ch;margin:10px 0 16px}header p{color:#e2eee6;font-size:18px}
section{padding:24px 0 30px;border-bottom:1px solid #becac3}.tag{color:#217060}.stats,.track{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.stats>div{background:#1d514b;padding:14px;border-radius:10px;color:#fff}.stats b{display:block;font-size:30px;color:#ffda69}
.scroll{overflow:auto;margin:14px 0;border:1px solid #c9d6c9;border-radius:10px}
table{width:100%;font-size:14px;border-collapse:collapse;text-align:right;background:#fffefa}
th,td{padding:9px 12px;border-bottom:1px solid #e2e9df;white-space:nowrap}th{background:#e2ede4;color:#204b42}tr:last-child td{border:0}
th:first-child,td:first-child{text-align:left;font-weight:650;white-space:normal;min-width:146px}tr:hover td{background:#fff3cb}
.bar{overflow:hidden;display:inline-block;vertical-align:middle;width:52%;height:9px;background:#e2e9df;margin-right:8px;border-radius:2px}.bar i{display:block;height:100%;background:#217866}
.note,aside{font-size:14px;color:#445b53}aside{border-left:4px solid #dbad27;padding:12px 16px;background:#fff3cf;color:#383a25;margin:15px 0}
.track{grid-template-columns:repeat(4,1fr);gap:0;border-top:3px solid #237562;margin:20px 0 10px}.track div{padding:12px 12px 0 0}
.track strong{display:block;color:#15644f}.track div:before{content:'';display:block;background:#237562;border-radius:50%;width:13px;height:13px;margin:-20px 0 10px}
details{margin:14px 0}summary{cursor:pointer;color:#196450;font-weight:700}li{margin:.5em 0}svg{width:100%;max-width:810px;display:block}
@media(max-width:650px){main,header>div{padding:18px 14px}.stats{grid-template-columns:1fr}.stats b{font-size:23px}.track{grid-template-columns:1fr 1fr;border:none;gap:20px}.track div{border-top:2px solid #237562}.bar{display:none}}
@media print{body{background:white;font-size:11px}header{background:white;color:#103d39}header p,nav{color:#103d39;font-size:12px}header>div,main{padding:0}h1{font-size:30px}h2{font-size:21px}section{padding:12px 0}.scroll{overflow:visible}table,.note,aside{font-size:10px}td,th{padding:4px}.stats b{font-size:18px}.stats>div{padding:8px}.scroll,svg,.track,aside{break-inside:avoid}h2,h3{break-after:avoid}*{print-color-adjust:exact}}
"""
doc=f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Oobs · Does a home pay off? | Attempt 5.4</title><style>{style}</style>
<header><div><nav><span>Oobs / Field study 05.4</span><span>3,000 fresh worlds · 20 seed histories · 2 experiments</span></nav>
<h1>Oobs feed their relatives. Does it help them survive?</h1>
<p>We found repeated foraging trips and food transfers across generations, but no clear survival benefit from the tested plans. Giving a loaded Oob priority to return home produced more deliveries and more home meals than a 60-cycle commitment.</p>
<div class="stats"><div><b>1,332,000</b>random founders in the baseline</div><div><b>{f(total('shared'))}</b>home meals supplied by another Oob</div><div><b>{change('trips')}</b>verified trips in the sequence pilot</div></div></div></header>
<main>
<section><span class="tag">01 / An observed handoff</span><h2>One portion fed a relative 229 cycles after delivery</h2>
<p>In the run with random seed 1,200,004, Xenlk’s first-generation clone #387 picked up portion #722, 576 pixels from its home. A second-generation family member, #591, later ate that same portion. It went from <strong>32 to 182 vitality</strong>. Another relative ate portion #723 from the same delivery.</p>
<div class="track"><div><strong>244 · Collect</strong>#387 packs the food.</div><div><strong>251 · Return</strong>First homeward action after pickup.</div><div><strong>317 · Deposit</strong>The home takes the portion.</div><div><strong>545–546 · Eat</strong>#591 withdraws it and eats on its next turn.</div></div>
<p class="note">Replay of a 120-founder baseline world. Family membership, private access and food transfers are programmed. A chain of separate decisions across two lifetimes produced this handoff. The trace shows provisioning, without establishing intent or that the meal changed the winner.</p></section>
<section><span class="tag">02 / Incidence and scale</span><h2>More worlds show the behavior when more Oobs have a chance</h2>
<p>Each percentage below is the share of 1,000 fresh worlds with at least one occurrence. The last two rows normalize by founder count and by meals eaten.</p>
{compare([(name,lambda a,t,o,m,n,k=k:bar(o[k]/m)) for k,name in [('branches','Separate settlement'),('trips','Pickup → return → deposit'),('repeat','Same Oob delivers twice'),('chain','Courier also eats from home'),('shared','Different depositor and eater')]]+[('Deliveries per 100 founders',lambda a,t,o,m,n:f(t['trips']*100/m/n,2)),('Home meals / all meals',lambda a,t,o,m,n:pct(t['paid']/t['meals'],2))])}
<p>Across the baseline, {f(total('couriers'))} Oobs made a tracked delivery. {f(total('repeat'))} of them ({pct(total('repeat')/total('couriers'))}) repeated it. A bigger world offers more possible couriers. Its stopping point, population density near the starting edge and available time also differ.</p>
<aside><strong>Stock is a weak success metric.</strong> At finish, {pct(total('stock')/total('deposit'))} of deposited portions were still at home. Some may be usable if the world continues. Track meals and realized vitality as well as deliveries.</aside>
<details><summary>See counts, eligibility, nutrition and qualifying Oobs by size</summary>{data()}</details>
<p class="note">A baseline delivery requires a successful pickup with a home, a subsequent Return Home action carrying food and a deposit at that home by the same Oob, without an empty pack between them. Other actions can intervene. This is a behavior count, not proof of the identity of a particular item. The experiment below uses stricter item tracking.</p></section>
<section><span class="tag">03 / Selection over time</span><h2>Defense stands out more clearly than home use</h2>
<p>In 20 independent seed histories of 25 worlds each, the last five runs averaged {f(g['returning'][1],2)} returning representatives out of 12. Among qualifiers with a kill in that period, <strong>{nofight()} lacked Fight</strong>. The engine awards a kill and up to 400 vitality to a defender when a blocked attack kills its attacker through recoil.</p>
<svg viewBox="0 0 800 235" role="img" aria-label="Average number of qualifiers with a kill, a home or a home meal per seeded run, from generation 1 to 25">
{''.join(f'<path d="M40 {200-i*15}H760" stroke="#c7d4cc"/><text x="10" y="{205-i*15}" font-size="14">{i}</text>' for i in [0,3,6,9,12])}
{line('kills','#8c4520')}{line('home','#116b59')}{line('ate','#64469a')}
{''.join(f'<text x="{40+i*30}" y="224" text-anchor="middle" font-size="14">{i+1}</text>' for i in [0,4,9,14,19,24])}</svg>
<p class="note"><b style="color:#8c4520">● At least one kill</b> &nbsp; <b style="color:#116b59">● Has a home</b> &nbsp; <b style="color:#64469a">● Ate from home</b> &nbsp; Mean out of 12 qualifiers by run. Categories can overlap.</p>
{table(['Among qualifiers','Runs 1–5','Runs 21–25','Change [95% interval]'],[[name,*block(k)] for k,name in [('defense','Mean defense'),('attack','Mean attack'),('depth','Optional rules')]]+[[name,*pctblock(k)] for k,name in [('home','Has home'),('depositors','Deposited'),('ate','Ate from home'),('kills','Credited with a kill')]])}
<p class="note">Percentage changes in this table are percentage points. Intervals use the 20 independent histories as the units. Each run after the first imports 12 representatives and randomizes 108 slots. Repeated wins can concentrate inherited traits. This is selection under current rules, with no mutation or learning.</p>
<p>In the last five runs, {pct(g["home"][1]/12)} of representatives had a home and {pct(g["ate"][1]/12)} had eaten from one. The change in home eating across runs remains uncertain. A separate test holding defense fixed while changing the recoil reward could distinguish defensive survival from the benefit of kill recovery. Killing can reflect defense, so recording kills alone cannot identify hunting.</p>
</section>
<section><span class="tag">04 / Sample adequacy</span><h2>Enough for short patterns. Far too few for exact orders.</h2>
<p>An Oob draws 1–13 of the 13 optional rules, without repeats. Only Forage and Feed and Explore are fixed at the end. Summing 13! / (13 − d)! for depths 1–13 gives <strong>{f(s['orders'])} possible orders</strong>, before numeric traits. We saw {f(c['unique'])} different orders ({pct(c['unique']/s['orders'],4)}). {pct(c['single']/c['unique'])} of the observed orders appeared only once.</p>
{table(['Prefix length','Possible','Seen','Seen ≥30 times','Median draws¹'],[[f(v) for v in row] for row in s['prefix']])}
<p class="note">¹ Median among observed prefixes. Only founders deep enough to have the prefix count. Thirty is a descriptive screen, not a significance threshold. Clones and inherited winners are excluded from coverage.</p>
<p><b>Use two or three leading priorities for discovery.</b> The median observed three-rule prefix appeared {f(s['prefix'][2][4])} times, versus {f(s['prefix'][4][4])} for five. Splitting further by world size, traits and winner status quickly thins the evidence.</p>
<p>Depth is sampled uniformly, so a specific one-rule order has probability 1/169. A specific full-length order has probability 1/(13 × 13!). That is roughly <strong>81 billion random founders for one expected sighting</strong> of a chosen full order. For a targeted comparison, generate the orders deliberately and vary traits, opponents and starting positions.</p>
<details><summary>Exact order coverage at each depth</summary>{table(['Depth','Random draws','Distinct seen','Possible','Coverage'],[[d,f(n),f(u),f(pos),pct(u/pos,5)] for d,n,u,pos in c['depth']])}</details>
<h3>Which orders reach the finish?</h3>
<p>In the second half of each baseline sample, compare occupied rule orders with orders still alive at the cutoff. Repeated copies of the same order count once per world. A pair can occur anywhere in the order.</p>
{rules()}
<p class="note">These descriptive rates can reflect depth, duplicates, trait combinations, other rules and opponents. The four delivery rules are Build Home, Forage and Storage, Return Home and Deposit at Home. The six-rule set adds Withdraw from Home and Feed from Storage. Availability is distinct from execution.</p>
</section>
"""
doc+=f"""
<section><span class="tag">05 / Derive a candidate</span><h2>Which action gets in the way?</h2>
<p>The most common three-action pattern ending in a deposit in the first 250 baseline replays was <b>Store → Return → Deposit</b>. It also led in the next 250. Use that pattern to define a candidate plan, then test it against the existing rules.</p>
{patterns()}
<p class="note">¹ For each actor, collapse consecutive repeats of the same rule before counting triples ending in a deposit. These are rule selections, so even a failed pickup can appear. The next tests count verified transfers separately.</p>
<h3>Test A · Commit for up to 60 cycles</h3>
<p>After an away pickup reaches the return load, prioritize Return Home and then Deposit at Home. Stop on hunger, a selected fight, a full or changed home, an invalid step, completion or timeout. The Oob needs all four delivery rules and keeps its movement, costs and one action per cycle. There is no free teleport or transfer.</p>
{table(['Mean per world · 500 pairs','Normal','Sequence','Relative','Change [95% interval]'],[outcomes(k,l,d) for k,l,d in [
('trips','Verified deliveries',2),('repeat','Repeat couriers',2),('deliveredEaten','Delivered portions eaten',2),('homeMeals','All home meals',3),('shared','Shared meals',3),('mealGain','Meal vitality gained',0),('mealPerCycle','Meal vitality per cycle',1),('winnersKit','Qualifiers with delivery rules',2),('cycles','Cycles to cutoff',1)]])}
<p>The sequence changed at least one action in {s["changed"]} of 500 matched worlds. It completed {f(p['success'][1])} of {f(p['starts'][1])} triggered plans. It increased verified deliveries from {f(p['trips'][0])} to {f(p['trips'][1])}, but the change in <em>all</em> home meals was uncertain. The increase in traced meals exceeded the increase in all home meals. Orders with the four delivery rules took fewer qualifying slots overall. More successful trips did not establish a survival advantage.</p>
<aside><strong>What the sequence interrupted.</strong> In the first 250 pairs, Seek Food and Seek Oob accounted for {pct(sum(z[1] for z in s['overrides'] if z[0] in ('seek-food','approach-oob'))/sum(z[1] for z in s['overrides']))} of changed actions. This suggested a narrower test.</aside>
<h3>Test B · Let a loaded Oob go home before chasing</h3>
<p>On the other 250 world seeds, give an eligible return or deposit priority only when the normal decision would be Seek Food or Seek Oob and a nonhungry Oob has reached its load. Recheck every turn. No new memory is needed. As in Test A, only Oobs with the four delivery rules are eligible.</p>
{table(['Mean per world · 250 pairs','Normal','60 cycles','Priority','Priority − normal [95%]','60 cycles − priority [95%]'],[simple(k,l,d) for k,l,d in [
('trips','Verified deliveries',2),('repeat','Repeat couriers',2),('deliveredEaten','Delivered portions eaten',2),('homeMeals','Home meals',2),('shared','Shared meals',2),('mealGain','Meal vitality gained',0),('mealPerCycle','Meal vitality per cycle',1),('winnersKit','Qualifiers with delivery rules',2),('cycles','Cycles to cutoff',1)]])}
<p>Priority produced <strong>{f(h['trips'][2])} verified deliveries versus {f(h['trips'][0])}</strong> under ordinary selection and {f(h['trips'][1])} under the sequence. Home meals increased from {f(h['homeMeals'][0])} to {f(h['homeMeals'][2])}. Yet total vitality from meals fell by {pct(1-h['mealGain'][2]/h['mealGain'][0],1)} per world. The worlds also finished sooner on average. The per-cycle row averages each world’s total meal gain divided by its duration. Neither measure controls for the number of Oobs alive on each turn.</p>
<p class="note">Priority can trigger more often than the 60-cycle plan, including after interrupted journeys. This compares two concrete policies. It does not isolate memory as the sole difference. The priority variant used only seeds 251–500 of the matched study. The choice of which rules to override came from the first 250. This was exploratory.</p></section>
<section><span class="tag">06 / Decision</span><h2>Test what a meal buys the family</h2>
<ol>
<li><strong>Try the priority change as an experiment.</strong> It achieved the most deliveries and home meals here. Keep it optional until it also improves a goal that matters to the family. For example, count living descendants at a fixed cycle and vitality restored per 1,000 active Oob turns.</li>
<li><strong>Track what happens after delivery.</strong> Count withdrawals, meals by relatives, stock stranded after the last resident dies, and deaths with edible food nearby. A 300-vitality fresh piece becomes a 200-vitality stored portion. A kill can restore up to 400. Storing food has a real opportunity cost.</li>
<li><strong>Curate a small set of interruptible plans.</strong> Try “withdraw → eat when eligible” and “recall → seek → collect”. Each needs a target, eligibility test, success event, timeout and an escape for hunger, combat or stale memory. Keep current order selection as the fallback. Avoid adding every plan as a new independent rule.</li>
<li><strong>Mine actual paths before promoting a plan.</strong> Collapse repeated movement, distinguish selected from successful actions, and require multiple independent worlds. Freeze candidates on one set of seeds. Compare against a simpler priority change on new seeds, with matched traits and opponents. Track failure as well as completion.</li>
</ol></section>
<section class="note"><span class="tag">Methods and limits</span>
<p>Attempt 5.4 engine, headless Node using the same world, movement and rule code as the site. Seasonal deposits off. Each baseline world draws new founders and runs to the ordinary batch cutoff, without truncation or carryover. The 12, 120 and 1,200 sizes stop at 1, 12 and 120 distinct orders respectively. A qualifying order supplies its oldest living representative. All qualifying orders reached the expected cutoff in these runs. A clone can qualify. A living family can have several Oobs at finish.</p>
<p>Totals include 3,000 baseline worlds, 500 additional seeded worlds in 20 histories, 500 sequence variants and 250 priority variants. The 500 normal runs in the paired study replay baseline seeds and are counted once. Each intervention starts with the same seeded world and random stream as its control. Random choices diverge after behavior changes. Session rankings and batch display timing do not affect these runs.</p>
<p>Both tests track each carried portion in first-in-first-out order. A verified delivery is a deposit containing at least one piece successfully gathered away from that same home, carried on a Return Home turn and then deposited. Delivered portions eaten count only those traced through withdrawal to consumption. All home meals include other deposits. Shared meals require a different depositor and eater. Re-deposits count as new transfers. Food released at death becomes a new ground pickup. Checks reconcile stock and meals and match all 500 replays on cycles, kills, deposits, home meals and shared meals.</p>
<p>Intervals are approximate, unadjusted paired 95% intervals across world seeds (mean difference ± 1.96 standard errors) or 20 history differences (± 2.093 standard errors). Treat marginal results as exploratory. The series comparison includes unseeded run 1. The experiments cover 120 founders only. World length reflects the cutoff, not individual lifespan. No production rule changes were made.</p></section>
</main></html>"""
(root/('preview.html' if preview else 'report.html')).write_text(doc)
