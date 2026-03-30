# Lead Enrichment Pipeline

Enrich a list of company domains from 5 sources in parallel, score each lead on 10 weighted signals, and output a ranked shortlist with confidence ratings. Built with [Crawlee](https://crawlee.dev/) and deployable to [Apify](https://apify.com/).

**29 companies in 27 seconds. 0.03 compute units. ~$0.0005 per lead.**

## How it works

```
Domain List ──> Orchestrator (Promise.allSettled)
                    ├── Blog Activity    (CheerioCrawler)
                    ├── Company Page     (CheerioCrawler)
                    ├── Funding          (Actor.call → Crunchbase)
                    ├── Team Size        (CheerioCrawler)
                    └── Hiring Signals   (CheerioCrawler)
                              │
                    SourceResult[] ──> Scoring Function ──> Hot / Warm / Cold
```

Each source runs independently with its own timeout budget. If one source fails (rate limit, DNS error, timeout), the others still complete. The scoring function uses per-source confidence weights so a lead with 3/5 sources still gets a usable score.

## What each source collects

| Source | What it scrapes | Key signals |
|--------|----------------|-------------|
| **Blog activity** | `/blog`, `/news`, `/updates`, `blog.{domain}` | Post count, recency (last 90 days), publishing frequency |
| **Company page** | Homepage, `/about` | Social links, pricing page, careers page, GitHub presence |
| **Funding** | Crunchbase via Actor chaining | Total funding, last round date, investor count |
| **Team size** | `/about`, `/team` | Employee count, LinkedIn company URL |
| **Hiring signals** | `/careers`, `/jobs` | Open role count, departments hiring, locations |

## Scoring

10 weighted signals, total weight 100:

| Signal | Weight | Source |
|--------|--------|--------|
| Team size | 20 | team-size |
| Funding signal | 15 | funding |
| Hiring velocity | 15 | hiring-signals |
| Blog activity | 10 | blog-activity |
| Open role count | 10 | hiring-signals |
| Web presence | 10 | company-page |
| Blog consistency | 5 | blog-activity |
| Funding recency | 5 | funding |
| Has LinkedIn | 5 | company-page |
| Has funding data | 5 | funding |

**Tiers:** hot (70+), warm (40-69), cold (<40)

**Bootstrapped-company floor:** Companies with no funding data but 50+ employees and 10+ open roles get a minimum score of 40. This prevents profitable bootstrapped companies (Basecamp, ConvertKit) from being misclassified as cold.

## Quick start

```bash
# Clone and install
git clone https://github.com/mostafaibrahim17/lead-enrichment-actor.git
cd lead-enrichment-actor
npm install

# Run locally
apify run --purge --input='{"domains": ["stripe.com", "linear.app", "vercel.com"]}'

# Deploy to Apify
apify push
apify call lead-enrichment-actor --input-file=domains.json
```

## Input

```json
{
  "domains": ["stripe.com", "linear.app", "vercel.com"],
  "timeoutPerSourceSecs": 120
}
```

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `domains` | string[] | required | List of company domains to enrich |
| `timeoutPerSourceSecs` | integer | 120 | Max seconds per source before timeout |

## Output

Each domain produces one row in the default dataset:

```json
{
  "domain": "vercel.com",
  "score": 57,
  "confidence": 0.75,
  "tier": "warm",
  "enrichedData": {
    "blogActivity": { "postsFound": 23, "recentPostsLast90Days": 8 },
    "companyPage": { "hasPricing": true, "hasCareers": true, "hasGithub": true },
    "funding": { "totalFunding": 313000000 },
    "teamSize": { "employeeCount": 450 },
    "hiringSignals": { "openRoles": 34, "departments": ["Engineering", "Sales"] }
  }
}
```

Export from the Apify Console as CSV, JSON, or Excel. Pull via the [Dataset API](https://docs.apify.com/api/v2#/reference/datasets/item-collection/get-items) into your CRM.

## Project structure

```
lead-enrichment-actor/
├── .actor/
│   ├── actor.json
│   └── input_schema.json
├── src/
│   ├── main.ts              # Orchestrator: loops domains, runs 5 sources in parallel
│   ├── types.ts              # SourceResult, SourceOpts, LeadScore interfaces
│   ├── utils.ts              # withTimeout wrapper
│   ├── scoring.ts            # 10-signal weighted scoring + bootstrapped floor
│   └── sources/
│       ├── blog-activity.ts  # CheerioCrawler: date extraction waterfall
│       ├── company-page.ts   # CheerioCrawler: homepage metadata
│       ├── funding.ts        # Actor.call() → Crunchbase scraper
│       ├── team-size.ts      # CheerioCrawler: employee counts
│       └── hiring-signals.ts # CheerioCrawler: open roles
├── Dockerfile
├── package.json
└── tsconfig.json
```

## Key design decisions

**Promise.allSettled over Promise.all.** `Promise.all` rejects on the first failure, throwing away every other source's data. `allSettled` preserves partial results.

**Configuration({ persistStorage: false }).** Without this, concurrent CheerioCrawler instances share the same request queue and scramble results across domains.

**Actor.call() status check.** When `waitSecs` expires, `Actor.call()` resolves (does not reject). The returned run has `status: 'RUNNING'`, not an error. Always check `run.status === 'SUCCEEDED'` before reading the dataset.

**Named KeyValueStore for retries.** Failed domains go to `KeyValueStore.open('failed-leads')`, which persists across runs. The unnamed default store expires after 7 days.

## Gotchas

- `Actor.call()` option is `memory`, not `memoryMbytes`. The SDK throws `ArgumentError` with no useful message.
- Use `COPY --chown=myuser:myuser . ./` in the Dockerfile. Apify base images run as `myuser`, not root.
- About 6% of blogs return empty HTML from JS rendering. CheerioCrawler cannot parse these. PlaywrightCrawler handles them at ~100x the compute cost.
- Session pools rotate identity but do not throttle frequency. Add delays between domains to avoid rate limits.

## License

MIT
