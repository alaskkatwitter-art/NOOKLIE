export type OfflineDocument = { id: string; title: string; updated_at: string };
export type OfflineAction = 'list' | 'save' | 'remove';

export async function offlineDocuments(action: OfflineAction, accountId: string, id?: string): Promise<OfflineDocument[]> {
  if (!('serviceWorker' in navigator)) throw Error('Este navegador não oferece acesso offline.');
  const registration = await navigator.serviceWorker.register('/nooklie-push.js');
  await registration.update().catch(() => {});
  const updating = registration.installing ?? registration.waiting;
  if (updating) await new Promise<void>(resolve => {
    function finish() {
      window.clearTimeout(timer);
      updating?.removeEventListener('statechange', check);
      resolve();
    }
    function check() {
      if (updating?.state === 'activated' || updating?.state === 'redundant') finish();
    }
    const timer = window.setTimeout(finish, 4000);
    updating.addEventListener('statechange', check);
    check();
  });
  const worker = registration.active ?? (await navigator.serviceWorker.ready).active;
  if (!worker) throw Error('O acesso offline está sendo preparado. Tente novamente.');
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => {
      channel.port1.close();
      reject(Error('O acesso offline está sendo preparado. Tente novamente.'));
    }, 15000);
    channel.port1.onmessage = ({ data }) => {
      window.clearTimeout(timer);
      channel.port1.close();
      if (data.error) reject(Error(data.error));
      else resolve(data.entries);
    };
    worker.postMessage({ type: 'nookdocs-offline', action, accountId, id }, [channel.port2]);
  });
}
