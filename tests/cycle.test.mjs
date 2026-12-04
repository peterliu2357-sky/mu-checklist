import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {cycleSignals,cycleSignalRefs,cycleRules,ruleReading,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,cycleLayout}=createRequire(import.meta.url)('../lib/monitor-core.js');
const row=(id,current,extra={})=>({id,label:id,current,previous:null,unit:'USD',source_ids:['x'],evidence_type:'direct',...extra});
const doc=(metrics,series={})=>({metrics:metrics.map(([id,rows])=>({id,category:'industry',rows})),series});

test('the signal row lists only back-tested rows that exist, with their measured lead',()=>{
  const d=doc([['demand',[row('korea_semi_exports',60295,{unit:'USDm'}),row('korea_memory_exports',54070,{unit:'USDm'})]],['inventory',[row('days',129,{unit:'days'})]],['contract',[row('ddr4_spot',46.357)]]]);
  const signals=cycleSignals(d);
  assert.deepEqual(signals.map(s=>`${s.metric.id}.${s.row.id}`),['demand.korea_semi_exports','inventory.days']);
  assert(signals.every(s=>/回测/.test(s.lead)));
  assert.deepEqual(cycleSignals(doc([['inventory',[row('days',null,{evidence_type:'unavailable'})]]])),[]);
});
test('spot premium pairs same-spec rows and skips a missing contract price',()=>{
  const d=doc([['contract',[row('ddr4_spot',46.357,{as_of:'2026-10-20'}),row('ddr4_contract',25,{as_of:'2026-08'}),row('ddr5_spot',60.867)]]]);
  const [p,...rest]=spotPremiums(d);
  assert.equal(rest.length,0);
  assert.equal(p.label,'DDR4 8Gb');
  assert.equal(Math.round(p.premium*10)/10,85.4);
});
test('the inventory ratio divides matching readings and their shared past points',()=>{
  const pts=list=>list.map(([as_of,value])=>({as_of,value,unit:'index'}));
  const d=doc([['supply',[row('korea_ic_inventory',118.7,{unit:'index',as_of:'2026-08'}),row('korea_ic_shipment',138.2,{unit:'index',as_of:'2026-08'})]]],
    {'mu.supply.korea_ic_inventory':pts([['2026-06',97.6],['2026-07',120.1]]),'mu.supply.korea_ic_shipment':pts([['2026-07',117.8]])});
  const r=datedRatio(d,'supply','korea_ic_inventory','korea_ic_shipment');
  assert.equal(r.as_of,'2026-08');
  assert.equal(r.value.toFixed(4),(118.7/138.2).toFixed(4));
  assert.deepEqual(r.history.map(p=>p.as_of),['2026-07']);
  d.metrics[0].rows[1].as_of='2026-07';
  assert.equal(datedRatio(d,'supply','korea_ic_inventory','korea_ic_shipment'),null);
});
test('every signal-row entry passed the saved back-test at both peaks under both re-arm rules',()=>{
  const results=JSON.parse(fs.readFileSync(new URL('../research/cycle-backtest/results.json',import.meta.url)));
  const tested={'demand.korea_semi_exports':'korea_semi_exports','inventory.days':'mu_inventory_days'};
  for(const ref of cycleSignalRefs){
    const r=results.find(x=>x.id===tested[`${ref.metric}.${ref.row}`]);
    assert(r,`${ref.metric}.${ref.row} has no back-test result`);
    for(const rule of ['gm','fresh_gm'])for(const turn of ['2018 峰','2022 峰'])
      assert(r[rule].find(e=>e.turn===turn).lead_months>=3,`${r.id} ${rule} ${turn}`);
  }
});

