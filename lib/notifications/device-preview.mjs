function line(value, size = 180) {
  return typeof value === 'string' ? Array.from(value.replace(/\s+/gu, ' ').trim()).slice(0, size).join('') : '';
}

export const chatNotificationJoin = `LEFT JOIN profiles sender ON sender.id=n.actor_id AND sender.moderation_hidden_at IS NULL
  LEFT JOIN chat_messages message ON n.notification_type='chat_message' AND message.id=substr(n.source_key,14) AND n.source_key='chat-message:'||message.id
    AND message.sender_id=n.actor_id AND message.revoked_at IS NULL AND sender.id IS NOT NULL
    AND (SELECT count(*) FROM d1_chat_access t WHERE t.id=message.thread_id AND t.token_hash=a.token_hash
      AND t.member_status='accepted' AND t.blocked=0)>0`;

export const chatNotificationColumns = `sender.display_name AS author_name,sender.username AS author_username,
  message.id AS message_id,message.thread_id,message.body_cipher,message.media_type,message.is_sticker`;

function destination(href) {
  return typeof href === 'string' && /^\/(?![\/\\])[^\\\u0000-\u0020]*$/.test(href) ? href : '/notificacoes';
}

async function messageText(notification, secret) {
  const { body_cipher, thread_id, message_id, media_type, is_sticker } = notification;
  if (!message_id) return '';
  if (typeof body_cipher === 'string' && body_cipher.startsWith('v2:') && /^[0-9a-f]{64}$/i.test(secret ?? '')) {
    try {
      const bytes = Uint8Array.from(atob(body_cipher.slice(3)), value => value.charCodeAt(0));
      const key = await crypto.subtle.importKey('raw',
        Uint8Array.from(secret.match(/../g), value => parseInt(value, 16)), 'AES-GCM', false, ['decrypt']);
      const plain = await crypto.subtle.decrypt({
        name: 'AES-GCM', iv: bytes.subarray(0, 12),
        additionalData: new TextEncoder().encode(`${thread_id}:${message_id}:body`),
      }, key, bytes.subarray(12));
      const text = line(new TextDecoder().decode(plain));
      if (text) return text;
    } catch {
      // The authorized conversation remains available when a preview cannot be read.
    }
  }
  if (is_sticker) return 'Enviou uma figurinha.';
  if (media_type?.startsWith('image/')) return 'Enviou uma imagem.';
  if (media_type?.startsWith('audio/')) return 'Enviou um áudio.';
  return 'Enviou uma mensagem.';
}

export async function devicePreview(notification, chatSecret) {
  const { notification_type: type, id } = notification;
  const href = destination(notification.href);
  const title = line(notification.title);
  const result = { id: id || 'nooklie-update', href, section: 'general', title: 'Nooklie', body: title || 'Você tem uma nova notificação.' };
  if (type === 'chat_message') {
    return { ...result, section: 'messages',
      title: notification.message_id ? line(notification.author_name, 70) || line(notification.author_username, 70) || 'Nova mensagem' : 'Nova mensagem',
      body: await messageText(notification, chatSecret) || 'Abra o chat para ler.',
    };
  }
  if (type === 'chat_request') return { ...result, section: 'messages', title: 'Solicitação de conversa' };
  if (type === 'follows') return { ...result, title: 'Novo seguidor' };
  if (type === 'chapter_release') return { ...result, title: title || 'Novo capítulo', body: line(notification.body) };
  if (type === 'browser_push_test') return { ...result, title: 'Teste de notificação', body: 'A nuvem do Nooklie chegou ao seu aparelho.' };
  if (['application_agreement', 'application_interview', 'application_rejected'].includes(type)) {
    return { ...result, title: 'Atualização da sua candidatura', body: 'Abra o Nooklie para ver os detalhes.' };
  }
  if (['account_reactivated', 'account_suspended', 'moderation_reprimand', 'moderation_warning'].includes(type)) {
    return { ...result, title: 'Aviso sobre sua conta', body: 'Abra o Nooklie para ver os detalhes.' };
  }
  if (['support_response', 'support_review'].includes(type)) {
    return { ...result, title: 'Atualização da ouvidoria', body: 'Abra o Nooklie para ver os detalhes.' };
  }
  return result;
}
