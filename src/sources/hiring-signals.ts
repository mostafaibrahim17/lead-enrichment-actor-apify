import { CheerioCrawler, Configuration } from 'crawlee';
import { SourceResult, SourceOpts } from '../types.js';

export async function checkHiringSignals(domain: string, _opts: SourceOpts): Promise<SourceResult> {
  const start = Date.now();
  const data: Record<string, unknown> = {
    openRoles: 0,
    departments: [] as string[],
    locations: [] as string[],
  };
  const config = new Configuration({ persistStorage: false });

  const crawler = new CheerioCrawler({
    maxRequestRetries: 1,
    requestHandlerTimeoutSecs: 15,
    maxRequestsPerCrawl: 6,
    useSessionPool: true,
    sessionPoolOptions: { maxPoolSize: 20 },
    async requestHandler({ $, session, request }) {
      if ($.html().includes('unusual traffic') || $.html().includes('captcha')) {
        session?.retire();
        throw new Error(`Blocked on ${request.url}`);
      }
      session?.markGood();

      // Count job listings (common patterns across career pages)
      const jobSelectors = [
        '.job-listing', '.job-card', '.job-post', '.opening',
        '[class*="job"]', '[class*="position"]', '[class*="role"]',
        '.careers-list li', '.openings-list li',
        'tr[class*="job"]', 'tr[class*="position"]',
      ];
      let roleCount = 0;
      for (const selector of jobSelectors) {
        const count = $(selector).length;
        if (count > roleCount) roleCount = count;
      }

      // Fallback: look for explicit count in text (e.g., "42 open positions")
      const bodyText = $('body').text();
      const countPatterns = [
        /(\d+)\s*(?:open|current)?\s*(?:positions?|roles?|openings?|jobs?)/i,
        /(?:we(?:'re| are)\s+hiring\s+)?(\d+)\s+(?:positions?|roles?)/i,
      ];
      for (const pattern of countPatterns) {
        const match = bodyText.match(pattern);
        if (match) {
          const parsed = parseInt(match[1], 10);
          if (parsed > roleCount) roleCount = parsed;
        }
      }

      if (roleCount > (data.openRoles as number)) {
        data.openRoles = roleCount;
      }

      // Extract department names
      const deptSelectors = [
        '.department', '.team-name', '[class*="department"]',
        '.category', 'h3', 'h4',
      ];
      const departments = new Set<string>(data.departments as string[]);
      for (const selector of deptSelectors) {
        $(selector).each((_, el) => {
          const text = $(el).text().trim();
          if (text.length > 2 && text.length < 50) {
            departments.add(text);
          }
        });
      }
      data.departments = [...departments];

      // Extract locations
      const locationSelectors = [
        '.location', '[class*="location"]',
        '.job-location', '.office',
      ];
      const locations = new Set<string>(data.locations as string[]);
      for (const selector of locationSelectors) {
        $(selector).each((_, el) => {
          const text = $(el).text().trim();
          if (text.length > 2 && text.length < 80) {
            locations.add(text);
          }
        });
      }
      data.locations = [...locations];
    },
  }, config);

  const stats = await crawler.run([
    `https://${domain}/careers`,
    `https://${domain}/jobs`,
  ]);
  if (stats.requestsFailed > 0 && stats.requestsFinished === 0) {
    return { source: 'hiringSignals', status: 'error', durationMs: Date.now() - start, data: null, error: 'All requests failed' };
  }
  return { source: 'hiringSignals', status: 'ok', durationMs: Date.now() - start, data };
}
