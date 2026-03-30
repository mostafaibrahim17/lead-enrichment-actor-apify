import { CheerioCrawler, Configuration } from 'crawlee';
import { SourceResult, SourceOpts } from '../types.js';

export async function checkTeamSize(domain: string, _opts: SourceOpts): Promise<SourceResult> {
  const start = Date.now();
  const data: Record<string, unknown> = {
    employeeCount: 0,
    linkedinUrls: [] as string[],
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

      // Count team member cards/sections (common patterns)
      const teamSelectors = [
        '.team-member', '.team-card', '[class*="team"]',
        '.person', '.employee', '.staff',
        '.about-team li', '.team-grid > *',
      ];
      let memberCount = 0;
      for (const selector of teamSelectors) {
        const count = $(selector).length;
        if (count > memberCount) memberCount = count;
      }

      // Look for explicit employee count text (e.g., "200+ employees", "team of 50")
      const bodyText = $('body').text();
      const countPatterns = [
        /(\d[\d,]+)\+?\s*(?:employees|team members|people|engineers)/i,
        /team\s+of\s+(\d[\d,]+)/i,
        /(\d[\d,]+)\+?\s*(?:strong|person)\s+team/i,
      ];
      for (const pattern of countPatterns) {
        const match = bodyText.match(pattern);
        if (match) {
          const parsed = parseInt(match[1].replace(/,/g, ''), 10);
          if (parsed > memberCount) memberCount = parsed;
        }
      }

      if (memberCount > (data.employeeCount as number)) {
        data.employeeCount = memberCount;
      }

      // Collect LinkedIn profile URLs
      $('a[href*="linkedin.com/in/"]').each((_, el) => {
        const href = $(el).attr('href');
        if (href) (data.linkedinUrls as string[]).push(href);
      });
    },
  }, config);

  const stats = await crawler.run([
    `https://${domain}/about`,
    `https://${domain}/team`,
    `https://${domain}/about-us`,
  ]);
  if (stats.requestsFailed > 0 && stats.requestsFinished === 0) {
    return { source: 'teamSize', status: 'error', durationMs: Date.now() - start, data: null, error: 'All requests failed' };
  }
  return { source: 'teamSize', status: 'ok', durationMs: Date.now() - start, data };
}
