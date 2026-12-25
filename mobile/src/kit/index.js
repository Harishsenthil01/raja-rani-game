/**
 * Building blocks shared by Retro Game and its games. Nothing here has a look of its own: every
 * colour, font and button shape comes from the nearest <Kit theme={…}>, so each game can bring its
 * own style. How large things are and how far apart is the same everywhere: lib/design.js.
 *
 * A theme is { c: colours, f: fonts, btn: button styles } and, if it likes:
 *   slant  true for slanted buttons and small corners
 *   round  how round corners are at most, instead of pills and circles
 *   caps   false for titles and buttons in ordinary letters instead of capitals
 *   panel  a style for every panel;  glass  a gradient instead of one colour
 *   footerShade, sheetShade  the same for the bar at the bottom and for pop-ups
 * A button style can have `drop`, the colour of an edge below it that makes the button stand up.
 */
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, Image, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, useWindowDimensions, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Check, ChevronLeft, Eye, EyeOff, Minus, Plus, X } from 'lucide-react-native';
import Text from '../lib/Text';
import { BTN_TEXT, RADIUS, SIZE, SPACE } from '../lib/design';
import { TYPE } from '../lib/type';
import Fit from '../lib/Fit';
import Line from '../lib/Line';
import { hueFor } from '../lib/format';
import { tap } from '../lib/haptics';
import { reducedMotion } from '../lib/motion';
import { Robot, useRobot } from '../platform/computer/Robot';
import { MissingPill } from '../platform/missing/Missing';
import { tr } from '../platform/language';

const KitCtx = createContext(null);
export const Kit = ({ theme, children }) => <KitCtx.Provider value={theme}>{children}</KitCtx.Provider>;
export const useKit = () => useContext(KitCtx);

const corner = (k, slanted, normal) => (k.slant ? slanted : Math.min(normal, k.round ?? normal));

/* ---------- text */
/** `fit`: one line that gets smaller instead of being cut off, for names. */
export function T({ v = 'body', style, fit, children, ...rest }) {
  const k = useKit();
  const Tag = fit ? Fit : Text;
  return <Tag style={[TYPE[v](k), style]} {...rest}>{children}</Tag>;
}

/* ---------- layout */
export function Row({ children, style, gap = SPACE.sm + 2 }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Panel({ children, style, tone }) {
  const k = useKit();
  const strong = tone === 'strong';
  const box = [s.panel, { borderColor: strong ? k.c.line2 : k.c.line }, k.panel, style];
  if (k.glass) return <LinearGradient colors={strong ? k.glassStrong : k.glass} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={box}>{children}</LinearGradient>;
  return <View style={[...box.slice(0, 2), { backgroundColor: strong ? k.c.panel2 : k.c.panel }, ...box.slice(2)]}>{children}</View>;
}

/** Scrolls so the field being typed in, and the button under it, stay above the keyboard. Works for a ScrollView or a FlatList. */
export function useKeyboardScroll(enabled = true) {
  const ref = useRef(null);
  const offset = useRef(0);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return undefined;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const input = TextInput.State.currentlyFocusedInput?.();
      input?.measureInWindow?.((x, y, w, h) => {
        const over = y + h + 96 - e.endCoordinates.screenY;
        if (over <= 0) return;
        const to = offset.current + over;
        if (ref.current?.scrollToOffset) ref.current.scrollToOffset({ offset: to, animated: true });
        else ref.current?.scrollTo?.({ y: to, animated: true });
      });
    });
    return () => sub.remove();
  }, [enabled]);
  return { ref, onScroll: (e) => { offset.current = e.nativeEvent.contentOffset.y; }, scrollEventThrottle: 32 };
}

