/**
 * Raja Rani's building blocks: those of the kit (kit/index.js) in the palace's colours, and the few things only the
 * palace has. So its screens have the same measures, title bars and pop-ups as every other game.
 */
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as kit from '../kit';
import { PALACE } from '../games/raja-rani/theme';
import Text from '../lib/Text';
import { C, F } from '../lib/theme';

const ornament = require('../../assets/ornament.png');

/** A part of the kit that is always dressed for the palace, wherever it is used. */
const palace = (Part) => function InThePalace(props) { return <kit.Kit theme={PALACE}><Part {...props} /></kit.Kit>; };

export const { Row } = kit;
export const IconBtn = palace(kit.IconBtn);
export const Avatar = palace(kit.Avatar);
export const Header = palace(kit.Header);
export const Field = palace(kit.Field);
export const Stepper = palace(kit.Stepper);
export const Toggle = palace(kit.Toggle);
export const Chip = palace(kit.Chip);
export const CodeInput = palace(kit.CodeInput);
export const Sheet = palace(kit.Sheet);
export const Spinner = palace(kit.Spinner);
export const Empty = palace(kit.Empty);

/** `wide`: more room for the content, for pages that are shown sideways. */
export const Page = palace(({ wide, ...rest }) => <kit.Page maxWidth={wide ? 940 : undefined} {...rest} />);

const LOOKS = { gold: 'primary', violet: 'second' };
export const Btn = palace(({ variant = 'gold', ...rest }) => <kit.Btn variant={LOOKS[variant] ?? variant} {...rest} />);

/* ---------- text */
const ts = StyleSheet.create({
  label: { fontFamily: F.uiSemi, fontSize: 13, lineHeight: 18, color: C.muted },
  gold: { fontFamily: F.display, fontSize: 18, lineHeight: 24, color: C.gold2 },
});
export const T = palace(({ v = 'body', style, ...rest }) => (ts[v] ? <Text style={[ts[v], style]} {...rest} /> : <kit.T v={v} style={style} {...rest} />));

/* ---------- gold ornament (filigree crest) */
export function Crest({ width = 170, style, flip }) {
  return (
    <Image source={ornament} resizeMode="contain" style={[{ width, height: width * 0.18, alignSelf: 'center' }, flip && { transform: [{ scaleY: -1 }] }, style]} />
  );
}

/** A card of violet glass. `tone="royal"`: brighter, with a golden edge. `crest`: with the ornament on top. */
export const Panel = palace(({ crest, tone, style, ...rest }) => (
  <View style={crest && { marginTop: 12 }}>
    <kit.Panel tone={tone === 'royal' ? 'strong' : undefined} style={style} {...rest} />
    {crest && <Crest style={{ position: 'absolute', top: -16 }} />}
  </View>
));

/* ---------- countdown ring, synced to the server clock */
export function TimerRing({ deadline, total, serverNow, size = 38 }) {
  const [left, setLeft] = useState(() => (deadline ? Math.max(0, deadline - serverNow()) : 0));
  useEffect(() => {
    if (!deadline) return undefined;
    const tick = () => setLeft(Math.max(0, deadline - serverNow()));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadline, serverNow]);
  if (!deadline || !total) return null;
  const r = size / 2 - 3;
  const circ = 2 * Math.PI * r;
  const frac = Math.min(1, left / (total * 1000));
  const urgent = left < 6000;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.15)" strokeWidth={3} fill="none" />
        <Circle
          cx={size / 2} cy={size / 2} r={r}
          stroke={urgent ? C.bad : C.gold2} strokeWidth={3} fill="none" strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - frac)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ fontFamily: F.num, fontSize: size * 0.4, color: urgent ? C.bad : C.text }}>{Math.ceil(left / 1000)}</Text>
    </View>
  );
}
