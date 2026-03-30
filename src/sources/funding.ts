import { Actor } from 'apify';
import { SourceResult, SourceOpts } from '../types.js';

export async function checkFunding(domain: string, opts: SourceOpts): Promise<SourceResult> {
  const start = Date.now();
  const slug = domain.replace(/\.(com|io|co|app|dev|tech|so|town)$/, '');
  const run = await Actor.call(
    'pratikdani/crunchbase-companies-scraper',
    { url: `https://www.crunchbase.com/organization/${slug}`, maxItems: 1 },
    { waitSecs: Math.floor(opts.timeoutMs / 1000), memory: 512 },
  );
  if (run.status !== 'SUCCEEDED') {
    return { source: 'funding', status: 'timeout', durationMs: Date.now() - start, data: null };
  }
  const { items } = await Actor.newClient().dataset(run.defaultDatasetId).listItems();
  return { source: 'funding', status: 'ok', durationMs: Date.now() - start, data: items[0] ?? null };
}
