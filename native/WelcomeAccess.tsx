import React, { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MotionIn } from './NativeMotion';
import type { PilotColors } from './NativeReader';

const cloud = require('./assets/nooklie-cloud.png');
const ink = '#170f1b';

function AccessButton({ label, onPress, disabled = false, busy = false }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, { opacity: disabled && !busy ? .58 : pressed ? .78 : 1 }]}>
    <Text style={styles.buttonText}>{label}</Text>
    {busy ? <ActivityIndicator size="small" color={ink} /> : <Ionicons name="arrow-forward" size={21} color={ink} />}
  </Pressable>;
}

export function WelcomeScreen({ onContinue, onRegister, colors }: { onContinue: () => void; onRegister: () => void; colors: PilotColors }) {
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 680;

  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.welcomeScroll}>
    <MotionIn y={18} style={[styles.welcome, { paddingHorizontal: compact ? 17 : 23 }]}>
      <View accessible={false} importantForAccessibility="no-hide-descendants"
        style={[styles.art, { height: compact ? 212 : 274 }]}>
        <View style={styles.artGlow} />
        <View style={styles.ringOuter} />
        <View style={styles.ringInner} />
        <View style={[styles.spark, { left: '19%', top: '25%' }]}><Ionicons name="sparkles" size={22} color="#ffc2e0" /></View>
        <View style={[styles.spark, { right: '13%', bottom: '21%' }]}><Ionicons name="star" size={12} color="#ff9ccc" /></View>
        <View style={[styles.brandTile, { width: compact ? 92 : 112, height: compact ? 92 : 112 }]}>
          <Image source={cloud} style={styles.logo} />
        </View>
      </View>
      <View style={styles.welcomeCopy}>
        <Text style={[styles.wordmark, { color: colors.accent }]}>nooklie</Text>
        <Text accessibilityRole="header" style={[styles.display, { color: colors.fg, fontSize: compact ? 36 : 44 }]}>
          Histórias para chamar de suas.
        </Text>
        <Text style={[styles.body, { color: colors.muted }]}>Leia histórias originais e fanfics, escreva no seu ritmo e encontre pessoas que gostam das mesmas histórias.</Text>
      </View>
      <View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>
        {([['book-outline','Biblioteca'],['create-outline','NookDocs'],['people-outline','Clubes']] as const).map(([icon,label])=>
          <View key={label} style={{flexDirection:'row',alignItems:'center',gap:5,paddingVertical:8,paddingHorizontal:10,borderRadius:20,backgroundColor:colors.surface}}>
            <Ionicons name={icon} size={15} color={colors.accent}/><Text style={{color:colors.fg,fontSize:12,fontWeight:'600'}}>{label}</Text>
          </View>)}
      </View>
      <AccessButton label="Entrar na minha conta" onPress={onContinue} />
      <Pressable accessibilityRole="button" onPress={onRegister} style={styles.switchAccount}>
        <Text style={{ color: colors.accent, fontWeight: '700' }}>Criar conta</Text>
      </Pressable>
    </MotionIn>
  </ScrollView>;
}

