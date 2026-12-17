import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clone,materialize,activeRecords,recordHash} from '../pipeline/model.mjs';
import {validateLedger} from '../pipeline/validate.mjs';
import {createManifest,buildCandidate} from '../pipeline/run.mjs';
import {validateEvolution} from '../pipeline/evolution.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const ledger=read('data/ledger.json'),catalog=read('pipeline/catalog.json'),evidence=read('data/evidence.json'),legacy=read('pipeline/legacy-baseline.json');
const d=materialize(ledger),supporting=Object.fromEntries(Object.entries(ledger.supporting).map(([id,ref])=>[id,ledger.records[ref].payload]));
const at=new Date(Date.parse(d.updated_at)+86400000).toISOString();
const manifest=scope=>({...createManifest({scope,base_commit:'a'.repeat(40),document:d,catalog,at}),completed_at:at});
const has=(issues,code)=>assert(issues.some(x=>x.code===code),JSON.stringify(issues));
const tracked=catalog.series.metrics;
// The quarter before the live one, as already stored and evidenced in the ledger.
const earlier=metric=>Object.values(ledger.records).find(r=>r.metric_id===metric&&r.context.financial_period&&r.context.financial_period!==d.financial_period);
const run=(scope,history,extra={})=>buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal:clone(d),supporting,history,evidenceInput:{},manifest:manifest(scope),catalog,legacy,...extra});

test('a maintenance run can seed past quarters from records that already carry evidence',()=>{
  const history=Object.fromEntries(tracked.map(m=>[m,{[earlier(m).context.financial_period]:{record_id:earlier(m).id}}]));
  const r=run('maintenance',history);
  assert.deepEqual(r.issues,[]);
  for(const m of tracked){const points=r.document.series[m],seeded=points.find(p=>p.financial_period===earlier(m).context.financial_period);assert.equal(seeded.value,earlier(m).payload.current);assert(points.every(p=>p.financial_period!==d.financial_period));}
  assert.deepEqual(validateLedger(r.ledger,catalog,r.evidence,legacy),[]);
  assert.deepEqual(validateEvolution({oldCatalog:catalog,catalog,oldLedger:ledger,ledger:r.ledger,oldEvidence:evidence,evidence:r.evidence,oldLegacy:legacy,legacy}),[]);
});
test('series points cannot be removed once published',()=>{
  const m=tracked[0],r=run('maintenance',{[m]:{[earlier(m).context.financial_period]:{record_id:earlier(m).id}}}),next=clone(r.ledger);
  delete next.series[m];
  has(validateEvolution({oldCatalog:catalog,catalog,oldLedger:r.ledger,ledger:next,oldEvidence:r.evidence,evidence:r.evidence,oldLegacy:legacy,legacy}),'SERIES_HISTORY');
});
const point={period_end:'2024-08-29',sources:[{id:'mu_fy2025_q4',url:'https://example.com/fy2025-q4-release.pdf',published_at:'2025-09-23'}],payload:{label:'库存天数',current:158,previous:null,unit:'days',source_ids:['mu_fy2025_q4'],kind:'实际',period:'FQ4 期末',location:'Example locator',evidence_type:'direct',id:'days'}};
test('a new past-quarter point needs reviewed evidence from a source read in the run',()=>{
  has(run('micron',{'mu.inventory.days':{'FY2024 Q4':point}}).issues,'EVIDENCE_REQUIRED');
  const m=manifest('micron'),captured={source_id:'mu_fy2025_q4',url:point.sources[0].url,sha256:'a'.repeat(64),access:'full',accessed_at:at,reviewed_at:at,status:'read'};m.reads=[captured];
  const def=catalog.definitions['mu.inventory.days'];
  const input={measurement:def.measurement,unit:def.unit,definition_version:def.version,temporal_basis:def.temporal_basis,accounting_basis:def.accounting_basis,scope:def.scope,values:{current:158,previous:null,value:null,summary:null},
    raw_inputs:[{field:'current',value:158,scale:1,source_unit:'days',period:'FY2024 Q4',locator:'Example locator',source_id:'mu_fy2025_q4'}],review:{confirmed:true,method:'fixture review',at},documents:[{...captured,locator:'Example locator',excerpt:'Synthetic test fixture, not a real filing.'}]};
  const r=buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal:clone(d),supporting,history:{'mu.inventory.days':{'FY2024 Q4':point}},evidenceInput:{'mu.inventory.days@FY2024 Q4':input},manifest:m,catalog,legacy});
  assert.deepEqual(r.issues.filter(i=>i.path.includes('FY2024')||i.code.startsWith('SERIES')),[]);
  assert.equal(r.document.series['mu.inventory.days'].find(p=>p.financial_period==='FY2024 Q4').sources[0].url,point.sources[0].url);
  const wrong=clone(input);wrong.documents[0].url='https://example.com/other.pdf';
  has(buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal:clone(d),supporting,history:{'mu.inventory.days':{'FY2024 Q4':point}},evidenceInput:{'mu.inventory.days@FY2024 Q4':wrong},manifest:m,catalog,legacy}).issues,'UNCAPTURED_SOURCE');
});
test('the live quarter and untracked metrics cannot enter a series',()=>{
  const live=activeRecords(ledger).find(r=>r.metric_id==='mu.inventory.days');
  has(run('maintenance',{'mu.inventory.days':{[d.financial_period]:{record_id:live.id}}}).issues,'SERIES_PERIOD');
  has(run('maintenance',{'mu.asp.dram':{'FY2024 Q4':{record_id:live.id}}}).issues,'SERIES_METRIC');
  has(run('quote',{'mu.inventory.days':{'FY2024 Q4':point}}).issues,'SCOPE');
});
test('a quarter rollover keeps the outgoing quarter as a series point',()=>{
  // A quarter after the live one, whatever the live one is.
  const proposal=clone(d);proposal.financial_period='FY2099 Q1';proposal.financial_as_of='2098-11-26';
  const r=buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal,supporting,history:{},evidenceInput:{},manifest:manifest('micron'),catalog,legacy});
  for(const m of tracked)assert.equal(r.ledger.series[m][d.financial_period],activeRecords(ledger).find(x=>x.metric_id===m).id);
});

