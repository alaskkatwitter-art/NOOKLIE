import { readVapidKey, sendBrowserPush } from './web-push.mjs';

function pushText(value) {
  return typeof value === 'string' ? Array.from(value.replace(/\s+/gu, ' ').trim()).slice(0, 180).join('') : '';
}

function notificationPreview(notification) {
  const title = pushText(notification.title);
  switch (notification.notification_type) {
    case 'follows': return { title: 'Novo seguidor', body: title };
    case 'follow_requests': return { title: 'Solicitação para seguir', body: title };
    case 'chapter_release': return { title: title || 'Novo capítulo', body: pushText(notification.body) };
    case 'literary_event': return { title: 'Novo evento literário', body: title };
    case 'opportunity_open': return { title: 'Vaga na equipe', body: title };
    case 'nook_repost': return { title: 'Nova republicação', body: title };
    case 'author_invite_signup': return { title: 'Novo cadastro pelo seu convite', body: title };
    case 'beta_reading_invite': return { title: 'Convite de leitura beta', body: title };
    case 'nook_comments':
    case 'comments': return { title: 'Novo comentário', body: title };
    case 'comment_reply':
    case 'reply': return { title: 'Nova resposta', body: title };
    case 'nook_post_reactions':
    case 'nook_comment_reactions':
    case 'comment_likes':
    case 'post_likes':
    case 'story_likes': return { title: 'Nova reação', body: title };
    case 'chat_message': return { title: 'Nova mensagem', body: 'Abra o chat para ler.' };
    case 'chat_request': return { title: 'Nova solicitação de conversa', body: 'Abra o chat para ver o pedido.' };
    case 'application_agreement':
    case 'application_interview':
    case 'application_rejected': return { title: 'Atualização da sua candidatura', body: 'Abra o Nooklie para ver os detalhes.' };
    case 'account_reactivated':
    case 'account_suspended':
    case 'moderation_reprimand':
    case 'moderation_warning': return { title: 'Aviso sobre sua conta', body: 'Abra o Nooklie para ver os detalhes.' };
    case 'support_response':
    case 'support_review': return { title: 'Atualização da ouvidoria', body: 'Abra o Nooklie para ver os detalhes.' };
    case 'browser_push_test': return { title: 'Teste de notificação', body: 'A nuvem do Nooklie chegou ao seu aparelho.' };
    default: return { title: '', body: '' };
  }
}

export async function deliverBrowserPush(db, secret) {
  const vapid = readVapidKey(secret);
  if (!vapid) return;
  const privateKey = await crypto.subtle.importKey('jwk', vapid.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);

  // A lease prevents overlapping invocations from sending the same job.
  const claimed = await db.prepare(`UPDATE browser_push_queue SET available_at=?1+120, attempts=attempts+1
    WHERE subscription_id IN (
      SELECT subscription_id FROM browser_push_queue WHERE available_at<=?1 ORDER BY available_at LIMIT 12
    ) RETURNING subscription_id, queued_at, attempts, revision, notification_id`).bind(now).all();
  if (claimed.results.length === 0) return;

  const devices = await db.prepare(`SELECT s.id,s.endpoint,s.p256dh,s.auth_secret,n.notification_type,n.title,n.body
    FROM json_each(?) job
    JOIN browser_push_subscriptions s ON s.id=json_extract(job.value,'$.subscription_id')
    JOIN auth_sessions a ON a.token_hash=s.session_token_hash
    LEFT JOIN user_notifications n ON n.id=json_extract(job.value,'$.notification_id') AND n.user_id=s.user_id
    WHERE julianday(a.expires_at)>julianday('now')
      AND coalesce(n.notification_type,'')<>'nook_mural_post'
      AND NOT EXISTS(SELECT 1 FROM reader_hidden_notifications hidden WHERE hidden.id=n.id)`)
    .bind(JSON.stringify(claimed.results)).all();
  const subscriptions = new Map(devices.results.map(device => [device.id, device]));

  const results = await Promise.all(claimed.results.map(async job => {
    const subscription = subscriptions.get(job.subscription_id);
    if (!subscription || job.queued_at <= now - 3600) return { job, status: 204 };
    try {
      const status = await sendBrowserPush(subscription, vapid, privateKey, notificationPreview(subscription));
      if (status < 200 || status >= 300) console.warn('nooklie_web_push_rejected', { status, attempt: job.attempts });
      return { job, status };
    } catch (error) {
      // Provider URLs, notification data and credentials are deliberately omitted.
      const name = ['AbortError', 'TimeoutError', 'TypeError', 'DataError', 'OperationError', 'NotSupportedError'].includes(error?.name)
        ? error.name : 'Error';
      console.warn('nooklie_web_push_failed', { name, attempt: job.attempts });
      return { job, status: 503 };
    }
  }));

  const updates = results.flatMap(({ job, status }) => {
    if (status === 404 || status === 410) {
      return [db.prepare('DELETE FROM browser_push_subscriptions WHERE id=?').bind(job.subscription_id)];
    }
    if (job.attempts < 4 && (status === 429 || status >= 500)) {
      return [db.prepare('UPDATE browser_push_queue SET available_at=? WHERE subscription_id=? AND attempts=?')
        .bind(now + 60 * 2 ** job.attempts, job.subscription_id, job.attempts)];
    }
    return [
      db.prepare('DELETE FROM browser_push_queue WHERE subscription_id=? AND revision=? AND attempts=?')
        .bind(job.subscription_id, job.revision, job.attempts),
      db.prepare('UPDATE browser_push_queue SET available_at=?+60, attempts=0 WHERE subscription_id=? AND revision<>? AND attempts=?')
        .bind(now, job.subscription_id, job.revision, job.attempts),
    ];
  });
  await db.batch(updates);
}
