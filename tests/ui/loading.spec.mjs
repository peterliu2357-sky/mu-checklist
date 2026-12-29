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
  answer();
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
  await page.goto('/#business');
  await expect(page.locator('#panel-business')).toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,1500));
  await expect.poll(()=>typeof deliver).toBe('function');
  const settled=page.waitForResponse('**/data/monitor.json?*');deliver();await settled;
  await expect(page.locator('#loading')).toBeHidden();
  expect(await page.evaluate(()=>window.scrollY)).toBe(1500);
});
