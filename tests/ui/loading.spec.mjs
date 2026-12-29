import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const published=JSON.parse(fs.readFileSync(new URL('../../data/monitor.json',import.meta.url)));
const fixture=JSON.parse(fs.readFileSync(new URL('../fixtures/baseline.json',import.meta.url)));
const dataRequests=page=>{const seen=[];page.on('request',r=>{if(/\/data\/[a-z-]+\.json/.test(r.url()))seen.push(r.url());});return seen;};

test('a current page shows its embedded records without downloading data',async({page})=>{
  const seen=dataRequests(page);
  const manifest=page.waitForResponse('**/release.json?*');
  await page.goto('/');await manifest;
  await expect(page.locator('#loading')).toBeHidden();
  await expect(page.locator('#panel-overview')).toContainText(published.financial_period);
  await expect(page.locator('#freshness')).toBeEmpty();await expect(page.locator('#update-health')).toBeHidden();
  expect(seen).toEqual([]);
});
test('records appear before the release check answers',async({page})=>{
  let answer;await page.route('**/release.json?*',route=>{answer=()=>route.continue();});
  await page.goto('/#industry');
  await expect(page.locator('#panel-industry')).toBeVisible();await expect(page.locator('#cycle-price')).toBeVisible();
  await expect(page.locator('#freshness')).toBeEmpty();
  await answer();
});
test('a newer published release replaces the embedded records',async({page})=>{
  const next=structuredClone(fixture);
  await page.route('**/release.json?*',route=>route.fulfill({json:{data_sha256:'newer',outlook_sha256:'newer',update_status_sha256:'newer'}}));
  await page.route('**/data/monitor.json?*',route=>route.fulfill({json:next}));
  await page.goto('/#overview-data');
  await expect(page.locator('.data-heading').first()).toContainText(next.financial_period);
  await expect(page.locator('#freshness')).toBeEmpty();
});
test('an unreachable site keeps the embedded records and says so',async({page})=>{
  await page.route('**/*.json?*',route=>route.abort());
  await page.goto('/');
  await expect(page.locator('#panel-overview')).toContainText(published.financial_period);
  await expect(page.locator('#freshness')).toContainText('备用资料');await expect(page.locator('#update-health')).toHaveText('备用记录');
});
test('late records do not move a reader who has scrolled',async({page})=>{
  let deliver;const next=structuredClone(published);
  await page.route('**/release.json?*',route=>route.fulfill({json:{}}));
  await page.route('**/data/monitor.json?*',route=>{deliver=()=>route.fulfill({json:next});});
  next.financial_published_at='2026-12-18';
  // A metric address scrolls to its card, so following it again would move the reader.
  await page.goto('/#cash');
  await expect(page.locator('#panel-business')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(2000);
  await page.evaluate(()=>window.scrollTo({top:1500,behavior:'instant'}));
  await expect.poll(()=>typeof deliver).toBe('function');
  const settled=page.waitForResponse('**/data/monitor.json?*');deliver();await settled;
  // Long enough for a scroll to the card to have carried the reader away.
  await page.waitForTimeout(700);
  expect(await page.evaluate(()=>window.scrollY)).toBe(1500);
  // The late records were drawn all the same.
  await page.locator('.nav button[data-panel="overview"]').click();await page.locator('[data-overview-view="data"]').click();
  await expect(page.locator('#overview-data .section-intro')).toContainText('2026-12-18');
});
test('late records that match the page leave what the reader opened alone',async({page})=>{
  let deliver;
  await page.route('**/release.json?*',route=>route.abort());
  await page.route('**/data/monitor.json?*',route=>{deliver=()=>route.continue();});
  await page.goto('/#updates');
  await page.locator('details.source-directory>summary').click();await page.locator('#source-filter').fill('trendforce');
  const shown=await page.locator('.source-entry').evaluateAll(list=>list.filter(el=>!el.hidden).length);
  await expect.poll(()=>typeof deliver).toBe('function');
  const settled=page.waitForResponse('**/data/monitor.json?*');deliver();await settled;await page.waitForTimeout(300);
  await expect(page.locator('#source-filter')).toHaveValue('trendforce');
  expect(await page.locator('.source-entry').evaluateAll(list=>list.filter(el=>!el.hidden).length)).toBe(shown);
  await expect(page.locator('#freshness')).toBeEmpty();await expect(page.locator('#update-health')).toBeHidden();
});
test('the refresh button answers after every outcome',async({page})=>{
  let online=false,release;
  await page.route('**/release.json?*',route=>{release=route;});
  await page.route('**/data/*.json?*',route=>online?route.continue():route.abort());
  await page.goto('/#updates');
  // Asked for while the first check is still out: it waits, then reports its own result.
  const early=dataRequests(page);
  await page.locator('#refresh-data').click();
  await expect(page.locator('#refresh-state')).toHaveText('正在载入已发布的记录…');
  await page.waitForTimeout(300);expect(early).toEqual([]);
  await release.abort();
  await expect(page.locator('#refresh-state')).toHaveText('载入失败，请稍后重试。');
  await expect(page.locator('#freshness')).toContainText('备用资料');await expect(page.locator('#update-health')).toHaveText('备用记录');
  online=true;await page.locator('#refresh-data').click();
  await expect(page.locator('#refresh-state')).toContainText('已载入');
  await expect(page.locator('#freshness')).toBeEmpty();await expect(page.locator('#update-health')).toBeHidden();
  online=false;await page.locator('#refresh-data').click();
  await expect(page.locator('#refresh-state')).toHaveText('载入失败，请稍后重试。');
  await expect(page.locator('#freshness')).toContainText('最新记录载入失败');
});
