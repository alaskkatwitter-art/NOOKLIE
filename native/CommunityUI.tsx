import {Banner,Intro,Choices} from './NativePanels';
import { Alert } from './NativeChrome';
import React, { useRef, useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Action,
  Colors,
  Field,
  Label,
  messageOf,
  Navigate,
  Page,
  RailTabs,
  Status,
  useResource,
} from './NativeUI';
import { send } from './pilot-api';
export type Props = {
  colors: Colors;
  navigate: Navigate;
  id?: string;
  query: (name: string) => string | undefined;
};
export function usePage<T>(c: Colors, title: React.ReactNode, url: string | null) {
  const r = useResource<T>(url);
  const [busy, B] = useState(false),
    [error, E] = useState(''),
    [note, N] = useState(''),
    [fields, F] = useState<Record<string, string>>({});
  const lock = useRef(false);
  function set(k: string, v: string) {
    F((old) => ({ ...old, [k]: v }));
  }
  async function post<R = unknown>(
    body: object,
    path = url?.split('?')[0],
    done?: (result: R) => void,
    method: 'POST' | 'PATCH' = 'POST',
  ) {
    if (!path || lock.current) return;
    lock.current = true;
    B(true);
    E('');
    N('');
    try {
      const result = await send<R>(path, body, method);
      done?.(result);
      N('Tudo certo!');
      await r.refresh(true);
    } catch (e) {
      E(messageOf(e));
      Alert.alert('Não foi possível concluir', messageOf(e));
    } finally {
      lock.current = false;
      B(false);
    }
  }
  function btn(label: string, fn: () => void, primary = false, disabled = false) {
    return primary ? (
      <Pressable
        disabled={busy || disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
        onPress={fn}
      >
        <LinearGradient
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.45 }}
          colors={busy || disabled ? [c.surface,c.surface] : c.accent === '#ff82c3' ? ['#ff78b9', '#e7a2ed'] : [c.accent, c.accent]}
          style={{ borderRadius: 999, padding: 13, minHeight: 44 }}
        >
          <Text style={{ color: busy || disabled ? c.muted : c.onAccent, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
        </LinearGradient>
      </Pressable>
    ) : (
      <Action
        colors={c}
        label={label}
        disabled={busy || disabled}
        onPress={fn}
        style={{ borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, minHeight: 40 }}
      />
    );
  }
  function card(key: string, heading: string, children: React.ReactNode) {
    return (
      <View key={key} style={{gap:12,padding:16,borderRadius:18,borderWidth:1,borderColor:c.border,backgroundColor:c.surface}}>
        {!!heading && (
          <Text accessibilityRole="header" style={{fontFamily:'nkoutfit',fontSize:19,color:c.fg,borderLeftWidth:3,borderColor:c.accent,paddingLeft:10}}>
            {heading}
          </Text>
        )}
        {children}
      </View>
    );
  }
  function input(k: string, label: string, multi = false, max = 500) {
    return (
      <Field
        colors={c}
        accessibilityLabel={label}
        placeholder={label}
        multiline={multi}
        value={fields[k] ?? ''}
        onChangeText={(v) => set(k, v)}
        maxLength={max}
        style={multi ? {minHeight:86,backgroundColor:c.bg} : undefined}
        editable={!busy}
      />
    );
  }
  function text(v: React.ReactNode, muted = false) {
    return (
      <Label colors={c} muted={muted}>
        {v}
      </Label>
    );
  }
  function pick(k: string, choices: Record<string, string>, fallback = '') {
    const Selector=Object.keys(choices).length<=5?Choices:RailTabs;
    return (
      <Selector
        colors={c}
        items={Object.values(choices)}
        value={choices[fields[k] || fallback] || ''}
        change={(v) => set(k, Object.keys(choices).find((i) => choices[i] === v) || '')}
      />
    );
  }
  const info=typeof title==='string'&&/Sobre o Nooklie|Privacidade|Políticas|Termos de Uso|Medidas de imagens|Ouvidoria|doação/i.test(title);
  const writing=typeof title==='string'&&/escrita|serviços|leitura beta/i.test(title);
  function page(children: React.ReactNode) {
    return (
      <Page colors={c}>
         {typeof title==='string' ? <Banner colors={c}><Intro colors={c} title={title}
           icon={info?'information-circle-outline':writing?'create-outline':'people-outline'}
           kicker={info?'Informações':writing?'Escrita':'Comunidade'}/></Banner> : title}
        <Status
          colors={c}
          busy={r.busy || busy}
          error={r.error || error}
          retry={r.error ? () => void r.refresh() : undefined}
        />
        {!!note && text(note, true)}
        {children}
      </Page>
    );
  }
  return {
    data: r.value,
    page,
    btn,
    card,
    input,
    pick,
    text,
    set,
    f: fields,
    post,
    busy,
    refresh: r.refresh,
  };
}
