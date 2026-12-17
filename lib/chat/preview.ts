import { decodeChatBody, decryptChat } from './crypto';

export type PreviewMessage = {
  id: string; thread_id: string; sender_id: string; body_cipher: string;
  media_type: string | null; is_sticker: boolean | number; created_at: string;
};

export function chatPreview(message: PreviewMessage | null) {
  if (!message) return null;
  let text = '';
  try {
    const body = decryptChat(decodeChatBody(message.body_cipher), `${message.thread_id}:${message.id}:body`);
    text = Array.from(body.toString('utf8').replace(/\s+/gu,' ').trim()).slice(0,160).join('');
  } catch {
    // A legacy or unreadable message can still be represented by its media kind.
  }
  return {
    sender_id:message.sender_id, created_at:message.created_at,
    text:text || (message.is_sticker ? 'Figurinha' : message.media_type?.startsWith('image/') ? 'Imagem'
      : message.media_type?.startsWith('audio/') ? 'Áudio' : 'Mensagem'),
  };
}
