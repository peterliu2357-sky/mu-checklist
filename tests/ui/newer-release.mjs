// The built page draws its embedded records and downloads data only when release.json names a different release.
// These specs feed fixture data through the network, so every page they open is told a different release is published.
import {test as base,expect} from '@playwright/test';
export const test=base.extend({page:async({page},use)=>{
  await page.route('**/release.json?*',route=>route.fulfill({json:{schema_version:2,data_revision:'fixture'}}));
  await use(page);
}});
export {expect};
