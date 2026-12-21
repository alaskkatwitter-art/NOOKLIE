import { nookdocsOfflineSession } from '@/cloudflare/nookdocs-offline-session.mjs';
import { getD1PreviewDatabase } from '@/lib/database/preview';

export function GET(request: Request) {
  return nookdocsOfflineSession(request, getD1PreviewDatabase('auth'));
}
