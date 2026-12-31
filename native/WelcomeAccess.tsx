import React from 'react';
import {Pressable,Text} from 'react-native';
import {AuthFrame,Entry,Button,look} from './AccessDesign';
import type {PilotColors} from './NativeReader';
export {WelcomeScreen} from './PublicEntry';

export function SignInScreen({ colors, username, password, busy, checkingProfile, pendingProfile, canLogin, error,
  authenticatorRequired, authenticatorCode, onAuthenticatorCode, onUsername, onPassword, onBack, onSubmit, onSwitchAccount, onRecover,onRegister,saveStory }: {saveStory:boolean;onRegister:()=>void;
  colors: PilotColors; username: string; password: string; busy: boolean; checkingProfile: boolean;
  pendingProfile: boolean; canLogin: boolean; error: string;
  authenticatorRequired: boolean; authenticatorCode: string; onAuthenticatorCode: (value: string) => void; onUsername: (value: string) => void;
  onPassword: (value: string) => void; onBack: () => void; onSubmit: () => void; onSwitchAccount: () => void; onRecover: () => void;
}) {
  return <AuthFrame back={onBack} busy={busy||pendingProfile} change={onRegister}>
    {saveStory&&<Text style={look.small}>Entre para salvar esta história na sua Biblioteca.</Text>}
    <Entry label="Nome de usuário" placeholder="seu usuário" autoComplete="username" value={username} onChangeText={onUsername} editable={!busy&&!pendingProfile}/>
    {!pendingProfile&&<Entry label="Senha" placeholder="sua senha" secureTextEntry autoComplete="current-password" value={password} onChangeText={onPassword} editable={!busy} returnKeyType="go" onSubmitEditing={onSubmit}/>}
    {authenticatorRequired&&!pendingProfile&&<Entry label="Código do autenticador" keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} editable={!busy} value={authenticatorCode} onChangeText={onAuthenticatorCode} onSubmitEditing={onSubmit}/>}
    {!pendingProfile&&<Pressable accessibilityRole="button" disabled={busy} onPress={onRecover} style={{alignSelf:'flex-end',minHeight:44,justifyContent:'center'}}><Text style={look.link}>Esqueci minha senha</Text></Pressable>}
    {!!error&&<Text accessibilityRole="alert" style={{color:colors.error}}>{error}</Text>}
    <Button round primary label={checkingProfile?'Confirmando perfil…':busy?'Entrando…':pendingProfile?'Tentar novamente':'Entrar'} disabled={!canLogin} press={onSubmit}/>
    {pendingProfile&&<Button round label="Trocar de conta" disabled={busy} press={onSwitchAccount}/>}
  </AuthFrame>
}
