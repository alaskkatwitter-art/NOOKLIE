import { readVapidKey, sendBrowserPush } from './web-push.mjs';

import { chatNotificationColumns, chatNotificationJoin, devicePreview } from './device-preview.mjs';

export async function deliverBrowserPush(db, secret, chatSecret) {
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

  const devices = await db.prepare(`SELECT s.id,s.endpoint,s.p256dh,s.auth_secret,n.id AS notice_id,n.notification_type,n.title,n.body,n.href,
    ${chatNotificationColumns}
    FROM json_each(?) job
    JOIN browser_push_subscriptions s ON s.id=json_extract(job.value,'$.subscription_id')
    JOIN auth_sessions a ON a.token_hash=s.session_token_hash
    LEFT JOIN user_notifications n ON n.id=json_extract(job.value,'$.notification_id') AND n.user_id=s.user_id
    ${chatNotificationJoin}
    WHERE julianday(a.expires_at)>julianday('now')
      AND n.id IS NOT NULL AND n.read_at IS NULL AND n.notification_type<>'nook_mural_post'
      AND (n.notification_type<>'chat_message' OR (message.id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM chat_thread_mutes m WHERE m.user_id=s.user_id AND m.thread_id=message.thread_id
      )))
      AND NOT EXISTS(SELECT 1 FROM reader_hidden_notifications hidden WHERE hidden.id=n.id)`)
    .bind(JSON.stringify(claimed.results)).all();
  const subscriptions = new Map(devices.results.map(device => [device.id, device]));

  const results = await Promise.all(claimed.results.map(async job => {
    const subscription = subscriptions.get(job.subscription_id);
    if (!subscription || job.queued_at <= now - 3600) return { job, status: 204 };
    try {
      const status = await sendBrowserPush(subscription, vapid, privateKey, await devicePreview({ ...subscription, id: subscription.notice_id }, chatSecret));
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