// Industry readings: the live row carries as_of and the reading it replaces becomes a dated point.
const DDR4='mu.contract.ddr4_spot';
function ledgerWithLiveDate(as_of){
  // Independent of published history: the fixture clears DDR4's points and dates readings in 2027.
  const l=clone(ledger),old=activeRecords(l).find(r=>r.metric_id===DDR4),r=clone(old);
  if(l.series)delete l.series[DDR4];
  r.payload.as_of=as_of;r.id=recordHash(r);l.records[r.id]=r;
  const rows=l.document.metrics.find(m=>m.id==='contract').rows,i=rows.findIndex(x=>x.record_ref===old.id);rows[i]={record_ref:r.id};
  return {ledger:l,live:r};
}
const proposalWith=(base,change)=>{const p=materialize(base),row=p.metrics.find(m=>m.id==='contract').rows.find(x=>x.id==='ddr4_spot');Object.assign(row,change);return p;};
const industryRun=(base,proposal,extra={})=>{const m={...createManifest({scope:'industry',base_commit:'a'.repeat(40),document:materialize(base),catalog,at}),completed_at:at};return buildCandidate({previousLedger:base,previousEvidence:evidence,proposal,supporting,history:{},evidenceInput:{},manifest:m,catalog,legacy,...extra});};
const seriesIssues=issues=>issues.filter(i=>i.code.startsWith('SERIES')||i.code==='OBSERVATION_DATE');

