import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ui from '../lib/update-core.js';
import {updatePlan,validateUpdates,deriveDiscovery,sweepsEntrySources,validateUpdateTransition} from '../pipeline/updates.mjs';
import {createManifest,buildCandidate} from '../pipeline/run.mjs';
import {materialize,clone,recordDocument,hash} from '../pipeline/model.mjs';
import {validateTransition} from '../pipeline/validate.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const catalog=read('pipeline/catalog.json'),ledger=read('data/ledger.json'),evidence=read('data/evidence.json'),legacy=read('pipeline/legacy-baseline.json'),base=read('tests/fixtures/baseline.json');
const fresh=()=>{const d=clone(base);d.monitoring={version:1,policy:catalog.monitoring.policy,checks:[],calendar:[]};return d;};
const check=(key,at='2026-09-22T12:00:00Z')=>({key,status:'unchanged',finding:'unchanged',checked_at:at,attempted_at:at,latest_disclosure:{url:'https://example.com/earnings',published_at:'2026-06-24'},source_ids:['financial'],reason:'No new report.'});
const event={id:'example',company_id:'micron',confirmation:'confirmed',scheduled_at:'2026-09-30T16:30:00-04:00',review_after:'2026-10-01T20:30:00Z',source_ids:['next'],period:'FY2026 Q4'};

