import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { FONTS } from '../lib/type';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Fit from '../lib/Fit';
import { reducedMotion } from '../lib/motion';
import { RETRO } from './theme';
import { tr } from './language';

const CurtainCtx = createContext((game, then) => then());
/** open(game, then): the logo's stripes sweep across, `then` runs while the screen is covered. */
export const useCurtain = () => useContext(CurtainCtx);

const BAR = 15;

export function CurtainProvider({ children }) {
  const { width, height } = useWindowDimensions();
  const [game, setGame] = useState(null);
  const [x] = useState(() => new Animated.Value(0));
  const busy = useRef(false);

  const open = useCallback((g, then) => {
    if (busy.current) return;
    if (reducedMotion()) return then();
    busy.current = true;
    setGame(g);
    x.setValue(0);
    Animated.timing(x, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      then();
      Animated.timing(x, { toValue: 2, duration: 340, delay: 230, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
        busy.current = false;
        setGame(null);
      });
    });
  }, [x]);

  // Slanted, so it has to be wider than the screen to cover the corners.
  const lean = height * 0.18;
  const panel = width + lean * 2;
  const full = panel + BAR * 8;
  const stripes = (flip) => <View style={{ flexDirection: flip ? 'row-reverse' : 'row' }}>{RETRO.c.stripes.map((c) => <View key={c} style={{ width: BAR, backgroundColor: c }} />)}</View>;
  return (
    <CurtainCtx.Provider value={open}>
      {children}
      {game && (
        <View style={StyleSheet.absoluteFill} pointerEvents="auto" accessibilityLabel={tr('account.game.opening', { game: tr(`common.game.${game.id}`) })}>
          <Animated.View
            style={{
              position: 'absolute', top: 0, bottom: 0, left: -lean - BAR * 4, width: full, flexDirection: 'row',
              transform: [{ translateX: x.interpolate({ inputRange: [0, 1, 2], outputRange: [-full - lean, 0, full + lean] }) }, { skewX: '-10deg' }],
            }}
          >
            {stripes(false)}
            <View style={{ width: panel, backgroundColor: game.curtain, alignItems: 'center', justifyContent: 'center' }}>
              <Fit style={[s.name, { color: game.accent, maxWidth: width - 36 }]} min={0.5}>{tr(`common.game.${game.id}`)}</Fit>
            </View>
            {stripes(true)}
          </Animated.View>
        </View>
      )}
    </CurtainCtx.Provider>
  );
}

const s = StyleSheet.create({ name: { fontFamily: FONTS.displayX, fontSize: 38, letterSpacing: -0.4, transform: [{ skewX: '10deg' }] } });
