import { Alert } from './NativeChrome';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import {
  Colors,
  Action,
  Field,
  Glyph,
  Label,
  RailTabs,
  useResource,
  Status,
  Account,
  nameOf,
  messageOf,
} from './NativeUI';
import { api, send } from './pilot-api';
import {
  DEFAULT_READER_PREFERENCES as defaults,
  READER_FONTS,
  ReaderPreferences,
} from '../lib/reader/preferences';
import { Chapter } from './NativeReader';
import { readingLabels } from './reading-labels';
import Ionicons from '@expo/vector-icons/Ionicons';
export const family = (p: ReaderPreferences) =>
  p.fontId === 'browser-serif' ? 'serif' : 'nk' + p.fontId.replace(/-/g, '');
export function paper(base: Colors, theme: ReaderPreferences['theme']): Colors {
  if (theme === 'system') return base;
  const dark = theme === 'dark',
    sepia = theme === 'sepia';
  return {
    ...base,
    dark,
    bg: dark ? '#100c10' : sepia ? '#f4ead5' : '#fff8fc',
    surface: dark ? '#211921' : sepia ? '#fff3de' : '#fff',
    fg: dark ? '#f4edec' : sepia ? '#352a20' : '#251b23',
    muted: dark ? '#cbbfc8' : '#65535c',
    accent: dark ? '#ff9ed4' : sepia ? '#94385c' : '#9f225f',
    border: dark ? '#ffffff30' : '#352a2033',
    onAccent: dark ? '#1f141b' : '#ffffff',
    error: dark ? '#ffbabc' : '#b32636',
  };
}
type Props = {
  colors: Colors;
  chapters: Chapter[];
  id: string;
  go: (c: Chapter) => void;
  prefs: ReaderPreferences;
  save: (p: ReaderPreferences) => Promise<void>;
  justify:boolean; toggleJustify:()=>void;
  wide: boolean;
  toggle: () => void;
};
export function ReaderControls({ colors: c, chapters, id, go, prefs, save, wide, toggle, justify, toggleJustify }: Props) {
  const [panel, P] = useState(''),
    [d, D] = useState(prefs),
    [busy, B] = useState(false);
  const labels = React.useMemo(() => readingLabels(chapters), [chapters]);
  function button(
    icon: React.ComponentProps<typeof Ionicons>['name'],
    label: string,
    fn: () => void,
    active = false,
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{selected:active}}
        onPress={fn}
        style={{
          flexDirection: 'column',flexGrow:1,flexBasis:56,
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 44,
          gap: 5,
          paddingHorizontal: 2,
          borderRadius: 8,
          backgroundColor: active ? c.border : 'transparent',
        }}
      >
        <Ionicons name={icon} size={17} color={c.accent} />
        <Text style={{ fontFamily: 'nkdmsans', fontSize: 12, color:active?c.accent:c.fg }}>{label}</Text>
      </Pressable>
    );
  }
  function slider(
    key: 'fontSize' | 'lineHeight' | 'margin',
    label: string,
    min: number,
    max: number,
    step: number,
  ) {
    function adjust(n: number) {
      D({ ...d, [key]: Math.max(min, Math.min(max, Math.round((d[key] + n) * 100) / 100)) });
    }
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: c.fg }}>{label}</Text>
        <Glyph colors={c} label={'Diminuir ' + label} icon="remove" onPress={() => adjust(-step)} />
        <Text style={{ color: c.fg }}>{Number(d[key].toFixed(2))}</Text>
        <Glyph colors={c} label={'Aumentar ' + label} icon="add" onPress={() => adjust(step)} />
      </View>
    );
  }
  const preview = paper(c, d.theme);
  return (
    <View
      style={{
        backgroundColor:c.surface,borderRadius:16,paddingHorizontal:4,
        borderColor: c.border,
        flexDirection: 'row',
        justifyContent: 'center',
        flexWrap: 'wrap',
        paddingVertical: 4,
        gap: 4,
      }}
    >
      {button('list', 'Sumário', () => P('Sumário'))}
      {button(wide ? 'contract' : 'expand', 'Ampliar', toggle, wide)}
      {button('reorder-four', 'Justificar', toggleJustify, justify)}
      {button('text', 'Leitura', () => {
        D(prefs);
        P('Leitura');
      })}
      <Modal visible={!!panel} animationType="slide" transparent onRequestClose={() => P('')}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#07030899' }}>
          <Pressable accessibilityLabel="Fechar painel" style={{ flex: 1 }} onPress={() => P('')} />
          <View
            style={{
              maxHeight: '87%',
              backgroundColor: c.surface,
              borderTopLeftRadius: 26,
              borderTopRightRadius: 26,
              padding: 18,
              paddingBottom: 28,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Label colors={c} title>
                {panel}
              </Label>
              <Glyph colors={c} icon="close" label="Fechar" onPress={() => P('')} />
            </View>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              {panel === 'Sumário'
                ? chapters.map((ch) => (
                    <Pressable
                      key={ch.id}
                      accessibilityRole="button"
                      onPress={() => {
                        P('');
                        go(ch);
                      }}
                      style={{
                        padding: 14,
                        borderRadius: 12,
                        backgroundColor: ch.id === id ? c.border : c.bg,
                      }}
                    >
                      <Label colors={c} muted>
                        {labels.get(ch.id)?.label}
                      </Label>
                      <Label colors={c}>{ch.title}</Label>
                    </Pressable>
                  ))
                : panel === 'Leitura' && (
                    <>
                      <Label colors={c}>Tema</Label>
                      <RailTabs
                        colors={c}
                        items={['Sistema', 'Escuro', 'Claro', 'Sépia']}
                        value={{ system: 'Sistema', dark: 'Escuro', light: 'Claro', sepia: 'Sépia' }[d.theme]}
                        change={(v) =>
                          D({
                            ...d,
                            theme:
                              v === 'Sépia'
                                ? 'sepia'
                                : v === 'Claro'
                                  ? 'light'
                                  : v === 'Escuro'
                                    ? 'dark'
                                    : 'system',
                          })
                        }
                      />
                      <Label colors={c}>Fonte</Label>
                      <RailTabs
                        colors={c}
                        items={READER_FONTS.map((x) => (x.id === 'browser-serif' ? 'Padrão' : x.name))}
                        value={
                          d.fontId === 'browser-serif'
                            ? 'Padrão'
                            : READER_FONTS.find((x) => x.id === d.fontId)!.name
                        }
                        change={(v) =>
                          D({ ...d, fontId: READER_FONTS.find((x) => x.name === v)?.id || 'browser-serif' })
                        }
                      />
                      <Text
                        style={{
                          textAlign:justify?'justify':undefined,
                          fontFamily: family(d),
                          backgroundColor: preview.bg,
                          color: preview.fg,
                          paddingHorizontal: 10 + d.margin,
                          paddingVertical: 14,
                          fontSize: d.fontSize,
                          lineHeight: d.fontSize * d.lineHeight,
                          borderRadius: 14,
                        }}
                      >
                        A primeira página de uma nova história.
                      </Text>
                      {slider('fontSize', 'Tamanho da fonte', 14, 40, 1)}
                      {slider('lineHeight', 'Entrelinhas', 1.2, 2.5, 0.1)}
                      {slider('margin', 'Margens', 0, 64, 4)}
                      <Action colors={c} label="Restaurar padrão" onPress={() => D(defaults)} />
                    </>
                  )}
            </ScrollView>
            {panel === 'Leitura' && (
              <Action
                colors={c}
                primary
                disabled={busy}
                label="Aplicar"
                onPress={() => {
                  B(true);
                  void save(d)
                    .then(() => P(''))
                    .catch((e) => Alert.alert('Leitura', messageOf(e)))
                    .finally(() => B(false));
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
export function Engagement({ colors: c, id }: { colors: Colors; id: string }) {
  const base = '/api/chapters/' + encodeURIComponent(id);
  const like = useResource<{ liked: boolean; likes: number }>(base + '/like'),
    fav = useResource<{ favorited: boolean }>(base + '/favorite');
  const [open, O] = useState(false),
    [body, S] = useState(''),
    [busy, B] = useState(false);
  const comments = useResource<{
    comments: { id: string; body: string; profiles?: Account; selected_text?: string }[];
  }>(open ? '/api/comments?chapter_id=' + encodeURIComponent(id) : null);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    B(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Capítulo', messageOf(e));
    } finally {
      B(false);
    }
  }
  return (
    <View
      style={{
        borderRadius: 24,
        padding: 16,
        gap: 10,
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
        <Action
          colors={c}
          icon={like.value?.liked ? 'heart' : 'heart-outline'}
          label={(like.value?.liked ? 'Curtido' : 'Curtir') + ' · ' + (like.value?.likes ?? '—')}
          disabled={busy}
          onPress={() =>
            void run(async () =>
              like.setValue(await send<{ liked: boolean; likes: number }>(base + '/like', {})),
            )
          }
        />
        <Action
          colors={c}
          icon={fav.value?.favorited ? 'star' : 'star-outline'}
          label={fav.value?.favorited ? 'Favorito' : 'Favoritar'}
          disabled={busy}
          onPress={() =>
            void run(async () => fav.setValue(await send<{ favorited: boolean }>(base + '/favorite', {})))
          }
        />
      </View>
      <Action
        colors={c}
        label={open ? 'Fechar comentários' : 'Comentários'}
        icon="chatbubbles-outline"
        onPress={() => O(!open)}
      />
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => O(false)}>
        <View style={{ flex: 1, backgroundColor: c.bg, padding: 18, gap: 10, paddingTop: 35 }}>
          <Action colors={c} label="Voltar à leitura" onPress={() => O(false)} />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, paddingBottom: 36 }}
          >
            <Field
              colors={c}
              value={body}
              placeholder="Deixe um comentário"
              multiline
              maxLength={5000}
              onChangeText={S}
              editable={!busy}
            />
            <Action
              colors={c}
              label="Publicar"
              primary
              disabled={!body.trim() || busy}
              onPress={() =>
                void run(async () => {
                  await send('/api/comments', { chapter_id: id, body: body.trim() });
                  S('');
                  await comments.refresh();
                })
              }
            />
            <Status
              colors={c}
              busy={comments.busy}
              error={comments.error}
              retry={() => void comments.refresh()}
            />
            {comments.value?.comments.map((x) => (
              <View
                key={x.id}
                style={{ gap: 6, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border }}
              >
                <Text style={{ color: c.accent, fontWeight: '700' }}>{nameOf(x.profiles)}</Text>
                {!!x.selected_text && (
                  <Label colors={c} muted>
                    {x.selected_text}
                  </Label>
                )}
                <Label colors={c}>{x.body}</Label>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
