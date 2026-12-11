'use client';

import ChristmasStoryBadge from '@/components/ChristmasStoryBadge';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import ReadingListImageEditor from '@/components/ReadingListImageEditor';
import { contentMediaUrl } from '@/lib/security/content-media';

type Story = { id: string; title: string; cover_url: string | null; cover_orientation?: string };
type ListDetail = {
  list: { name: string; description: string; is_public: boolean; image_url: string | null };
  stories: Story[];
  order: string[];
};

export default function ReadingListPage() {
  const { id } = useParams<{ id: string }>();
  return <ReadingListDetail key={id} id={id} />;
}

function ReadingListDetail({ id }: { id: string }) {
  const [detail, setDetail] = useState<ListDetail>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [newName, setNewName] = useState<string | null>(null);
  const [newDescription, setNewDescription] = useState('');
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const [library, setLibrary] = useState<Pick<Story, 'id' | 'title'>[] | null>(null);
  const [selectedStories, setSelectedStories] = useState<string[]>([]);
  const dragging = useRef<number | null>(null);
  const touchIndex = useRef<number | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/reading-lists?id=' + encodeURIComponent(id), { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!controller.signal.aborted) setDetail(result);
      }).catch(failure => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [id, revision]);

  async function update(method: string, payload: Record<string, unknown>) {
    const response = await fetch('/api/reading-lists', {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listId: id, ...payload }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Não foi possível salvar a lista.');
  }

  async function openLibrary() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/library', { cache: 'no-store' });
      if (!response.ok) throw Error('Não foi possível carregar a Biblioteca.');
      const result = await response.json();
      setLibrary(result.items.map((item: { story_id: string; story_title: string }) => ({
        id: item.story_id, title: item.story_title,
      })));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível carregar a Biblioteca.');
    } finally {
      setBusy(false);
    }
  }

  async function addStories() {
    if (busy || !selectedStories.length) return;
    setBusy(true);
    setError('');
    setNotice('');
    let added = 0;
    const remaining: string[] = [];
    for (const storyId of selectedStories) {
      try {
        await update('POST', { storyId });
        added++;
      } catch {
        remaining.push(storyId);
      }
    }
    setSelectedStories(remaining);
    if (added) {
      setRevision(value => value + 1);
      setNotice(added === 1 ? 'Uma história adicionada.' : `${added} histórias adicionadas.`);
    }
    if (remaining.length) setError('Algumas histórias não foram adicionadas. Confira a seleção e tente novamente.');
    else setLibrary(null);
    setBusy(false);
  }

  async function move(from: number, to: number) {
    if (!detail || busy || from === to || to < 0 || to >= detail.stories.length) return;
    const previous = detail;
    const stories = [...detail.stories];
    const [moved] = stories.splice(from, 1);
    stories.splice(to, 0, moved);
    // Keep unavailable stories in their positions while rearranging visible ones.
    const visibleIds = new Set(stories.map(story => story.id));
    let index = 0;
    const order = detail.order.map(storyId => visibleIds.has(storyId) ? stories[index++].id : storyId);
    setBusy(true);
    setError('');
    setNotice('');
    setDetail({ ...detail, stories, order });
    try {
      await update('PATCH', { action: 'reorder', ids: order });
      if (mounted.current) setNotice('Ordem salva.');
    } catch (failure) {
      if (!mounted.current) return;
      setDetail(current => current && { ...current, stories: previous.stories, order: previous.order });
      setError(failure instanceof Error ? failure.message : 'Não foi possível salvar a ordem.');
    } finally {
      setBusy(false);
    }
  }

  async function removeStory(storyId: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await update('DELETE', { storyId });
      if (!mounted.current) return;
      setDetail(previous => previous && {
        ...previous,
        stories: previous.stories.filter(story => story.id !== storyId),
        order: previous.order.filter(item => item !== storyId),
      });
      setNotice('História retirada da lista.');
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'Não foi possível retirar a história.');
    } finally {
      setBusy(false);
    }
  }

  async function changeVisibility(isPublic: boolean) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await update('PATCH', { action: 'visibility', is_public: isPublic });
      if (!mounted.current) return;
      setDetail(previous => previous && { ...previous, list: { ...previous.list, is_public: isPublic } });
      setNotice(isPublic ? 'Lista visível no seu perfil.' : 'Lista privada.');
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="mx-auto min-h-screen max-w-4xl space-y-5 p-5 text-white">
    <Link href="/listas-de-leitura" className="text-ui-accent">← Minhas listas</Link>
    {error && <div role="alert" className="space-y-2 text-rose-200"><p>{error}</p>
      <button type="button" disabled={busy} className="discovery-secondary" onClick={() => {
        setError('');
        setRevision(value => value + 1);
      }}>Atualizar lista</button>
    </div>}
    {notice && <p role="status" className="text-sm text-ui-accent">{notice}</p>}
    {!detail && !error && <p role="status">Carregando lista…</p>}
    {detail && <>
      <h1 className="break-words text-2xl font-bold">{detail.list.name}</h1>
      {newName === null ? <button type="button" className="discovery-secondary" disabled={busy}
        onClick={() => {
          setNewName(detail.list.name);
          setNewDescription(detail.list.description ?? '');
        }}>Editar lista</button> :
        <form className="flex flex-wrap items-end gap-2" onSubmit={async event => {
          event.preventDefault();
          if (busy) return;
          const name = newName.trim();
          const description = newDescription.trim();
          setBusy(true);
          setError('');
          setNotice('');
          try {
            await update('PATCH', { action: 'details', name, description });
            if (!mounted.current) return;
            setDetail(previous => previous && { ...previous, list: { ...previous.list, name, description } });
            setNewName(null);
            setNotice('Lista atualizada.');
          } catch (failure) {
            if (mounted.current) setError(failure instanceof Error ? failure.message : 'Não foi possível editar a lista.');
          } finally {
            if (mounted.current) setBusy(false);
          }
        }}>
          <label className="grid gap-1">Nome<input className="nook-input" required maxLength={80}
            value={newName} disabled={busy} onChange={event => setNewName(event.target.value)} /></label>
          <label className="grid w-full gap-1">Descrição<textarea className="nook-input" maxLength={240}
            value={newDescription} disabled={busy} onChange={event => setNewDescription(event.target.value)} /></label>
          <button className="discovery-secondary" disabled={busy || !newName.trim()}>Salvar alterações</button>
          <button type="button" className="discovery-secondary" disabled={busy} onClick={() => setNewName(null)}>Cancelar</button>
        </form>}
      <button type="button" className="discovery-secondary text-rose-300" disabled={busy}
        onClick={async () => {
          if (!window.confirm('Excluir esta lista de leitura?')) return;
          setBusy(true);
          setError('');
          try {
            await update('DELETE', {});
            if (mounted.current) router.replace('/listas-de-leitura');
          } catch (failure) {
            if (mounted.current) {
              setError(failure instanceof Error ? failure.message : 'Não foi possível excluir a lista.');
              setBusy(false);
            }
          }
        }}>Excluir lista</button>
      {detail.list.description && <p className="break-words text-white/70">{detail.list.description}</p>}
      <ReadingListImageEditor key={id} listId={id} imageUrl={detail.list.image_url}
        onSaved={image_url => {
          if (mounted.current) setDetail(previous => previous && { ...previous, list: { ...previous.list, image_url } });
        }} />
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={detail.list.is_public} disabled={busy}
          className="h-4 w-4 accent-ui-action" onChange={event => void changeVisibility(event.target.checked)} />
        Mostrar esta lista no meu perfil
      </label>
      {library === null ? (
        <button type="button" className="discovery-secondary" disabled={busy} onClick={() => void openLibrary()}>
          Adicionar da Biblioteca
        </button>
      ) : (
        <fieldset className="space-y-3 rounded-lg border border-[var(--ui-border)] p-4" disabled={busy}>
          <legend>Obras da Biblioteca</legend>
          <div className="grid max-h-64 gap-2 overflow-y-auto">
            {library.filter(story => !detail.order.includes(story.id)).map(story => (
              <label key={story.id} className="flex items-center gap-2">
                <input type="checkbox" checked={selectedStories.includes(story.id)}
                  onChange={event => setSelectedStories(previous => event.target.checked
                    ? [...previous, story.id] : previous.filter(storyId => storyId !== story.id))} />
                {story.title}
              </label>
            ))}
            {library.every(story => detail.order.includes(story.id)) && <p>Nenhuma outra obra disponível na Biblioteca.</p>}
          </div>
          <button type="button" className="discovery-secondary mr-2" disabled={!selectedStories.length}
            onClick={() => void addStories()}>Adicionar selecionadas</button>
          <button type="button" className="discovery-secondary" onClick={() => {
            setLibrary(null);
            setSelectedStories([]);
          }}>Fechar</button>
        </fieldset>
      )}
      {detail.stories.length > 1 && <p className="text-sm text-white/60">Arraste pela alça ou use as setas para ordenar. A ordem é salva automaticamente.</p>}
      {detail.stories.length ? <ol className="grid gap-2">{detail.stories.map((story, index) =>
        <li key={story.id} data-story-id={story.id}
          onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }}
          onDrop={event => {
            event.preventDefault();
            if (dragging.current !== null) void move(dragging.current, index);
            dragging.current = null;
          }}
          className="flex items-center gap-2 rounded-lg border border-white/15 p-2 sm:gap-3">
          <span draggable={!busy} aria-label={'Arrastar ' + story.title}
            onDragStart={event => { dragging.current = index; event.dataTransfer.effectAllowed = 'move'; }}
            onDragEnd={() => { dragging.current = null; }}
            onTouchStart={() => { if (!busy) touchIndex.current = index; }}
            onTouchCancel={() => { touchIndex.current = null; }}
            onTouchEnd={event => {
              const touch = event.changedTouches[0];
              const target = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('[data-story-id]');
              const to = detail.stories.findIndex(item => item.id === target?.getAttribute('data-story-id'));
              if (touchIndex.current !== null && to >= 0) void move(touchIndex.current, to);
              touchIndex.current = null;
            }}
            style={{ touchAction: 'none' }} className="cursor-grab p-2 text-white/50 active:cursor-grabbing">
            <GripVertical size={18} aria-hidden="true" />
          </span>
          <Link href={'/historia/' + story.id} className="flex min-w-0 flex-1 items-center gap-3 hover:text-ui-accent">
            {story.cover_url && <div data-cover-orientation={story.cover_orientation} className="relative hidden h-16 w-11 shrink-0 overflow-hidden rounded sm:block">
              <img src={contentMediaUrl(story.cover_url, 'cover')} alt="" className="h-full w-full object-cover" loading="lazy" />
              <ChristmasStoryBadge storyId={story.id} />
            </div>}
            <span className="break-words text-sm">{story.title}</span>
          </Link>
          <div className="flex shrink-0 flex-col">
            <button type="button" disabled={busy || index === 0} aria-label={'Subir ' + story.title}
              className="grid h-9 w-9 place-items-center disabled:opacity-25" onClick={() => void move(index, index - 1)}>
              <ArrowUp size={17} aria-hidden="true" />
            </button>
            <button type="button" disabled={busy || index === detail.stories.length - 1} aria-label={'Descer ' + story.title}
              className="grid h-9 w-9 place-items-center disabled:opacity-25" onClick={() => void move(index, index + 1)}>
              <ArrowDown size={17} aria-hidden="true" />
            </button>
          </div>
          <button type="button" disabled={busy} aria-label={`Retirar ${story.title} da lista`}
            className="shrink-0 px-2 py-3 text-xs text-ui-accent" onClick={() => void removeStory(story.id)}>Retirar</button>
        </li>
      )}</ol> : <p>Esta lista ainda não tem histórias disponíveis.</p>}
    </>}
  </main>;
}
