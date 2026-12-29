import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clone,materialize} from '../pipeline/model.mjs';
import {validateOutlook,stampOutlook,outlookContext,logContinues,formatOutlookValue} from '../pipeline/outlook.mjs';
import {createRequire} from 'node:module';
const {lastShift,gradeTally}=createRequire(import.meta.url)('../lib/outlook-core.js');
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const d=materialize(read('data/ledger.json')),catalog=read('pipeline/catalog.json'),outlook=read('data/outlook.json');
const has=(issues,code)=>assert(issues.some(x=>x.code===code),JSON.stringify(issues));
const withPoint=(text,refs)=>{const o=clone(outlook);o.sections[0].points.push({text,refs});return o;};

test('the published analysis cites only facts on the site, with current values',()=>{
  assert.deepEqual(validateOutlook(outlook,d),[]);
  const cited=new Set(outlookContext(d,catalog).map(r=>r.ref));
  for(const ref of Object.keys(outlook.cited))assert(cited.has(ref),ref);
});
test('numbers in prose are rejected; they must come from cited tokens',()=>{
  has(validateOutlook(stampOutlook(withPoint('收入增长 30%。',['mu.revenue.total']),d,outlook.generated_at),d),'OUTLOOK_NUMBER');
  has(validateOutlook(stampOutlook(withPoint('库存约 129 天。',['mu.inventory.days']),d,outlook.generated_at),d),'OUTLOOK_NUMBER');
  assert.deepEqual(validateOutlook(stampOutlook(withPoint('FY2026 Q4 库存 {{mu.inventory.days}}，HBM4 与 DDR5 进展见 2026 年报。',['mu.inventory.days']),d,outlook.generated_at),d),[]);
});
test('a section lead is one short line with no numbers, tokens or trading language',()=>{
  const withLead=lead=>{const o=clone(outlook);o.sections[0].lead=lead;return validateOutlook(o,d);};
  assert.deepEqual(withLead('收入环比大增，FY2027 Q1 指引更高。'),[]);
  for(const lead of ['收入增长 30%。','收入 {{mu.revenue.total}}。','适合买入。','','长'.repeat(61)])has(withLead(lead),'OUTLOOK_LEAD');
  assert.deepEqual(stampOutlook(outlook,d,outlook.generated_at).sections.map(s=>s.lead),outlook.sections.map(s=>s.lead));
  const none=clone(outlook);for(const s of none.sections)delete s.lead;
  assert.deepEqual(validateOutlook(none,d),[]);
});
test('every claim cites a published metric, and tokens must be listed as citations',()=>{
  has(validateOutlook(stampOutlook(withPoint('需求很强。',[]),d,outlook.generated_at),d),'OUTLOOK_CITATION');
  has(validateOutlook(stampOutlook(withPoint('收入 {{mu.revenue.total}}。',['mu.margin.nongaap']),d,outlook.generated_at),d),'OUTLOOK_CITATION');
  has(validateOutlook(stampOutlook(withPoint('外部数据。',['mu.revenue.made_up']),d,outlook.generated_at),d),'OUTLOOK_REFERENCE');
  has(validateOutlook(stampOutlook(withPoint('过去。',['series.mu.revenue.total@FY2019 Q1']),d,outlook.generated_at),d),'OUTLOOK_REFERENCE');
});
test('a changed cited value or a new quarter makes the analysis stale until it is rewritten',()=>{
  const next=clone(d);next.metrics.find(m=>m.id==='inventory').rows.find(r=>r.id==='days').current=140;
  has(validateOutlook(outlook,next),'OUTLOOK_STALE');
  const rolled=clone(d);rolled.financial_period='FY2099 Q1';
  has(validateOutlook(outlook,rolled),'OUTLOOK_STALE');
  const unrelated=clone(d);unrelated.quote.price+=1;
  assert.deepEqual(validateOutlook(outlook,unrelated),[]);
});
test('stance is limited and trading language is rejected',()=>{
  has(validateOutlook({...outlook,stance:'buy'},d),'OUTLOOK_STANCE');
  has(validateOutlook(stampOutlook(withPoint('建议买入。',['mu.revenue.total']),d,outlook.generated_at),d),'OUTLOOK_ADVICE');
});
test('titles, unusual digits, malformed tokens and empty fields are rejected',()=>{
  const titled=clone(outlook);titled.sections[0].title='目标价 美元';has(validateOutlook(titled,d),'OUTLOOK_TITLE');
  for(const text of ['增长 ٣٠ 倍。','增长 𝟑𝟎%。','增长 ³⁰%。','公元 1500 年。'])has(validateOutlook(stampOutlook(withPoint(text,['mu.revenue.total']),d,outlook.generated_at),d),'OUTLOOK_NUMBER');
  has(validateOutlook(stampOutlook(withPoint('收入 {{mu.revenue.total|Change}}。',['mu.revenue.total']),d,outlook.generated_at),d),'OUTLOOK_TOKEN');
  has(validateOutlook(stampOutlook(withPoint('指引 {{guidance.revenue|change}}。',['guidance.revenue']),d,outlook.generated_at),d),'OUTLOOK_TOKEN');
  has(validateOutlook(stampOutlook(withPoint('库存 {{mu.inventory.days|previous}}。',['mu.inventory.days']),d,outlook.generated_at),d),'OUTLOOK_TOKEN');
});
test('a changed prior guidance or reported change also makes the analysis stale',()=>{
  const next=clone(d);next.ecosystem.companies.find(c=>c.id==='alphabet').outlook.find(o=>o.id==='capex').prior_guidance='2,100 亿美元';
  has(validateOutlook(outlook,next),'OUTLOOK_STALE');
});
// Start from an empty log so these fixed test dates do not depend on the published log, which must stay in strictly ascending date order.
// The live inventory-days reading, so these tests follow the data across quarters.
const liveDays=`${d.metrics.find(m=>m.id==='inventory').rows.find(r=>r.id==='days').current} 天`;
const withRead=(call,text,refs)=>({...clone(outlook),cycle_log:[],cycle_read:{call,text,refs}});
test('a cycle read is one cited line with a fixed call, logged once per day by the stamp',()=>{
  const read=withRead('rising','库存天数 {{mu.inventory.days}}，收入仍在上升。',['mu.inventory.days','mu.revenue.total']);
  has(validateOutlook(read,d),'OUTLOOK_SNAPSHOT');
  const first=stampOutlook(read,d,'2026-10-22T01:00:00Z');
  assert.deepEqual(validateOutlook(first,d),[]);
  assert.deepEqual(first.cycle_log,[{at:'2026-10-22',call:'rising',stance:read.stance,text:read.cycle_read.text,values:{'mu.inventory.days|current':liveDays},grade:null}]);
  const sameDay=stampOutlook({...first,cycle_read:{...read.cycle_read,call:'slowing'}},d,'2026-10-22T09:00:00Z');
  assert.equal(sameDay.cycle_log.length,1);assert.equal(sameDay.cycle_log[0].call,'slowing');
  const graded={...sameDay,cycle_log:[{...sameDay.cycle_log[0],grade:{result:'hit',graded_at:'2027-01-05',period:'FY2027 Q1',basis:'FY2027 Q1 DRAM 售价环比上升'}}]};
  const nextRun=stampOutlook(graded,d,'2026-10-25T01:00:00Z');
  assert.equal(nextRun.cycle_log.length,2);assert.equal(nextRun.cycle_log[0].grade.result,'hit');assert.equal(nextRun.cycle_log[1].grade,null);
  assert.deepEqual(validateOutlook(nextRun,d),[]);
  // A logged read keeps the values of its day even after the data moves on.
  const later=clone(d);later.metrics.find(m=>m.id==='inventory').rows.find(r=>r.id==='days').current=140;
  assert.equal(stampOutlook(nextRun,later,'2026-10-28T01:00:00Z').cycle_log[0].values['mu.inventory.days|current'],liveDays);
});
test('a cycle read follows the prose rules, and its log cannot be edited loosely',()=>{
  has(validateOutlook(stampOutlook(withRead('buy','上行。',['mu.revenue.total']),d,outlook.generated_at),d),'OUTLOOK_CYCLE');
  has(validateOutlook(stampOutlook(withRead('rising','库存约 129 天。',['mu.inventory.days']),d,outlook.generated_at),d),'OUTLOOK_NUMBER');
  has(validateOutlook(stampOutlook(withRead('rising','收入上升。',[]),d,outlook.generated_at),d),'OUTLOOK_CITATION');
  const ok=stampOutlook(withRead('rising','收入上升。',['mu.revenue.total']),d,'2026-10-22T01:00:00Z');
  has(validateOutlook({...ok,cycle_log:[{...ok.cycle_log[0],grade:{result:'maybe'}}]},d),'OUTLOOK_CYCLE');
  has(validateOutlook({...ok,cycle_log:[...ok.cycle_log,{...ok.cycle_log[0]}]},d),'OUTLOOK_CYCLE');
  has(validateOutlook({...ok,cycle_read:{...ok.cycle_read,call:'falling'}},d),'OUTLOOK_SNAPSHOT');
  has(validateOutlook({...ok,cycle_log:[{...ok.cycle_log[0],grade:{result:'hit',graded_at:'2027-01-05',period:'FY2027 Q1',basis:'售价环比上升 12%'}}]},d),'OUTLOOK_CYCLE');
  has(validateOutlook({...ok,cycle_log:[{...ok.cycle_log[0],grade:{result:'hit',graded_at:'2027-01-05',period:'next quarter',basis:'售价环比上升'}}]},d),'OUTLOOK_CYCLE');
  has(validateOutlook({...ok,cycle_log:[{...ok.cycle_log[0],grade:{result:'hit',graded_at:'2027-01-05',basis:'售价环比上升'}}]},d),'OUTLOOK_CYCLE');
  has(validateOutlook({...ok,cycle_log:[{...ok.cycle_log[0],grade:{result:'hit',graded_at:'2027-01-05',period:['FY2027 Q1'],basis:'售价环比上升'}}]},d),'OUTLOOK_CYCLE');
  assert.deepEqual(validateOutlook({...ok,cycle_log:[{...ok.cycle_log[0],grade:{result:'hit',graded_at:'2027-01-05',period:'FY2027 Q1',basis:'FY2027 Q1 售价环比上升'}}]},d),[]);
  // Retiring the read keeps its log, which still validates.
  const {cycle_read,...retired}=ok;
  assert.deepEqual(validateOutlook(retired,d),[]);
  assert.deepEqual(validateOutlook(stampOutlook(retired,d,'2026-10-25T01:00:00Z'),d),[]);
});
test('a published cycle log only grows, apart from grading and a same-day re-stamp',()=>{
  const e=(at,call='rising',grade=null)=>({at,call,text:'收入上升。',values:{},grade});
  assert(logContinues([e('2026-10-22')],[e('2026-10-22'),e('2026-10-25')]));
  assert(logContinues([e('2026-10-22')],[e('2026-10-22','slowing')]));
  assert(logContinues([e('2026-10-22'),e('2026-10-25')],[e('2026-10-22','rising',{result:'hit',graded_at:'2027-01-05',period:'FY2027 Q1',basis:'x'}),e('2026-10-25')]));
  assert(!logContinues([e('2026-10-22'),e('2026-10-25')],[e('2026-10-22','falling'),e('2026-10-25')]));
  assert(!logContinues([e('2026-10-22'),e('2026-10-25')],[e('2026-10-25')]));
  assert(!logContinues([e('2026-10-22','rising',{result:'hit',graded_at:'2027-01-05',period:'FY2027 Q1',basis:'x'})],[e('2026-10-22')]));
  // Rewriting the last read while appending a new one is still an edit of history.
  assert(!logContinues([e('2026-10-22')],[e('2026-10-22','peaking'),e('2026-10-25')]));
});
test('index values keep two decimals and no unit word',()=>{
  assert.equal(formatOutlookValue(289.16,'index'),'289.16');
});

