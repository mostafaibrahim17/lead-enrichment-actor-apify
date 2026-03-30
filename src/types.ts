export interface SourceResult {
  source: string;
  status: 'ok' | 'error' | 'timeout';
  durationMs: number;
  data: Record<string, unknown> | null;
  error?: string;
}

export interface SourceOpts {
  timeoutMs: number;
}

export interface LeadScore {
  domain: string;
  score: number;
  confidence: number;
  tier: 'hot' | 'warm' | 'cold';
}