test('quarterly facts do not expire merely because the report is months old',()=>{const d=fresh();d.financial_published_at='2026-06-24';d.monitoring.checks=[check('company:micron')];assert.deepEqual(ui.warnings(d,Date.parse('2026-09-25T12:00:00Z'),'business'),[]);});
test('company discovery age does not require another read of unchanged quarterly facts',()=>{const d=fresh();d.monitoring.checks=[check('company:micron','2026-06-24T12:00:00Z')];d.monitoring.calendar=[event];assert.deepEqual(ui.warnings(d,Date.parse('2026-09-30T12:00:00Z'),'business'),[]);d.monitoring.calendar=[];assert.deepEqual(ui.warnings(d,Date.parse('2026-12-01T12:00:00Z'),'business'),[]);});
test('industry keeps its own four-day discovery interval and grace period',()=>{const d=fresh();d.monitoring.checks=[check('industry'),check('news')];assert.deepEqual(ui.warnings(d,Date.parse('2026-09-27T11:59:00Z'),'industry'),[]);assert.match(ui.warnings(d,Date.parse('2026-09-27T12:01:00Z'),'industry')[0],/查新已逾期/);});
test('the retired news check never raises a stale warning',()=>{const d=fresh();d.monitoring.checks=[check('news')];assert.deepEqual(ui.warnings(d,Date.parse('2026-12-31T00:00:00Z')).filter(w=>w.includes('AI')),[]);assert(!ui.states(d).some(s=>s.key==='news'));});
test('one company failure does not contaminate Micron or industry warnings',()=>{const d=fresh();d.monitoring.checks=[check('company:micron'),{...check('company:nvidia'),status:'failed'},check('industry')];assert.equal(ui.warnings(d,Date.parse('2026-09-23'),'business').length,0);assert.equal(ui.warnings(d,Date.parse('2026-09-23'),'industry').length,0);assert(ui.warnings(d,Date.parse('2026-09-23'),'ecosystem').some(x=>/NVIDIA/.test(x)));});
test('new company disclosure is distinct from an elapsed expected date',()=>{const d=fresh();d.monitoring.calendar=[event];assert(ui.warnings(d,Date.parse('2026-10-02'),'business').some(x=>/待确认/.test(x)));d.monitoring.checks=[{...check('company:micron','2026-10-01T21:00:00Z'),finding:'new_disclosure'}];assert(ui.warnings(d,Date.parse('2026-10-02'),'business').some(x=>/发现新披露/.test(x)));});
test('a lookup after the expected date cannot resolve an unprocessed report deadline',()=>{const d=fresh();d.monitoring.calendar=[event];d.monitoring.checks=[check('company:micron','2026-10-01T21:00:00Z')];assert.match(ui.warnings(d,Date.parse('2026-10-02'),'business')[0],/待确认新财报/);d.financial_published_at='2026-09-30';assert.deepEqual(ui.warnings(d,Date.parse('2026-10-02'),'business'),[]);});
test('an estimated earnings date does not trigger a confirmed-release warning',()=>{const d=fresh();d.monitoring.calendar=[{...event,confirmation:'estimated'}];d.monitoring.checks=[check('company:micron','2026-10-02T12:00:00Z')];assert.deepEqual(ui.warnings(d,Date.parse('2026-10-03'),'business'),[]);});
test('weekend and Labor Day do not count as missing market closes',()=>{assert.equal(ui.missedSessions('2026-09-04T16:00:00-04:00',Date.parse('2026-09-07T23:00:00Z')),0);assert.equal(ui.missedSessions('2026-09-04T16:00:00-04:00',Date.parse('2026-09-08T23:00:00Z')),1);});
test('intraday prices are not expected before the end-of-day buffer',()=>{assert.equal(ui.missedSessions('2026-09-21T16:00:00-04:00',Date.parse('2026-09-22T19:00:00Z')),0);assert.equal(ui.missedSessions('2026-09-21T16:00:00-04:00',Date.parse('2026-09-22T23:00:00Z')),1);});
test('unverified future exchange calendar is not silently assumed',()=>assert.equal(ui.isSession('2030-01-02'),null));
test('midweek plan checks industry and all technology topics',()=>assert.deepEqual(updatePlan(fresh(),catalog,{mode:'midweek',now:'2026-09-22T12:00:00Z'}).discovery_targets,['industry','technology:facilities','technology:processes','technology:products']));
test('routine plans leave company financials alone before the confirmed review time',()=>{const d=fresh();d.monitoring.calendar=[event];for(const mode of ['weekly','midweek']){const p=updatePlan(d,catalog,{mode,now:'2026-09-30T20:30:00Z'});assert.deepEqual(p.discovery_targets,['industry','technology:facilities','technology:processes','technology:products']);assert.deepEqual(p.financial_candidates,[]);assert(!p.calendar_targets.includes('micron'));assert.equal(p.next_event_run_at,event.review_after);}});
test('routine plans recover only due reports and identified interim revisions',()=>{const d=fresh();d.monitoring.calendar=[event];d.monitoring.checks=[{...check('company:nvidia'),finding:'new_disclosure'}];for(const mode of ['weekly','midweek']){const p=updatePlan(d,catalog,{mode,now:'2026-10-02T12:00:00Z'});assert.deepEqual(p.discovery_targets,['company:micron','company:nvidia','industry','technology:facilities','technology:processes','technology:products']);assert.deepEqual(p.financial_candidates.map(c=>c.company),['micron','nvidia']);}});
test('Sunday calendar maintenance covers missing, estimated and completed dates only',()=>{const d=fresh();d.monitoring.calendar=[event,{...event,id:'estimated',company_id:'nvidia',confirmation:'estimated'}];let p=updatePlan(d,catalog,{mode:'weekly',now:'2026-09-23'});assert(!p.calendar_targets.includes('micron'));assert(p.calendar_targets.includes('nvidia'));assert(p.calendar_targets.includes('amazon'));d.financial_published_at='2026-09-30';p=updatePlan(d,catalog,{mode:'weekly',now:'2026-10-02'});assert(p.calendar_targets.includes('micron'));assert.deepEqual(p.financial_candidates,[]);assert.deepEqual(updatePlan(d,catalog,{mode:'midweek'}).calendar_targets,[]);});
test('company manual plan is isolated',()=>{const p=updatePlan(fresh(),catalog,{mode:'manual',company:'nvidia'});assert.deepEqual(p.discovery_targets,['company:nvidia']);});
test('scheduled report review waits for the explicit confirmed event',()=>{const d=fresh();d.monitoring.calendar=[event];assert.deepEqual(updatePlan(d,catalog,{mode:'earnings',now:'2026-09-30T20:30:00Z'}).financial_candidates,[]);assert.equal(updatePlan(d,catalog,{mode:'earnings',now:'2026-10-01T21:00:00Z'}).financial_candidates[0].company,'micron');});
test('completed quarterly rollover removes the old event from due work',()=>{const d=fresh();d.monitoring.calendar=[event];d.financial_published_at='2026-10-01';assert.deepEqual(updatePlan(d,catalog,{mode:'earnings',now:'2026-10-02T12:00:00Z'}).financial_candidates,[]);});
test('new interim guidance is eligible without changing the current financial quarter',()=>{const d=fresh();d.monitoring.checks=[{...check('company:micron'),finding:'new_disclosure',latest_disclosure:{url:'https://example.com/guidance',published_at:'2026-09-22',kind:'guidance_revision'}}];assert.equal(updatePlan(d,catalog,{now:'2026-09-23'}).financial_candidates[0].scope,'micron');assert.equal(d.financial_period,base.financial_period);});
test('unknown targets cannot broaden a manual run',()=>assert.throws(()=>createManifest({scope:'discovery',targets:['everything'],document:base,catalog,at:'2026-09-22'}),/Unknown/));
test('newly registered companies enter calendar maintenance rather than a financial sweep',()=>{const c=clone(catalog);c.monitoring.targets['company:example']={label:'Example'};const p=updatePlan(fresh(),c);assert(p.calendar_targets.includes('example'));assert(!p.discovery_targets.includes('company:example'));});
test('failed discovery keeps its last successful search time',()=>{const d=fresh();d.monitoring.checks=[check('company:micron')];const next=clone(d);deriveDiscovery(d,next,{scope:'discovery',completed_at:'2026-09-23',coverage:[{key:'company:micron',status:'failed',reason:'Access failed'}]},catalog);assert.equal(next.monitoring.checks[0].checked_at,'2026-09-22T12:00:00Z');assert.equal(next.monitoring.checks[0].status,'failed');});
test('discovery cannot advance the financial source check date or change facts',()=>{
 const d=materialize(ledger),at=new Date(Date.parse(d.updated_at)+86400000).toISOString(),m={...createManifest({scope:'discovery',targets:['company:micron'],base_commit:'a'.repeat(40),document:d,catalog,at}),completed_at:at};
 const p=clone(d);p.monitoring||={version:1,policy:catalog.monitoring.policy,checks:[],calendar:[]};
 const r=buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal:p,supporting:Object.fromEntries(Object.entries(ledger.supporting).map(([id,ref])=>[id,ledger.records[ref].payload])),evidenceInput:{},manifest:m,catalog,legacy});
 assert.deepEqual(r.issues,[]);assert.deepEqual(r.document.metrics,d.metrics);assert.deepEqual(r.document.ecosystem,d.ecosystem);assert.equal(r.document.last_successful_check_at,d.last_successful_check_at);
});
test('a hand-edited discovery timestamp has no read evidence and fails',()=>{const d=fresh(),next=clone(d);next.revision+='-changed';next.monitoring.checks=[check('company:micron')];const m={scope:'news',coverage:[],reads:[]};assert(validateTransition(d,next,m,catalog).some(i=>i.code==='DISCOVERY_SCOPE'));});
test('duplicate syndication cannot become a second news event',()=>{const d=materialize(ledger);assert(d.news?.items.length);const n=clone(d.news.items[0]);n.id+='-duplicate';d.news.items.push(n);assert(validateUpdates(d,catalog).some(i=>i.code==='NEWS_DUPLICATE'));});
test('news pointers preserve historical numbers across metric updates',()=>{const d=materialize(ledger);assert(d.news?.items.length);const old=d.news.items.flatMap(n=>n.fact_refs)[0],expected=clone(d.news.fact_records[old.record_id]);const changed=clone(d);const [_,section,rowId]=old.metric_id.split('.');const section_=changed.metrics.find(m=>m.id===section)??changed.metrics[0];(section_.rows.find(r=>r.id===rowId)??section_.rows[0]).current='new disclosure';const next=materialize(recordDocument(changed,catalog,ledger));assert.deepEqual(next.news.fact_records[old.record_id],expected);});
test('news facts cannot point to an absent evidence record',()=>{const d=materialize(ledger);assert(d.news?.items.length);d.news.items[0].fact_refs=[{metric_id:'mu.inventory.total',record_id:'bad'}];assert(validateUpdates(d,catalog,ledger).some(i=>i.code==='NEWS_FACT_REFERENCE'));});
test('processing a discovered guidance revision resolves its alert without a fresh discovery timestamp',()=>{const d=fresh();d.monitoring.checks=[{...check('company:micron'),finding:'new_disclosure'}];const next=clone(d);deriveDiscovery(d,next,{scope:'micron',completed_at:'2026-09-23T12:00:00Z',coverage:[{key:'micron',status:'verified',latest_disclosure:d.monitoring.checks[0].latest_disclosure}]},catalog);assert.equal(next.monitoring.checks[0].checked_at,d.monitoring.checks[0].checked_at);assert.equal(next.monitoring.checks[0].processed_at,'2026-09-23T12:00:00Z');assert.deepEqual(updatePlan(next,catalog,{now:'2026-09-23'}).financial_candidates,[]);});
test('report published on the scheduled date resolves its financial-calendar deadline',()=>{const d=fresh();d.monitoring.calendar=[event];d.financial_published_at='2026-09-30';assert.deepEqual(updatePlan(d,catalog,{mode:'earnings',now:'2026-10-02T12:00:00Z'}).financial_candidates,[]);});
test('re-reading an unprocessed disclosure cannot clear the pending release',()=>{
  const d=fresh();d.monitoring.checks=[{...check('company:micron'),finding:'new_disclosure',processed_at:null}];
  const next=clone(d),old=d.monitoring.checks[0];
  deriveDiscovery(d,next,{scope:'discovery',completed_at:'2026-09-23T12:00:00Z',coverage:[{key:old.key,status:'unchanged',finding:'unchanged',evidence:old.source_ids,reviewed_at:'2026-09-23T12:00:00Z',latest_disclosure:old.latest_disclosure}]},catalog);
  assert.equal(next.monitoring.checks[0].finding,'new_disclosure');
  assert.equal(updatePlan(next,catalog,{mode:'earnings',now:'2026-09-23'}).financial_candidates[0].company,'micron');
});
test('failed discovery preserves processing history for an already ingested release',()=>{
  const d=fresh();d.monitoring.checks=[{...check('company:micron'),finding:'new_disclosure',processed_at:'2026-09-22T13:00:00Z'}];
  const next=clone(d);deriveDiscovery(d,next,{scope:'discovery',completed_at:'2026-09-23T12:00:00Z',coverage:[{key:'company:micron',status:'failed',latest_disclosure:null}]},catalog);
  assert.equal(next.monitoring.checks[0].processed_at,'2026-09-22T13:00:00Z');
  assert.deepEqual(updatePlan(next,catalog,{mode:'earnings',now:'2026-09-23'}).financial_candidates,[]);
});
test('targeted batch failures can produce a default run summary and preserve financial facts',()=>{
  const d=materialize(ledger),at=new Date(Date.parse(d.updated_at)+86400000).toISOString();
  const manifest={...createManifest({scope:'batch',targets:['industry','calendar'],document:d,catalog,at,base_commit:'a'.repeat(40)}),completed_at:at};
  for(const c of manifest.coverage)c.status='failed';
  const result=buildCandidate({previousLedger:ledger,previousEvidence:evidence,proposal:clone(d),supporting:Object.fromEntries(Object.entries(ledger.supporting).map(([id,ref])=>[id,ledger.records[ref].payload])),evidenceInput:{},manifest,catalog,legacy});
  assert.deepEqual(result.issues,[]);assert.match(result.document.check_log[0].text,/0 \/ 2/);assert.deepEqual(result.document.metrics,d.metrics);
});
test('new runs cannot collect the retired news target',()=>{const d=materialize(ledger),base={document:d,catalog,at:d.updated_at,base_commit:'a'.repeat(40)};for(const opts of [{scope:'news'},{scope:'batch',targets:['news','calendar']},{scope:'discovery',targets:['news']}])assert.throws(()=>createManifest({...base,...opts}),/Retired target/);assert(!createManifest({...base,scope:'discovery'}).coverage.some(c=>c.key==='news'));});
test('future news updates cannot manufacture freshness',()=>{const d=materialize(ledger);d.news.items[0].updated_at='2030-01-01';assert(validateUpdates(d,catalog).some(i=>i.code==='NEWS_DATE'));});
test('a pending disclosure warning names the released report',()=>{const d=fresh();d.monitoring.calendar=[event];d.monitoring.checks=[{...check('company:micron','2026-10-01T21:00:00Z'),finding:'new_disclosure'}];assert.match(ui.warnings(d,Date.parse('2026-10-02'),'business')[0],/发现新披露：FY2026 Q4 财报（2026-09-30 发布）/);d.monitoring.calendar=[];assert.match(ui.warnings(d,Date.parse('2026-10-02'),'business')[0],/发现新披露：2026-06-24 发布的资料/);});
test('the 2027 and 2028 calendars follow the published exchange schedule',()=>{
  // Every weekday of the year, so a mistyped or missing date fails here.
  const weekdays=(year,pick)=>{const out=[];for(let t=Date.UTC(year,0,1,12);new Date(t).getUTCFullYear()===year;t+=86400000){const date=new Date(t).toISOString().slice(0,10),day=new Date(t).getUTCDay();if(day!==0&&day!==6&&pick(date))out.push(date.slice(5));}return out;};
  assert.deepEqual(weekdays(2027,d=>!ui.isSession(d)),['01-01','01-18','02-15','03-26','05-31','06-18','07-05','09-06','11-25','12-24']);
  assert.deepEqual(weekdays(2028,d=>!ui.isSession(d)),['01-17','02-21','04-14','05-29','06-19','07-04','09-04','11-23','12-25']);
  assert.deepEqual(weekdays(2027,d=>ui.closeHour(d)===13),['11-26']);
  assert.deepEqual(weekdays(2028,d=>ui.closeHour(d)===13),['07-03','11-24']);
  assert.equal(ui.missedSessions('2026-12-31T21:00:00Z',Date.parse('2027-01-04T23:30:00Z')),1);
});

