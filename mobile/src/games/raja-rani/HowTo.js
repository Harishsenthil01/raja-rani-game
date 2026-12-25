import { useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { CircleHelp } from 'lucide-react-native';
import { IconBtn } from '../../components/ui';
import { Kit, RiseSheet, T } from '../../kit';
import { fail, success, tap } from '../../lib/haptics';
import Text from '../../lib/Text';
import { C, F } from '../../lib/theme';
import { howSteps } from '../../platform/howTo';
import { tr } from '../../platform/language';
import Court, { WRONG } from './Court';
import { PALACE } from './theme';

const SCENES = 5; // as many steps have a scene; the last one says where it is played
const ASK = 1; // the scene in which a card can be tapped
const [RIGHT, MISSED] = [2, 3]; // what follows then

/**
 * The rules. The little court plays every step while its words are lit. A tap on a step plays that one, and a tap on a
 * card in the court is a guess. `local`: played on one phone; `solo`: against the computer.
 */
export function HowSheet(props) {
  const [n, setN] = useState(0);
  const [was, setWas] = useState(props.open);
  if (was !== props.open) { // every opening starts from the beginning
    setWas(props.open);
    if (props.open) setN(n + 1);
  }
  return <Kit theme={PALACE}><Rules key={n} {...props} /></Kit>;
}

function Rules({ open, onClose, solo, local }) {
  const { width, height } = useWindowDimensions();
  const [at, setAt] = useState({ scene: 0, run: 0 });
  const [yours, setYours] = useState(false); // somebody has tapped: from then on it doesn't go on by itself
  const list = useRef(null);
  const places = useRef({});
  const dragged = useRef(false);

  const show = (scene, more) => {
    setAt((a) => ({ scene, run: a.run + 1, ...more }));
    if (!dragged.current && places.current[scene] !== undefined) list.current?.scrollTo({ y: Math.max(0, places.current[scene] - 6), animated: true });
  };
  const over = () => {
    if (!yours) show((at.scene + 1) % SCENES);
    else if (at.guessed) show(ASK); // to try another card
  };
  const pick = (seat, right) => {
    (right ? success : fail)();
    setYours(true);
    show(right ? RIGHT : MISSED, { accused: right ? undefined : seat, guessed: true });
  };
  const beside = width > height;
  const court = <Court key={at.run} scene={at.scene} accused={at.accused ?? WRONG} onEnd={over} onPick={pick} width={beside ? Math.min(340, width * 0.44) : Math.min(width, 560) - 36} />;
  return (
    <RiseSheet open={open} onClose={onClose} title={tr('common.how')} top={court} list={list} onDrag={() => { dragged.current = true; }}>
      {howSteps('raja', SCENES, solo ? 'solo' : local ? 'local' : 'online').map(([title, text], i) => {
        const lit = i === at.scene;
        const row = (
          <>
            <View style={[s.no, lit && { backgroundColor: C.gold2 }]}><Text style={[s.noText, lit && { color: C.goldInk }]}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}><T v="bold">{title}</T><T v="muted" style={lit && { color: C.text }}>{text}</T></View>
          </>
        );
        if (i >= SCENES) return <View key={title} style={s.step}>{row}</View>;
        return (
          <Pressable
            key={title} onLayout={(e) => { places.current[i] = e.nativeEvent.layout.y; }} onPress={() => { tap(); setYours(true); show(i); }}
            accessibilityRole="button" accessibilityState={{ selected: lit }} accessibilityLabel={`${title}. ${text}`} style={({ pressed }) => [s.step, lit && s.lit, pressed && { opacity: 0.8 }]}
          >
            {row}
          </Pressable>
        );
      })}
    </RiseSheet>
  );
}

/** The "?" of the lobby and the table. */
export function HowButton({ size, ...how }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconBtn icon={CircleHelp} size={size} label={tr('common.how')} onPress={() => setOpen(true)} />
      <HowSheet open={open} onClose={() => setOpen(false)} {...how} />
    </>
  );
}

const s = StyleSheet.create({
  step: { flexDirection: 'row', gap: 11, paddingVertical: 8, paddingHorizontal: 9, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  lit: { backgroundColor: 'rgba(233,185,73,0.12)', borderColor: 'rgba(233,185,73,0.42)' },
  no: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(233,185,73,0.2)' },
  noText: { fontFamily: F.num, fontSize: 15, color: C.gold2 },
});
