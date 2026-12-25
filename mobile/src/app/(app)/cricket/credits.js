import { Pressable } from 'react-native';
import { Photo } from '../../../games/cricket/Card';
import { CREDITS } from '../../../games/cricket/photos';
import { GROUND } from '../../../games/cricket/theme';
import CreditsPage, { openPage } from '../../../games/wwe/CreditsPage';
import { Panel, T } from '../../../kit';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

/** Next to the photos also where the figures and the flags come from. */
export default function CricketCredits() {
  useLanguage();
  return (
    <CreditsPage
      people={CREDITS} photoOf={(id) => <Photo card={{ art: { stock: id } }} small />}
      above={(
        <Panel>
          <T v="h2">{tr('cricket.credits.figures')}</T>
          <T v="muted">{tr('cricket.credits.ipl')}</T>
          <T v="muted">{tr('cricket.credits.odi')}</T>
          <Pressable onPress={() => openPage('https://cricsheet.org')} accessibilityRole="link" hitSlop={8}><T v="small" style={{ color: GROUND.c.link }}>{tr('cricket.credits.sheet')}</T></Pressable>
        </Panel>
      )}
      below={<><T v="small">{tr('cricket.credits.flags')}</T><T v="small">{tr('cricket.credits.names')}</T></>}
    />
  );
}
