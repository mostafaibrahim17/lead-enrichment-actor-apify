import { CheerioCrawler, Configuration } from 'crawlee';
import { SourceResult, SourceOpts } from '../types.js';

export async function checkBlogActivity(domain: string, _opts: SourceOpts): Promise<SourceResult> {
  const start = Date.now();
  const posts: Date[] = [];
  const config = new Configuration({ persistStorage: false });

  const crawler = new CheerioCrawler({
    maxRequestRetries: 1,
    requestHandlerTimeoutSecs: 15,
    maxRequestsPerCrawl: 8,
    async requestHandler({ $ }) {
      $('time[datetime]').each((_, el) => {
        const d = new Date($(el).attr('datetime')!);
        if (!isNaN(d.getTime())) posts.push(d);
      });
      // Also check JSON-LD datePublished
      $('script[type="application/ld+json"]').each((_, el) => {
        try {
          const json = JSON.parse($(el).html() || '');
          const items = Array.isArray(json) ? json : [json];
          for (const item of items) {
            if (item.datePublished) {
              const d = new Date(item.datePublished);
              if (!isNaN(d.getTime())) posts.push(d);
            }
          }
        } catch { /* ignore parse errors */ }
      });
      // Check OG article:published_time
      const ogDate = $('meta[property="article:published_time"]').attr('content');
      if (ogDate) {
        const d = new Date(ogDate);
        if (!isNaN(d.getTime())) posts.push(d);
      }
    },
  }, config);

  const stats = await crawler.run([
    `https://${domain}/blog`, `https://${domain}/news`,
    `https://${domain}/updates`, `https://blog.${domain}`,
  ]);
  if (stats.requestsFailed > 0 && stats.requestsFinished === 0) {
    return { source: 'blogActivity', status: 'error', durationMs: Date.now() - start, data: null, error: 'All requests failed' };
  }
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const recentPosts = posts.filter((d) => d >= ninetyDaysAgo);
  return { source: 'blogActivity', status: 'ok', durationMs: Date.now() - start,
    data: { postsFound: posts.length, recentPostsLast90Days: recentPosts.length } };
}
