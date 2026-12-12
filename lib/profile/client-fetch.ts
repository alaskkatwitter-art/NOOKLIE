const transientStatus = new Set([429, 500, 502, 503, 504]);

export async function fetchProfileResource(path: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    let delay = (attempt + 1) * 1500;
    try {
      const response = await fetch(path, { cache: 'no-store', signal });
      if (attempt >= 2 || !transientStatus.has(response.status)) return response;
      const retryAfter = Number(response.headers.get('Retry-After'));
      // Leave intentional maintenance responses to the manual retry control.
      if (retryAfter > 15) return response;
      if (retryAfter > 0) delay = retryAfter * 1000;
      void response.body?.cancel().catch(() => {});
    } catch (error) {
      if (signal.aborted || attempt >= 2) throw error;
    }

    await new Promise<void>((resolve, reject) => {
      function abort() {
        window.clearTimeout(timer);
        reject(signal.reason);
      }
      const timer = window.setTimeout(() => {
        signal.removeEventListener('abort', abort);
        resolve();
      }, delay + Math.random() * 500);
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort, { once: true });
    });
  }
}