test('a newer industry reading keeps the replaced one as a dated point',()=>{
  const {ledger:base,live}=ledgerWithLiveDate('2027-09-29');
  const r=industryRun(base,proposalWith(base,{current:46.5,as_of:'2027-10-06'}));
  assert.equal(r.ledger.series[DDR4]['2027-09-29'],live.id);
  assert.deepEqual(r.document.series[DDR4].map(p=>[p.as_of,p.value]),[['2027-09-29',live.payload.current]]);
  assert.deepEqual(seriesIssues(r.issues),[]);
});
test('a same-date correction replaces the live reading without adding a point',()=>{
  const {ledger:base}=ledgerWithLiveDate('2027-09-29');
  const r=industryRun(base,proposalWith(base,{current:46.4}));
  assert.equal(r.ledger.series?.[DDR4],undefined);
});
test('a new industry reading must say which date it describes',()=>{
  has(industryRun(ledger,proposalWith(ledger,{current:46.5,as_of:undefined})).issues,'OBSERVATION_DATE');
  has(industryRun(ledger,proposalWith(ledger,{current:46.5,as_of:'Oct 6'})).issues,'OBSERVATION_DATE');
});
test('a backfilled industry point needs evidence and must predate the live reading',()=>{
  const {ledger:base}=ledgerWithLiveDate('2027-09-29'),def=catalog.definitions[DDR4];
  const source={id:'tf_spot_0922',url:'https://example.com/spot-0923',published_at:'2027-09-23'};
  const payload=as_of=>({label:'DDR4 1Gx8 3200 现货',current:46.04,previous:null,unit:'USD',source_ids:[source.id],kind:'行业报价',note:'',period:'截至 09-22',as_of,change:null,location:'Example locator',evidence_type:'direct',id:'ddr4_spot'});
  const m={...createManifest({scope:'industry',base_commit:'a'.repeat(40),document:materialize(base),catalog,at}),completed_at:at};
  const captured={source_id:source.id,url:source.url,sha256:'b'.repeat(64),access:'full',accessed_at:at,reviewed_at:at,status:'read'};m.reads=[captured];
  const input={measurement:def.measurement,unit:def.unit,definition_version:def.version,temporal_basis:def.temporal_basis,accounting_basis:def.accounting_basis,scope:def.scope,values:{current:46.04,previous:null,value:null,summary:null},
    raw_inputs:[{field:'current',value:46.04,scale:1,source_unit:'USD',period:'2027-09-22',locator:'Example locator',source_id:source.id}],review:{confirmed:true,method:'fixture review',at},documents:[{...captured,locator:'Example locator',excerpt:'Synthetic test fixture, not a real report.'}]};
  const build=(key,evidenceInput)=>buildCandidate({previousLedger:base,previousEvidence:evidence,proposal:materialize(base),supporting,history:{[DDR4]:{[key]:{sources:[source],payload:payload(key)}}},evidenceInput,manifest:m,catalog,legacy});
  has(build('2027-09-22',{}).issues,'EVIDENCE_REQUIRED');
  const ok=build('2027-09-22',{[`${DDR4}@2027-09-22`]:input});
  // The fixture's dated live row reuses the old row's evidence, so only that binding is expected to fail.
  assert.deepEqual(ok.issues.filter(i=>i.code!=='EVIDENCE_BINDING'),[]);
  assert.equal(ok.document.series[DDR4][0].sources[0].url,source.url);
  has(build('2027-09-29',{[`${DDR4}@2027-09-29`]:input}).issues,'SERIES_PERIOD');
  has(build('2027-09',{[`${DDR4}@2027-09`]:input}).issues,'SERIES_PERIOD');
});
test('a new industry reading cannot go back in time or switch date format',()=>{
  const {ledger:base}=ledgerWithLiveDate('2027-09-29');
  has(industryRun(base,proposalWith(base,{current:46.5,as_of:'2027-09-22'})).issues,'OBSERVATION_DATE');
  has(industryRun(base,proposalWith(base,{current:46.5,as_of:'2027-10'})).issues,'OBSERVATION_DATE');
});
test('a published industry point cannot be replaced',()=>{
  const {ledger:base,live}=ledgerWithLiveDate('2027-09-29'),first=industryRun(base,proposalWith(base,{current:46.5,as_of:'2027-10-06'})),next=clone(first.ledger);
  next.series[DDR4]['2027-09-29']=activeRecords(first.ledger).find(r=>r.metric_id===DDR4).id;
  has(validateEvolution({oldCatalog:catalog,catalog,oldLedger:first.ledger,ledger:next,oldEvidence:first.evidence,evidence:first.evidence,oldLegacy:legacy,legacy}),'SERIES_HISTORY');
  assert.equal(first.ledger.series[DDR4]['2027-09-29'],live.id);
});

