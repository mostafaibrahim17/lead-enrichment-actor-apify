import { Actor } from 'apify';
import { withTimeout } from './utils.js';
import { checkBlogActivity } from './sources/blog-activity.js';
import { checkCompanyPage } from './sources/company-page.js';
import { checkFunding } from './sources/funding.js';
import { checkTeamSize } from './sources/team-size.js';
import { checkHiringSignals } from './sources/hiring-signals.js';
import { scoreLead } from './scoring.js';
import { SourceResult } from './types.js';

function mergeData(results: SourceResult[]): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const r of results) {
    if (r.data) {
      merged[r.source] = r.data;
    }
  }
  return merged;
}

await Actor.init();
const input = await Actor.getInput<{ domains: string[]; timeoutPerSourceSecs?: number }>();
const timeoutMs = (input?.timeoutPerSourceSecs ?? 120) * 1000;

for (const domain of input?.domains ?? []) {
  const results = await Promise.allSettled([
    withTimeout(checkBlogActivity(domain, { timeoutMs }), timeoutMs, 'blogActivity'),
    withTimeout(checkCompanyPage(domain, { timeoutMs }), timeoutMs, 'companyPage'),
    withTimeout(checkFunding(domain, { timeoutMs }), timeoutMs, 'funding'),
    withTimeout(checkTeamSize(domain, { timeoutMs }), timeoutMs, 'teamSize'),
    withTimeout(checkHiringSignals(domain, { timeoutMs }), timeoutMs, 'hiringSignals'),
  ]);
  const sourceResults = results
    .filter((r): r is PromiseFulfilledResult<SourceResult> => r.status === 'fulfilled')
    .map((r) => r.value);
  await Actor.pushData({ ...scoreLead(domain, sourceResults), enrichedData: mergeData(sourceResults) });
}
await Actor.exit();
