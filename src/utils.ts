import { SourceResult } from './types.js';

export function withTimeout<T>(
  promise: Promise<T>, timeoutMs: number, source: string,
): Promise<T | SourceResult> {
  const start = Date.now();
  const fail = (status: 'timeout' | 'error', error: string): SourceResult => ({
    source, status, durationMs: Date.now() - start, data: null, error,
  });
  return new Promise((resolve) => {
    const timer = setTimeout(
      () => resolve(fail('timeout', `Timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
    promise
      .then((r) => { clearTimeout(timer); resolve(r); })
      .catch((err) => {
        clearTimeout(timer);
        resolve(fail('error', err instanceof Error ? err.message : String(err)));
      });
  });
}
