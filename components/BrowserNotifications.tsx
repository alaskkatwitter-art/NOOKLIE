'use client';

import { useEffect, useState } from 'react';

type Preferences = { publicKey: string | null; active: boolean };
const endpoint = '/api/notifications/push';
const script = '/nooklie-push.js';
const unavailable = 'Os alertas do navegador estão temporariamente indisponíveis.';
const blocked = 'Permita as notificações do Nooklie nas configurações do navegador e volte a esta página.';

function usesServerKey(subscription: PushSubscription, key: string) {
  const currentKey = subscription.options.applicationServerKey;
  const expectedKey = atob(key.replaceAll('-', '+').replaceAll('_', '/'));
  return currentKey !== null && String.fromCharCode(...new Uint8Array(currentKey)) === expectedKey;
}

async function ensureSubscription(key: string, signal?: AbortSignal) {
  await navigator.serviceWorker.register(script);
  const registration = await navigator.serviceWorker.ready;
  signal?.throwIfAborted();
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !usesServerKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription),
    signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw Error(data?.error ?? unavailable);
  }
}

export default function BrowserNotifications() {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supported = window.isSecureContext && 'Notification' in window &&
      'serviceWorker' in navigator && 'PushManager' in window;
    setSupported(supported);
    if (!supported) return;

    const controller = new AbortController();
    const refreshPermission = () => setPermission(Notification.permission);
    refreshPermission();
    window.addEventListener('focus', refreshPermission);
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw Error(unavailable);
        const data: Preferences = await response.json();
        const registration = data.active ? await navigator.serviceWorker.getRegistration(script) : undefined;
        const subscription = await registration?.pushManager.getSubscription();
        const key = data.publicKey;
        if (data.active && key && Notification.permission === 'granted' && (!subscription || !usesServerKey(subscription, key))) {
          try {
            await ensureSubscription(key, controller.signal);
          } catch {
            if (!controller.signal.aborted) {
              setPreferences({ ...data, active: false });
              setMessage('Ative os alertas novamente para renovar a inscrição deste navegador.');
            }
            return;
          }
        }
        if (!controller.signal.aborted) setPreferences({ ...data, active: data.active });
      } catch {
        if (!controller.signal.aborted) setMessage(unavailable);
      }
    })();
    return () => {
      controller.abort();
      window.removeEventListener('focus', refreshPermission);
    };
  }, []);

  async function toggle() {
    if (!preferences || busy) return;
    setBusy(true);
    setMessage('');
    const enable = !preferences.active;
    try {
      if (enable) {
        const permission = await Notification.requestPermission();
        setPermission(permission);
        if (permission !== 'granted') {
          setMessage(permission === 'denied' ? blocked : 'Você pode ativar os alertas quando quiser.');
          return;
        }
        const key = preferences.publicKey;
        if (!key) throw Error(unavailable);
        await ensureSubscription(key);
      } else {
        const response = await fetch(endpoint, { method: 'DELETE' });
        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw Error(data?.error ?? unavailable);
        }
        // The server has stopped deliveries even if the browser has already dropped the subscription.
        try {
          const registration = await navigator.serviceWorker.getRegistration(script);
          const registered = await registration?.pushManager.getSubscription();
          await registered?.unsubscribe();
        } catch {}
      }
      setPreferences({ ...preferences, active: enable });
      setMessage(enable ? 'Alertas ativados neste dispositivo.' : 'Alertas desativados neste dispositivo.');
    } catch (error) {
      setMessage(error instanceof Error && error.name === 'Error' ? error.message :
        'Não foi possível alterar os alertas. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-sm font-semibold">Alertas neste dispositivo</h3>
        <p className="mt-1 text-xs leading-5 text-white/60">Receba um aviso no celular ou computador mesmo com o Nooklie fechado.</p>
        <p role="status" className="mt-1 text-xs leading-5 text-ui-accent">
          {message || (supported === false
            ? 'No iPhone ou iPad, adicione o Nooklie à Tela de Início e abra por lá. Em outros aparelhos, use um navegador compatível.'
            : permission === 'denied' ? blocked
            : preferences?.active ? 'Ativados neste dispositivo.'
            : preferences && !preferences.publicKey ? unavailable : '')}
        </p>
      </div>
      {supported && (preferences?.publicKey || preferences?.active) && (
        <button
          type="button"
          onClick={() => void toggle()}
          disabled={busy || (permission === 'denied' && !preferences.active)}
          className="min-h-11 shrink-0 self-start rounded-full border border-ui-accent/35 bg-ui-accent/10 px-4 text-sm font-semibold text-ui-accent transition hover:bg-ui-accent/20 disabled:opacity-50 sm:self-auto"
        >
          {busy ? 'Aguarde…' : preferences.active ? 'Desativar alertas' : 'Ativar notificações'}
        </button>
      )}
    </div>
  );
}
