import React, { useRef, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Field, Label, Page, Status, messageOf, styles, type Colors } from './NativeUI';
import { send } from './pilot-api';

const reasons = [
  ['harassment', 'Assédio ou ofensa'],
  ['spam', 'Spam'],
  ['inappropriate', 'Conteúdo impróprio'],
  ['copyright', 'Direitos autorais'],
  ['safety', 'Risco à segurança'],
  ['other', 'Outro motivo'],
] as const;

export function NativeReport({ colors, type, id, close }: {
  colors: Colors; type: 'profile' | 'post' | 'story'; id: string; close: () => void;
}) {
  const [reason, setReason] = useState<string>();
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function submit() {
    if (!reason || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await send('/api/reports', { content_type: type, content_id: id, reason, details: details.trim() });
      setSent(true);
    } catch (failure) { setError(messageOf(failure)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <Modal animationType="slide" onRequestClose={() => { if (!lock.current) close(); }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Page colors={colors}>
        <Label colors={colors} title>Denunciar {type === 'story' ? 'história' : type === 'post' ? 'publicação' : 'perfil'}</Label>
        {sent ? <Text accessibilityLiveRegion="polite" style={{ color: colors.fg }}>Denúncia enviada para a moderação.</Text> : <>
          <Label colors={colors}>Por que você está denunciando?</Label>
          <View style={styles.wrap}>{reasons.map(([value, label]) =>
            <Action key={value} colors={colors} label={label} primary={reason === value} disabled={busy} onPress={() => setReason(value)}/>)}</View>
          <Field colors={colors} accessibilityLabel="Detalhes da denúncia" placeholder="Conte mais, se quiser" value={details} onChangeText={setDetails} multiline maxLength={3000} editable={!busy}/>
          <Status colors={colors} busy={busy} error={error}/>
          <Action colors={colors} label="Enviar denúncia" primary disabled={!reason || busy} onPress={() => void submit()}/>
        </>}
        <Action colors={colors} label={sent ? 'Fechar' : 'Cancelar'} disabled={busy} onPress={close}/>
      </Page>
    </SafeAreaView>
  </Modal>;
}
