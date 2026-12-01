let pendingSummary: Promise<Response> | undefined;

export function fetchAuthSummary(): Promise<Response> {
  pendingSummary ??= fetch('/api/auth/me?summary=1', { cache: 'no-store' })
    .finally(() => { pendingSummary = undefined; });
  return pendingSummary.then(response => response.clone());
}