test('turning signals are short conditions with a state, cited like any other claim',()=>{
  const withSignal=change=>{const o=clone(outlook);change(o.signals.items[0],o.signals);return validateOutlook(o,d);};
  assert(outlook.signals.items.length);
  for(const change of [s=>s.state='likely',s=>s.label='库存天数升到 129 天',s=>s.label='{{mu.inventory.days}}',s=>s.label='长'.repeat(31),s=>s.now='字'.repeat(41),(s,g)=>g.note='',(s,g)=>g.items=[]])has(withSignal(change),'OUTLOOK_SIGNAL');
  for(const change of [s=>s.state='constructor',(s,g)=>g.items=Array.from({length:13},()=>({...s})),s=>s.refs=5])has(withSignal(change),'OUTLOOK_SIGNAL');
  has(withSignal(s=>s.now='库存 129 天'),'OUTLOOK_NUMBER');
  has(withSignal(s=>s.now='适合买入'),'OUTLOOK_ADVICE');
  has(withSignal(s=>s.refs=[]),'OUTLOOK_CITATION');
  const uncited=outlookContext(d,catalog).map(r=>r.ref).find(ref=>!outlook.cited[ref]);
  has(withSignal(s=>s.refs=[...s.refs,uncited]),'OUTLOOK_SNAPSHOT');
  const none=clone(outlook);delete none.signals;assert.deepEqual(validateOutlook(stampOutlook(none,d,outlook.generated_at),d),[]);
});
test('a signal goes stale when the value it cites changes',()=>{
  const next=clone(d),row=next.metrics.find(m=>m.id==='contract').rows.find(r=>r.id==='ddr5_spot');row.current=row.current-20;
  assert(validateOutlook(outlook,next).some(x=>x.code==='OUTLOOK_STALE'&&x.path==='mu.contract.ddr5_spot'));
});
test('each stamp logs the stance beside the cycle call',()=>{
  const stamped=stampOutlook(outlook,d,'2030-01-01T00:00:00Z');
  assert.equal(stamped.cycle_log.at(-1).stance,outlook.stance);
  const edited=clone(stamped);edited.cycle_log.at(-1).stance='positive';
  has(validateOutlook(edited,d),'OUTLOOK_SNAPSHOT');
  const invalid=clone(stamped);invalid.cycle_log[0].stance='bullish';
  has(validateOutlook(invalid,d),'OUTLOOK_CYCLE');
});
test('the latest change of stance or call is read from the log, and entries without a stance are skipped',()=>{
  const log=[{at:'2026-11-26',call:'rising'},{at:'2026-11-30',call:'slowing',stance:'positive'},{at:'2026-12-03',call:'slowing',stance:'wait'},{at:'2026-12-06',call:'slowing',stance:'wait'}];
  assert.deepEqual(lastShift(log,'stance'),{at:'2026-12-03',from:'positive',to:'wait'});
  assert.deepEqual(lastShift(log,'call'),{at:'2026-11-30',from:'rising',to:'slowing'});
  assert.equal(lastShift(log.slice(2),'stance'),null);
});

test('graded reads are tallied with the quarters they tested',()=>{
  const e=(at,grade=null)=>({at,call:'rising',text:'收入上升。',values:{},grade});
  const g=(result,period)=>({result,graded_at:'2027-01-05',period,basis:'x'});
  assert.deepEqual(gradeTally([e('2026-10-22'),e('2026-10-25')]),{graded:0,hits:0,quarters:0});
  assert.deepEqual(gradeTally([e('2026-10-22',g('hit','FY2027 Q1')),e('2026-10-25',g('hit','FY2027 Q1')),e('2026-12-20',g('miss','FY2027 Q2')),e('2026-12-24')]),{graded:3,hits:2,quarters:2});
  // The published log: every graded read names its target quarter.
  const t=gradeTally(outlook.cycle_log);
  assert(t.hits<=t.graded);
});
