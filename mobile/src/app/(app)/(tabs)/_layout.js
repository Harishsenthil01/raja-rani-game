import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { History, Swords, UserRound } from 'lucide-react-native';
import { useAuth } from '../../../state/auth';
import { C, F } from '../../../lib/theme';
import { tap } from '../../../lib/haptics';

const ICONS = { home: Swords, history: History, profile: UserRound };
const LABELS = { home: 'Play', history: 'History', profile: 'Profile' };

// Expo Router 58 hands a custom bar `navigateToTab` (there is no `navigation` prop any more).
function TabBar({ state, navigateToTab }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: insets.bottom + 10 }]}>
      <LinearGradient colors={['rgba(64,30,128,0.96)', 'rgba(22,8,48,0.97)']} style={s.bar}>
        {state.routes.map((route, i) => {
          const on = state.index === i;
          const Icon = ICONS[route.name] ?? Swords;
          return (
            <Pressable
              key={route.key}
              onPress={() => { tap(); if (!on) navigateToTab(route.key); }}
              style={[s.item, on && s.itemOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={LABELS[route.name]}
            >
              <Icon size={21} color={on ? C.gold2 : C.faint} strokeWidth={on ? 2.4 : 2} />
              <Text style={[s.label, { color: on ? C.gold2 : C.faint }]}>{LABELS[route.name]}</Text>
            </Pressable>
          );
        })}
      </LinearGradient>
    </View>
  );
}

export default function TabsLayout() {
  const { status } = useAuth();
  if (status === 'out') return <Redirect href="/login" />;
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' }, animation: 'fade' }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', width: '92%', maxWidth: 420, padding: 6, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(233,185,73,0.45)', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, elevation: 12 },
  item: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 18 },
  itemOn: { backgroundColor: 'rgba(233,185,73,0.14)', borderWidth: 1, borderColor: 'rgba(233,185,73,0.35)' },
  label: { fontFamily: F.num, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});

// A screen that fails to draw shows this instead of closing the app.
export { default as ErrorBoundary } from '../../../components/Crash';