test('trend lines show past points then the live reading, windowed by series kind',async()=>{
  const {default:s}=await import('../lib/series-core.js');
  const quarters=Array.from({length:9},(_,i)=>({financial_period:`FY2024 Q${i%4+1}`,value:i}));
  const q=s.trend(quarters,{value:99,financial_period:'FY2026 Q4'});
  assert.equal(q.length,s.windows.quarter);
  assert.deepEqual(q.at(-1),{period:'FY2026 Q4',value:99});
  assert.deepEqual(q[0],{period:'FY2024 Q3',value:2});
  const days=Array.from({length:20},(_,i)=>({as_of:`2026-06-${String(i+1).padStart(2,'0')}`,value:i}));
  const d=s.trend(days,{value:50,as_of:'2026-10-05'});
  assert.equal(d.length,s.windows.observation);
  assert.deepEqual(d.at(-1),{period:'10-05',value:50});
  assert.equal(d.at(-2).period,'06-20');
  assert.deepEqual(s.trend([{as_of:'2026-08',value:1}],{value:2}),[{period:'2026-08',value:1},{period:'最新',value:2}]);
  assert.deepEqual(s.trend([],{value:1}),[]);
  assert.deepEqual(s.trend(days,{value:null}),[]);
});
test('dated readings only compare within one date format',async()=>{
  const {default:s}=await import('../lib/series-core.js');
  assert.equal(s.compareDates('2026-09-01','2026-10-01'),-1);
  assert.equal(s.compareDates('2026-10','2026-10'),0);
  assert.equal(s.compareDates('2026-10','2026-10-01'),null);
  assert.equal(s.compareDates('2026-13','2026-10'),null);
});

// Worded series: Micron states price and bit changes as ranges, so those points keep the wording instead of a number.
const worded=(current,metric='mu.asp.dram')=>({period_end:'2024-08-29',sources:[{id:'mu_fy2024_q4_remarks',url:'https://example.com/fy2024-q4-remarks.pdf',published_at:'2024-09-25'}],payload:{label:'DRAM 售价环比',current,previous:null,unit:catalog.definitions[metric].unit,source_ids:['mu_fy2024_q4_remarks'],kind:'公司披露',period:'FQ4 环比',location:'Example locator',evidence_type:'direct',id:'dram'}});
function wordedRun(metric,current){
  const p=worded(current,metric),m=manifest('micron'),captured={source_id:'mu_fy2024_q4_remarks',url:p.sources[0].url,sha256:'b'.repeat(64),access:'full',accessed_at:at,reviewed_at:at,status:'read'};m.reads=[captured];
  const def=catalog.definitions[metric],numeric=typeof current==='number';
  const input={measurement:def.measurement,unit:def.unit,definition_version:def.version,temporal_basis:def.temporal_basis,accounting_basis:def.accounting_basis,scope:def.scope,values:{current,previous:null,value:null,summary:null},
    raw_inputs:numeric?[{field:'current',value:current,scale:1,source_unit:def.unit,period:'FY2024 Q4',locator:'Example locator',source_id:'mu_fy2024_q4_remarks'}]:[],review:{confirmed:true,method:'fixture review',at},documents:[{...captured,locator:'Example locator',excerpt:'Synthetic test fixture, not a real filing.'}]};
  return buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal:clone(d),supporting,history:{[metric]:{'FY2024 Q4':p}},evidenceInput:{[`${metric}@FY2024 Q4`]:input},manifest:m,catalog,legacy});
}
test('worded metrics keep the company wording as a past point; numeric metrics still need a number',()=>{
  assert(catalog.series.text.includes('mu.asp.dram')&&!catalog.series.metrics.includes('mu.asp.dram'));
  const ok=wordedRun('mu.asp.dram','合成的区间表述');
  assert.deepEqual(ok.issues.filter(i=>i.path.includes('FY2024')||i.code.startsWith('SERIES')),[]);
  assert.equal(ok.document.series['mu.asp.dram'].find(p=>p.financial_period==='FY2024 Q4').value,'合成的区间表述');
  has(wordedRun('mu.asp.dram',12).issues,'SERIES_VALUE');
  has(wordedRun('mu.inventory.days','合成的区间表述').issues,'SERIES_VALUE');
});
