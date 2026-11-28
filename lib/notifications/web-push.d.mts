export function pushEndpoint(value: unknown): URL | null;
export function validPushKey(value: unknown, length: number): value is string;
export function readVapidKey(secret: string | undefined): {
  jwk: JsonWebKey;
  publicKey: string;
} | null;
