'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import NookPostComposer from '@/components/NookPostComposer';
import styles from './entre-nooks.module.css';

const endpoint = '/api/entre-nooks/questions';
type Box = { id: string; prompt: string; closed: number; story_id?: string; story_title?: string; username?: string; is_owner?: number };
type Question = { id: string; username: string; body: string };
const boxPath = (id: string) => '/entre-nooks?view=questions&caixinha=' + encodeURIComponent(id);

export function StoryQuestionBoxes({ storyId }: { storyId: string }) {
  const [result, setResult] = useState<{ storyId: string; boxes: Box[] }>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint + '?story=' + encodeURIComponent(storyId), { signal: controller.signal })
      .then(response => response.ok ? response.json() : { boxes: [] })
      .then(result => { if (!controller.signal.aborted) setResult({ storyId, boxes: result.boxes }); }).catch(() => {});
    return () => controller.abort();
  }, [storyId]);
  const boxes = result?.storyId === storyId ? result.boxes : [];
  if (!boxes.length) return null;
  return <section className="mt-8 space-y-2 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4">
    <h2 className="font-semibold">Pergunte à pessoa autora</h2>
    {boxes.map(box => <Link key={box.id} href={boxPath(box.id)} className="block py-2 font-semibold text-ui-accent hover:underline">{box.prompt}</Link>)}
  </section>;
}

export default function QuestionBoxes({ active, storyPicker }: {
  active: string | null;
  storyPicker: (story: string, setStory: (id: string) => void) => React.ReactNode;
}) {
  const [result, setResult] = useState<{ active: string | null; boxes?: Box[]; box?: Box; questions?: Question[] }>();
  const [story, setStory] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [login, setLogin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [share, setShare] = useState<{ destination: 'feed' | 'mural'; text: string }>();
  const data = result?.active === active ? result : undefined;
  const box = data?.box;

  useEffect(() => {
    const controller = new AbortController();
    const query = active ? '?id=' + encodeURIComponent(active) : '';
    void fetch(endpoint + query, { signal: controller.signal }).then(async response => {
      const body = await response.json();
      if (controller.signal.aborted) return;
      setLogin(response.status === 401);
      if (!response.ok) throw Error(body.error);
      setResult({ ...body, active });
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [active, refresh]);

  async function send(payload: object) {
    if (busy) return null;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const json = await response.json();
      if (!response.ok) throw Error(json.error);
      setRefresh(value => value + 1);
      return json;
    } catch (failure) {
      setError((failure as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = { action: active ? 'ask' : 'create', id: active, story: story || null, body: new FormData(form).get('body') };
    if (await send(payload)) {
      form.reset();
      setStory('');
      setNotice(active ? 'Pergunta enviada.' : 'Caixinha criada. Abra para compartilhar.');
    }
  }

  function shareBox(destination: 'feed' | 'mural') {
    if (box) setShare({ destination, text: box.prompt + '\nEnvie sua pergunta: ' + new URL(boxPath(box.id), location.origin).href });
  }

  return <div className={styles.form}>
    <h2 className="text-xl font-bold">Caixinhas de perguntas</h2>
    {active && <Link className={styles.secondary} href="/entre-nooks?view=questions">Minhas caixinhas</Link>}
    {error && <p role="alert">{error}</p>}
    {login && <Link className={styles.primary} href={'/login?next=' + encodeURIComponent(active ? boxPath(active) : '/entre-nooks?view=questions')}>Entrar no Nooklie</Link>}
    {notice && <p role="status">{notice}</p>}
    {!active && data && <>
      <form className={styles.form} onSubmit={submit}>
        <label>Convite para perguntas<input name="body" required maxLength={160} placeholder="O que você quer saber sobre a minha história?" /></label>
        <details><summary>Mostrar no resumo de uma história</summary>{storyPicker(story,setStory)}</details>
        <button className={styles.primary} disabled={busy}>Criar caixinha</button>
      </form>
      <ul className="grid gap-2">{data.boxes?.map(item => <li key={item.id}>
        <Link className={styles.choice} href={boxPath(item.id)}>{item.prompt} · {item.closed ? 'Encerrada' : 'Aberta'}{item.story_title ? ' · ' + item.story_title : ''}</Link>
      </li>)}</ul>
    </>}
    {box && <article className={styles.tile}>
      <h3 className="font-bold">{box.prompt}</h3>
      <p>@{box.username} · {box.closed ? 'Encerrada' : 'Aberta'}</p>
      {box.is_owner ? <>
        <div className="flex flex-wrap gap-2">
          {!box.closed && <><button className={styles.primary} type="button" onClick={() => shareBox('feed')}>Compartilhar no feed</button>
            <button className={styles.secondary} type="button" onClick={() => shareBox('mural')}>Compartilhar no mural</button></>}
          <button className={styles.secondary} type="button" disabled={busy} onClick={() => void send({ action: 'close', id: box.id, closed: !box.closed })}>{box.closed ? 'Reabrir' : 'Encerrar'}</button>
        </div>
        <h4 className="mt-3 font-semibold">Perguntas recebidas</h4>
        {data?.questions?.length ? <ul className="grid gap-3">{data.questions.map(question => <li key={question.id} className="border-t border-[var(--ui-border)] pt-2">
          <p className="whitespace-pre-wrap break-words">{question.body}</p>
          <p className="text-sm text-[var(--ui-muted)]">De @{question.username}</p>
          <button className={styles.secondary} type="button" onClick={() => setShare({ destination: 'feed', text: 'Pergunta da caixinha\n“' + question.body + '”\n\nMinha resposta:\n' })}>Preparar resposta no feed</button>
        </li>)}</ul> : <p>Nenhuma pergunta recebida.</p>}
      </> : !box.closed && <form className={styles.form} onSubmit={submit}>
        <label>Sua pergunta<textarea name="body" required maxLength={500} rows={3} /></label>
        <p className="text-sm">A pessoa autora verá seu @ ao receber a pergunta.</p>
        <button className={styles.primary} disabled={busy}>Enviar pergunta</button>
      </form>}
    </article>}
    {share && <NookPostComposer open origin={share.destination} initialBody={share.text} onClose={() => setShare(undefined)} />}
  </div>;
}
