import {test,expect} from './newer-release.mjs';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {cycleSignals,ruleText}=createRequire(import.meta.url)('../../lib/monitor-core.js');
const data=JSON.parse(fs.readFileSync(new URL('../../data/monitor.json',import.meta.url)));
const signal=id=>cycleSignals(data).find(s=>s.metric.id===id);
for(const width of [320,390,860])test(`cycle tab signals and sections at ${width}px`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height:900});
  await page.route('**/data/monitor.json?*',r=>r.fulfill({json:data}));
  await page.goto('/#cycle');
  await expect(page.locator('#panel-industry')).toBeVisible();
  await expect(page.locator('.nav [data-panel="industry"]')).toHaveText('周期');
  await expect(page.locator('.cycle-signal')).toHaveCount(2);
  await expect(page.locator('.cycle-signal .signal-lead').first()).toContainText('回测');
  await expect(page.locator('.cycle-signal .signal-price-lead').first()).toContainText('股价高点');
  await expect(page.locator('.cycle-signal .signal-rule')).toHaveCount(2);
  // Fixed readings: Micron's inventory days through FY2026 Q4 fire the rule; the export card has too little history.
  await expect(page.locator('.cycle-signal[data-metric="inventory"] .signal-rule b')).toHaveText(ruleText(signal('inventory').rule).head);
  await expect(page.locator('.cycle-signal[data-metric="inventory"] .signal-rule')).toHaveText(ruleText(signal('inventory').rule).head+ruleText(signal('inventory').rule).body);
  await expect(page.locator('.cycle-signal[data-metric="demand"] .signal-rule b')).toHaveText(ruleText(signal('demand').rule).head);
  await expect(page.locator('.signal-note').first()).toContainText('不是对股价的判断');
  for(const id of ['price','supply','demand'])await expect(page.locator(`#cycle-${id}`)).toBeAttached();
  await expect(page.locator('#cycle-demand .group-total')).toContainText('本页计算');
  await expect(page.locator('#panel-ecosystem .group-total')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect(page.locator('#supply')).not.toContainText('美光对 DRAM');
  await expect(page.locator('#company-outlook')).toContainText('美光对 DRAM');
  await page.locator('.cycle-signal[data-metric="inventory"]').click();
  await expect(page.locator('#panel-business')).toBeVisible();
  await expect(page.locator('#inventory')).toBeInViewport();
  await page.locator('.nav [data-panel="overview"]').click();
  await page.locator('#agent-outlook [data-panel-link="industry"]').click();
  await expect(page.locator('#panel-industry')).toBeVisible();
  expect(errors).toEqual([]);
});
test('signal cards draw past quarters plus the live quarter as a trend line',async({page})=>{
  const d=structuredClone(data),days=d.metrics.find(m=>m.id==='inventory').rows.find(r=>r.id==='days');
  // Synthetic past quarters for layout only.
  d.series={'mu.inventory.days':[['FY2026 Q2','2026-02-26',118],['FY2026 Q3','2026-05-28',120]].map(([financial_period,period_end,value])=>({financial_period,period_end,value,unit:'days',sources:[{id:'x',url:'https://example.com/',published_at:period_end}],record_id:'a'.repeat(64)}))};
  await page.setViewportSize({width:390,height:900});
  await page.route('**/data/monitor.json?*',r=>r.fulfill({json:d}));
  await page.goto('/#cycle');
  const card=page.locator('.cycle-signal[data-metric="inventory"]');
  await expect(card.locator('.sparkline circle.dot')).toHaveCount(3);
  await expect(card.locator('.sparkline svg')).toHaveAttribute('aria-label',`FY2026 Q2 118天；FY2026 Q3 120天；${d.financial_period} ${days.current}天`);
  await expect(page.locator('.cycle-signal[data-metric="margin"] .sparkline')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('dated industry readings draw a trend on their 周期 card rows',async({page})=>{
  const d=structuredClone(data),contract=d.metrics.find(m=>m.id==='contract'),spot=contract.rows.find(r=>r.id==='ddr4_spot'),tlc=contract.rows.find(r=>r.id==='tlc_spot');
  spot.current=46.32;spot.as_of='2026-10-06';tlc.as_of='2026-10-05';
  // Synthetic past readings for layout only.
  const points=(rows,unit)=>rows.map(([as_of,value])=>({as_of,value,unit,sources:[{id:'x',url:'https://example.com/',published_at:as_of}],record_id:'a'.repeat(64)}));
  d.series={'mu.contract.ddr4_spot':points([['2026-09-22',46.04],['2026-09-29',46.32]],'USD'),'mu.contract.tlc_spot':points([['2026-09-21',19.883],['2026-09-28',19.396]],'USD')};
  await page.setViewportSize({width:320,height:900});
  await page.route('**/data/monitor.json?*',r=>r.fulfill({json:d}));
  await page.goto('/#cycle');
  const spotRow=page.locator('#contract .ledger-row').filter({hasText:spot.label});
  await expect(spotRow.locator('.sparkline circle.dot')).toHaveCount(3);
  await expect(spotRow.locator('.sparkline figcaption')).toHaveText('09-2210-06');
  const row=page.locator('#contract .ledger-row').filter({hasText:tlc.label});
  await expect(row.locator('.sparkline circle.dot')).toHaveCount(3);
  await expect(page.locator('#contract .ledger-row').filter({hasText:'普通型 DRAM 合同价环比'}).locator('.sparkline')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('the cycle read, spot premium and inventory ratio render from stored rows',async({page})=>{
  const d=structuredClone(data),contract=d.metrics.find(m=>m.id==='contract'),supply=d.metrics.find(m=>m.id==='supply');
  // Synthetic rows for layout only, replacing any published ones so the expected values stay fixed.
  contract.rows=contract.rows.filter(r=>!/_contract$/.test(r.id));supply.rows=supply.rows.filter(r=>!/^korea_ic_/.test(r.id));
  const add=(rows,id,label,current,unit,as_of)=>rows.push({id,label,current,previous:null,unit,source_ids:rows[0].source_ids,kind:'行业报价',evidence_type:'direct',period:as_of,location:'x',note:'',as_of});
  add(contract.rows,'ddr4_contract','DDR4 8Gb (1Gx8) 合同价',25,'USD','2026-08');
  contract.rows.find(r=>r.id==='ddr4_spot').current=46.357;
  add(supply.rows,'korea_ic_inventory','库存指数',118.7,'index','2026-08');
  add(supply.rows,'korea_ic_shipment','出货指数',138.2,'index','2026-08');
  const pts=list=>list.map(([as_of,value])=>({as_of,value,unit:'index',sources:[{id:'x',url:'https://example.com/',published_at:as_of}],record_id:'a'.repeat(64)}));
  d.series={...d.series,'mu.supply.korea_ic_inventory':pts([['2026-06',97.6],['2026-07',120.1]]),'mu.supply.korea_ic_shipment':pts([['2026-06',148],['2026-07',117.8]])};
  const published=JSON.parse(fs.readFileSync(new URL('../../data/outlook.json',import.meta.url)));
  // Drop published points that cite the rows replaced above, so the analysis still resolves.
  const replaced=ref=>/_contract$|\.korea_ic_/.test(ref);
  const outlook={...published,summary_refs:published.summary_refs.filter(r=>!replaced(r)),sections:published.sections.map(s=>({...s,points:s.points.filter(p=>!p.refs.some(replaced))})),signals:{...published.signals,items:published.signals.items.filter(i=>!i.refs.some(replaced))}};
  const {stampOutlook}=await import('../../pipeline/outlook.mjs');
  const stamped=stampOutlook({...outlook,cycle_log:[],cycle_read:{call:'rising',text:'库存天数 {{mu.inventory.days}}，尚未出现回测中的见顶信号。',refs:['mu.inventory.days']}},d,'2026-10-22T01:00:00Z');
  await page.setViewportSize({width:320,height:900});
  await page.route('**/data/monitor.json?*',r=>r.fulfill({json:d}));
  await page.route('**/data/outlook.json?*',r=>r.fulfill({json:stamped}));
  await page.goto('/#cycle');
  const read=page.locator('#cycle-read');
  await expect(read.locator('.cr-head .cr-call')).toHaveText('上行');
  await expect(read.locator('.cr-line')).toContainText(`${d.metrics.find(m=>m.id==='inventory').rows.find(r=>r.id==='days').current} 天`);
  await read.locator('.cr-log summary').click();
  await expect(read.locator('.cr-log li')).toHaveCount(1);
  await expect(read.locator('.cr-log li .cr-grade')).toHaveText('待评分');
  await expect(read.locator('.cr-log summary')).toContainText('尚无评分');
  await expect(page.locator('#cycle-price .spot-premium .premium-row')).toHaveCount(1);
  await expect(page.locator('#cycle-price .spot-premium .premium-value')).toHaveText('+85.4%');
  const ratio=page.locator('#cycle-supply .inventory-ratio');
  await expect(ratio.locator('.current')).toHaveText('0.86');
  await expect(ratio.locator('.sparkline circle.dot')).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
for(const width of [320,860])test(`maker comparison and worded history fit at ${width}px`,async({page})=>{
  const d=structuredClone(data),errors=[];page.on('pageerror',e=>errors.push(e.message));
  // Synthetic wording for layout only.
  const point=(financial_period,period_end,value)=>({financial_period,period_end,value,unit:'',sources:[{id:'x',url:'https://example.com/',published_at:period_end}],record_id:'a'.repeat(64)});
  d.series={...d.series,'mu.asp.dram':[point('FY2026 Q2','2026-02-26','合成表述甲：一段较长的区间表述'),point('FY2026 Q3','2026-05-28','合成表述乙')]};
  await page.setViewportSize({width,height:900});
  await page.route('**/data/monitor.json?*',r=>r.fulfill({json:d}));
  await page.goto('/#cycle');
  const makers=page.locator('#cycle-supply .makers');
  await expect(makers).toContainText('存储厂对照');
  await expect(makers.locator('.group-parts li').first()).toContainText('美光');
  await expect(makers.locator('.group-parts li',{hasText:'美光'}).first()).toContainText(/同比 [+−]/);
  await expect(makers.locator('.group-parts li',{hasText:'美光'}).last()).toContainText(/环比 [+−]/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await makers.locator('a[data-metric="capex"]').click();
  await expect(page.locator('#panel-business')).toBeVisible();
  const history=page.locator('#asp .worded-trend').first();
  await expect(history.locator('li')).toHaveCount(3);
  await expect(history.locator('li.last')).toContainText(d.metrics.find(m=>m.id==='asp').rows.find(r=>r.id==='dram').current);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('the close is shown against its 52-week high once the quote stores one',async({page})=>{
  const d=structuredClone(data);d.quote={...d.quote,price:730.57,high_52w:1213.56,high_52w_date:'2026-06-25'};
  await page.route('**/data/monitor.json*',r=>r.fulfill({json:d}));
  await page.setViewportSize({width:320,height:800});
  await page.goto('/#overview-data');
  await expect(page.locator('#overview-data .quote-high')).toHaveText('较近 52 周最高收盘 $1,213.56（2026-06-25）低 39.8%');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto('/#cycle');
  await expect(page.locator('.signal-note').first()).toContainText(/MU 最新常规收盘（[^）]+）较近 52 周最高收盘 \$1,213\.56（2026-06-25）低 39\.8%。/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  delete d.quote.high_52w;delete d.quote.high_52w_date;
  await page.reload();
  await expect(page.locator('.signal-note').first()).not.toContainText('52 周');
});
