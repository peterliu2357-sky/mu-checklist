import {test,expect} from '@playwright/test';
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync(new URL('../../data/monitor.json',import.meta.url)));
const row=(metric,id)=>data.metrics.find(m=>m.id===metric).rows.find(r=>r.id===id);
const utc=at=>at.slice(0,16).replace('T',' ')+' UTC';

test('Micron rows with stored past quarters draw them, on the key data cards and on the company tab',async({page})=>{
  await page.goto('/#overview-data');
  const days=page.locator('.fact-card',{hasText:'库存天数'}),past=data.series['mu.inventory.days'].at(-1);
  await expect(days.locator('.sparkline circle.dot')).toHaveCount(8);
  await expect(days.locator('.sparkline svg')).toHaveAttribute('aria-label',new RegExp(`${past.financial_period} ${past.value}天；${data.financial_period} ${row('inventory','days').current}天$`));
  // A worded disclosure has no line, and a number without stored history shows none rather than an empty frame.
  await expect(page.locator('.fact-card',{hasText:'DRAM 售价环比'}).locator('.sparkline')).toHaveCount(0);
  await expect(page.locator('.fact-card',{hasText:'总库存'}).locator('.sparkline')).toHaveCount(0);
  await page.goto('/#revenue');
  const total=page.locator('#revenue .ledger-row').filter({hasText:'总收入'}).first();
  await expect(total.locator('.sparkline figcaption')).toHaveText(`${data.series['mu.revenue.total'].at(-7).financial_period}${data.financial_period}`);
  const before=data.series['mu.revenue.total'].at(-1);
  await expect(total.locator('.sparkline svg')).toHaveAttribute('aria-label',new RegExp(`${before.financial_period} ${(before.value/100).toFixed(2)}亿美元；${data.financial_period} ${(row('revenue','total').current/100).toFixed(2)}亿美元$`));
  await expect(page.locator('#revenue .ledger-row').filter({hasText:'NAND 收入'}).first().locator('.sparkline')).toHaveCount(0);
  await expect(page.locator('#asp .worded-trend').first()).toBeVisible();
});

test('the updates tab dates each scope from the release chain and keeps the full check as its own line',async({page})=>{
  const status=await (await page.request.get('/data/update-status.json')).json();
  await page.goto('/#updates');
  const lines=page.locator('.update-status .line');
  await expect(lines.filter({hasText:'美光资料 · 最近核查'})).toContainText(utc(status.checks['company:micron'].last_checked_at));
  await expect(lines.filter({hasText:'行业资料 · 最近核查'})).toContainText(utc(status.checks.industry.last_checked_at));
  await expect(lines.filter({hasText:'常规收盘 · 最近核查'})).toContainText(utc(status.checks.quote.last_checked_at));
  await expect(lines.filter({hasText:'上次全量原文核查'})).toContainText(utc(data.last_successful_check_at));
  await page.goto('/#overview-data');
  await page.locator('.calendar-details>summary').click();
  await expect(page.locator('.calendar-company').first()).toContainText(`核查 ${status.checks['company:micron'].last_checked_at.slice(0,10)} UTC`);
  const oracle=data.ecosystem.companies.find(c=>c.id==='oracle');
  await expect(page.locator('.calendar-company',{hasText:oracle.name})).toContainText(`核查 ${status.checks['company:oracle'].last_checked_at.slice(0,10)} UTC`);
});
