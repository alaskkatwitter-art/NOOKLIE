const apiOrigin = 'https://nooklie.app';

export class PilotError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export class PilotConnectionError extends Error {
  constructor(readonly timedOut: boolean) {
    super(timedOut ? 'O Nooklie demorou para responder.' : 'Não foi possível conectar ao Nooklie.');
  }
}

type RequestOptions = { method?: 'POST' | 'PUT' | 'PATCH'; body?: string | FormData; account?: string; timeoutMs?: number };

export async function pilotRequest(path: string, options: RequestOptions = {}) {
  const { account, timeoutMs = 20000, ...request } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(apiOrigin + path, {
      ...request,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(typeof request.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(account ? { 'X-Discovery-Account': account } : {}),
      },
    });
  } catch {
    throw new PilotConnectionError(controller.signal.aborted);
  } finally {
    clearTimeout(timeout);
  }
}

type Resource = 'profile' | 'feed' | 'library' | 'story' | 'chapter' | 'progress';

export async function loadPilot(resource: Resource, query: Record<string, string> = {}, options?: RequestOptions) {
  const params = Object.entries({ resource, ...query })
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&');
  const path = `/api/native/pilot?${params}`;
  const response = await pilotRequest(path, options).catch((failure: unknown) => {
    if (resource !== 'profile' || !(failure instanceof PilotConnectionError)) throw failure;
    return pilotRequest(path, options);
  });
  if (response.ok) return response.json();

  const messages: Partial<Record<number, string>> = {
    401: 'Sua sessão expirou. Entre novamente.',
    403: 'Esta conta não tem acesso ao piloto.',
    404: resource === 'profile' || resource === 'feed'
      ? 'O servidor do piloto ainda não está disponível.' : 'Este conteúdo está indisponível.',
  };
  throw new PilotError(messages[response.status] ?? 'Não foi possível carregar o piloto. Tente novamente.', response.status);
}

export function imageUri(value?: string | null) {
  if (!value) return;
  try {
    const url = new URL(value, apiOrigin);
    if (url.origin === apiOrigin && !url.username && !url.password) return url.toString();
  } catch {
    return;
  }
}