export function Page({ children, header, footer, scroll = true, contentStyle, maxWidth = SIZE.page }) {
  const k = useKit();
  const insets = useSafeAreaInsets();
  const scroller = useKeyboardScroll(scroll);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      {header}
      <View style={[s.center, { maxWidth }, !header && { marginTop: insets.top }]}>
        {scroll ? (
          <ScrollView {...scroller} contentContainerStyle={[s.content, { paddingBottom: SPACE.xl + (footer ? 0 : insets.bottom) }, contentStyle]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : <View style={[{ flex: 1 }, contentStyle]}>{children}</View>}
      </View>
      {footer && (
        <View style={[s.footer, { paddingBottom: insets.bottom + SPACE.md, backgroundColor: k.c.footer, borderTopColor: k.c.line2 }]}>
          {k.footerShade && <LinearGradient colors={k.footerShade} style={StyleSheet.absoluteFill} />}
          <View style={[s.footerInner, { maxWidth }]}>{footer}</View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/**
 * The bar at the top of every screen before a game: the way back, the title with a line under it, and what else can be
 * done here. `lead` and `left` take the place of the way back or stand beside it, `mark` that of the title (a logo).
 * `warn` shows the second line in red, for example while the connection is lost.
 */
export function Header({ title, sub, warn, onBack, back = true, lead, left, mark, right }) {
  const k = useKit();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top }}>
    <View style={s.header}>
      {k.headerShade && <LinearGradient colors={k.headerShade} style={[StyleSheet.absoluteFill, { bottom: -14 }]} pointerEvents="none" />}
      {lead ?? null}
      {back && !lead && <IconBtn icon={ChevronLeft} label={tr('common.back')} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.dismissTo('/hub')))} />}
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        {mark ?? <Fit style={[TYPE.h2(k), { fontSize: 20, lineHeight: 25 }]} min={0.5}>{title}</Fit>}
        {!!sub && <Fit style={[TYPE.small(k), warn && { color: k.c.bad }]} min={0.75}>{sub}</Fit>}
      </View>
      {right}
    </View>
    </View>
  );
}

/* ---------- buttons */
/** Presses shrink the button a little and spring back. */
function usePress() {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v, bounce) => () => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: bounce }).start();
  return { style: { transform: [{ scale }] }, onPressIn: to(0.965, 0), onPressOut: to(1, 9) };
}

export function Btn({ title, onPress, icon: Icon, variant = 'primary', size = 'md', disabled, loading, style, flex, label }) {
  const k = useKit();
  const press = usePress();
  const off = disabled && !loading;
  const look = off ? k.btn.off : k.btn[variant] ?? k.btn.primary;
  const h = SIZE.btn[size];
  const font = BTN_TEXT[size];
  return (
    <Animated.View style={[press.style, flex && { flex: 1 }, style]}>
      <Pressable
        onPress={() => { tap(); onPress?.(); }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityLabel={label ?? title}
        accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
        style={{ height: h, justifyContent: 'center' }}
      >
        <View style={[StyleSheet.absoluteFill, k.slant && { left: h * 0.09, right: h * 0.09, transform: [{ skewX: '-10deg' }] }]}>
          {look.drop && <View style={[StyleSheet.absoluteFill, { top: 4, bottom: -4, borderRadius: corner(k, 5, h / 2), backgroundColor: look.drop }]} />}
          <LinearGradient colors={look.colors} style={[StyleSheet.absoluteFill, { borderRadius: corner(k, 5, h / 2), borderWidth: look.width ?? 1, borderColor: look.border }]} />
          {look.shine && !off && <View style={[s.shine, { backgroundColor: look.shine, borderRadius: corner(k, 4, h / 2) }]} />}
        </View>
        <View style={s.btnInner}>
          {loading ? <ActivityIndicator color={look.ink} /> : Icon ? <Icon size={font * 1.02} color={look.ink} strokeWidth={2.5} /> : null}
          {!!title && <Line style={{ fontFamily: k.f.btn, fontSize: font, letterSpacing: k.caps === false ? 0 : 0.6, textTransform: k.caps === false ? 'none' : 'uppercase', color: look.ink }}>{title}</Line>}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function IconBtn({ icon: Icon, onPress, label, size = SIZE.icon, color, disabled, style, on }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => { tap(); onPress?.(); }}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [s.icon, { width: size, height: size, borderRadius: corner(k, 9, size / 2), backgroundColor: on ? k.c.accent : k.c.well, borderColor: k.c.line2, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }, style]}
    >
      <Icon size={size * 0.47} color={on ? k.c.accentInk : color ?? k.c.text} strokeWidth={2.2} />
    </Pressable>
  );
}

/** A text link with an optional icon. */
export function Link({ title, onPress, icon: Icon, disabled, style }) {
  const k = useKit();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} hitSlop={10} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => [s.link, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.6 }, style]}>
      {Icon && <Icon size={16} color={k.c.link} strokeWidth={2.3} />}
      <Text style={{ fontFamily: k.f.uiBold, fontSize: 14, color: k.c.link }}>{title}</Text>
    </Pressable>
  );
}