test('the share-price lead shown on each signal matches the saved back-test',()=>{
  const dir=new URL('../research/cycle-backtest/',import.meta.url),read=f=>JSON.parse(fs.readFileSync(new URL(f,dir)));
  const results=read('results.json'),turns=read('price-turns.json');
  const lead=(id,rule,turn)=>results.find(x=>x.id===id)[rule].find(e=>e.turn===turn).lead_months;
  const ref=row=>cycleSignalRefs.find(r=>r.row===row).priceLead;
  // 韩国半导体出口额: "只早 1–3 个月" under both rules at both price peaks.
  for(const rule of ['px','fresh_px'])for(const turn of ['2018 峰','2022 峰']){const m=lead('korea_semi_exports',rule,turn);assert(m>=1&&m<=3,`${rule} ${turn} ${m}`);}
  assert.match(ref('korea_semi_exports'),/^回测：2018、2022 年.*1–3 个月/);
  // 美光库存天数: 5 months in 2018, half a month in 2022 under the fresh rule.
  assert.deepEqual([lead('mu_inventory_days','fresh_px','2018 峰'),lead('mu_inventory_days','fresh_px','2022 峰')],[5,0.5]);
  assert.match(ref('days'),/^回测：.*5 个月.*半个月/);
  // The note under the signal row: price peaks came 3–5 months before the margin peaks, 16%–23% lower by then.
  const peaks=turns.filter(t=>t.kind==='peak');
  assert.equal(peaks.length,2);
  assert.match(cyclePriceNote,/早 3–5 个月.*低 16%–23%.*不是对股价的判断/);
  // No all-clear is credited against a share-price low unless it was published after the preceding price high.
  for(const r of results)for(const rule of ['px','fresh_px'])for(const e of r[rule])if(/谷/.test(e.turn)&&e.published)assert(e.published>turns[turns.findIndex(t=>t.turn===e.turn)-1].price_turn,`${r.id} ${rule} ${e.turn}`);
  for(const t of peaks){assert(t.months_before_gm_turn>=3&&t.months_before_gm_turn<=5);assert(t.move_to_gm_turn_pct<=-15.5&&t.move_to_gm_turn_pct>=-23.5);}
});

test('the close is compared with its 52-week high only when the quote stores one',()=>{
  assert.equal(priceVsHigh({price:761.1,previous_close:719.5}),null);
  const h=priceVsHigh({price:730.57,high_52w:1213.56,high_52w_date:'2026-06-25'});
  assert.deepEqual([h.date,h.atHigh,h.percent.toFixed(1)],['2026-06-25',false,'-39.8']);
  assert.equal(priceVsHigh({price:900,high_52w:900,high_52w_date:'2026-09-22'}).atHigh,true);
});

