import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLanguage } from '../platform/language/TranslationProvider';
import { useAuth } from '../state/auth';
import { Spinner } from '../kit';
import { RetroScreen } from '../platform/Screen';
import { ServerDown, ServerSearching } from '../platform/ServerStatus';
import ServerSheet from '../components/ServerSheet';

export default function Index() {
  useLanguage();
  const { status, reach, reconnect } = useAuth();
  const [edit, setEdit] = useState(false);
  if (status === 'in') return <Redirect href="/hub" />;
  if (status === 'out') return <Redirect href="/login" />;
  return (
    <RetroScreen>
      {status === 'loading' ? (
        reach === 'searching' ? <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}><ServerSearching /></View> : <Spinner />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', padding: 20 }}>
          <ServerDown onEdit={() => setEdit(true)} />
          <ServerSheet open={edit} onClose={() => { setEdit(false); reconnect(); }} />
        </View>
      )}
    </RetroScreen>
  );
}
