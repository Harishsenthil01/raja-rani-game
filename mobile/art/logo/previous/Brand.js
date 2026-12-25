import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { BANDS, layout } from './letters';
import { RETRO } from './theme';

/** The striped RETRO GAME lettering. `lines` splits it over two rows. */
export function Wordmark({ height = 40, lines = ['RETRO GAME'], style }) {
  const rows = lines.map((l) => layout(l));
  const w = Math.max(...rows.map((r) => r.width)) + 28;
  const h = lines.length * 128 + (lines.length - 1) * 14;
  const k = height / 128;
  return (
    <View style={[{ width: w * k, height: h * k }, style]} accessible accessibilityRole="header" accessibilityLabel="Retro Game">
      <Svg width={w * k} height={h * k} viewBox={`0 0 ${w} ${h}`}>
        {rows.map((r, i) => (
          <G key={i} transform={`translate(${(w - r.width) / 2} ${14 + i * 142})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
            {BANDS.map(([colour, width]) => r.letters.map((l, j) => <Path key={`${colour}${j}`} d={l.d} transform={`translate(${l.x} 0)`} stroke={colour} strokeWidth={width} fill="none" />))}
          </G>
        ))}
      </Svg>
    </View>
  );
}

const R_MARK = 'M0 100V22A22 22 0 0 1 22 0H36A26 26 0 0 1 36 52H0M34 52 124 206';

/** The logo as a badge, the same picture as the app's icon. */
export function Mark({ size = 112 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.25, overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(255,241,214,0.2)' }} accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 1024 1024">
        <Defs><RadialGradient id="retro-mark" cx="38%" cy="30%" r="95%"><Stop offset="0" stopColor="#1b5660" /><Stop offset="0.55" stopColor="#0b262c" /><Stop offset="1" stopColor="#061417" /></RadialGradient></Defs>
        <Rect width="1024" height="1024" fill="url(#retro-mark)" />
        <G transform="translate(268 214) scale(5.7)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {BANDS.map(([colour, width]) => <Path key={colour} d={R_MARK} stroke={colour} strokeWidth={width} fill="none" />)}
        </G>
      </Svg>
    </View>
  );
}

/** Retro Game's background: petrol, with the four stripes of the logo sweeping round a corner. */
export function RetroBackdrop() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: RETRO.c.bg }]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 860" preserveAspectRatio="xMaxYMin slice">
        <Defs>
          <LinearGradient id="retro-sky" x1="0" y1="0" x2="0.4" y2="1"><Stop offset="0" stopColor="#16444c" /><Stop offset="0.45" stopColor="#0b272d" /><Stop offset="1" stopColor="#061417" /></LinearGradient>
          <LinearGradient id="retro-fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#081b1f" stopOpacity="0" /><Stop offset="0.75" stopColor="#081b1f" stopOpacity="0.55" /><Stop offset="1" stopColor="#081b1f" stopOpacity="0.9" /></LinearGradient>
        </Defs>
        <Rect width="400" height="860" fill="url(#retro-sky)" />
        <G fill="none">
          {RETRO.c.stripes.map((c, i) => {
            const o = i * 13;
            return <Path key={c} d={`M${286 + o} -10V${64}A${118 - o} ${118 - o} 0 0 0 404 ${182 - o}`} stroke={c} strokeWidth={13.4} />;
          })}
          {RETRO.c.stripes.map((c, i) => {
            const o = i * 13;
            return <Path key={`b${c}`} d={`M-6 ${744 + o}H${20}A${150 - o} ${150 - o} 0 0 1 ${170 - o} ${894}`} stroke={c} strokeWidth={13.4} opacity={0.32} />;
          })}
        </G>
        <Rect y="430" width="400" height="430" fill="url(#retro-fade)" />
      </Svg>
    </View>
  );
}