test('the warning rule on the page uses the back-test thresholds and reproduces its arithmetic',()=>{
  const results=JSON.parse(fs.readFileSync(new URL('../research/cycle-backtest/results.json',import.meta.url)));
  const tested={'demand.korea_semi_exports':'korea_semi_exports','inventory.days':'mu_inventory_days'};
  for(const [ref,rule] of Object.entries(cycleRules))assert.equal(rule.threshold,results.find(x=>x.id===tested[ref]).threshold,ref);
  assert.deepEqual(Object.keys(cycleRules).sort(),cycleSignalRefs.map(r=>`${r.metric}.${r.row}`).sort());
  const quarters=v=>v.map((value,i)=>({key:`FY${2025+Math.floor(i/4)} Q${i%4+1}`,value}));
  // Micron's reported inventory days through FY2026 Q4: growth of −15.4%, −22.2%, −13.7%, then +4.0%.
  const days=ruleReading(quarters([149,158,139,124,126,123,120,129]),cycleRules['inventory.days']);
  assert.deepEqual([days.state,days.worse,days.growth.map(g=>g.value.toFixed(1))],['peak',2,['-22.2','-13.7','4.0']]);
  // One quarter earlier the rule had not fired: only one worse quarter.
  assert.equal(ruleReading(quarters([149,158,139,124,126,123,120]),cycleRules['inventory.days']).state,'none');
  assert.deepEqual((({state,have,need})=>[state,have,need])(ruleReading(quarters([139,124,126,123,120,129]),cycleRules['inventory.days'])),['insufficient',6,7]);
  const months=(v,start=0)=>v.map((value,i)=>({key:`${2025+Math.floor((i+start)/12)}-${String((i+start)%12+1).padStart(2,'0')}`,value}));
  const rule=cycleRules['demand.korea_semi_exports'];
  // 12 flat months, then growth that keeps slowing: three falls in a row of the 3-month average's year-on-year change.
  const slowing=[...Array(12).fill(100),150,150,150,140,130,120];
  const r=ruleReading(months(slowing),rule);
  assert.deepEqual([r.state,r.worse,r.growth.length],['peak',3,4]);
  assert.equal(r.growth[0].value.toFixed(1),'50.0');
  // Falls that add up to less than the threshold do not fire.
  assert.equal(ruleReading(months([...Array(12).fill(100),150,150,150,149.5,149,148.5]),rule).state,'none');
  // A missing month breaks the run: the rule reports how much unbroken history it has instead of guessing.
  const gap=months(slowing);gap.splice(8,1);
  assert.deepEqual((({state,have,need})=>[state,have,need])(ruleReading(gap,rule)),['insufficient',9,18]);
  assert.equal(ruleReading(months([...Array(12).fill(100),100,100,100,110,120,130]),rule).state,'trough');
  assert.equal(ruleReading(months([...Array(12).fill(100),100,100,100,110,120,130]),rule).holds,true);
  // As in the back-test, a warning stays in force after its condition lapses: 18 months, or until the opposite warning.
  const lapsed=ruleReading(months([...slowing,200]),rule);
  assert.deepEqual([lapsed.state,lapsed.holds,lapsed.since,lapsed.latest],['peak',false,'2026-06',{kind:'peak',key:'2026-06'}]);
  // Each later month is 1.2 times the same month a year before, so growth settles at 20% and no new warning appears.
  const steady=n=>{const v=[...slowing];while(v.length<slowing.length+n)v.push(v.at(-12)*1.2);return v;},flat=n=>ruleReading(months(steady(n)),rule);
  assert.deepEqual([flat(18).state,flat(18).since],['peak','2026-06']);
  assert.deepEqual([flat(19).state,flat(19).since,flat(19).latest.key],['none',null,'2026-06']);
  const turned=ruleReading(months([...slowing,130,150,180,200]),rule);
  assert.deepEqual([turned.state,turned.holds,turned.warnings.map(w=>w.kind)],['trough',true,['peak','trough']]);
  // A condition that never lets up outlives the 18 months: the card must not read "not fired" while it still holds.
  const rising=[100,100,100,100];for(let i=0;i<12;i++)rising.push(rising.at(-4)*(1+0.1*i));
  const relentless=ruleReading(quarters(rising),{step:'quarter',invert:true,threshold:9.9});
  assert.deepEqual([relentless.state,relentless.holds,relentless.warnings.length,relentless.worse>6],['peak',true,1,true]);
  // The latest warning counts, not the first one.
  const twice=ruleReading(months([...slowing,130,150,180,200,150,100,60,40]),rule);
  assert.deepEqual([twice.state,twice.since,twice.warnings.length],['peak','2027-02',3]);
  // The threshold is inclusive and a step must be strictly in one direction.
  // Built on 64 so every growth rate is exact in binary: steps of 12.5 points against a threshold of 25.
  const q=last=>quarters([64,64,64,64,...last]),edge={step:'quarter',invert:true,threshold:25};
  assert.equal(ruleReading(q([64,72,80]),edge).state,'peak');
  assert.equal(ruleReading(q([64,72,79]),edge).state,'none');
  assert.equal(ruleReading(q([64,80,80]),edge).state,'none');
  assert.equal(ruleReading(q([64,56,48]),edge).state,'trough');
  assert.equal(ruleReading(q([64,56,49]),edge).state,'none');
  assert.equal(ruleReading(q([64,56,48]),{...edge,invert:false}).state,'peak');
  // Readings that are not positive numbers break the run instead of producing a growth rate.
  assert.equal(ruleReading(quarters([149,158,0,124,126,123,120,129]),cycleRules['inventory.days']).state,'insufficient');
});
test('each state of the rule is worded so a warning in force is never read as cleared',()=>{
  const quarters=v=>v.map((value,i)=>({key:`FY${2025+Math.floor(i/4)} Q${i%4+1}`,value})),days=cycleRules['inventory.days'];
  assert.deepEqual(ruleText(ruleReading(quarters([149,158,139,124,126,123,120,129]),days)),{tone:'fired',head:'规则读数：已触发见顶预警',
    body:'同比（上升为转弱） −22.2% → −13.7% → +4.0%；已连续转弱 2 季（触发需连续 2 季同向且累计至少 9.9 个百分点）。'});
  // The next quarter no longer meets the condition; the warning of FY2026 Q4 still stands.
  assert.deepEqual(ruleText(ruleReading(quarters([149,158,139,124,126,123,120,129,131]),days)),{tone:'fired',head:'规则读数：见顶预警仍有效（FY2026 Q4 触发）',
    body:'同比（上升为转弱） −13.7% → +4.0% → +4.0%；已连续转好 1 季，本期条件不再成立。按回测，预警自触发起保留 6 季，出现反向信号时提前结束。'});
  assert.deepEqual(ruleText(ruleReading(quarters([139,124,126,123,120,129]),days)),{tone:'pending',head:'规则读数：历史不足',body:'按回测规则需连续 7 季读数，现有 6 季，暂不能判断是否触发。'});
  const months=v=>v.map((value,i)=>({key:`${2025+Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`,value})),exportsRule=cycleRules['demand.korea_semi_exports'];
  const rising=[...Array(12).fill(100),100,100,100,110,120,130];
  assert.deepEqual(ruleText(ruleReading(months(rising),exportsRule)),{tone:'cleared',head:'规则读数：本指标未触发见顶预警，同比仍在走高',
    body:'三个月均值同比 0.0% → +3.3% → +10.0% → +20.0%；已连续转好 3 个月（触发需连续 3 个月同向且累计至少 2.03 个百分点）。'});
  assert.deepEqual(ruleText(ruleReading(months([...Array(12).fill(100),150,150,150,149.5,149,148.5]),exportsRule)),{tone:'quiet',head:'规则读数：未触发',
    body:'三个月均值同比 +50.0% → +49.8% → +49.5% → +49.0%；已连续转弱 3 个月（触发需连续 3 个月同向且累计至少 2.03 个百分点）。'});
  const late=[...Array(12).fill(100),150,150,150,140,130,120];while(late.length<37)late.push(late.at(-12)*1.2);
  assert.equal(ruleText(ruleReading(months([...rising,100]),exportsRule)).head,'规则读数：本指标未触发见顶预警，转好信号仍有效（2026-06 触发）');
  const expired=ruleText(ruleReading(months(late),exportsRule));
  assert.equal(expired.head,'规则读数：未触发（上一次：2026-06 见顶预警，已过期）');
});
test('the signal cards feed the rule the stored history plus the live reading, keyed by period',()=>{
  const point=(key,value,field)=>({[field]:key,value}),values=[149,158,139,124,126,123,120];
  const months=Array.from({length:17},(_,i)=>`${2025+Math.floor((i+5)/12)}-${String((i+5)%12+1).padStart(2,'0')}`);
  const d={financial_period:'FY2026 Q4',series:{'mu.inventory.days':values.map((v,i)=>point(`FY${2025+Math.floor(i/4)} Q${i%4+1}`,v,'financial_period')),
      'mu.demand.korea_semi_exports':months.map((m,i)=>point(m,i<12?100:[150,150,150,140,130][i-12],'as_of'))},
    metrics:[{id:'inventory',category:'business',rows:[row('days',129,{as_of:'2026-08-27'})]},{id:'demand',category:'industry',rows:[row('korea_semi_exports',120,{as_of:'2026-11'})]}]};
  const [exportsCard,daysCard]=cycleSignals(d);
  assert.deepEqual([daysCard.rule.state,daysCard.rule.holds,daysCard.rule.since,daysCard.rule.growth.at(-1).key],['peak',true,'FY2026 Q4','FY2026 Q4']);
  assert.deepEqual([exportsCard.rule.state,exportsCard.rule.since,exportsCard.rule.growth.at(-1).key],['peak','2026-11','2026-11']);
  // Without the live reading neither rule has fired yet.
  const stale=structuredClone(d);stale.metrics[0].rows[0].current=105;stale.metrics[1].rows[0].current=150;
  assert.deepEqual(cycleSignals(stale).map(c=>c.rule.state),['none','none']);
});
test('the page rule fires in the same periods as the saved back-test on the back-test inputs',()=>{
  const dir=new URL('../research/cycle-backtest/',import.meta.url),read=f=>JSON.parse(fs.readFileSync(new URL(f,dir)));
  const results=read('results.json'),expected=id=>{const r=results.find(x=>x.id===id);
    return [...r.fresh_gm.filter(e=>e.warn_month&&e.warn_month>='201501'&&e.warn_month<='202512').map(e=>[e.turn.endsWith('峰')?'peak':'trough',e.warn_month]),...r.fresh_false_alarms].map(([kind,month])=>`${kind} ${month}`).sort();};
  const inRange=w=>w.month>='201501'&&w.month<='202512';
  // Korea semiconductor exports: UN Comtrade HS 8541+8542 by month.
  const trade=read('inputs/comtrade.json'),months=Object.keys(trade).sort().filter(k=>trade[k]['8541']!==undefined&&trade[k]['8542']!==undefined).map(k=>({key:`${k.slice(0,4)}-${k.slice(4)}`,value:(trade[k]['8541']+trade[k]['8542'])/1e6}));
  const exportsRule=ruleReading(months,cycleRules['demand.korea_semi_exports']);
  assert.deepEqual(exportsRule.warnings.map(w=>({...w,month:w.key.replace('-','')})).filter(inRange).map(w=>`${w.kind} ${w.month}`).sort(),expected('korea_semi_exports'));
  // Micron inventory days: consecutive fiscal quarters from SEC XBRL, keyed here by position.
  const quarters=read('inputs/mu_quarters.json').filter(q=>q.inv_days!==null&&q.end>='2010-09'),keyed=quarters.map((q,i)=>({key:`FY${2000+Math.floor(i/4)} Q${i%4+1}`,value:q.inv_days,month:q.end.slice(0,4)+q.end.slice(5,7)}));
  for(let i=1;i<quarters.length;i++){const gap=(Date.parse(quarters[i].end)-Date.parse(quarters[i-1].end))/86400000;assert(gap>80&&gap<106,`quarters are consecutive at ${quarters[i].end}`);}
  const daysRule=ruleReading(keyed,cycleRules['inventory.days']),monthOf=Object.fromEntries(keyed.map(q=>[q.key,q.month]));
  assert.deepEqual(daysRule.warnings.map(w=>({kind:w.kind,month:monthOf[w.key]})).filter(inRange).map(w=>`${w.kind} ${w.month}`).sort(),expected('mu_inventory_days'));
});

