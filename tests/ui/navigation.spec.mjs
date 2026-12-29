// Long panels are reached through jump links, and the source list stays folded until asked for. Runs on the embedded published records.
import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const top=locator=>locator.evaluate(el=>Math.round(el.getBoundingClientRect().top));
// Below the sticky tab bar and near the top of the window.
const landed=(page,id)=>expect.poll(async()=>{const y=await top(page.locator('#'+id));return y>=40&&y<140;}).toBe(true);
const open=async(page,hash)=>{await page.goto('/'+hash);await expect(page.locator('#loading')).toBeHidden();};

for(const width of [320,390,1280])test(`周期 and 公司 jump links bring their section under the tab bar at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});
  await open(page,'#industry');
  for(const [name,id] of [['供给','cycle-supply'],['需求','cycle-demand'],['周期信号','cycle-signals'],['价格','cycle-price']]){
    await page.locator('#panel-industry .company-jumps a',{hasText:name}).click();
    await landed(page,id);
  }
  await page.locator('.nav button[data-panel="business"]').click();
  const links=page.locator('#panel-business .company-jumps a');
  expect(await links.count()).toBeGreaterThanOrEqual(9);
  await links.filter({hasText:'现金流'}).click();
  await expect(page.locator('#panel-business')).toBeVisible();
  await landed(page,'cash');
  await links.filter({hasText:'制造与技术'}).click();
  await landed(page,'manufacturing');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
});
test('cycle signal cards stack on a phone and share the row on a desktop',async({page})=>{
  const boxes=async()=>Promise.all((await page.locator('.signal-grid .cycle-signal').all()).map(card=>card.boundingBox()));
  await page.setViewportSize({width:390,height:844});await open(page,'#industry');
  let cards=await boxes();expect(cards.length).toBeGreaterThanOrEqual(2);
  for(const card of cards)expect(card.width).toBeGreaterThan(300);
  expect(cards[1].y).toBeGreaterThan(cards[0].y+cards[0].height-1);
  await page.setViewportSize({width:1280,height:900});
  cards=await boxes();expect(cards[1].y).toBe(cards[0].y);
  const grid=await page.locator('.signal-grid').boundingBox();
  expect(cards.reduce((sum,card)=>sum+card.width,0)).toBeGreaterThan(grid.width*0.9);
});
test('the source list is folded, and its filter narrows it',async({page})=>{
  await page.setViewportSize({width:390,height:844});await open(page,'#updates');
  const entries=page.locator('.source-entry'),total=await entries.count();
  expect(total).toBeGreaterThan(100);
  await expect(entries.first()).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBeLessThan(6000);
  await page.locator('details.source-directory>summary').click();await expect(entries.first()).toBeVisible();
  await page.locator('#source-filter').fill('trendforce');
  const shown=await entries.evaluateAll(list=>list.filter(el=>!el.hidden).length);
  expect(shown).toBeGreaterThan(0);expect(shown).toBeLessThan(total);
  await expect(page.locator('#source-count')).toHaveText(`符合 ${shown} 个`);
  for(const text of await entries.evaluateAll(list=>list.filter(el=>!el.hidden).map(el=>el.textContent.toLowerCase())))expect(text).toContain('trendforce');
  await page.locator('#source-filter').fill('');
  expect(await entries.evaluateAll(list=>list.filter(el=>!el.hidden).length)).toBe(total);
});
test('the home analysis shows the latest close under the conclusion',async({page})=>{
  await page.setViewportSize({width:390,height:844});await open(page,'#overview');
  const line=page.locator('#overview-analysis .quote-line');
  await expect(line).toBeVisible();await expect(line).toContainText('MU 常规收盘');
  expect(await top(line)).toBeGreaterThan(await top(page.locator('#agent-outlook')));
  expect(await top(line)).toBeLessThan(await top(page.locator('#overview-analysis .ao-section').first()));
});
for(const width of [320,1280])test(`周期 · 需求 lists each cloud company's capex guidance beside its previous guidance at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});await open(page,'#industry');
  const card=page.locator('#cycle-demand #capex-guidance'),lines=card.locator('.group-parts li');
  await expect(card).toBeVisible();
  const names=await lines.locator('a').allTextContents();
  for(const name of ['Microsoft','Amazon','Alphabet','Oracle','Meta'])expect(names).toContain(name);
  for(const line of await lines.all())await expect(line.locator('strong')).toHaveText(/美元/);
  await expect(lines.filter({hasText:'前次'}).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0);
  await lines.locator('a',{hasText:'Meta'}).click();
  await expect(page.locator('#panel-ecosystem')).toBeVisible();await expect(page.locator('#partner-meta')).toBeVisible();
});

test('周期 says how many logged reads were graded, how many held and how many quarters they tested',async({page})=>{
  const {gradeTally}=createRequire(import.meta.url)('../../lib/outlook-core.js');
  const log=JSON.parse(fs.readFileSync(new URL('../../data/outlook.json',import.meta.url))).cycle_log,t=gradeTally(log);
  expect(t.graded).toBeGreaterThan(0);
  await page.setViewportSize({width:390,height:900});
  await page.goto('/#cycle');
  const read=page.locator('#cycle-read');
  await expect(read.locator('.cr-log summary')).toContainText(`已评分 ${t.graded} 条，应验 ${t.hits} 条（对应 ${t.quarters} 个财季）`);
  await read.locator('.cr-log summary').click();
  await expect(read.locator('.cr-log li .cr-grade').filter({hasText:'应验 · FY2027 Q1'}).first()).toBeVisible();
  await expect(read.locator('.cr-log .ao-note')).toContainText('同一财季内的多条判断对应同一次检验');
});
