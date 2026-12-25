import { useEffect, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { tr } from '../../platform/language';
import LanguageDropdown from '../../platform/language/LanguagePicker';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { useAuth } from '../../state/auth';
import { useToast } from '../../state/toast';
import { dateTime } from '../../lib/format';
import { fail, success } from '../../lib/haptics';
import { Avatar, Btn, Chip, Header, Page, Panel, Row, T, Toggle, useKit } from '../../kit';
import { RetroScreen } from '../../platform/Screen';
import RenameSheet from '../../platform/RenameSheet';
import SignOutSheet from '../../platform/SignOutSheet';
import { DeleteSheet, EmailSheet, PasswordSheet } from '../../platform/auth/Sheets';
import { googleHere } from '../../platform/auth/GoogleAuthService';
import { LEVELS, SPEEDS } from '../../platform/computer/AIDifficultyManager';
import { setPref, usePrefs } from '../../platform/settings/preferences';

/** One page of settings for every game: who you are, the language, how you sign in, what you hear, and the computers. */
export default function SettingsPage() {
  useLanguage();
  return <RetroScreen><Settings /></RetroScreen>;
}

function Settings() {
  const k = useKit();
  const { user } = useAuth();
  const chosen = usePrefs();
  const [leaving, setLeaving] = useState(false);
  return (
    <Page header={<Header title={tr('account.settings')} sub={tr('account.settings.sub')} />}>
      <Panel>
        <Row gap={12}>
          <Avatar name={user.username} photo={user.photo} size={52} ring />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bold" fit style={{ fontSize: 18, lineHeight: 24 }}>{user.username}</T>
            {!!user.fullName && <T v="small" numberOfLines={1}>{user.fullName}</T>}
          </View>
          <Btn title={tr('account.profile')} size="sm" variant="second" onPress={() => router.push('/account')} />
        </Row>
      </Panel>

      <Section title={tr('account.language')} text={tr('account.language.text')}><LanguageDropdown wide /></Section>
      <SigningIn />

      <Section title={tr('account.sounds')}>
        {['sound', 'music', 'vibration'].map((what, i) => (
          <View key={what} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bold">{tr(`account.${what}`)}</T>
              <T v="small">{tr(`account.${what}.text`)}</T>
            </View>
            <Toggle value={chosen[what]} onChange={(on) => setPref(what, on)} label={tr(`account.${what}`)} />
          </View>
        ))}
      </Section>

      <Section title={tr('account.playing')} text={tr('account.playing.text')}>
        <Choice label={tr('computer.setup.level')} options={LEVELS.map((v) => v.id)} name={(id) => tr(`computer.level.${id}`)} value={chosen.level} onChange={(id) => setPref('level', id)} />
        <Choice label={tr('account.speed')} options={SPEEDS.map((v) => v.id)} name={(id) => tr(`account.speed.${id}`)} value={chosen.speed} onChange={(id) => setPref('speed', id)} />
      </Section>

      <Help />
      <Btn title={tr('account.signOut')} icon={LogOut} variant="danger" onPress={() => setLeaving(true)} />
      <SignOutSheet open={leaving} onClose={() => setLeaving(false)} />
    </Page>
  );
}

function Section({ title, text, children }) {
  return (
    <Panel>
      <View style={{ gap: 2 }}>
        <T v="h2">{title}</T>
        {!!text && <T v="small">{text}</T>}
      </View>
      {children}
    </Panel>
  );
}

/** What the app stores ask of every app with accounts: what is kept, somebody to write to, and a way out. */
function Help() {
  const k = useKit();
  const { meta } = useAuth();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const write = () => Linking.openURL(`mailto:${meta.contact}?subject=${encodeURIComponent('Retro Game')}`).catch(() => toast(tr('account.report.none', { email: meta.contact }), 'info'));
  const lines = [
    { id: 'privacy', onPress: () => router.push('/privacy') },
    !!meta?.contact && { id: 'report', onPress: write },
    { id: 'delete', onPress: () => setDeleting(true) },
  ].filter(Boolean);
  return (
    <Section title={tr('account.help')}>
      <View>
        {lines.map(({ id, onPress }, i) => (
          <View key={id} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bold">{tr(`account.${id}`)}</T>
              <T v="small">{tr(`account.${id}.text`)}</T>
            </View>
            <Btn title={tr(`account.${id}.open`)} label={tr(`account.${id}`)} size="sm" variant={id === 'delete' ? 'danger' : 'second'} onPress={onPress} />
          </View>
        ))}
      </View>
      <DeleteSheet open={deleting} onClose={() => setDeleting(false)} />
    </Section>
  );
}

function Choice({ label, options, name, value, onChange }) {
  return (
    <View style={{ gap: 8 }}>
      <T v="bold">{label}</T>
      <Row gap={8}>{options.map((id) => <Chip key={id} even label={name(id)} on={id === value} onPress={() => onChange(id)} />)}</Row>
    </View>
  );
}

/** Name, email, Google and password. An account needs a password or Google; the server makes sure one of them stays. */
function SigningIn() {
  const k = useKit();
  const { user, connectGoogle, disconnectGoogle, refresh, meta } = useAuth();
  const toast = useToast();
  const [sheet, setSheet] = useState(null); // name | email | confirm | password
  const [busy, setBusy] = useState(false);
  const ways = user.providers ?? ['password'];
  const google = ways.includes('google');
  const password = ways.includes('password');

  const switchGoogle = async () => {
    if (!google && meta && !meta.signIn?.google) return toast(tr('server.user.googleOff'), 'error');
    setBusy(true);
    try {
      const done = await (google ? disconnectGoogle() : connectGoogle());
      if (done) { success(); toast(tr(google ? 'account.disconnected.done' : 'account.connected.done'), 'success'); }
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const open = !!user.email && !user.emailVerified;
  const toConfirm = open && !!meta?.signIn?.email;
  // The link that proves the email is opened in the browser, and leads back to this page: look again when it opens, and
  // when somebody comes back to it.
  useEffect(() => {
    if (!open) return undefined;
    refresh();
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => sub.remove();
  }, [open, refresh]);
  const lines = [
    { label: tr('account.username'), value: user.username, action: tr('account.change'), onPress: () => setSheet('name') },
    {
      label: tr('account.email'), value: user.email ?? tr('account.email.none'), quiet: !user.email,
      note: user.email && (!open || toConfirm) && tr(open ? 'account.unconfirmed' : 'account.confirmed'), tone: toConfirm ? k.c.accent : k.c.good,
      action: tr(toConfirm ? 'account.confirm' : user.email ? 'account.change' : 'account.add'), onPress: () => setSheet(toConfirm ? 'confirm' : 'email'),
    },
    (googleHere || google) && { label: 'Google', value: tr(google ? 'account.connected' : 'account.connected.not'), quiet: !google, action: tr(google ? 'account.disconnect' : 'account.connect'), onPress: switchGoogle, loading: busy },
    { label: tr('account.password'), value: tr(password ? 'account.password.on' : 'account.password.none'), quiet: !password, action: tr(password ? 'account.change' : 'account.add'), onPress: () => setSheet('password') },
    user.createdAt && { label: tr('account.created'), value: dateTime(user.createdAt) },
    user.lastLogin && { label: tr('account.last'), value: dateTime(user.lastLogin) },
  ].filter(Boolean);

  return (
    <Section title={tr('account.signing')}>
      <View>
        {lines.map(({ label, value, quiet, note, tone, action, onPress, loading }, i) => (
          <View key={label} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="small">{label}</T>
              <T v={quiet ? 'muted' : 'bold'} fit>{value}</T>
              {!!note && <T v="small" style={{ color: tone }}>{note}</T>}
            </View>
            {!!action && <Btn title={action} label={`${label}: ${action}`} size="sm" variant="second" loading={loading} onPress={onPress} />}
          </View>
        ))}
      </View>
      <RenameSheet open={sheet === 'name'} onClose={() => setSheet(null)} />
      <EmailSheet open={sheet === 'email' || sheet === 'confirm'} confirm={sheet === 'confirm'} onClose={() => setSheet(null)} />
      <PasswordSheet open={sheet === 'password'} onClose={() => setSheet(null)} />
    </Section>
  );
}

const s = StyleSheet.create({ line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8 } });
