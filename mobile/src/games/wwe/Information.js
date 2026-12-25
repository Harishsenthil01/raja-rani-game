/**
 * The Information section of a card game: on what terms its photos may be used here. It stands at the end of the rules and
 * at the top of the photo credits, in WWE Cards and Cricket Cards alike; each has its own sentence ('wwe.info.photos',
 * 'cricket.info.photos'). Those sentences are what the licences ask us to say, so their wording is fixed: a test compares it.
 */
import { Copyright, Info } from 'lucide-react-native';
import { Btn, Panel, Row, T } from '../../kit';
import { themed } from './skin';

/** onCredits: leads to who took each photo. Without it there is no button, as in the middle of a match. */
export default function Information({ onCredits }) {
  const { c, tr } = useLook();
  return (
    <Panel>
      <Row>
        <Info size={20} color={c.accent} />
        <T v="h2" accessibilityRole="header" style={{ flex: 1 }}>{tr('common.info')}</T>
      </Row>
      <T>{tr('wwe.info.photos')}</T>
      {onCredits && <Btn title={tr('wwe.sets.credits')} icon={Copyright} variant="second" size="sm" onPress={onCredits} />}
    </Panel>
  );
}

const useLook = themed(() => ({}));