/* ---------- people */
/** `photo`: the person's own picture from Google, only used for the account that is signed in. */
/** `missing`: this player is not at the table just now (see platform/missing). */
export function Avatar({ name = '?', size = 40, online, ring, photo, missing }) {
  const k = useKit();
  const robot = useRobot(name);
  const hue = hueFor(name);
  if (robot !== undefined) return <View style={{ width: size, height: size }}><Robot hue={robot} size={size} ring={ring === true ? k.c.accent : ring} /></View>;
  return (
    <View style={{ width: size, height: size }}>
      <LinearGradient
        colors={[`hsl(${hue}, 70%, 60%)`, `hsl(${(hue + 40) % 360}, 65%, 34%)`]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: ring ? Math.max(2, size * 0.055) : 0, borderColor: ring === true ? k.c.accent : ring || 'transparent' }}
      >
        <Text style={{ color: '#fff', fontFamily: k.f.display, fontSize: size * 0.48, lineHeight: size * 0.6 }}>{name.slice(0, 1).toUpperCase()}</Text>
        {!!photo && <Image source={{ uri: photo }} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} fadeDuration={0} accessible={false} />}
      </LinearGradient>
      {missing ? <MissingPill missing={missing} size={size} /> : online !== undefined && <View style={[s.dot, { width: size * 0.28, height: size * 0.28, borderRadius: size, backgroundColor: online ? k.c.good : '#7a7c88', borderColor: k.c.bg }]} />}
    </View>
  );
}

/* ---------- inputs */
/** `icon`: a small picture in front of the text, such as the glass of a search box. A password gets an eye to look at it. */
export function Field({ label, hint, error, icon: Icon, style, onFocus, onBlur, editable = true, secureTextEntry, ...props }) {
  const k = useKit();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false); // a password, to see what one is typing
  const Look = shown ? EyeOff : Eye;
  return (
    <View style={{ gap: 6 }}>
      {!!label && <Text style={[TYPE.bold(k), { fontSize: 13.5, color: k.c.muted }]}>{label}</Text>}
      <View style={{ justifyContent: 'center' }}>
        <TextInput
          placeholderTextColor={k.c.faint}
          editable={editable}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          accessibilityLabel={label}
          secureTextEntry={!!secureTextEntry && !shown}
          style={[s.input, { borderRadius: corner(k, 8, RADIUS.input), backgroundColor: k.c.well, borderColor: error ? k.c.bad : focused ? k.c.accent : k.c.line2, color: editable ? k.c.text : k.c.faint, fontFamily: k.f.uiSemi }, focused && { borderWidth: 1.5 }, secureTextEntry && { paddingRight: 52 }, Icon && { paddingLeft: 44 }, style]}
          {...props}
        />
        {Icon && <View style={s.inField} pointerEvents="none"><Icon size={19} color={focused ? k.c.accent : k.c.muted} strokeWidth={2.3} /></View>}
        {secureTextEntry && (
          <Pressable onPress={() => { tap(); setShown(!shown); }} accessibilityRole="button" accessibilityLabel={tr(shown ? 'account.password.hide' : 'account.password.show')} style={({ pressed }) => [s.eye, pressed && { opacity: 0.6 }]}>
            <Look size={21} color={shown ? k.c.accent : k.c.muted} strokeWidth={2.1} />
          </Pressable>
        )}
      </View>
      {!!error && <Text style={[TYPE.small(k), { color: k.c.bad }]}>{error}</Text>}
      {!!hint && !error && <Text style={TYPE.small(k)}>{hint}</Text>}
    </View>
  );
}

export function Stepper({ value, onChange, min, max, step = 1, format = (v) => v, label }) {
  const k = useKit();
  return (
    <Row gap={8}>
      <IconBtn icon={Minus} size={40} label={tr('common.fewer', { what: label })} disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
      <Text style={{ minWidth: 46, textAlign: 'center', fontFamily: k.f.num, fontSize: 22, color: k.c.text }}>{format(value)}</Text>
      <IconBtn icon={Plus} size={40} label={tr('common.more', { what: label })} disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
    </Row>
  );
}

