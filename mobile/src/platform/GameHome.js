/**
 * The first page of every game. It has the same parts in the same places in all of them, so whoever knows one game finds
 * their way in the others: the game's own picture, playing with friends, playing with the computer, and how to play in
 * four lines. What differs is the look. A new game gets this page as it is; nothing is added to it for one game alone.
 *
 * id        the game
 * game      { minPlayers, maxPlayers }
 * base      where its pages are: `${base}/friends`, `${base}/computer`, `${base}/room/…`
 * hero      its picture and name, about 240 high
 * table     the room this player is in, if there is one
 * Resume    { title, text, onPress }: how the game shows something that waits
 * choice    what has to be chosen before anything else, such as the format of the cards
 * short     how to play, in four short sentences
 * HowSheet  { open, onClose }: all the rules
 * cards     { title, to }: the page with all its cards, in games that have cards of their own
 * Deco      decoration the game puts on its panels
 */
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { BookOpen, Layers } from 'lucide-react-native';
import { activeSolo } from '../db/repo';
import { Link, Page, Panel, Row, T, useKit } from '../kit';
import Text from '../lib/Text';
import { useAuth } from '../state/auth';
import Modes from './computer/Modes';
import { RoomResume } from './FriendsPage';
import GameBar from './GameBar';
import { tr } from './language';
import { useLanguage } from './language/TranslationProvider';
import OwnName from './OwnName';

export default function GameHome({ id, game, base, hero, table, resume, Resume, choice, short, HowSheet, cards, Deco }) {
  const k = useKit();
  const { user } = useAuth();
  const [waiting, setWaiting] = useState(false); // a match against the computer that was left open
  const [how, setHow] = useState(false);
  useLanguage();
  useFocusEffect(useCallback(() => { activeSolo(user?.id, id).then((m) => setWaiting(!!m)).catch(() => {}); }, [user?.id, id]));

  return (
    <Page header={<GameBar onHow={() => setHow(true)} />}>
      <View style={s.hero}>{hero}<OwnName id={id} style={{ marginTop: 6 }} /></View>

      {resume ?? <RoomResume base={base} table={table} Resume={Resume} />}
      {choice}
      <Modes game={game} friends={`${base}/friends`} computer={`${base}/computer`} waiting={waiting} Deco={Deco} />

      <Panel style={{ gap: 11 }}>
        {Deco && <Deco />}
        <T v="h2">{tr('common.how')}</T>
        {short.map((line, i) => (
          <View key={line} style={s.step}>
            <View style={[s.no, { backgroundColor: k.c.accentSoft }]}><Text style={{ fontFamily: k.f.num, fontSize: 14, lineHeight: 18, color: k.c.link }}>{i + 1}</Text></View>
            <T style={{ flex: 1 }}>{line}</T>
          </View>
        ))}
        <Row style={s.links}>
          <Link title={tr('common.how.all')} icon={BookOpen} onPress={() => setHow(true)} />
          {cards && <Link title={cards.title} icon={Layers} onPress={() => router.push(cards.to)} />}
        </Row>
      </Panel>
      <HowSheet open={how} onClose={() => setHow(false)} />
    </Page>
  );
}

const s = StyleSheet.create({
  hero: { minHeight: 236, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  no: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  links: { justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 3 },
});
