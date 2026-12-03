import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {clone} from '../pipeline/model.mjs';
import {rowChanges,recentChanges} from '../pipeline/changes.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const catalog=read('pipeline/catalog.json'),live=read('data/monitor.json');
const row=(d,metric,id)=>d.metrics.find(m=>m.id===metric).rows.find(r=>r.id===id);
const release=(before,after,scope='batch')=>({receipt:{scope,state:'verified',completed_at:'2026-12-03T01:00:00Z'},before,after});

test('a release that moves a reading lists the row with what it showed before',()=>{
  const base=clone(live);row(base,'contract','ddr5_spot').current=60.333;
  const next=clone(base);row(next,'contract','ddr5_spot').current=58.5;
  assert.deepEqual(rowChanges(base,next,catalog),[{ref:'mu.contract.ddr5_spot',was:'60.33 美元'}]);
  assert.deepEqual(rowChanges(live,clone(live),catalog),[]);
});
test('a new period with the same value, a new row and a rewritten card reading all count; notes do not',()=>{
  const base=clone(live);Object.assign(row(base,'contract','ddr4_contract'),{current:27.5,period:'2026 年 10 月'});
  const next=clone(base);
  row(next,'contract','ddr4_contract').period='2026 年 11 月';
  row(next,'contract','ddr4_spot').note='口径说明改写';
  next.metrics.find(m=>m.id==='supply').interpretation='改写后的解读。';
  const added={...row(next,'demand','pc_shipments'),id:'new_row',label:'新指标'};next.metrics.find(m=>m.id==='demand').rows.push(added);
  assert.deepEqual(rowChanges(base,next,catalog),[{ref:'mu.contract.ddr4_contract',was:'27.50 美元'},{ref:'mu.demand.new_row',was:null},{card:'supply'}]);
});
test('the page shows the latest research release that moved a row, skipping quote releases and quiet runs',()=>{
  const moved=clone(live);row(moved,'contract','ddr5_spot').current=58.5;moved.revision='moved';
  const quoted=clone(moved);quoted.quote.price+=1;quoted.revision='quoted';
  const recent=recentChanges([release(live,moved),release(moved,clone(moved)),release(moved,quoted,'quote')],catalog);
  assert.deepEqual([recent.revision,recent.total,recent.items[0].ref],['moved',1,'mu.contract.ddr5_spot']);
  assert.equal(recentChanges([release(moved,quoted,'quote')],catalog),null);
});
test('of two research releases that moved rows, the later one is shown, capped at the limit',()=>{
  const first=clone(live);row(first,'contract','ddr5_spot').current=58.5;first.revision='first';
  const second=clone(first);row(second,'contract','ddr4_spot').current=40;row(second,'contract','tlc_spot').current=12;second.revision='second';
  const chain=[release(live,first),release(first,second)];
  assert.equal(recentChanges(chain,catalog).revision,'second');
  assert.deepEqual([recentChanges(chain,catalog,1).total,recentChanges(chain,catalog,1).items.length],[2,1]);
  const unverified={...release(first,second),receipt:{scope:'batch',state:'planned',completed_at:'2026-12-04T01:00:00Z'}};
  assert.equal(recentChanges([release(live,first),unverified],catalog).revision,'first');
});
test('the generated page status carries the latest research release that moved a row',async()=>{
  const {readUpdateStatus}=await import('../scripts/update-status.mjs');
  const recent=readUpdateStatus(live,new URL('..',import.meta.url).pathname).recent_changes;
  const receipt=read(`data/releases/${recent.revision}.json`);
  assert.notEqual(receipt.scope,'quote');assert.equal(receipt.completed_at,recent.at);
  assert(recent.total>=recent.items.length&&recent.items.length>0);
});
