import { sameOrigin } from '@/lib/chat/server';
import { missions, validDecoration } from '@/lib/community/nookroom';
import { nookroomAccess } from '@/lib/community/nookroom-access';
import { uuid } from '@/lib/discovery/server';

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET() {
  try {
    const room = await nookroomAccess();
    if (!room) return reply({ error: 'Entre na sua conta para continuar.' }, 401);
    return reply({ room: await room.state() });
  } catch {
    return reply({ error: 'Não foi possível abrir o NookRoom agora.' }, 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: 'Origem não permitida.' }, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return reply({ error: 'Envie uma ação válida.' }, 415);
  }
  try {
    const room = await nookroomAccess();
    if (!room) return reply({ error: 'Entre na sua conta para continuar.' }, 401);
    const input = await request.json().catch(() => null);
    switch (input?.action) {
      case 'visit':
        if (typeof input.token !== 'string' || !uuid.test(input.token)) return reply({ error: 'Convite inválido.' }, 400);
        await room.visit(input.token);
        return reply({ ok: true });
      case 'save':
        if (!Number.isSafeInteger(input.revision) || input.revision < 0 || !validDecoration(input.decor, await room.unlocked())) {
          return reply({ error: 'Algum item da decoração está indisponível.' }, 400);
        }
        if (!await room.save(input.decor, input.revision)) {
          return reply({ error: 'Seu quarto mudou em outra aba. Confira a versão atual antes de salvar.', room: await room.state() }, 409);
        }
        break;
      case 'claim': {
        const mission = missions.find(option => option.id === input.mission);
        if (!mission || typeof input.month !== 'string') return reply({ error: 'Missão inválida.' }, 400);
        if (!await room.claim(mission.id, input.month)) {
          return reply({ error: 'Esta missão ainda não alcançou a meta do mês atual.', room: await room.state() }, 409);
        }
        break;
      }
      default:
        return reply({ error: 'Ação indisponível.' }, 400);
    }
    return reply({ room: await room.state() });
  } catch {
    return reply({ error: 'Não foi possível atualizar o NookRoom agora. Tente novamente.' }, 503);
  }
}