export function SignInScreen({ colors, username, password, busy, checkingProfile, pendingProfile, canLogin, error,
  authenticatorRequired, authenticatorCode, onAuthenticatorCode, onUsername, onPassword, onBack, onSubmit, onSwitchAccount, onRecover }: {
  colors: PilotColors; username: string; password: string; busy: boolean; checkingProfile: boolean;
  pendingProfile: boolean; canLogin: boolean; error: string;
  authenticatorRequired: boolean; authenticatorCode: string; onAuthenticatorCode: (value: string) => void; onUsername: (value: string) => void;
  onPassword: (value: string) => void; onBack: () => void; onSubmit: () => void; onSwitchAccount: () => void; onRecover: () => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'username' | 'password' | null>(null);
  const passwordInput = useRef<TextInput>(null);
  const inputColors = [styles.field, { backgroundColor: colors.surface }];

  return <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.signInScroll}>
    <MotionIn y={14} style={styles.signIn}>
      <View style={styles.signInBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar às boas-vindas" disabled={busy} onPress={onBack}
          style={({ pressed }) => [styles.back, { backgroundColor: pressed ? colors.border : colors.surface, borderColor: colors.border }]}>
          <Ionicons name="arrow-back" size={23} color={colors.fg} />
        </Pressable>
        <Image source={cloud} style={styles.smallLogo} />
      </View>
      <View style={[styles.signInIntro,{padding:18,borderRadius:22,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface}]}>
        <Text accessibilityRole="header" style={[styles.display, { color: colors.fg, fontSize: 36 }]}>Volte às suas histórias</Text>
        <Text style={[styles.body, { color: colors.muted }]}>Use seu nome de usuário e sua senha de sempre.</Text>
      </View>
      <View style={styles.fields}>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.fg }]}>Nome de usuário</Text>
          <View style={[inputColors, { borderColor: focused === 'username' ? colors.accent : colors.border }]}>
            <Ionicons name="person-outline" size={19} color={colors.accent} />
            <TextInput accessibilityLabel="Nome de usuário" autoCapitalize="none" autoCorrect={false} autoComplete="username"
              value={username} onChangeText={onUsername} editable={!busy && !pendingProfile}
              onFocus={() => setFocused('username')} onBlur={() => setFocused(null)} returnKeyType="next"
              onSubmitEditing={() => passwordInput.current?.focus()} submitBehavior="submit" style={[styles.input, { color: colors.fg }]} />
          </View>
        </View>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.fg }]}>Senha</Text>
          <View style={[inputColors, { borderColor: focused === 'password' ? colors.accent : colors.border }]}>
            <Ionicons name="lock-closed-outline" size={19} color={colors.accent} />
            <TextInput ref={passwordInput} accessibilityLabel="Senha" secureTextEntry={!showPassword} autoCapitalize="none"
              autoCorrect={false} autoComplete="current-password" value={password} onChangeText={onPassword}
              editable={!busy && !pendingProfile} onFocus={() => setFocused('password')} onBlur={() => setFocused(null)}
              onSubmitEditing={onSubmit} returnKeyType="go" style={[styles.input, { color: colors.fg }]} />
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => setShowPassword(value => !value)} style={styles.reveal}>
              <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} />
            </Pressable>
          </View>
        </View>
        {authenticatorRequired && <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.fg }]}>Código do autenticador</Text>
          <View style={[inputColors, { borderColor: colors.border }]}>
            <Ionicons name="shield-checkmark-outline" size={19} color={colors.accent} />
            <TextInput accessibilityLabel="Código do autenticador" value={authenticatorCode}
              onChangeText={onAuthenticatorCode} keyboardType="number-pad" autoComplete="one-time-code"
              maxLength={6} editable={!busy} onSubmitEditing={onSubmit} returnKeyType="go"
              style={[styles.input, { color: colors.fg }]} />
          </View>
        </View>}
      </View>
      {!!error && <View style={[styles.error, { backgroundColor: colors.error + '14', borderColor: colors.error + '40' }]}>
        <Ionicons name="alert-circle-outline" size={20} color={colors.error} />
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.errorText, { color: colors.error }]}>{error}</Text>
      </View>}
      <AccessButton label={checkingProfile ? 'Confirmando seu perfil…' : busy ? 'Entrando…' : pendingProfile ? 'Tentar novamente' : 'Entrar'}
        busy={busy} disabled={!canLogin} onPress={onSubmit} />
      {!pendingProfile && <Pressable accessibilityRole="button" disabled={busy} onPress={onRecover} style={styles.switchAccount}>
        <Text style={{ color: colors.accent, fontWeight: '700' }}>Esqueci minha senha</Text>
      </Pressable>}
      {pendingProfile && <Pressable accessibilityRole="button" disabled={busy} onPress={onSwitchAccount} style={styles.switchAccount}>
        <Text style={{ color: colors.accent, fontWeight: '700' }}>Usar outra conta</Text>
      </Pressable>}
    </MotionIn>
  </ScrollView>;
}

const styles = StyleSheet.create({
  welcomeScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 14 },
  welcome: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: 23 },
  art: { width: '100%', borderRadius: 32, overflow: 'hidden', backgroundColor: '#25172a',
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#b46f9b58' },
  artGlow: { position: 'absolute', width: 280, height: 280, borderRadius: 140, backgroundColor: '#472140', transform: [{ rotate: '-12deg' }, { scaleY: .57 }] },
  ringOuter: { position: 'absolute', width: 280, height: 201, borderRadius: 140, borderWidth: 1, borderColor: '#ffb6d936', transform: [{ rotate: '-19deg' }] },
  ringInner: { position: 'absolute', width: 219, height: 138, borderRadius: 110, borderWidth: 1, borderColor: '#ffb6d954', transform: [{ rotate: '16deg' }] },
  spark: { position: 'absolute' },
  brandTile: { borderRadius: 30, overflow: 'hidden', borderWidth: 1, borderColor: '#ffb6d969', elevation: 6 },
  logo: { width: '100%', height: '100%' },
  welcomeCopy: { gap: 8, paddingHorizontal: 3 },
  wordmark: { fontSize: 16, fontWeight: '800', letterSpacing: 1.4 },
  display: { fontFamily: 'serif', fontWeight: '700', letterSpacing: -.75 },
  body: { fontSize: 16, lineHeight: 23 },
  button: { minHeight: 55, paddingVertical: 13, paddingHorizontal: 18, flexDirection: 'row', gap: 10,
    alignItems: 'center', justifyContent: 'space-between', borderRadius: 18, backgroundColor: '#ffb6d9' },
  buttonText: { flex: 1, color: ink, fontWeight: '800', fontSize: 16 },
  signInScroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 21, paddingVertical: 16 },
  signIn: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 18 },
  signInBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 46, height: 46, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  smallLogo: { width: 46, height: 46, borderRadius: 15 },
  signInIntro: { gap: 6 },
  fields: { gap: 13 },
  fieldGroup: { gap: 7 },
  label: { fontWeight: '700', fontSize: 14 },
  field: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, borderWidth: 1, borderRadius: 16 },
  input: { flex: 1, width: 0, minWidth: 0, minHeight: 52, paddingVertical: 8, paddingRight: 10, fontSize: 16 },
  reveal: { width: 46, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  error: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 12, borderWidth: 1, borderRadius: 14 },
  errorText: { flex: 1, lineHeight: 21 },
  switchAccount: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
