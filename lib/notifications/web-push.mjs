const encoder = new TextEncoder();

const encode = (bytes) => btoa(String.fromCharCode(...bytes))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const decode = (value) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));

function join(...parts) {
  const result = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

export function pushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        url.hash || url.pathname === '/') return null;
    const host = url.hostname;
    if (host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' ||
        host === 'web.push.apple.com' || host.endsWith('.notify.windows.com') ||
        host === 'push.web.notification.live.net') return url;
  } catch {
    return null;
  }
  return null;
}

export function validPushKey(value, length) {
  if (typeof value !== 'string' || value.length !== Math.ceil(length * 4 / 3) ||
      !/^[A-Za-z0-9_-]+$/.test(value)) return false;
  const bytes = decode(value);
  return bytes.length === length && encode(bytes) === value && (length !== 65 || bytes[0] === 4);
}

export function readVapidKey(secret) {
  try {
    const { kty, crv, x, y, d } = JSON.parse(secret ?? '');
    if (kty === 'EC' && crv === 'P-256' && [x, y, d].every(value => validPushKey(value, 32))) {
      return { jwk: { kty, crv, x, y, d }, publicKey: encode(join(Uint8Array.of(4), decode(x), decode(y))) };
    }
  } catch {
    return null;
  }
  return null;
}

async function hkdf(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

async function encryptNotification(p256dh, authSecret, notification) {
  // RFC 8291 and RFC 8188, one aes128gcm record with a final-record delimiter.
  const receiverBytes = decode(p256dh);
  const receiver = await crypto.subtle.importKey('raw', receiverBytes, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const sender = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const senderBytes = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: receiver }, sender.privateKey, 256);
  const material = await hkdf(shared, decode(authSecret), join(encoder.encode('WebPush: info\0'), receiverBytes, senderBytes), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const [keyBytes, nonce] = await Promise.all([
    hkdf(material, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16),
    hkdf(material, salt, encoder.encode('Content-Encoding: nonce\0'), 12),
  ]);
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const message = join(encoder.encode(JSON.stringify(notification)), Uint8Array.of(2));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, message);
  return join(salt, Uint8Array.of(0, 0, 16, 0, senderBytes.length), senderBytes, new Uint8Array(ciphertext));
}

export async function sendBrowserPush(subscription, vapid, privateKey, notification) {
  const url = pushEndpoint(subscription.endpoint);
  if (!url) return 410;
  const claims = { aud: url.origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'mailto:appnookie@gmail.com' };
  const token = encode(encoder.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + encode(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, encoder.encode(token));
  const response = await fetch(url, {
    method: 'POST',
    // Workers does not support "error". Keep the request on the validated origin.
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: 'vapid t=' + token + '.' + encode(new Uint8Array(signature)) + ', k=' + vapid.publicKey,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '3600',
      Topic: 'nooklie-inbox',
    },
    body: await encryptNotification(subscription.p256dh, subscription.auth_secret, notification),
  });
  // Releasing the response must not turn a provider's acceptance into a retry.
  await response.body?.cancel().catch(() => {});
  return response.status;
}
