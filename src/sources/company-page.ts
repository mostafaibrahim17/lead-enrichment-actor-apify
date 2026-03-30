import { CheerioCrawler, Configuration } from 'crawlee';
import { SourceResult, SourceOpts } from '../types.js';

export async function checkCompanyPage(domain: string, _opts: SourceOpts): Promise<SourceResult> {
  const start = Date.now();
  const data: Record<string, unknown> = {
    hasPricing: false,
    hasCareers: false,
    hasGithub: false,
    linkedinUrl: null as string | null,
    twitterUrl: null as string | null,
    githubUrl: null as string | null,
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

      // Scan all links on the page
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const hrefLower = href.toLowerCase();

        // Check for pricing page
        if (hrefLower.includes('/pricing') || hrefLower.includes('/plans')) {
          data.hasPricing = true;
        }

        // Check for careers page
        if (hrefLower.includes('/careers') || hrefLower.includes('/jobs') || hrefLower.includes('/join')) {
          data.hasCareers = true;
        }

        // Check for GitHub presence
        if (hrefLower.includes('github.com/')) {
          data.hasGithub = true;
          if (!data.githubUrl) data.githubUrl = href;
        }

        // Check for LinkedIn
        if (hrefLower.includes('linkedin.com/company/')) {
          if (!data.linkedinUrl) data.linkedinUrl = href;
        }

        // Check for Twitter/X
        if (hrefLower.includes('twitter.com/') || hrefLower.includes('x.com/')) {
          if (!data.twitterUrl) data.twitterUrl = href;
        }
      });
    },
  }, config);

  const stats = await crawler.run([
    `https://${domain}`,
    `https://${domain}/about`,
  ]);
  if (stats.requestsFailed > 0 && stats.requestsFinished === 0) {
    return { source: 'companyPage', status: 'error', durationMs: Date.now() - start, data: null, error: 'All requests failed' };
  }
  return { source: 'companyPage', status: 'ok', durationMs: Date.now() - start, data };
}
