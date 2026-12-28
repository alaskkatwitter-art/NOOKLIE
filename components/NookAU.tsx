'use client';

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type RefObject,
} from 'react';
import AuImport from './AuImport';
import { FileInput, ImagePlus, PenLine } from 'lucide-react';
import './nookau.css';

const formats = {
  post: 'Post',
  in: 'Mensagem recebida',
  out: 'Mensagem enviada',
  profile: 'Perfil',
  reply: 'Resposta',
  repost: 'Republicação',
  quote: 'Citação',
  notice: 'Notificação',
  deleted: 'Mensagem apagada',
  narration: 'Narração',
};
type Kind = keyof typeof formats;
type Editor = RefObject<HTMLElement | null>;
type ComposerProps = {
  startImport?: boolean;
  focusPanel?: boolean;
  saveDraft?: () => void;
  editor: Editor;
  onChange: () => void;
  disabled: boolean;
  upload: (
    event: ChangeEvent<HTMLInputElement>,
    target?: HTMLElement,
  ) => Promise<void>;
};

function profiles(root: HTMLElement | null) {
  return Array.from(
    root?.querySelectorAll<HTMLElement>('blockquote[data-au="profile"]') ?? [],
  );
}

function nameOf(block: HTMLElement) {
  return block.querySelector('strong')?.textContent?.trim() || '';
}

