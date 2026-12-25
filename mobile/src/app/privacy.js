import { View } from 'react-native';
import { tr } from '../platform/language';
import { useLanguage } from '../platform/language/TranslationProvider';
import { RetroScreen } from '../platform/Screen';
import { Header, Page, Panel, T } from '../kit';

const PARTS = ['account', 'games', 'voice', 'phone', 'problems', 'never', 'delete'];

/** What the app keeps and what it doesn't. Also open to somebody who hasn't signed in yet. */
export default function Privacy() {
  useLanguage();
  return (
    <RetroScreen>
      <Page header={<Header title={tr('privacy.title')} sub={tr('privacy.sub')} />}>
        <Panel>
          {PARTS.map((part) => (
            <View key={part} style={{ gap: 4, paddingBottom: 8 }}>
              <T v="h2">{tr(`privacy.${part}.title`)}</T>
              <T v="muted">{tr(`privacy.${part}.text`)}</T>
            </View>
          ))}
        </Panel>
      </Page>
    </RetroScreen>
  );
}
