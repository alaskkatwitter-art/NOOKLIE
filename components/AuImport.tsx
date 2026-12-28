'use client';
import { useState } from 'react';
import {
  archiveThread,
  pastedThread,
  type AuEntry,
} from '@/lib/stories/au-import';

export default function AuImport({
  insert,
  action = 'Inserir no capítulo',
}: {
  action?: string;
  insert: (name: string, entries: AuEntry[]) => void;
}) {
  const [archive, mode] = useState(false),
    [source, write] = useState(''),
    [file, pick] = useState<File>(),
    [name, rename] = useState('');
  const [items, show] = useState<AuEntry[]>([]),
    [excluded, exclude] = useState<Set<string>>(new Set());
  const [error, fail] = useState(''),
    [busy, loading] = useState(false);
  const selected = items.filter((i) => !excluded.has(i.id) && i.text);
  function reset() {
    show([]);
    exclude(new Set());
    fail('');
  }
  async function review() {
    reset();
    loading(true);
    try {
      if (archive && !file)
        throw Error('Selecione o arquivo tweets.js ou JSON.');
      if (file && file.size > 32 * 1024 * 1024)
        throw Error('O limite é 32 MB. Cole a thread em partes.');
      const list =
        archive && file
          ? archiveThread(await file.text(), source)
          : pastedThread(source);
      if (!list.length) throw Error('Cole pelo menos uma postagem.');
      if (list.length > 500)
        throw Error('Mais de 500 posts. Cole a thread em partes menores.');
      show(list);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.');
    } finally {
      loading(false);
    }
  }
  return (
    <fieldset disabled={busy} className="au-import">
      <div className="au-tabs">
        {['Colar texto', 'Arquivo do X'].map((s, i) => (
          <button
            key={s}
            type="button"
            aria-pressed={archive === !!i}
            onClick={() => {
              mode(!!i);
              write('');
              pick(undefined);
              reset();
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {archive ? (
        <>
          <p>
            Extraia o ZIP do X e escolha apenas <b>data/tweets.js</b> ou um JSON
            equivalente. A busca pelo link acontece neste aparelho. Só os textos
            selecionados entram no capítulo.
          </p>
          <label>
            Arquivo de posts (até 32 MB)
            <input
              type="file"
              accept=".js,.json"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                reset();
              }}
            />
          </label>
          <label>
            Link ou ID do primeiro post
            <input
              placeholder="https://x.com/autor/status/…"
              value={source}
              onChange={(e) => {
                write(e.target.value);
                reset();
              }}
            />
          </label>
        </>
      ) : (
        <label>
          Separe cada post com uma linha em branco
          <textarea
            rows={6}
            maxLength={200000}
            value={source}
            placeholder={'Primeiro post…\n\nSegundo post…'}
            onChange={(e) => {
              write(e.target.value);
              reset();
            }}
          />
        </label>
      )}
      <button type="button" className="au-action" onClick={review}>
        {busy ? 'Lendo…' : 'Revisar posts'}
      </button>
      {error && <p role="alert">{error}</p>}
      {items.length > 0 && (
        <>
          <label>
            Nome ou @ para os posts
            <input
              maxLength={90}
              value={name}
              onChange={(e) => rename(e.target.value)}
              placeholder="@seuperfil"
            />
          </label>
          <p>
            Confira a ordem e desmarque respostas fora da AU. Adicione imagens e
            GIFs separadamente. Importe apenas obras suas ou autorizadas.
          </p>
          <div className="au-checks">
            {items.map((item, i) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  disabled={!item.text}
                  checked={!!item.text && !excluded.has(item.id)}
                  onChange={(e) => {
                    const next = new Set(excluded);
                    if (e.target.checked) next.delete(item.id);
                    else next.add(item.id);
                    exclude(next);
                  }}
                />
                <span>
                  {i + 1}. {item.text || 'Somente mídia'}
                  {item.media && <b> · Mídia não incluída</b>}
                </span>
              </label>
            ))}
          </div>
          {selected.reduce((n, i) => n + i.text.length, 0) > 80000 ? (
            <p>Selecione até 80 mil caracteres por vez.</p>
          ) : (
            <button
              type="button"
              className="au-action"
              disabled={!selected.length || !name.trim()}
              onClick={() => {
                insert(name.trim(), selected);
                reset();
                write('');
                pick(undefined);
                mode(false);
                rename('');
              }}
            >
              {action} ({selected.length})
            </button>
          )}
        </>
      )}
    </fieldset>
  );
}
