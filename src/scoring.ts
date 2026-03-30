import { SourceResult, LeadScore } from './types.js';

const WEIGHTS: Record<string, number> = {
  teamSize: 20,
  fundingSignal: 15,
  hiringVelocity: 15,
  blogActivity: 10,
  openRoleCount: 10,
  webPresence: 10,
  blogConsistency: 5,
  fundingRecency: 5,
  hasLinkedIn: 5,
  hasFundingData: 5,
};

const SOURCE_MAP: Record<string, string> = {
  teamSize: 'teamSize',
  fundingSignal: 'funding',
  hiringVelocity: 'hiringSignals',
  blogActivity: 'blogActivity',
  openRoleCount: 'hiringSignals',
  webPresence: 'companyPage',
  blogConsistency: 'blogActivity',
  fundingRecency: 'funding',
  hasLinkedIn: 'companyPage',
  hasFundingData: 'funding',
};

function normalizeValue(field: string, results: SourceResult[]): number {
  const source = results.find((r) => r.source === SOURCE_MAP[field]);
  if (!source?.data) return 0;
  const d = source.data;
  switch (field) {
    case 'teamSize':
      return Math.min((d.employeeCount as number ?? 0) / 200, 1.0);
    case 'fundingSignal':
      return Math.min((d.totalFunding as number ?? 0) / 100_000_000, 1.0);
    case 'hiringVelocity':
      return Math.min((d.openRoles as number ?? 0) / 50, 1.0);
    case 'blogActivity':
      return Math.min((d.recentPostsLast90Days as number ?? 0) / 10, 1.0);
    case 'openRoleCount':
      return Math.min((d.openRoles as number ?? 0) / 100, 1.0);
    case 'webPresence':
      return (d.hasPricing ? 0.3 : 0) + (d.hasCareers ? 0.3 : 0) + (d.hasGithub ? 0.4 : 0);
    case 'blogConsistency':
      return (d.postsFound as number ?? 0) >= 5 ? 1.0 : (d.postsFound as number ?? 0) / 5;
    case 'fundingRecency': {
      const lastRound = d.lastFundingDate as string | undefined;
      if (!lastRound) return 0;
      const monthsAgo = (Date.now() - new Date(lastRound).getTime()) / (30 * 24 * 60 * 60 * 1000);
      return monthsAgo <= 12 ? 1.0 : monthsAgo <= 24 ? 0.5 : 0;
    }
    case 'hasLinkedIn':
      return d.linkedinUrl ? 1.0 : 0;
    case 'hasFundingData':
      return d.totalFunding ? 1.0 : 0;
    default:
      return 0;
  }
}

export function scoreLead(domain: string, results: SourceResult[]): LeadScore {
  let totalScore = 0, totalConfidence = 0;
  const maxPossible = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  for (const [field, weight] of Object.entries(WEIGHTS)) {
    const value = normalizeValue(field, results);
    const confidence = results.find((r) => r.source === SOURCE_MAP[field])?.status === 'ok' ? 1.0 : 0;
    totalScore += value * weight * confidence;
    totalConfidence += weight * confidence;
  }
  // Bootstrapped-company floor: no VC + 50+ employees + 10+ open roles = minimum 40
  const team = results.find((r) => r.source === 'teamSize')?.data;
  const hiring = results.find((r) => r.source === 'hiringSignals')?.data;
  if (!results.find((r) => r.source === 'funding')?.data?.totalFunding
      && (team?.employeeCount as number) >= 50 && (hiring?.openRoles as number) >= 10)
    totalScore = Math.max(totalScore, 40);
  const tier = totalScore >= 70 ? 'hot' : totalScore >= 40 ? 'warm' : 'cold';
  return { domain, score: Math.round(totalScore), confidence: totalConfidence / maxPossible, tier };
}