export function AuComposer({
  editor,
  onChange,
  disabled,
  upload,
  startImport = false,
  focusPanel = false,
  saveDraft,
}: ComposerProps) {
  const [mode, setMode] = useState(startImport ? 'import' : 'new');
  const panel = useRef<HTMLDetailsElement>(null);
  const [targets, setTargets] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  function refreshTargets() {
    setTargets(
      Array.from(
        editor.current?.querySelectorAll(
          'blockquote[data-au]:not([data-au="print"])',
        ) ?? [],
        (b) => b.textContent?.slice(0, 48) || 'Post',
      ),
    );
  }
  useEffect(() => {
    if (startImport || focusPanel)
      panel.current?.scrollIntoView({ block: 'start' });
  }, [startImport, focusPanel]);
  const [kind, setKind] = useState<Kind>('post');
  const [author, setAuthor] = useState('');
  const [names, setNames] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [time, setTime] = useState('');
  const [context, setContext] = useState('');
  const [stats, setStats] = useState('');
  const [feedback, setFeedback] = useState('');
  const [badge, setBadge] = useState(false);
  const [locked, setLocked] = useState(false);
  const chat = kind === 'in' || kind === 'out' || kind === 'deleted';
  const social =
    kind === 'repost' ||
    kind === 'post' ||
    kind === 'reply' ||
    kind === 'quote';
  const profile = kind === 'profile';
  const narrative = kind === 'narration';
  const needsName = social || chat || profile;

  function insert() {
    const root = editor.current;
    if (!root) return;
    const block = document.createElement(narrative ? 'p' : 'blockquote');
    if (!narrative) block.dataset.au = kind;
    function line(tag: string, value: string) {
      if (!value.trim()) return;
      const el = document.createElement(tag);
      el.textContent = value.trim();
      block.append(el);
    }
    if (needsName)
      line(
        'strong',
        (kind === 'repost' ? 'Republicado por ' : '') +
          author.trim() +
          (profile && badge ? ' ✓' : '') +
          (profile && locked ? ' · Privado' : ''),
      );
    if (chat || kind === 'quote' || kind === 'reply') {
      line(
        'em',
        kind === 'reply'
          ? 'Em resposta a ' + context
          : kind === 'quote'
            ? '“' + context + '”'
            : context,
      );
    }
    if (narrative) block.textContent = message.trim();
    else line('span', kind === 'deleted' ? 'Mensagem apagada' : message);
    if (!narrative)
      line(
        'i',
        [time, (social || profile) && stats].filter(Boolean).join(' · '),
      );
    root.append(block);
    setTarget('');
    onChange();
    setNames(profiles(root).map(nameOf));
    setMessage('');
    setStats('');
    if (!chat) setContext('');
    if (profile) {
      setAuthor(nameOf(block));
      setKind('post');
      setBadge(false);
      setLocked(false);
    }
    setFeedback(
      formats[kind] + ' no fim do capítulo. Salve para manter as alterações.',
    );
  }

  return (
    <details
      open
      ref={panel}
      className="au-panel"
      onToggle={() => setNames(profiles(editor.current).map(nameOf))}
    >
      <summary>NookAU · Montar thread</summary>
      <fieldset disabled={disabled}>
        <div className="au-tabs">
          <button
            type="button"
            aria-pressed={mode === 'new'}
            onClick={() => setMode('new')}
          >
            <PenLine size={17} />
            Escrever
          </button>
          <button
            type="button"
            aria-pressed={mode === 'import'}
            onClick={() => setMode('import')}
          >
            <FileInput size={17} />
            Importar do X
          </button>
          <button
            type="button"
            aria-pressed={mode === 'prints'}
            onClick={() => setMode('prints')}
          >
            <ImagePlus size={17} />
            Prints
          </button>
        </div>
        <div hidden={mode !== 'import'}>
          <AuImport
            insert={(name, entries) => {
              const root = editor.current;
              if (!root) return;
              const fragment = document.createDocumentFragment();
              for (const entry of entries) {
                const post = document.createElement('blockquote');
                post.dataset.au = 'post';
                const who = document.createElement('strong'),
                  text = document.createElement('span');
                who.textContent = name;
                text.textContent = entry.text;
                post.append(who, text);
                fragment.append(post);
              }
              root.append(fragment);
              onChange();
              setTarget('');
              setMode('new');
              setFeedback(
                entries.length + ' posts inseridos. Revise e salve o capítulo.',
              );
            }}
          />
        </div>
        {mode === 'prints' && (
          <>
            <p>
              Selecione as imagens na ordem de leitura. Até 25 por capítulo e 5
              MB por arquivo.
            </p>
            <label className="au-action">
              Adicionar prints ou GIFs no fim
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/webp,image/png,image/gif"
                multiple
                onChange={(e) => void upload(e, editor.current ?? undefined)}
              />
            </label>
          </>
        )}
        {mode === 'new' && (
          <>
            <div
              className="au-shortcuts"
              role="group"
              aria-label="Atalhos de escrita"
            >
              {(
                ['post', 'in', 'out', 'reply', 'profile', 'narration'] as const
              ).map((value, index) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={value === kind}
                  onClick={() => {
                    setKind(value);
                    setContext('');
                    setStats('');
                    setFeedback('');
                  }}
                >
                  {
                    [
                      'Post',
                      'Recebida',
                      'Enviada',
                      'Resposta',
                      'Perfil',
                      'Narração',
                    ][index]
                  }
                </button>
              ))}
            </div>
            <label>
              Todos os formatos
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as Kind);
                  setContext('');
                  setStats('');
                  setFeedback('');
                }}
              >
                {Object.entries(formats).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {needsName && (
              <label>
                Personagem
                <input
                  value={author}
                  placeholder="Lia @liadoceu"
                  maxLength={90}
                  list="au-characters"
                  onFocus={() => setNames(profiles(editor.current).map(nameOf))}
                  onChange={(e) => setAuthor(e.target.value)}
                />
                <datalist id="au-characters">
                  {names.map((name, i) => (
                    <option key={i} value={name} />
                  ))}
                </datalist>
              </label>
            )}
            {profile && (
              <div className="au-flags">
                <label>
                  <input
                    type="checkbox"
                    checked={badge}
                    onChange={(e) => setBadge(e.target.checked)}
                  />{' '}
                  Verificado fictício
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={locked}
                    onChange={(e) => setLocked(e.target.checked)}
                  />{' '}
                  Privado
                </label>
              </div>
            )}
            {(chat || kind === 'reply' || kind === 'quote') && (
              <label>
                {chat
                  ? 'Grupo ou conversa (opcional)'
                  : kind === 'reply'
                    ? 'Responder a'
                    : 'Post citado'}
                <input
                  value={context}
                  maxLength={500}
                  onChange={(e) => setContext(e.target.value)}
                />
              </label>
            )}
            {kind !== 'deleted' && (
              <label>
                {profile ? 'Biografia' : 'Texto'}
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
            )}
            {message.trim() && (
              <div className="au-live chapter-content">
                <small>Prévia</small>
                {narrative ? (
                  <p>{message}</p>
                ) : (
                  <blockquote
                    data-au={kind}
                    data-initial={
                      author.replace(/^@/, '')[0]?.toUpperCase() || '@'
                    }
                  >
                    {needsName && <strong>{author || 'Personagem'}</strong>}
                    {context && (
                      <em>
                        {kind === 'reply' ? 'Em resposta a ' : ''}
                        {context}
                      </em>
                    )}
                    <span>
                      {kind === 'deleted' ? 'Mensagem apagada' : message}
                    </span>
                    {(time || stats) && (
                      <i>{[time, stats].filter(Boolean).join(' · ')}</i>
                    )}
                  </blockquote>
                )}
              </div>
            )}
            {!narrative && (
              <details className="au-optional">
                <summary>
                  Horário{social || profile ? ' e estatísticas' : ''}
                </summary>
                {!narrative && (
                  <label>
                    Data, hora ou confirmação (opcional)
                    <input
                      placeholder="Ontem, 22h03 · Visualizado"
                      value={time}
                      maxLength={90}
                      onChange={(e) => setTime(e.target.value)}
                    />
                  </label>
                )}
                {(social || profile) && (
                  <label>
                    Estatísticas fictícias (opcional)
                    <input
                      placeholder={
                        profile
                          ? '32 seguindo · 540 seguidores'
                          : '85 curtidas · 6 republicações · 1 mil visualizações'
                      }
                      maxLength={140}
                      value={stats}
                      onChange={(e) => setStats(e.target.value)}
                    />
                  </label>
                )}
              </details>
            )}
            <button
              className="au-action"
              type="button"
              onClick={insert}
              disabled={
                (needsName && !author.trim()) ||
                (kind !== 'deleted' && !message.trim()) ||
                ((kind === 'quote' || kind === 'reply') && !context.trim())
              }
            >
              Inserir no capítulo
            </button>
            <details className="au-optional">
              <summary>Anexar imagem ou GIF</summary>
              <label>
                Destino da imagem
                <select
                  value={target}
                  onFocus={refreshTargets}
                  onPointerDown={refreshTargets}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="">Último bloco</option>
                  {targets.map((label, index) => (
                    <option key={index} value={index}>
                      {index + 1} · {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="au-action">
                Anexar imagem ou GIF
                <input
                  className="sr-only"
                  type="file"
                  accept="image/jpeg,image/webp,image/png,image/gif"
                  multiple
                  onChange={(e) => {
                    const last =
                      target !== ''
                        ? editor.current?.querySelectorAll<HTMLElement>(
                            'blockquote[data-au]:not([data-au="print"])',
                          )[Number(target)]
                        : editor.current?.querySelector<HTMLElement>(
                            ':scope > blockquote[data-au]:last-child',
                          );
                    if (last) void upload(e, last);
                    else {
                      e.target.value = '';
                      setFeedback(
                        'Insira um bloco NookAU antes de anexar a imagem.',
                      );
                    }
                  }}
                />
              </label>
              <p>
                Em um perfil, a primeira imagem é a foto e a segunda é a capa.
                Use o mesmo @ nos posts para exibir a foto na leitura.
              </p>
            </details>
          </>
        )}
        <div role="status">{feedback}</div>
        <div className="au-tabs">
          <button
            type="button"
            onClick={() => editor.current?.scrollIntoView({ block: 'center' })}
          >
            Ver sequência
          </button>
          {saveDraft && (
            <button
              type="button"
              disabled={!!message.trim()}
              onClick={saveDraft}
            >
              Salvar rascunho
            </button>
          )}
        </div>
        {saveDraft && !!message.trim() && (
          <p>
            Toque em Inserir no capítulo para incluir este texto no rascunho.
          </p>
        )}
      </fieldset>
    </details>
  );
}

export function AuReader({ editor, body }: { editor: Editor; body: string }) {
  useEffect(() => {
    const root = editor.current;
    if (!root) return;
    const key = (s: string) =>
      (s.match(/@[^\s·✓]+/)?.[0] || s.split(' · ')[0].replace(' ✓', ''))
        .trim()
        .toLowerCase();
    const photos = new Map(
      profiles(root).map((block) => [
        key(nameOf(block)),
        block.querySelector('img')?.getAttribute('src'),
      ]),
    );
    for (const block of root.querySelectorAll<HTMLElement>(
      'blockquote:is([data-au=post],[data-au=reply],[data-au=repost],[data-au=quote])',
    )) {
      const name = nameOf(block).replace(/^Republicado por /, '');
      const src = photos.get(key(name));
      block.style.removeProperty('--au-photo');
      block.dataset.initial =
        Array.from(name.replace(/^@/, '').toUpperCase())[0] || '•';
      if (src?.startsWith('/api/content-media?') && !/[\s"()\\]/.test(src)) {
        block.style.setProperty('--au-photo', 'url("' + src + '")');
        block.dataset.initial = '';
      }
    }
  }, [body, editor]);
  const [playing, setPlaying] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!playing || !editor.current) return;
    const blocks = Array.from(editor.current.children).filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        Boolean(child.textContent?.trim() || child.querySelector('img')),
    );
    const timers: number[] = [];
    let delay = 0;
    for (const block of blocks) {
      if (delay) {
        block.hidden = true;
        timers.push(
          window.setTimeout(() => {
            block.hidden = false;
          }, delay),
        );
      }
      delay += Math.min(8000, 1400 + (block.textContent?.length ?? 0) * 40);
    }
    timers.push(window.setTimeout(() => setPlaying(false), delay));
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      blocks.forEach((block) => {
        block.hidden = false;
      });
    };
  }, [playing, body, editor]);

  return (
    <div className="au-tools">
      <button type="button" onClick={() => setPlaying(!playing)}>
        {playing ? 'Mostrar tudo' : 'Ler em modo imersivo'}
      </button>
      {body.includes('data-au="profile"') && (
        <button
          type="button"
          onClick={() => {
            list.current?.replaceChildren(
              ...profiles(editor.current).map((block) => block.cloneNode(true)),
            );
            dialog.current?.showModal();
          }}
        >
          Personagens
        </button>
      )}
      <dialog ref={dialog} aria-label="Perfis fictícios" className="au-dialog">
        <button type="button" onClick={() => dialog.current?.close()}>
          Fechar
        </button>
        <h2>Perfis fictícios deste capítulo</h2>
        <div ref={list} />
      </dialog>
    </div>
  );
}
