export const chatNotificationJoin: string;
export const chatNotificationColumns: string;
export function devicePreview(notification: {
  id?: string; notification_type: string; title: string; href?: string | null; body?: string | null;
  author_name?: string; author_username?: string; message_id?: string; thread_id?: string;
  body_cipher?: string; media_type?: string; is_sticker?: number;
}, secret?: string): Promise<{ id: string; href: string; section: string; title: string; body: string }>;
