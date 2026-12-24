import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Server, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../state/auth';
import { showServer } from '../lib/api';
import { Btn, Field, Page, Panel, Row, T, useKit } from '../kit';
import { RetroScreen } from '../platform/Screen';
import { Mark, Wordmark } from '../platform/Brand';
import { ServerDown } from '../platform/ServerStatus';
import ServerSheet from '../components/ServerSheet';
import { useArrive } from '../lib/motion';
import { fail, success } from '../lib/haptics';

export default function Login() {
  const { status } = useAuth();
  if (status === 'in') return <Redirect href="/hub" />;
  return <RetroScreen><SignIn /></RetroScreen>;
}

/** The sign-in page is for every game, so it shows Retro Game's own logo and nothing from a single game. */
function Logo() {
  const a = useArrive(60);
  const { width } = useWindowDimensions();
  return (
    <Animated.View style={{ alignItems: 'center', gap: 20, opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
      <Mark size={112} />
      <Wordmark height={Math.min(46, width / 9)} />
    </Animated.View>
  );
}

function SignIn() {
  const k = useKit();
  const { authenticate, server, reach, checkServer } = useAuth();
  const { height } = useWindowDimensions();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editServer, setEditServer] = useState(false);
  const creating = mode === 'register';

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      await authenticate(mode, username.trim(), password);
      success();
    } catch (e) {
      fail();
      if (e.status === 0 && !(await checkServer())) setError(''); // the card below explains it
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page contentStyle={{ paddingTop: Math.max(40, height * 0.1), gap: 18 }} maxWidth={480}>
      <View style={{ alignItems: 'center', gap: 16 }}>
        <Logo />
        <T v="muted" style={{ textAlign: 'center' }}>One account for every game.</T>
      </View>

      {(reach === 'down' || reach === 'searching' || reach === 'waking') && <ServerDown compact onEdit={() => setEditServer(true)} />}

      <Panel>
        <View style={[s.tabs, { backgroundColor: k.c.well }]}>
          {[['login', 'Sign in'], ['register', 'Create account']].map(([id, label]) => (
            <Pressable key={id} onPress={() => { setMode(id); setError(''); }} style={[s.tab, mode === id && { backgroundColor: k.c.text }]} accessibilityRole="tab" accessibilityState={{ selected: mode === id }}>
              <Text style={{ fontFamily: k.f.num, fontSize: 17, letterSpacing: 0.4, color: mode === id ? k.c.bg : k.c.muted }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} placeholder="e.g. ravi_27" textContentType="username" autoComplete="username" returnKeyType="next" />
        <Field
          label="Password" value={password} onChangeText={setPassword} secureTextEntry
          placeholder={creating ? 'At least 6 characters' : 'Your password'}
          textContentType={creating ? 'newPassword' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'}
          onSubmitEditing={submit} returnKeyType="go" error={error}
          hint={creating ? '3–20 letters, numbers or _ for the username.' : undefined}
        />
        <Btn title={creating ? 'Create account' : 'Sign in'} size="lg" loading={busy} disabled={!username.trim() || !password} onPress={submit} />
      </Panel>

      {showServer && (
        <Pressable onPress={() => setEditServer(true)} style={s.server} accessibilityRole="button" accessibilityLabel="Change game server">
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: reach === 'ok' ? k.c.good : reach === 'down' ? k.c.bad : k.c.accent }} />
          <Server size={15} color={k.c.faint} />
          <T v="small" numberOfLines={1} style={{ flexShrink: 1 }}>Server: {server ? server.replace(/^https?:\/\//, '') : 'not set up'}</T>
          <T v="small" style={{ color: k.c.link }}>Change</T>
        </Pressable>
      )}
      <Row style={{ justifyContent: 'center' }} gap={6}>
        <ShieldCheck size={14} color={k.c.faint} />
        <T v="small">Your sign-in is kept in the phone’s secure keystore.</T>
      </Row>
      {showServer && <ServerSheet open={editServer} onClose={() => setEditServer(false)} />}
    </Page>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 14 },
  tab: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  server: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36 },
});
