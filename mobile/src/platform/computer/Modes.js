/** The first question of every game: with friends, or with the computer? In the look of the game around it. */
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Panel, T, useKit } from '../../kit';
import { tap } from '../../lib/haptics';
import { language, tr } from '../language';
import { useLanguage } from '../language/TranslationProvider';
import { seatsFor } from './AIPlayerConfiguration';
import { Person, Robot } from './Robot';

const PEOPLE = [205, 20, 330];
const ROBOTS = [165, 265, 35];

/** Three faces, the one in the middle in front. */
function Faces({ draw }) {
  return (
    <View style={{ width: 82, height: 54 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={{ position: 'absolute', left: 0, top: 11 }}>{draw(0, 38)}</View>
      <View style={{ position: 'absolute', right: 0, top: 11 }}>{draw(2, 38)}</View>
      <View style={{ position: 'absolute', left: 16, top: 2 }}>{draw(1, 50)}</View>
    </View>
  );
}

function Mode({ title, text, to, faces, tone, Deco }) {
  const k = useKit();
  return (
    <Pressable onPress={() => { tap(); router.push(to); }} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} style={({ pressed }) => pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] }}>
      <Panel tone={tone} style={s.mode}>
        {Deco && <Deco tone={tone} />}
        {faces}
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <T v="h2" fit={language() === 'en'}>{title}</T>
          <T v="small">{text}</T>
        </View>
        <ChevronRight size={22} color={k.c.muted} />
      </Panel>
    </Pressable>
  );
}

/**
 * game     { minPlayers, maxPlayers }
 * friends  the page with rooms and Pass & Play;  computer  the page of this folder's ComputerSetup
 * waiting  true if a match against the computer was left open
 * Deco     decoration a game puts on its panels
 */
export default function Modes({ game, friends, computer, waiting, Deco }) {
  const k = useKit();
  useLanguage();
  const ring = k.c.panel2;
  return (
    <View style={{ gap: 13 }}>
      <Mode tone="strong" Deco={Deco} to={friends} title={tr('computer.mode.friends')} text={tr('computer.mode.friends.text')} faces={<Faces draw={(i, size) => <Person hue={PEOPLE[i]} size={size} ring={ring} />} />} />
      <Mode tone="strong" Deco={Deco} to={computer} title={tr('computer.mode.solo')} text={waiting ? tr('computer.mode.solo.waiting') : tr('computer.mode.solo.text', seatsFor(game))} faces={<Faces draw={(i, size) => <Robot hue={ROBOTS[i]} size={size} ring={ring} />} />} />
    </View>
  );
}

const s = StyleSheet.create({ mode: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 14, minHeight: 88 } });