export function Toggle({ value, onChange, label, disabled }) {
  const k = useKit();
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={(v) => { tap(); onChange(v); }}
      accessibilityLabel={label}
      trackColor={{ false: 'rgba(140,142,158,0.4)', true: k.c.accent }}
      thumbColor={value ? '#ffffff' : '#c9cad4'}
      activeThumbColor="#ffffff" // the web's name for it
      ios_backgroundColor="rgba(140,142,158,0.4)"
    />
  );
}

/** One of a few choices in a row. `even`: all of them equally wide, side by side in one line. */
export function Chip({ label, on, onPress, icon: Icon, even }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={label}
      style={({ pressed }) => [s.chip, even && { flex: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 3 }, { borderRadius: corner(k, 7, RADIUS.chip), backgroundColor: on ? k.c.accent : k.c.well, borderColor: on ? k.c.accent : k.c.line2, opacity: pressed ? 0.75 : 1 }]}
    >
      {Icon && <Icon size={15} color={on ? k.c.accentInk : k.c.muted} />}
      <Line style={{ fontFamily: k.f.numSemi, fontSize: 15.5, color: on ? k.c.accentInk : k.c.text }}>{label}</Line>
    </Pressable>
  );
}

/** One choice of several, with a line saying what it does. `right`: something small at the end of it. */
export function Option({ name, desc, on, onPress, right }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!on }}
      accessibilityLabel={`${name}. ${desc}`}
      style={({ pressed }) => [s.option, { borderRadius: corner(k, 9, RADIUS.option), backgroundColor: on ? k.c.accentSoft : 'transparent', borderColor: on ? k.c.accent : k.c.line, opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={[s.radio, { borderColor: on ? k.c.accent : k.c.faint, backgroundColor: on ? k.c.accent : 'transparent' }]}>{on && <Check size={13} color={k.c.accentInk} strokeWidth={3.4} />}</View>
      <View style={{ flex: 1 }}>
        <Text style={TYPE.bold(k)}>{name}</Text>
        <Text style={TYPE.small(k)}>{desc}</Text>
      </View>
      {right}
    </Pressable>
  );
}

/** Six boxes for a room code, backed by one hidden input (works with paste and the keyboard). */
export function CodeInput({ value, onChange, onSubmit, autoFocus }) {
  const k = useKit();
  const ref = useRef(null);
  const [focus, setFocus] = useState(false);
  const chars = value.padEnd(6, ' ').slice(0, 6).split('');
  return (
    <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={tr('common.roomCode')}>
      {chars.map((c, i) => {
        const active = focus && i === Math.min(value.length, 5);
        return (
          <View key={i} style={[s.codeBox, { borderRadius: corner(k, 6, 12), backgroundColor: k.c.well, borderColor: active ? k.c.accent : k.c.line2, borderWidth: active ? 2 : 1 }]}>
            <Text style={{ fontFamily: k.f.num, fontSize: 24, color: k.c.text }}>{c.trim()}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => onChange(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
        onSubmitEditing={onSubmit}
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus={autoFocus}
        maxLength={6}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={s.hidden}
        returnKeyType="go"
        caretHidden
        accessibilityLabel={tr('common.roomCode')}
      />
    </Pressable>
  );
}

/* ---------- pop-ups */
/**
 * A pop-up in the middle of the screen: as wide as fits, up to SIZE.popup, and as high as what is in it. When that is more
 * than the screen has, it scrolls. The ✕, a tap beside it and the phone's Back button close it.
 */
export function Sheet({ open, onClose, title, children }) {
  const k = useKit();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const room = width - Math.max(insets.left, insets.right) * 2 - SPACE.lg * 2;
  /** The dimmed screen around it. (Flex children, not one overlay behind it, so that Android always gets the tap.) */
  const beside = (label) => <Pressable style={s.aside} onPress={onClose} accessible={!!label} accessibilityRole="button" accessibilityLabel={label} />;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior="padding" style={[s.popWrap, { paddingTop: insets.top + SPACE.md, paddingBottom: insets.bottom + SPACE.md }]}>
        {beside(tr('common.close'))}
        <View style={s.popRow}>
          {beside()}
          <View style={[s.pop, { width: Math.min(room, SIZE.popup), backgroundColor: k.c.sheet, borderColor: k.c.line2, borderRadius: corner(k, 14, RADIUS.popup) }]} accessibilityViewIsModal>
            {k.sheetShade && <LinearGradient colors={k.sheetShade} style={StyleSheet.absoluteFill} pointerEvents="none" />}
            <Row gap={SPACE.md} style={{ alignItems: 'flex-start' }}>
              <Text style={[TYPE.h1(k), { flex: 1, fontSize: 21, lineHeight: 27, paddingTop: 4 }]}>{title}</Text>
              <IconBtn icon={X} size={36} label={tr('common.closePopup')} onPress={onClose} />
            </Row>
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: SPACE.md, paddingBottom: SPACE.xs }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          </View>
          {beside()}
        </View>
        {beside()}
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** How far a pop-up goes on below the edge of the screen, so that nothing shows when it springs a little too high. */
const TAIL = 48;

/**
 * A pop-up that is pushed up from the bottom edge, for something to read: the rules. It closes like every other one, and
 * also when its top is pulled down.
 * top     what stays in its place while the rest is scrolled; on a phone turned sideways it is beside it
 * list    a ref to what is scrolled;  onDrag  it was moved by hand
 */
export function RiseSheet({ open, onClose, title, top, list, onDrag, children }) {
  const k = useKit();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [here, setHere] = useState(open); // it stays until it has slid away
  if (open && !here) setHere(true);
  const [y] = useState(() => new Animated.Value(height)); // how far below its place it is
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const [rise] = useState(() => () => (reducedMotion() ? y.setValue(0) : Animated.spring(y, { toValue: 0, friction: 11, tension: 58, useNativeDriver: true }).start()));
  useEffect(() => {
    if (!here || open) return undefined;
    const away = Animated.timing(y, { toValue: height, duration: reducedMotion() ? 0 : 250, easing: Easing.in(Easing.quad), useNativeDriver: true });
    away.start(({ finished }) => { if (finished) setHere(false); });
    return () => { away.stop(); rise(); }; // opened again on its way down
  }, [open, here, y, height, rise]);
  // eslint-disable-next-line react-hooks/refs -- read when a finger is lifted, not while drawing
  const [pull] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, // later is too late: on a phone the window of the pop-up claims every touch nobody has asked for
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => (g.dy > 90 || g.vy > 0.7 ? close.current() : rise()),
    onPanResponderTerminate: rise,
  }));

  const side = width > height && height < 560; // a phone turned sideways
  const fixed = top && (side || height >= 600);
  const wide = Math.min(width - (side ? insets.left + insets.right + SPACE.lg : 0), side && top ? 780 : 560);
  const round = corner(k, 18, 26);
  const beside = (label, least) => <Pressable style={[s.aside, { minHeight: least }]} onPress={onClose} accessible={!!label} accessibilityRole="button" accessibilityLabel={label} />;
  const body = (
    <ScrollView
      ref={list} style={{ flexGrow: 0, flexShrink: 1 }} onScrollBeginDrag={onDrag} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ gap: SPACE.md, paddingTop: SPACE.xs, paddingHorizontal: SPACE.lg + 2, paddingBottom: Math.max(insets.bottom, SPACE.sm) + SPACE.lg }}
    >
      {top && !fixed && top}
      {children}
    </ScrollView>
  );
  return (
    <Modal visible={here} transparent animationType="none" onShow={rise} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.66)', opacity: y.interpolate({ inputRange: [0, height], outputRange: [1, 0], extrapolate: 'clamp' }) }]} pointerEvents="none" />
      <View style={{ flex: 1 }}>
        {beside(tr('common.close'), insets.top + (side ? SPACE.xs : SPACE.xl))}
        <View style={s.popRow}>
          {beside()}
          <Animated.View style={[s.rise, { width: wide, backgroundColor: k.c.sheet, borderColor: k.c.line2, borderTopLeftRadius: round, borderTopRightRadius: round, transform: [{ translateY: y }] }]} accessibilityViewIsModal>
            {k.sheetShade && <LinearGradient colors={k.sheetShade} style={StyleSheet.absoluteFill} pointerEvents="none" />}
            <View style={s.riseTop} {...pull.panHandlers}>
              <View style={[s.grip, { backgroundColor: k.c.line2 }]} />
              <Row gap={SPACE.md}>
                <Text style={[TYPE.h1(k), { flex: 1, fontSize: 21, lineHeight: 27 }]} accessibilityRole="header">{title}</Text>
                <IconBtn icon={X} size={36} label={tr('common.closePopup')} onPress={onClose} />
              </Row>
            </View>
            {fixed && side ? <View style={{ flexDirection: 'row', flexShrink: 1 }}><View style={{ paddingLeft: SPACE.lg + 2, paddingBottom: SPACE.lg }}>{top}</View><View style={{ flex: 1 }}>{body}</View></View>
              : <>{fixed && <View style={{ paddingHorizontal: SPACE.lg + 2, paddingBottom: SPACE.sm }}>{top}</View>}{body}</>}
          </Animated.View>
          {beside()}
        </View>
      </View>
    </Modal>
  );
}

