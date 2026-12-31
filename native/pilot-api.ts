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

type RequestOptions = { guest?:boolean; reader?:string; business?:string; studio?:string; method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: string | FormData; account?: string; timeoutMs?: number };

export async function pilotRequest(path: string, options: RequestOptions = {}) {
  const { guest,reader,business,studio, account, timeoutMs = 20000, ...request } = options;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(apiOrigin + path, {
      ...request,
      credentials: guest?'omit':'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(reader && path==='/api/reader/preferences'?{'X-Reader-Account':reader}:{}),
        ...(studio && path==='/nookbusiness/studio'?{'X-Studio':studio}:{}),
        ...(business && path==='/nookbusiness/settings' ? {'X-Business':business} : {}),
        ...(request.method ? { Origin: apiOrigin } : {}),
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

type Resource = 'profile' | 'library' | 'story' | 'chapter' | 'progress';

export async function loadPilot(resource: Resource, query: Record<string, string> = {}, options?: RequestOptions) {
  const endpoints: Record<Resource,string> = {
    profile:'/api/auth/me',
    library:'/api/library',
    story:'/api/stories/'+encodeURIComponent(query.id ?? ''),
    chapter:'/api/chapters/'+encodeURIComponent(query.id ?? ''),
    progress:queryPath('/api/reading-progress',query),
  };
  const path = endpoints[resource];
  const response = await pilotRequest(path, options).catch((failure: unknown) => {
    if (resource !== 'profile' || !(failure instanceof PilotConnectionError)) throw failure;
    return pilotRequest(path, options);
  });
  if (response.ok) return response.json();

  const messages: Partial<Record<number, string>> = {
    401: 'Sua sessão expirou. Entre novamente.',
    403: 'Esta conta não tem acesso ao Nooklie.',
    404: 'Este conteúdo está indisponível.',
  };
  throw new PilotError(messages[response.status] ?? 'Não foi possível carregar o Nooklie. Tente novamente.', response.status);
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

export function queryPath(path: string, query: Record<string, string | undefined> = {}) {
  const values = Object.entries(query).flatMap(([key, value]) =>
    value === undefined ? [] : [encodeURIComponent(key) + '=' + encodeURIComponent(value)]);
  return values.length ? path + '?' + values.join('&') : path;
}

export async function api<T>(path: string, init?: RequestOptions): Promise<T> {
  const response = await pilotRequest(path, init);
  if (response.status===204 && init?.method) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new PilotError(typeof data?.error === 'string' ? data.error :
      response.status === 401 ? 'Sua sessão expirou. Entre novamente.' : 'Não foi possível carregar esta área.', response.status);
  }
  return data as T;
}

export function send<T>(path: string, body: object, method: RequestOptions['method'] = 'POST') {
  return api<T>(path, { method, body: body instanceof FormData ? body : JSON.stringify(body) });
}

export function contentUri(value?: string | null) {
  if (!value) return;
  try {
    const url = new URL(value, apiOrigin);
    if (url.origin === apiOrigin) return imageUri(value);
    if (url.origin !== 'https://fwwgoyburkdybbqmvljk.supabase.co') return;
    const profileMedia = url.pathname.match(/^\/storage\/v1\/object\/public\/(avatars|profile-covers)\/(.+)$/);
    if (profileMedia) return imageUri('/api/public-media/'+profileMedia[1]+'/'+profileMedia[2]);
    const match = url.pathname.match(/^\/storage\/v1\/object\/public\/(story-covers|stories|nook-media|chapter-media|social-stories)\/(.+)$/);
    return match && imageUri(queryPath('/api/content-media', { bucket: match[1], path: decodeURIComponent(match[2]) })) || undefined;
  } catch { return undefined; }
}