const sweep=(scope,coverage,reads)=>({scope,completed_at:'2026-09-26T12:00:05Z',coverage,reads});
const cover=(key,evidence,finding='unchanged',url='https://example.com/new')=>({key,status:'verified',finding,evidence,reviewed_at:'2026-09-26T12:00:00Z',latest_disclosure:{url,published_at:'2026-09-25'},reason:'Swept.'});
const readOf=(source_id,url)=>({source_id,url,status:'read',reviewed_at:'2026-09-26T12:00:00Z'});
const industrySweep=[readOf('tf','https://www.trendforce.com/presscenter'),readOf('dx','https://www.dramexchange.com/Home/HomePrice?Source=NationalDramContract'),readOf('bok','https://ecos.bok.or.kr/api/StatisticSearch/sample/json/kr/1/10/402Y016/M')],industryIds=['tf','dx','bok'];
const checkOf=(d,key)=>d.monitoring.checks.find(c=>c.key===key);
test('a batch run that swept industry sources records the industry check, so the page stops calling it overdue',()=>{
  const d=fresh();d.monitoring.checks=[check('industry')];const late=Date.parse('2026-09-28T13:00:00Z');
  assert.match(ui.warnings(d,late,'industry').join(),/行业资料查新已逾期/);
  const next=clone(d);deriveDiscovery(d,next,sweep('batch',[cover('industry',industryIds)],industrySweep),catalog);
  assert.equal(checkOf(next,'industry').checked_at,'2026-09-26T12:00:00Z');
  assert.deepEqual(ui.warnings(next,late,'industry'),[]);
});
test('a batch import that read only a report, or missed a required index, is not an industry check',()=>{
  const d=fresh();d.monitoring.checks=[check('industry')];
  for(const [ids,reads] of [[['deck'],[readOf('deck','https://www.skhynix.com/ir/deck.pdf')]],[industryIds.slice(0,2),industrySweep.slice(0,2)],[industryIds,[]],[industryIds,industrySweep.map(r=>({...r,status:'failed'}))]]){
    const next=clone(d);deriveDiscovery(d,next,sweep('batch',[cover('industry',ids)],reads),catalog);
    assert.equal(checkOf(next,'industry').checked_at,'2026-09-22T12:00:00Z');
  }
});
test('a disclosure a batch run found and entered in the same run is not left waiting',()=>{
  const d=fresh();d.monitoring.checks=[check('industry')];const next=clone(d);
  deriveDiscovery(d,next,sweep('batch',[cover('industry',industryIds,'new_disclosure')],industrySweep),catalog);
  assert.equal(checkOf(next,'industry').processed_at,'2026-09-26T12:00:05Z');
  assert.deepEqual(ui.warnings(next,Date.parse('2026-09-26T13:00:00Z'),'industry'),[]);
});
test('a batch sweep keeps an older pending disclosure it did not enter',()=>{
  const d=fresh();d.monitoring.checks=[{...check('industry'),finding:'new_disclosure',processed_at:null}];const pending=d.monitoring.checks[0].latest_disclosure,next=clone(d);
  deriveDiscovery(d,next,sweep('batch',[cover('industry',industryIds,'new_disclosure','https://example.com/other')],industrySweep),catalog);
  const c=checkOf(next,'industry');
  assert.deepEqual([c.finding,c.latest_disclosure,c.processed_at??null,c.checked_at],['new_disclosure',pending,null,'2026-09-26T12:00:00Z']);
  assert.match(ui.warnings(next,Date.parse('2026-09-26T13:00:00Z'),'industry').join(),/发现新披露/);
});
test('a batch sweep that calls a newer item unchanged does not pre-clear a later discovery of it',()=>{
  const d=fresh();d.monitoring.checks=[check('industry')];const mid=clone(d);
  deriveDiscovery(d,mid,sweep('batch',[cover('industry',industryIds,'unchanged')],industrySweep),catalog);
  assert.equal(checkOf(mid,'industry').processed_at??null,null);
  const next=clone(mid);deriveDiscovery(mid,next,{...sweep('discovery',[cover('industry',industryIds,'new_disclosure')],industrySweep),completed_at:'2026-09-27T12:00:00Z'},catalog);
  assert.match(ui.warnings(next,Date.parse('2026-09-27T13:00:00Z'),'industry').join(),/发现新披露/);
});
test('a batch run checks a technology topic only when it read every registered entry source',()=>{
  const d=fresh();d.monitoring.checks=[check('technology:products')];
  const urls=catalog.monitoring.targets['technology:products'].entry_urls,ids=urls.map((_,i)=>'idx'+i),at=n=>checkOf(n,'technology:products').checked_at;
  const partial=clone(d);deriveDiscovery(d,partial,sweep('batch',[cover('technology:products',ids.slice(0,1))],[readOf(ids[0],urls[0])]),catalog);
  assert.equal(at(partial),'2026-09-22T12:00:00Z');
  const full=clone(d);deriveDiscovery(d,full,sweep('batch',[cover('technology:products',ids)],urls.map((u,i)=>readOf(ids[i],u))),catalog);
  assert.equal(at(full),'2026-09-26T12:00:00Z');
});
test('a batch import of company results still leaves that company\'s discovery date alone',()=>{
  const d=fresh();d.monitoring.checks=[check('company:nvidia')];const next=clone(d);
  deriveDiscovery(d,next,sweep('batch',[cover('company:nvidia',['idx'])],[readOf('idx','https://example.com')]),catalog);
  assert.equal(next.monitoring.checks[0].checked_at,'2026-09-22T12:00:00Z');
});
test('a look-alike host, an uncited read or an unreviewed read does not make a sweep',()=>{
  const targets=catalog.monitoring.targets,swept=(reads,ids=industryIds)=>sweepsEntrySources(sweep('batch',[],reads),cover('industry',ids),targets);
  assert.equal(swept(industrySweep),true);
  assert.equal(swept([readOf('tf','https://insights.trendforce.com/'),...industrySweep.slice(1)]),true);
  for(const url of ['https://eviltrendforce.com/','https://trendforce.com.evil.com/','https://evil.com/trendforce.com'])assert.equal(swept([readOf('tf',url),...industrySweep.slice(1)]),false,url);
  assert.equal(swept(industrySweep,industryIds.slice(1)),false);
  assert.equal(swept(industrySweep.map(r=>({...r,reviewed_at:null}))),false);
  assert.equal(sweepsEntrySources(sweep('industry',[],industrySweep),cover('industry',industryIds),targets),false);
});
test('a check date changed in a batch run that did not sweep the sources is rejected',()=>{
  const d=materialize(ledger);d.monitoring.checks=[check('industry')];
  const next=clone(d);next.monitoring.checks[0]={...check('industry','2026-09-26T12:00:00Z'),source_ids:['deck']};
  const deck=[readOf('deck','https://www.skhynix.com/ir/deck.pdf')];
  const codes=run=>validateUpdateTransition(d,next,run,catalog).map(i=>i.code);
  assert(codes(sweep('batch',[cover('industry',['deck'])],deck)).includes('DISCOVERY_SCOPE'));
  assert(!codes(sweep('batch',[{...cover('industry',industryIds),evidence:industryIds}],industrySweep)).includes('DISCOVERY_SCOPE'));
});
test('the header counts a run as an industry or technology check only where the page does',async()=>{
  const {buildUpdateStatus}=await import('../scripts/update-status.mjs');
  const live=read('data/monitor.json'),schedule=read('config/update-schedule.json'),files=dir=>fs.readdirSync(new URL('../'+dir,import.meta.url)).map(n=>read(dir+'/'+n));
  const receipts=files('data/releases'),status=buildUpdateStatus(live,files('data/history'),receipts,schedule,catalog.freshness,catalog.monitoring.targets);
  const latest=list=>list.filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1)??null;
  for(const key of ['industry','technology:facilities','technology:processes','technology:products']){
    const swept=receipts.filter(r=>r.state==='verified'&&!r.migration).flatMap(r=>(r.coverage||[]).filter(c=>c.key===key&&sweepsEntrySources(r,c,catalog.monitoring.targets)).map(c=>c.reviewed_at||r.completed_at));
    assert.equal(status.checks[key].last_checked_at,latest([...swept,live.monitoring.checks.find(c=>c.key===key)?.checked_at]),key);
  }
  // An industry import logged as a success is an attempt, not a check of the industry sources.
  const imported=clone(live);imported.check_log=[{at:'2030-01-01T00:00:00Z',status:'success',scope:'industry',text:'x'},...imported.check_log];
  const after=buildUpdateStatus(imported,files('data/history'),[],schedule,catalog.freshness,catalog.monitoring.targets);
  assert.equal(after.checks.industry.last_checked_at,live.monitoring.checks.find(c=>c.key==='industry').checked_at);
  assert.equal(after.checks.industry.last_attempt_at,'2030-01-01T00:00:00Z');
});
