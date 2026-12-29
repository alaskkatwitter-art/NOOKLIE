import { Alert } from './NativeChrome';
import React, { useEffect, useState } from 'react';
import { Animated, AppState, Easing, useWindowDimensions, View, StyleSheet } from 'react-native';
import { useReducedMotion } from './NativeMotion';
import { Image } from 'expo-image';
import { Action, Colors, Label, messageOf, useResource } from './NativeUI';
import { Props, usePage } from './CommunityUI';
import { api } from './pilot-api';
type Access = { id: string; profile_theme?: string };
const themes: Record<string, string> = {
  primavera: 'Jardim em Flor',
  inverno: 'Silêncio de Neve',
  chuva: 'Chuva na Janela',
  'rosa-perola': 'Rosa Pérola',
  'lua-e-cosmos': 'Órbita de Prata',
};
export function Backdrop({ username }: { username: string }) {
  const { value } = useResource<Access>(
    '/nookbusiness/profile?name=' + encodeURIComponent(username.replace(/^@/, '')),
  );
  const slug = value?.profile_theme;
  const { height,width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [foreground,setForeground]=useState(AppState.currentState==='active');
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>setForeground(state==='active'));
    return ()=>subscription.remove();
  },[]);
  const animated=foreground && !reduced && Boolean(slug);
  const phase = React.useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animated) return;
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: slug === 'chuva' ? 2300 : 13600,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      phase.setValue(0);
    };
  }, [slug, animated, phase]);
  const rain = slug === 'chuva';
  const stars = slug === 'lua-e-cosmos';
  const petals = slug === 'primavera' || slug === 'rosa-perola';
  return slug && Object.hasOwn(themes, slug) ? (
    <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill, { opacity: 0.23 }]}>
      <Image
        style={{ flex: 1 }}
        source={'https://nooklie.app/nookbusiness/temas/' + slug + '?movimento=0'}
        contentFit="cover"
      />
      {animated &&
        Array.from({ length: 14 }, (_, i) => {
          const size = rain ? 2 : petals ? 8 : 3 + (i % 3);
          const offset = (((i * 37) % 14)+0.5) / 14;
          const start = offset * (height + 60) - 30;
          const y = phase.interpolate({
            inputRange: [0, 1 - offset - 0.0001, 1 - offset, 1],
            outputRange: [start, height + 30, -30, start],
          });
          return (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: width*((i * 47 + 3) % 100)/100,
                top: stars ? height*((i * 17 + 3) % 100)/100 : 0,
                width: size,
                height: rain ? 18 : size,
                borderRadius: size,
                borderTopLeftRadius: petals ? 0 : size,
                backgroundColor: petals ? '#ff90b7' : rain ? '#94d9ff' : '#fff',
                opacity: stars
                  ? phase.interpolate({
                      inputRange: [0, 0.25, 0.5, 0.75, 1],
                      outputRange: i % 2 ? [1, 0.2, 1, 0.2, 1] : [0.2, 1, 0.2, 1, 0.2],
                    })
                  : 1,
                transform: stars
                  ? []
                  : [
                      { translateY: y },
                      {
                        translateX: phase.interpolate({
                          inputRange: [0, 0.5, 1],
                          outputRange: [0, rain ? -12 : 22, 0],
                        }),
                      },
                      { rotate: rain ? '12deg' : '42deg' },
                    ],
              }}
            />
          );
        })}
    </View>
  ) : null;
}
export function ThemePicker({ colors: c }: { colors: Colors }) {
  const { value, refresh } = useResource<Access>('/nookbusiness/access');
  const [busy, B] = useState(false);
  if (!value?.id) return null;
  async function save(slug: string) {
    if (!value || busy) return;
    B(true);
    try {
      await api('/nookbusiness/settings', {
        method: 'POST',
        business: value.id,
        body: JSON.stringify({ key: 'profile_theme', value: slug }),
      });
      await refresh(true);
    } catch (e) {
      Alert.alert('Tema do perfil', messageOf(e));
    } finally {
      B(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Label colors={c}>NookBusiness · Temas do perfil</Label>
      {Object.entries(themes).map(([slug, title]) => (
        <View key={slug} style={{ gap: 6 }}>
          <Image
            style={{ height: 84, borderRadius: 18 }}
            source={'https://nooklie.app/nookbusiness/temas/' + slug + '?movimento=0'}
            contentFit="cover"
          />
          <Action
            colors={c}
            primary={slug === value.profile_theme}
            disabled={busy}
            label={slug === value.profile_theme ? 'Remover ' + title : 'Aplicar ' + title}
            onPress={() => void save(slug === value.profile_theme ? '' : slug)}
          />
        </View>
      ))}
    </View>
  );
}
export function Business({ colors: c, navigate, query }: Props) {
  const highlights = query('aba') === 'grifos';
  type Row = {
    id: string;
    title: string;
    views: number;
    readers: number;
    days: number;
    chapter_id: string;
    quote: string;
  };
  const { page, data, card, text, btn } = usePage<Row[]>(
    c,
    'NookBusiness',
    highlights ? '/nookbusiness/highlights' : '/nookbusiness/report',
  );
  return page(
    <>
      {btn('Temas do perfil', () => navigate('/configuracoes/perfil'))}
      {btn(highlights ? 'Desempenho das histórias' : 'Meus grifos', () =>
        navigate(highlights ? '/nookbusiness' : '/nookbusiness?aba=grifos'),
      )}
      {text(highlights ? 'Meus grifos' : 'Desempenho nos últimos 30 dias')}
      {data?.length === 0 && text('Nenhum registro neste período.')}
      {data?.map((r, i) =>
        highlights
          ? card(
              r.id,
              '',
              <>
                {text(r.quote)}
                {btn('Ler capítulo', () =>
                  navigate('/capitulo-publicado/' + encodeURIComponent(r.chapter_id)),
                )}
              </>,
            )
          : card(
              String(i),
              r.title,
              text(r.views + ' visualizações · ' + r.readers + ' leitores · ' + r.days + ' dias de leitura'),
            ),
      )}
    </>,
  );
}
