import { useEffect, useState } from 'react';
import { useAuth } from '../state/auth';
import { useToast } from '../state/toast';
import { Btn, Field, Row, Sheet } from '../kit';
import { success } from '../lib/haptics';
import { tr } from './language';

export default function RenameSheet({ open, onClose }) {
  const { user, rename } = useAuth();
  const toast = useToast();
  const [value, setValue] = useState(user.username);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setValue(user.username); setError(''); } }, [open, user.username]);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const u = await rename(value.trim());
      success();
      toast(tr('account.rename.done', { name: u.username }), 'success');
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr('account.rename.title')}>
      <Field label={tr('account.rename.field')} value={value} onChangeText={setValue} autoCapitalize="none" autoCorrect={false} maxLength={20} selectTextOnFocus autoFocus onSubmitEditing={save} error={error} hint={tr('account.rename.hint')} />
      <Row>
        <Btn title={tr('common.cancel')} variant="ghost" flex onPress={onClose} />
        <Btn title={tr('account.rename.save')} flex loading={busy} disabled={!value.trim() || value.trim() === user.username} onPress={save} />
      </Row>
    </Sheet>
  );
}