/* ---------- states */
export function Spinner({ label }) {
  const k = useKit();
  return (
    <View style={{ flex: 1, minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <ActivityIndicator size="large" color={k.c.accent} />
      {!!label && <Text style={TYPE.muted(k)}>{label}</Text>}
    </View>
  );
}

export function Empty({ icon: Icon, title, text, children }) {
  const k = useKit();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 26, paddingHorizontal: 12 }}>
      {Icon && <Icon size={36} color={k.c.accent} strokeWidth={1.8} />}
      <Text style={[TYPE.h2(k), { textAlign: 'center' }]}>{title}</Text>
      {!!text && <Text style={[TYPE.muted(k), { textAlign: 'center', maxWidth: 340 }]}>{text}</Text>}
      {children}
    </View>
  );
}

/** A short message with an icon; tappable when it has something to do. */
export function Notice({ icon: Icon, title, text, tone = 'info', onPress, right }) {
  const k = useKit();
  const colour = tone === 'bad' ? k.c.bad : tone === 'good' ? k.c.good : k.c.accent;
  const body = (
    <>
      {Icon && <Icon size={20} color={colour} strokeWidth={2.2} />}
      <View style={{ flex: 1 }}>
        <Text style={TYPE.bold(k)}>{title}</Text>
        {!!text && <Text style={TYPE.small(k)}>{text}</Text>}
      </View>
      {right}
    </>
  );
  const box = [s.notice, { backgroundColor: k.c.panel, borderColor: colour, borderRadius: corner(k, 10, 16) }];
  if (!onPress) return <View style={box}>{body}</View>;
  return <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [box, pressed && { opacity: 0.75 }]}>{body}</Pressable>;
}

