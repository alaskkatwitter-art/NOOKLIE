'use client';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  ImagePlus,
  FileInput,
  PenLine,
  Trash2,
  Plus,
  ChevronLeft,
} from 'lucide-react';
import AuImport from '@/components/AuImport';
import CreateWork from '@/components/CreateWork';
import '@/components/nookau.css';
import './start.css';

type Row = { id: string; name: string; text: string; file?: File };
function Photo({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const src = URL.createObjectURL(file);
    if (ref.current) ref.current.src = src;
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return <img ref={ref} alt={file.name} />;
}
function markup(rows: Row[], form?: FormData) {
  const root = document.createElement('div');
  for (const row of rows) {
    const block = document.createElement('blockquote');
    if (row.file) {
      if (!form) continue;
      block.dataset.au = 'print';
      const marker = document.createElement('div');
      marker.dataset.pendingMediaId = row.id;
      marker.dataset.mediaAlt = row.file.name;
      form.append('pending_media_ids', row.id);
      form.append('media', row.file);
      block.append(marker);
    } else {
      block.dataset.au = 'post';
      const strong = document.createElement('strong'),
        span = document.createElement('span');
      strong.textContent = row.name.trim();
      span.textContent = row.text.trim();
      block.append(strong, span);
    }
    root.append(block);
  }
  return root.innerHTML || '<p><br></p>';
}

export default function AuPage() {
  const router = useRouter();
  const [advanced, showAdvanced] = useState(false);
  const [title, setTitle] = useState(''),
    [kind, setKind] = useState('');
  const [mode, setMode] = useState(0),
    [rows, setRows] = useState<Row[]>([]);
  const [name, setName] = useState(''),
    [message, setMessage] = useState('');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [removed, undo] = useState<{ row: Row; index: number } | null>(null);
  const [work, setWork] = useState(''),
    [chapter, setChapter] = useState('');
  const importBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!rows.length && !message && !title) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [rows.length, message, title]);
  const images = rows.filter((r) => r.file);
  function add() {
    setRows([...rows, { id: crypto.randomUUID(), name, text: message }]);
    setMessage('');
    setError('');
  }
  function move(i: number, to: number) {
    const next = [...rows];
    next.splice(to, 0, ...next.splice(i, 1));
    setRows(next);
  }
  async function save() {
    if (busy) return;
    if (!title.trim() || !kind) {
      setError('Preencha o título e escolha Fanfic ou Original.');
      document.getElementById('au-title')?.focus();
      return;
    }
    if (message.trim() && !name.trim())
      return setError('Informe o personagem do post que está escrevendo.');
    const list = message.trim()
      ? [...rows, { id: crypto.randomUUID(), name, text: message }]
      : rows;
    if (list.some((r) => !r.file && (!r.name.trim() || !r.text.trim())))
      return setError('Complete ou remova os posts vazios.');
    if (
      list.length > 500 ||
      list.reduce((n, r) => n + r.text.length, 0) > 80000
    )
      return setError('Use até 500 blocos e 80 mil caracteres por parte.');
    if (importBox.current?.querySelector('textarea')?.value.trim())
      return setError(
        'Abra Importar do X e adicione o texto à sequência ou limpe o campo antes de salvar.',
      );
    if (
      importBox.current?.querySelector<HTMLInputElement>('input[type=file]')
        ?.files?.length
    )
      return setError(
        'Abra Importar do X e adicione os posts ou desmarque o arquivo antes de salvar.',
      );
    setBusy(true);
    setError('');
    try {
      let id = work,
        part = chapter;
      if (!id) {
        const form = new FormData();
        for (const [key, value] of Object.entries({
          title: title.trim(),
          story_kind: kind,
          status: 'Em andamento',
          tags: 'NookAU',
          cover_orientation: 'portrait',
          rating: '',
          genre: '',
          description: '',
        }))
          form.set(key, value);
        const res = await fetch('/api/stories/create', {
          method: 'POST',
          body: form,
        });
        const data = await res.json();
        if (!res.ok || !data.story?.id)
          throw Error(data.error || 'Não foi possível criar a AU.');
        id = data.story.id;
        setWork(id);
      }
      if (!part) {
        const res = await fetch('/api/chapters/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            story_id: id,
            title: 'Parte 1',
            publication_status: 'draft',
            body: markup(list),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.chapter?.id)
          throw Error(data.error || 'Tente salvar a primeira parte novamente.');
        part = data.chapter.id;
        setChapter(part);
      }
      if (images.length || chapter) {
        const form = new FormData();
        form.set('body', markup(list, form));
        form.set('title', 'Parte 1');
        form.set('entry_kind', 'chapter');
        form.set('replace_media', '1');
        form.set('publication_status', 'draft');
        form.set('author_notes', '');
        const res = await fetch('/api/chapters/' + part, {
          method: 'PUT',
          body: form,
        });
        if (!res.ok)
          throw Error(
            (await res.json()).error ||
              'Falha ao enviar as imagens. Tente novamente.',
          );
      }
      router.push('/editar-historia/' + id + '?chapter=' + part + '&montar=1');
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Confira a conexão e tente novamente.',
      );
      setBusy(false);
    }
  }
  if (advanced)
    return (
      <>
        <button
          type="button"
          className="mx-5 my-3 inline-flex gap-2 text-ui-accent"
          onClick={() => showAdvanced(false)}
        >
          <ChevronLeft />
          Criação rápida
        </button>
        <CreateWork au />
      </>
    );
  return (
    <main className="au-start">
      <div className="au-hero">
        <span>NOOKAU</span>
        <h1>Criar AU</h1>
        <p>
          Comece com um post, uma thread ou seus prints. Misture os três na
          ordem que quiser.
        </p>
      </div>
      <fieldset disabled={busy}>
        <div className="au-identity">
          <label>
            Título da AU
            <input
              id="au-title"
              disabled={!!work}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="Dê um nome à sua AU"
            />
          </label>
          <div className="au-tabs" role="group" aria-label="Tipo de obra">
            {['Fanfic', 'Original'].map((s, i) => (
              <button
                type="button"
                key={s}
                disabled={!!work}
                aria-pressed={kind === (i ? 'original' : 'fanfic')}
                onClick={() => setKind(i ? 'original' : 'fanfic')}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <section className="au-panel">
          <div className="au-tabs">
            {[PenLine, FileInput, ImagePlus].map((Icon, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={mode === i}
                onClick={() => {
                  setMode(i);
                  setError('');
                }}
              >
                <Icon size={18} />
                {['Escrever', 'Importar do X', 'Prints'][i]}
              </button>
            ))}
          </div>
          <div hidden={mode !== 0} className="au-write">
            <label>
              Personagem
              <input
                placeholder="Nome ou @ do personagem"
                value={name}
                maxLength={90}
                onChange={(e) => setName(e.target.value)}
                list="au-names"
              />
            </label>
            <datalist id="au-names">
              {Array.from(new Set(rows.map((r) => r.name).filter(Boolean))).map(
                (n) => (
                  <option key={n}>{n}</option>
                ),
              )}
            </datalist>
            <label>
              Post
              <textarea
                rows={3}
                value={message}
                maxLength={10000}
                placeholder="O que está acontecendo?"
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            {message.trim() && (
              <div className="chapter-content">
                <blockquote
                  data-au="post"
                  data-initial={name.replace(/^@/, '')[0]?.toUpperCase() || '@'}
                >
                  <strong>{name || 'Personagem'}</strong>
                  <span>{message}</span>
                </blockquote>
              </div>
            )}
            <button
              type="button"
              className="au-action"
              disabled={!name.trim() || !message.trim()}
              onClick={add}
            >
              <Plus size={17} />
              Adicionar post
            </button>
          </div>
          <div ref={importBox} hidden={mode !== 1}>
            <AuImport
              action="Adicionar à sequência"
              insert={(author, posts) => {
                setRows((old) => [
                  ...old,
                  ...posts.map((p) => ({
                    id: crypto.randomUUID(),
                    name: author,
                    text: p.text,
                  })),
                ]);
                setError('');
                setName(author);
                setMode(0);
              }}
            />
          </div>
          <div hidden={mode !== 2} className="au-write">
            <label className="au-drop">
              <ImagePlus size={30} />
              Escolher prints ou GIFs
              <input
                type="file"
                className="sr-only"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (
                    files.some(
                      (f) =>
                        ![
                          'image/png',
                          'image/jpeg',
                          'image/webp',
                          'image/gif',
                        ].includes(f.type) ||
                        !f.size ||
                        f.size > 5242880,
                    ) ||
                    images.length + files.length > 25 ||
                    [...images.map((r) => r.file!), ...files].reduce(
                      (s, f) => s + f.size,
                      0,
                    ) > 20971520
                  )
                    return setError(
                      'Escolha até 25 imagens JPG, PNG, WebP ou GIF de até 5 MB cada e 20 MB no total.',
                    );
                  setRows([
                    ...rows,
                    ...files.map((file) => ({
                      id: crypto.randomUUID(),
                      file,
                      name: '',
                      text: '',
                    })),
                  ]);
                  setError('');
                  undo(null);
                }}
              />
            </label>
            <p>
              Até 25 imagens de 5 MB cada, com 20 MB no total. Use as setas para
              organizar a ordem.
            </p>
          </div>
        </section>
        <section className="au-sequence">
          <h2 aria-live="polite">
            Parte 1 · {rows.length} {rows.length === 1 ? 'bloco' : 'blocos'}
          </h2>
          {removed && (
            <button
              type="button"
              className="au-undo"
              onClick={() => {
                const next = [...rows];
                next.splice(removed.index, 0, removed.row);
                setRows(next);
                undo(null);
              }}
            >
              Desfazer exclusão
            </button>
          )}
          {!rows.length && (
            <p>
              Seus posts e prints aparecerão aqui. Você também pode abrir o
              editor vazio e começar com uma conversa.
            </p>
          )}
          {rows.map((r, i) => (
            <article key={r.id}>
              <header>
                <strong>
                  {i + 1} · {r.file ? 'Imagem' : r.name}
                </strong>
                <button
                  type="button"
                  aria-label={'Subir bloco ' + (i + 1)}
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  type="button"
                  aria-label={'Descer bloco ' + (i + 1)}
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={18} />
                </button>
                <button
                  type="button"
                  aria-label={'Remover bloco ' + (i + 1)}
                  onClick={() => {
                    undo({ row: r, index: i });
                    setRows(rows.filter((x) => x !== r));
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </header>
              {r.file ? (
                <Photo file={r.file} />
              ) : (
                <details>
                  <summary>{r.text || 'Editar post'}</summary>
                  <input
                    aria-label="Personagem"
                    maxLength={90}
                    value={r.name}
                    onChange={(e) =>
                      setRows(
                        rows.map((x) =>
                          x === r ? { ...x, name: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <textarea
                    aria-label="Editar post"
                    rows={3}
                    value={r.text}
                    onChange={(e) =>
                      setRows(
                        rows.map((x) =>
                          x === r ? { ...x, text: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </details>
              )}
            </article>
          ))}
        </section>
        <div className="au-save">
          {error && <p role="alert">{error}</p>}
          <button type="button" onClick={save}>
            {busy
              ? 'Salvando…'
              : work
                ? 'Tentar novamente'
                : 'Salvar rascunho e abrir editor'}
            <ArrowRight size={18} />
          </button>
          <p>
            Ninguém verá sua AU até você publicar. Adicione capa, classificação
            e avisos no editor.
          </p>
        </div>
        {!work && !title && !kind && !rows.length && !message && mode === 0 && (
          <button
            className="au-undo"
            type="button"
            onClick={() => showAdvanced(true)}
          >
            Prefiro começar pela capa e pelas informações da AU
          </button>
        )}
      </fieldset>
    </main>
  );
}
