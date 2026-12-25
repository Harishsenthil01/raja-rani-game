import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useAuth } from '../../state/auth';
import { useToast } from '../../state/toast';
import { fail, success } from '../../lib/haptics';
import { Btn, Field, Link, Notice, Row, Sheet, T, useKit } from '../../kit';
import { Mail, MailCheck, MailX } from 'lucide-react-native';
import { tr } from '../language';
import { askForLink } from './UserAuthService';
import { GoogleMark } from './GoogleButton';
import { SendAgain } from './SendAgain';

/** One thing at a time, with its error next to the field. `run` resolves to true if it worked. */
function useTask(open) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (open) setError(''); }, [open]);
  const run = async (task) => {
    setBusy(true);
    setError('');
    try {
      await task();
      return true;
    } catch (e) {
      fail();
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

const newPassword = { secureTextEntry: true, textContentType: 'newPassword', autoComplete: 'new-password', autoCapitalize: 'none' };

const GOOGLE_HELP = 'https://accounts.google.com/signin/recovery';

/** Whoever only uses Google has no password here: that is Google's to give back. */
function WithGoogle() {
  const k = useKit();
  return (
    <View style={{ flexDirection: 'row', gap: 11, paddingTop: 14, borderTopWidth: 1, borderTopColor: k.c.line }}>
      <View style={{ marginTop: 2 }}><GoogleMark size={18} /></View>
      <View style={{ flex: 1, gap: 6 }}>
        <T v="small">{tr('account.forgot.google')}</T>
        <Link title={tr('account.forgot.recover')} onPress={() => Linking.openURL(GOOGLE_HELP).catch(() => {})} style={{ alignSelf: 'flex-start' }} />
      </View>
    </View>
  );
}

/**
 * A forgotten password: Firebase sends a link to the email of the account. It opens a page of the server where the new password is
 * typed in twice, and that page leads back to signing in. The answer is the same for every address, so nobody finds
 * out here who has an account.
 */
export function ForgotSheet({ open, onClose, name }) {
  const k = useKit();
  const { meta } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(null); // { at, to }
  const task = useTask(open);
  useEffect(() => { if (open) { setEmail(name?.includes('@') ? name : ''); setSent(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => task.run(async () => {
    const to = email.trim();
    await askForLink(to);
    setSent({ at: Date.now(), to });
    success();
  });
  const off = !!meta && !meta.signIn?.email;
  return (
    <Sheet open={open} onClose={onClose} title={tr(sent ? 'account.forgot.check' : 'account.forgot')}>
      {off ? (
        <>
          <Notice icon={MailX} title={tr('account.forgot.off')} text={tr('account.forgot.off.text')} />
          <Btn title={tr('account.forgot.back')} variant="second" onPress={onClose} />
        </>
      ) : !sent ? (
        <>
          <T v="muted">{tr('account.forgot.text')}</T>
          <Field
            label={tr('account.email')} value={email} onChangeText={(t) => { setEmail(t); task.setError(''); }} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
            autoComplete="email" textContentType="emailAddress" error={task.error} onSubmitEditing={() => email.trim() && send()} returnKeyType="send"
          />
          <Btn title={tr('account.forgot.send')} icon={Mail} loading={task.busy} disabled={!email.trim()} onPress={send} />
          <T v="small">{tr('account.forgot.none')}</T>
        </>
      ) : (
        <>
          <Notice tone="good" icon={MailCheck} title={tr('account.forgot.sent', { email: sent.to })} text={tr('account.forgot.sent.text')} />
          <T v="small">{tr('account.forgot.spam')}</T>
          {!!task.error && <T v="small" style={{ color: k.c.bad }}>{task.error}</T>}
          <Btn title={tr('account.forgot.back')} onPress={onClose} />
          <SendAgain since={sent.at} disabled={task.busy} onPress={send} />
        </>
      )}
      <WithGoogle />
    </Sheet>
  );
}

/** Google's email is on an account already, and nobody has proved it: its password shows whose it is. `found`: { username, email } */
export function ConnectSheet({ found, onClose, onDone }) {
  const { signInWithGoogle } = useAuth();
  const [password, setPassword] = useState('');
  const task = useTask(!!found);
  useEffect(() => { if (found) setPassword(''); }, [found]);
  const go = async (how) => {
    let result;
    if (await task.run(async () => { result = await signInWithGoogle(how); }) && result) onDone(result);
  };
  return (
    <Sheet open={!!found} onClose={onClose} title={tr('account.connect.title')}>
      {found && (
        <>
          <T v="muted">{tr('account.connect.text', { email: found.email, name: found.username })}</T>
          <Field label={tr('account.password')} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" error={task.error} onSubmitEditing={() => go({ password })} returnKeyType="go" />
          <Btn title={tr('account.connect.do')} loading={task.busy} disabled={!password} onPress={() => go({ password })} />
          <Link title={tr('account.connect.fresh')} disabled={task.busy} onPress={() => go({ fresh: true })} />
        </>
      )}
    </Sheet>
  );
}

/** Adding or changing the email of the account, or sending the link once more that proves it (`confirm`). The email is saved at once. */
export function EmailSheet({ open, onClose, confirm }) {
  const k = useKit();
  const { user, meta, setEmail: save } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(0);
  const task = useTask(open);
  useEffect(() => { if (open) { setEmail(confirm ? user.email ?? '' : ''); setSent(0); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => task.run(async () => {
    const result = await save(email.trim());
    success();
    if (result.sent) return setSent(Date.now());
    toast(tr('account.email.saved'), 'success');
    onClose();
  });
  const mails = !!meta?.signIn?.email;
  return (
    <Sheet open={open} onClose={onClose} title={tr(sent ? 'account.forgot.check' : confirm ? 'account.email.confirm' : user.email ? 'account.email.change' : 'account.email.add')}>
      {!sent ? (
        <>
          <T v="muted">{tr(mails ? 'account.email.text' : 'account.email.text.off')}</T>
          <Field label={tr('account.email')} value={email} onChangeText={(t) => { setEmail(t); task.setError(''); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholder="name@example.com" error={task.error} onSubmitEditing={() => email.trim() && send()} returnKeyType="send" />
          <Btn title={tr(confirm ? 'account.forgot.send' : 'common.save')} loading={task.busy} disabled={!email.trim() || (confirm && !mails)} onPress={send} />
        </>
      ) : (
        <>
          <Notice tone="good" icon={MailCheck} title={tr('account.email.sent', { email: email.trim() })} text={tr('account.email.sent.text')} />
          <T v="small">{tr('account.forgot.spam')}</T>
          {!!task.error && <T v="small" style={{ color: k.c.bad }}>{task.error}</T>}
          <Btn title={tr('common.done')} onPress={onClose} />
          <SendAgain since={sent} disabled={task.busy} onPress={send} />
        </>
      )}
    </Sheet>
  );
}

export function PasswordSheet({ open, onClose }) {
  const { user, changePassword } = useAuth();
  const toast = useToast();
  const has = user.providers?.includes('password') ?? true;
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const task = useTask(open);
  useEffect(() => { if (open) { setCurrent(''); setPassword(''); setAgain(''); } }, [open]);
  const save = async () => {
    if (password !== again) return task.setError(tr('account.password.differ'));
    if (!(await task.run(() => changePassword(current, password)))) return;
    success();
    toast(tr('account.password.done'), 'success');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr(has ? 'account.password.change' : 'account.password.set')}>
      {has && <Field label={tr('account.password.current')} value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" textContentType="password" />}
      <Field label={tr('account.password.new')} value={password} onChangeText={setPassword} placeholder={tr('account.password.min')} {...newPassword} returnKeyType="next" />
      <Field label={tr('account.password.confirm')} value={again} onChangeText={(t) => { setAgain(t); task.setError(''); }} placeholder={tr('account.password.again')} {...newPassword} error={task.error} onSubmitEditing={save} returnKeyType="go" />
      <T v="small">{tr('account.password.text')}</T>
      <Btn title={tr('common.save')} loading={task.busy} disabled={password.length < 6 || !again || (has && !current)} onPress={save} />
    </Sheet>
  );
}

/** Deleting the account for good: with its password or, if it only has Google, its name typed out. */
export function DeleteSheet({ open, onClose }) {
  const { user, deleteAccount } = useAuth();
  const toast = useToast();
  const has = user.providers?.includes('password') ?? true;
  const [proof, setProof] = useState('');
  const task = useTask(open);
  useEffect(() => { if (open) setProof(''); }, [open]);
  const ready = has ? !!proof : proof.trim().toLowerCase() === user.username.toLowerCase();
  const go = async () => {
    if (!ready || !(await task.run(() => deleteAccount(has ? { password: proof } : { username: proof.trim() })))) return;
    toast(tr('account.delete.done'), 'success');
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('account.delete.title')}>
      <T v="muted">{tr('account.delete.about', { name: user.username })}</T>
      <Field
        label={has ? tr('account.password') : tr('account.delete.type', { name: user.username })} value={proof} onChangeText={setProof} autoCapitalize="none" autoCorrect={false}
        {...(has && { secureTextEntry: true, autoComplete: 'current-password', textContentType: 'password' })} error={task.error} onSubmitEditing={go} returnKeyType="done"
      />
      <Row>
        <Btn title={tr('common.stay')} variant="second" flex onPress={onClose} />
        <Btn title={tr('account.delete.do')} variant="danger" flex loading={task.busy} disabled={!ready} onPress={go} />
      </Row>
    </Sheet>
  );
}