const s = StyleSheet.create({
  panel: { borderRadius: RADIUS.card, borderWidth: 1, padding: SPACE.lg, gap: SPACE.md },
  center: { flex: 1, width: '100%', alignSelf: 'center' },
  content: { paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, gap: SPACE.lg },
  footer: { paddingTop: SPACE.md, paddingHorizontal: SPACE.lg, borderTopWidth: 1 },
  footerInner: { width: '100%', alignSelf: 'center', gap: SPACE.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: SIZE.bar, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.xs, width: '100%', maxWidth: SIZE.page + 320, alignSelf: 'center' },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.lg },
  shine: { position: 'absolute', top: 2, left: 4, right: 4, height: '40%', opacity: 0.22 },
  icon: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 32 },
  dot: { position: 'absolute', right: -1, bottom: -1, borderWidth: 2 },
  input: { minHeight: SIZE.input, borderWidth: 1, paddingHorizontal: SPACE.lg, fontSize: 16 },
  eye: { position: 'absolute', right: 3, width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: SIZE.chip, paddingHorizontal: SPACE.lg, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1 },
  option: { flexDirection: 'row', gap: SPACE.md, padding: SPACE.md, borderWidth: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  codeBox: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', opacity: 0.01, width: '100%', height: '100%' },
  inField: { position: 'absolute', left: 14 },
  popWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.66)' },
  rise: { flexShrink: 1, borderWidth: 1, borderBottomWidth: 0, marginBottom: -TAIL, paddingBottom: TAIL, overflow: 'hidden' },
  riseTop: { paddingTop: SPACE.sm, paddingHorizontal: SPACE.lg + 2, paddingBottom: SPACE.sm + 2, gap: SPACE.xs },
  grip: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3 },
  popRow: { flexDirection: 'row', flexShrink: 1 },
  aside: { flex: 1, outlineWidth: 0 },
  pop: { flexShrink: 1, borderWidth: 1, padding: SPACE.lg + 2, gap: SPACE.md, overflow: 'hidden' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderWidth: 1 },
});
