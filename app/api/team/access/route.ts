import { NextResponse } from 'next/server';
import { privateHeaders, sameOrigin, uuid } from '@/lib/chat/server';
import { setWorkspaceAccess } from '@/lib/database/d1-team-access';
import { teamWorkspace } from '@/lib/database/d1-team-work';

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: privateHeaders });
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Origem não permitida.' }, 403);
  }
  const workspace = await teamWorkspace();
  if (!workspace?.staff.isPlatformAdmin) {
    return reply({ error: 'Somente a administração do Nooklie pode gerenciar estes acessos.' }, 403);
  }

  const input = await request.json().catch(() => null);
  if (typeof input?.userId !== 'string' || !uuid.test(input.userId) || typeof input.granted !== 'boolean') {
    return reply({ error: 'Pedido inválido.' }, 400);
  }

  const result = await setWorkspaceAccess(workspace.db, workspace.staff.sessionTokenHash, input.userId.toLowerCase(), input.granted);
  if (result === 'unavailable') return reply({ error: 'Esta conta não é um membro ativo elegível.' }, 404);
  if (result === 'failed') return reply({ error: 'Não foi possível atualizar o acesso.' }, 500);
  return reply({ granted: input.granted });
}
