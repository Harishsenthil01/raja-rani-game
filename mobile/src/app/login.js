import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { CircleCheck, Server, ShieldCheck } from 'lucide-react-native';
import { useLanguage } from '../platform/language/TranslationProvider';
import { tr } from '../platform/language';
import Fit from '../lib/Fit';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';
import { showServer } from '../lib/api';
import { Btn, Field, Link, Notice, Page, Panel, Row, T, useKit } from '../kit';
import { RetroScreen } from '../platform/Screen';
import { Logo } from '../platform/Brand';
import { ServerDown } from '../platform/ServerStatus';
import GoogleButton from '../platform/auth/GoogleButton';
import { googleHere } from '../platform/auth/GoogleAuthService';
import { ConnectSheet, ForgotSheet } from '../platform/auth/Sheets';
import ServerSheet from '../components/ServerSheet';
import { useArrive } from '../lib/motion';
import { fail, success } from '../lib/haptics';

export default function Login() {
  useLanguage();
  const { status } = useAuth();
  if (status === 'in') return <Redirect href="/hub" />;
  return <RetroScreen><SignIn /></RetroScreen>;
}

/** The sign-in page is for every game, so it shows Retro Game's own logo and nothing from a single game. It is always in English (LanguagePreferenceService.js). */
function Welcome() {
  const a = useArrive(60);
  const { height } = useWindowDimensions();
  return (
    <Animated.View style={{ alignItems: 'center', opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
      <Logo height={Math.max(124, Math.min(210, height * 0.2))} />
    </Animated.View>
  );
}

function SignIn() {
  const k = useKit();
  const { signIn, signUp, signInWithGoogle, meta, server, reach, checkServer } = useAuth();
  const toast = useToast();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(null); // 'form' or 'google'
  const [error, setError] = useState({}); // { form, google }
  const [forgot, setForgot] = useState(false);
  const [found, setFound] = useState(null); // an account that has the same email as somebody's Google account
  const [editServer, setEditServer] = useState(false);
  const creating = mode === 'register';
  // Coming back from the page of the link in the email, where the password was changed (server/src/platform/pages.js).
  const { reset, name } = useLocalSearchParams();
  const renewed = reset === '1';
  useEffect(() => {
    if (!renewed) return;
    setMode('login');
    setForgot(false);
    if (/^\w{3,20}$/.test(name ?? '')) setUsername(name);
  }, [renewed, name]);

  const welcome = (result) => {
    success();
    setTimeout(() => { // on the next screen, in its language
      if (result.isNew) toast(tr('account.welcome', { name: result.user.username }), 'success');
      else if (result.verifySent) toast(tr('account.email.later', { email: result.user.email }), 'success');
    }, 250);
  };
  const run = async (what, task) => {
    setError({});
    setBusy(what);
    try {
      const result = await task();
      if (result) welcome(result);
    } catch (e) {
      if (e.data?.connect) return setFound(e.data.connect);
      fail();
      if (e.status !== 0 || (await checkServer())) setError({ [what]: e.message }); // else the card above explains it
    } finally {
      setBusy(null);
    }
  };
  const submit = () => run('form', () => (creating ? signUp({ username: username.trim(), password, email: email.trim() }) : signIn(username.trim(), password)));
  const google = () => (meta && !meta.signIn?.google ? setError({ google: tr('server.user.googleOff') }) : run('google', signInWithGoogle));

  return (
    <Page contentStyle={{ paddingTop: Math.max(12, height * 0.06 - insets.top), gap: 14 }} maxWidth={480}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Welcome />
        <T v="muted" style={{ textAlign: 'center' }}>{tr('account.one')}</T>
      </View>

      {(reach === 'down' || reach === 'searching' || reach === 'waking') && <ServerDown compact onEdit={() => setEditServer(true)} />}

      {googleHere && <><View style={{ gap: 6 }}>
        <GoogleButton loading={busy === 'google'} disabled={busy === 'form'} onPress={google} />
        {!!error.google && <T v="small" style={{ color: k.c.bad, textAlign: 'center' }}>{error.google}</T>}
      </View>
      <Row gap={12}>
        <View style={[s.rule, { backgroundColor: k.c.line2 }]} />
        <T v="small">{tr('account.or')}</T>
        <View style={[s.rule, { backgroundColor: k.c.line2 }]} />
      </Row></>}

      {renewed && <Notice tone="good" icon={CircleCheck} title={tr('account.reset.done')} />}

      <Panel>
        <View style={[s.tabs, { backgroundColor: k.c.well }]}>
          {[['login', tr('account.signIn')], ['register', tr('account.create')]].map(([id, label]) => (
            <Pressable key={id} onPress={() => { setMode(id); setError({}); }} style={[s.tab, mode === id && { backgroundColor: k.c.text }]} accessibilityRole="tab" accessibilityState={{ selected: mode === id }} accessibilityLabel={label}>
              <Fit style={{ fontFamily: k.f.num, fontSize: 17, letterSpacing: 0.4, color: mode === id ? k.c.bg : k.c.muted }} min={0.65}>{label}</Fit>
            </Pressable>
          ))}
        </View>
        <Field
          label={tr(creating ? 'account.username' : 'account.login')} value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
          placeholder={tr('account.username.eg', { name: 'ravi_27' })} textContentType="username" autoComplete="username" returnKeyType="next"
          hint={creating ? tr('account.username.hint') : undefined}
        />
        {creating && (
          <Field
            label={tr('account.email.optional')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
            placeholder="name@example.com" textContentType="emailAddress" autoComplete="email" returnKeyType="next" hint={tr('account.email.hint')}
          />
        )}
        <Field
          label={tr('account.password')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
          placeholder={tr(creating ? 'account.password.min' : 'account.password.yours')}
          textContentType={creating ? 'newPassword' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'}
          onSubmitEditing={submit} returnKeyType="go" error={error.form}
        />
        {!creating && <Link title={tr('account.forgot')} onPress={() => setForgot(true)} style={{ alignSelf: 'flex-end', marginTop: -4 }} />}
        <Btn title={tr(creating ? 'account.create' : 'account.signIn')} size="lg" loading={busy === 'form'} disabled={!username.trim() || !password || busy === 'google'} onPress={submit} />
      </Panel>

      {showServer && (
        <Pressable onPress={() => setEditServer(true)} style={s.server} accessibilityRole="button" accessibilityLabel={tr('account.server.edit')}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: reach === 'ok' ? k.c.good : reach === 'down' ? k.c.bad : k.c.accent }} />
          <Server size={15} color={k.c.faint} />
          <T v="small" numberOfLines={1} style={{ flexShrink: 1 }}>{tr('account.server.at', { address: server ? server.replace(/^https?:\/\//, '') : tr('account.server.nowhere') })}</T>
          <T v="small" style={{ color: k.c.link }}>{tr('account.server.change')}</T>
        </Pressable>
      )}
      <Row style={{ justifyContent: 'center' }} gap={6}>
        <ShieldCheck size={14} color={k.c.faint} />
        <T v="small" style={{ flexShrink: 1 }}>{tr('account.keystore')}</T>
      </Row>
      <Link title={tr('account.privacy')} onPress={() => router.push('/privacy')} />
      <ForgotSheet open={forgot} onClose={() => setForgot(false)} name={username.trim()} />
      <ConnectSheet found={found} onClose={() => setFound(null)} onDone={(result) => { setFound(null); welcome(result); }} />
      {showServer && <ServerSheet open={editServer} onClose={() => setEditServer(false)} />}
    </Page>
  );
}

const s = StyleSheet.create({
  rule: { flex: 1, height: 1 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 14 },
  tab: { flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  server: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36 },
});
