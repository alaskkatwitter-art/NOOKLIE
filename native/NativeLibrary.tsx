import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, FlatList, Image, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { NativeReader, type Chapter, type PilotColors } from './NativeReader';
import { contentUri, loadPilot, PilotError, queryPath, send } from './pilot-api';
import { NativeReport } from './NativeSafety';
import type { Colors, Navigate } from './NativeUI';

type Author = { username?: string; display_name?: string };
type LibraryBook = {
  story_id: string; title: string; cover_url?: string; author?: Author;
  chapter_id?: string; progress_percent?: number; reading_completed?: boolean;
};
type Story = {
  id: string; title: string; description?: string; author?: Author;
  rating?: string; content_warnings?: string; has_content_warnings?: boolean;
};
type StoryScreen = { story: Story; chapters: Chapter[] };

function authorName(author?: Author) {
  return author?.display_name || author?.username;
}

function Action({ label, colors, onPress }: { label: string; colors: PilotColors; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{ paddingVertical: 8 }}>
    <Text style={{ color: colors.accent, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

export function NativeLibrary({ colors, onExit, onBack, queue, initialStory, initialChapter, navigate }: {
  colors: Colors;
  navigate: Navigate;
  initialStory?: string;
  initialChapter?: string;
  onExit: (message: string) => void;
  onBack: () => void;
  queue: React.RefObject<Promise<void>>;
}) {
  const [items, setItems] = useState<LibraryBook[]>([]);
  const [query, setQuery] = useState('');
  const [book, setBook] = useState<LibraryBook | null>(()=>initialStory ? {story_id:initialStory,title:'História'} : null);
  const [detail, setDetail] = useState<StoryScreen | null>(null);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [savingBook,setSavingBook] = useState(false);
  const [bookFeedback,setBookFeedback] = useState('');
  const [report,setReport] = useState(false);

  const exit = useRef(onExit);
  exit.current = onExit;

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    async function load() {
      try {
        if (book) {
          const data = await loadPilot('story', { id: book.story_id });
          if (data?.story?.id !== book.story_id || !Array.isArray(data.chapters)) throw new Error('Obra indisponível.');
          if (active) setDetail(data);
        } else {
          await queue.current;
          if (!active) return;
          const data = await loadPilot('library');
          if (!Array.isArray(data?.items)) throw new Error('A biblioteca não pôde ser carregada.');
          if (active) setItems(data.items.filter((item: LibraryBook) => item?.story_id && item.title));
        }
      } catch (failure) {
        if (!active) return;
        if (failure instanceof PilotError && failure.status===401) exit.current(failure.message);
        else setError(failure instanceof Error ? failure.message : 'Tente novamente.');
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [book, revision, queue]);

  async function saveBook() {
    if (!book || savingBook) return;
    setSavingBook(true);
    setBookFeedback('');
    try {
      await send('/api/library', { story_id:book.story_id });
      setBookFeedback('História salva na Biblioteca.');
    } catch (failure) {
      setBookFeedback(failure instanceof Error ? failure.message : 'Não foi possível salvar a história.');
    } finally {setSavingBook(false);}
  }

  function back() {
    if (chapter) {
      setChapter(null);
    } else if (book && initialStory) {
      onBack();
    } else if (book) {
      setBook(null);
      setDetail(null);
      setError('');
    } else {
      onBack();
    }
  }

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [book, chapter, initialStory, onBack]);

  const heading = book ? detail?.story.title ?? book.title : 'Biblioteca';
  const previous = chapter && detail?.chapters[detail.chapters.findIndex(item => item.id === chapter.id) - 1];
  const next = chapter && detail?.chapters[detail.chapters.findIndex(item => item.id === chapter.id) + 1];
  const retry = () => setRevision(value => value + 1);
  const resume = detail?.chapters.find(item => item.id === initialChapter || item.id === book?.chapter_id);
  const warn = !!(detail?.story.content_warnings || detail?.story.has_content_warnings || /18/.test(detail?.story.rating ?? ''));
  const canRead = !warn || acknowledged;
  const term = query.trim().toLocaleLowerCase();
  const visible = items.filter(item => `${item.title} ${authorName(item.author) ?? ''}`.toLocaleLowerCase().includes(term));

  return <View style={{ flex: 1 }}>
    <View style={{ paddingHorizontal: 18, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}>
      {book && <Action colors={colors} label={chapter ? '‹ Sumário' : '‹ Biblioteca'} onPress={back} />}
      <Text accessibilityRole="header" numberOfLines={2} style={{ color: colors.fg, fontWeight: '800', fontSize: chapter ? 17 : 23 }}>{heading}</Text>
    </View>
    {chapter && book ? <>
      <NativeReader key={chapter.id} chapter={chapter} storyId={book.story_id} colors={colors} onExit={onExit} queue={queue} />
      <View style={{ paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', minHeight: 36 }}>
        {previous ? <Action label="‹ Anterior" colors={colors} onPress={() => setChapter(previous)} /> : <View />}
        {next && <Action label="Próximo ›" colors={colors} onPress={() => setChapter(next)} />}
      </View>
    </> : book ? <FlatList data={canRead ? detail?.chapters ?? [] : []} keyExtractor={item => item.id}
      contentContainerStyle={{ padding: 18, gap: 9 }}
      ListHeaderComponent={<View style={{ gap: 10, marginBottom: 10 }}>
        {busy && <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>Carregando obra…</Text>}
        {!!error && <><Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text><Action label="Tentar novamente" colors={colors} onPress={retry} /></>}
        {detail && <>
          {!!authorName(detail.story.author) && <Text style={{ color: colors.muted }}>{authorName(detail.story.author)}</Text>}
          {!!detail.story.description && <Text style={{ color: colors.fg, lineHeight: 23 }}>{detail.story.description}</Text>}
          <Action colors={colors} label="Registrar leitura no NookView" onPress={()=>navigate(queryPath('/nookview/editar',{historia:detail.story.id}))}/>
          <Action colors={colors} label="Adicionar a uma lista" onPress={()=>navigate(queryPath('/listas-de-leitura',{story:detail.story.id}))}/>
          <Action colors={colors} label="Denunciar história" onPress={()=>setReport(true)}/>
          {report && <NativeReport colors={colors} type="story" id={detail.story.id} close={()=>setReport(false)}/>}
          {!!detail.story.rating && <Text style={{ color: colors.muted }}>Classificação {detail.story.rating}</Text>}
          {initialStory && !savingBook && !bookFeedback && <Action colors={colors} label="Salvar na Biblioteca" onPress={()=>void saveBook()}/>}
          {!!bookFeedback && <Text accessibilityLiveRegion="polite" style={{color:colors.muted}}>{bookFeedback}</Text>}
          {initialStory && !!bookFeedback && bookFeedback!=='História salva na Biblioteca.' &&
            <Action colors={colors} label="Tentar salvar novamente" onPress={()=>void saveBook()}/>}

          {warn && <View style={{ padding: 14, gap: 8, backgroundColor: colors.surface, borderRadius: 12 }}>
            <Text style={{ color: colors.accent, fontWeight: '700' }}>Aviso de conteúdo</Text>
            <Text style={{ color: colors.fg }}>{detail.story.content_warnings || (detail.story.has_content_warnings
              ? 'A obra contém temas sensíveis.' : 'A obra é indicada para maiores de 18 anos.')}</Text>
            {!canRead && <Action colors={colors} label="Continuar para o sumário" onPress={() => setAcknowledged(true)} />}
          </View>}
          {canRead && resume && <Action colors={colors} label={`Continuar leitura · ${resume.title}`} onPress={() => setChapter(resume)} />}
          {canRead && <Text accessibilityRole="header" style={{ color: colors.fg, fontWeight: '800', fontSize: 19 }}>Sumário</Text>}
        </>}
      </View>}
      ListEmptyComponent={detail && canRead && !detail.chapters.length ? <Text style={{ color: colors.muted }}>Nenhum capítulo publicado.</Text> : null}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => setChapter(item)}
        style={{ borderRadius: 12, padding: 14, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.fg, fontWeight: '600' }}>{item.title}</Text>
      </Pressable>} /> : <>
      <TextInput accessibilityLabel="Buscar na biblioteca" placeholder="Buscar na biblioteca" placeholderTextColor={colors.muted}
        value={query} onChangeText={setQuery} style={{ margin: 16, marginBottom: 2, padding: 12, borderRadius: 12,
          borderWidth: 1, borderColor: colors.border, color: colors.fg }} />
      <FlatList data={visible} keyExtractor={item => item.story_id} contentContainerStyle={{ padding: 16, gap: 10 }}
        keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={busy} onRefresh={retry}
          tintColor={colors.accent} colors={[colors.accent]} />}
        ListHeaderComponent={error ? <><Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text>
          <Action label="Tentar novamente" colors={colors} onPress={retry} /></> : null}
        ListEmptyComponent={!busy && !error ? <Text style={{ color: colors.muted }}>{term ? 'Nenhuma obra encontrada.' : 'Sua biblioteca está vazia.'}</Text> : null}
        renderItem={({ item }) => {
          const uri = contentUri(item.cover_url);
          return <Pressable accessibilityRole="button" onPress={() => { setAcknowledged(false); setBook(item); }}
            style={{ flexDirection: 'row', alignItems: 'center', padding: 12, gap: 13, borderRadius: 12, backgroundColor: colors.surface }}>
            {uri ? <Image source={{ uri }} style={{ width: 50, height: 70, borderRadius: 7 }} /> :
              <View style={{ width: 50, height: 70, borderRadius: 7, backgroundColor: colors.border }} />}
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: colors.fg, fontSize: 17, fontWeight: '700' }}>{item.title}</Text>
              {!!authorName(item.author) && <Text style={{ color: colors.muted }}>{authorName(item.author)}</Text>}
              {item.reading_completed ? <Text style={{ color: colors.accent }}>Leitura concluída</Text> :
                item.chapter_id && <Text style={{ color: colors.accent }}>{Math.round(item.progress_percent ?? 0)}% do capítulo atual</Text>}
            </View>
          </Pressable>;
        }} />
    </>}
  </View>;
}
