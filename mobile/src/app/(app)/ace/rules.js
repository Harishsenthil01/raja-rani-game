import { Header, Page } from '../../../kit';
import HowTo from '../../../games/ace/HowTo';

/** The rules of the game, with a few turns to try. */
export default function AceRules() {
  return <Page header={<Header title="Game rules" sub="Try it, then read it" />}><HowTo /></Page>;
}