test('the three makers are listed side by side from rows stored elsewhere, each on its own comparison basis',()=>{
  const point=(financial_period,value)=>({financial_period,period_end:'2025-08-28',value,unit:'USDm'});
  const d={financial_period:'FY2026 Q4',series:{'mu.capex.net':[point('FY2025 Q4',4000),point('FY2026 Q3',7000)]},
    metrics:[{id:'capex',category:'business',rows:[row('net',10000,{label:'净资本开支',previous:7000,unit:'USDm'})]},{id:'inventory',category:'business',rows:[row('total',10000,{label:'总库存',previous:8000,unit:'USDm'})]},
      {id:'peers',category:'industry',rows:[row('skhynix_dram_asp','合成表述',{unit:''})]}],
    ecosystem:{companies:[{id:'samsung',name:'三星 Samsung',period:'2026 Q3',metrics:[row('capex',27,{label:'集团现金资本开支',previous:10,unit:'KRWt'})]},{id:'skhynix',name:'SK 海力士',period:'2026 Q3',metrics:[row('capex',12,{label:'集团现金资本开支',previous:5,unit:'KRWt'}),row('inventory',19,{label:'集团期末存货',previous:13,unit:'KRWt'})]}]}};
  const lines=makerLines(d),find=(group,id)=>lines.find(l=>l.group===group&&l.id===id);
  // Micron's year-ago capex comes from the series point of the same quarter, not the row's prior quarter.
  assert.deepEqual([find('capex','micron').previous,find('capex','micron').basis,find('capex','micron').change],[4000,'同比','+150.0%']);
  assert.deepEqual([find('inventory','micron').basis,find('inventory','micron').change],['环比','+25.0%']);
  assert.deepEqual([find('capex','samsung').href,find('capex','samsung').basis],['#partner-samsung','同比']);
  assert.equal(find('inventory','samsung'),undefined);
  assert.deepEqual([find('capex','skhynix').href,find('capex','skhynix').change,find('inventory','skhynix').basis],['#partner-skhynix','+140.0%','同比']);
  assert.deepEqual(cycleLayout(d).find(s=>s.id==='supply').metrics.map(m=>m.id),['peers']);
  // A stored change on a peer row is shown as stored, as on its partner card.
  d.ecosystem.companies[0].metrics[0].change='+149%（报告值）';assert.equal(makerLines(d).find(l=>l.group==='capex'&&l.id==='samsung').change,'+149%（报告值）');
  // Without the year-ago series point Micron's capex is listed without a change rather than against the wrong quarter.
  delete d.series;assert.equal(makerLines(d).find(l=>l.group==='capex'&&l.id==='micron').change,'');
});
test('worded history lists past quarters then the live wording, and stays empty for numeric rows',()=>{
  const d={financial_period:'FY2026 Q4',series:{'mu.asp.dram':[{financial_period:'FY2026 Q2',value:'甲'},{financial_period:'FY2026 Q3',value:'乙'}],'mu.inventory.days':[{financial_period:'FY2026 Q3',value:120}]}};
  assert.deepEqual(wordedTrend(d,{id:'asp'},{id:'dram',current:'丙'}),[{period:'FY2026 Q2',value:'甲'},{period:'FY2026 Q3',value:'乙'},{period:'FY2026 Q4',value:'丙'}]);
  assert.deepEqual(wordedTrend(d,{id:'asp'},{id:'dram',current:'丙'},2).map(p=>p.value),['乙','丙']);
  assert.deepEqual(wordedTrend(d,{id:'inventory'},{id:'days',current:129}),[]);
  assert.deepEqual(wordedTrend(d,{id:'asp'},{id:'nand',current:'丙'}),[]);
});
