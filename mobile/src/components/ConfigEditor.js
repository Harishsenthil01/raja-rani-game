import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ArrowLeftRight, ChevronDown, ChevronUp, CircleMinus, Plus, Shuffle, Trash2 } from 'lucide-react-native';
import Text from '../lib/Text';
import RoleCard from './RoleCard';
import RoleIcon from './RoleIcon';
import { Btn, Chip, IconBtn, Panel, Row, Sheet, Stepper, T, Toggle } from './ui';
import { PALETTE, roleName } from '../lib/roles';
import { money } from '../lib/format';
import { C, F } from '../lib/theme';
import { tap } from '../lib/haptics';
import { tr } from '../platform/language';

export const RULE_ICON = { swap: ArrowLeftRight, reshuffle: Shuffle, penalty: CircleMinus };
const TIMERS = [0, 20, 30, 45, 60, 90];

/** Mirrors the server's validation so problems show before saving. */
export function configProblems(cfg, limits) {
  const problems = [];
  if (cfg.roles.some((r) => !r.name.trim())) problems.push(tr('raja.cfg.names'));
  const names = cfg.roles.map((r) => r.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) problems.push(tr('raja.cfg.unique'));
  if (cfg.roles.filter((r) => r.enabled).length < limits.minRoles) problems.push(tr('raja.cfg.enable', { n: limits.minRoles }));
  return problems;
}
const clampPlayers = (cfg, limits) => {
  const enabled = cfg.roles.filter((r) => r.enabled).length;
  return { ...cfg, maxPlayers: Math.max(limits.minPlayers, Math.min(cfg.maxPlayers, enabled)) };
};

/** `solo`: against the computer, where who plays is chosen elsewhere. */
export default function ConfigEditor({ value: cfg, onChange, meta, minPlayers = 3, solo }) {
  const { limits, rules, icons, colors } = meta;
  const [styling, setStyling] = useState(null);
  const set = (patch) => onChange(clampPlayers({ ...cfg, ...patch }, limits));
  const setRole = (i, patch) => set({ roles: cfg.roles.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const move = (i, d) => {
    const roles = cfg.roles.slice();
    [roles[i], roles[i + d]] = [roles[i + d], roles[i]];
    set({ roles });
  };
  const remove = (i) => set({ roles: cfg.roles.filter((_, j) => j !== i) });
  const add = () => {
    const used = new Set(cfg.roles.map((r) => r.name.toLowerCase()));
    let n = cfg.roles.length + 1;
    while (used.has(tr('raja.cfg.newRole', { n }).toLowerCase())) n++;
    const role = { id: `custom${Date.now().toString(36)}`, name: tr('raja.cfg.newRole', { n }), amount: 200, enabled: true, icon: icons[cfg.roles.length % icons.length], color: colors[cfg.roles.length % colors.length] };
    const roles = cfg.roles.slice();
    roles.splice(Math.max(0, roles.length - 1), 0, role); // keep the lowest role last
    set({ roles });
  };
  const enabledCount = cfg.roles.filter((r) => r.enabled).length;
  const problems = configProblems(cfg, limits);
  let rank = 0;

  return (
    <View style={{ gap: 14 }}>
      <Panel>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2">{tr('raja.cfg.roles')}</T>
          <T v="small">{tr('raja.cfg.inPlay', { n: enabledCount })}</T>
        </Row>
        <T v="small" style={{ marginTop: 4, marginBottom: 10 }}>{tr('raja.cfg.roles.text')}</T>
        {cfg.roles.map((r, i) => {
          const shownRank = r.enabled ? ++rank : '–';
          return (
            <View key={r.id} style={[st.role, !r.enabled && { opacity: 0.5 }]}>
              <Pressable onPress={() => { tap(); setStyling(i); }} accessibilityLabel={tr('raja.cfg.style', { role: roleName(r) })}>
                <RoleCard role={r} rank={shownRank} size="xs" showAmount={false} />
              </Pressable>
              <View style={{ flex: 1, gap: 6 }}>
                <TextInput value={roleName(r)} onChangeText={(t) => setRole(i, { name: t })} maxLength={limits.maxNameLength} style={st.name} placeholder={tr('raja.cfg.roleName')} placeholderTextColor={C.faint} accessibilityLabel={tr('raja.cfg.roleName')} />
                <View style={st.amountBox}>
                  <Text style={st.rupee}>₹</Text>
                  <TextInput value={String(r.amount)} keyboardType="number-pad" onChangeText={(t) => setRole(i, { amount: Math.min(limits.maxAmount, Number(t.replace(/\D/g, '')) || 0) })} style={st.amount} accessibilityLabel={tr('raja.cfg.amount', { role: roleName(r) })} />
                </View>
              </View>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <Toggle value={r.enabled} onChange={(v) => setRole(i, { enabled: v })} label={tr('raja.cfg.inPlay', { n: roleName(r) })} />
                <Row gap={4}>
                  <IconBtn icon={ChevronUp} size={30} label={tr('raja.cfg.up')} disabled={i === 0} onPress={() => move(i, -1)} />
                  <IconBtn icon={ChevronDown} size={30} label={tr('raja.cfg.down')} disabled={i === cfg.roles.length - 1} onPress={() => move(i, 1)} />
                  <IconBtn icon={Trash2} size={30} color={C.bad} label={tr('common.remove.name', { name: roleName(r) })} disabled={cfg.roles.length <= limits.minRoles} onPress={() => remove(i)} />
                </Row>
              </View>
            </View>
          );
        })}
        <Btn title={tr('raja.cfg.add')} icon={Plus} variant="ghost" style={{ marginTop: 10 }} disabled={cfg.roles.length >= limits.maxRoles} onPress={add} />
        {problems.map((p) => <T key={p} v="small" style={{ color: C.bad, marginTop: 6 }}>{p}</T>)}
      </Panel>

      <Panel>
        <T v="h2">{tr('raja.cfg.table')}</T>
        {!solo && <Setting title={tr('raja.cfg.max')} hint={tr('raja.cfg.max.text')}>
          <Stepper label={tr('common.unit.players')} value={cfg.maxPlayers} min={Math.max(limits.minPlayers, minPlayers)} max={Math.max(limits.minPlayers, enabledCount)} onChange={(v) => set({ maxPlayers: v })} />
        </Setting>}
        <Setting title={tr('raja.rounds')} hint={tr('raja.cfg.rounds.text')}>
          <Stepper label={tr('common.unit.rounds')} value={cfg.rounds} min={1} max={limits.maxRounds} onChange={(v) => set({ rounds: v })} />
        </Setting>
        {!solo && <Setting title={tr('raja.cfg.late')} hint={tr('raja.cfg.late.text')}>
          <Toggle value={cfg.allowLateJoin} onChange={(v) => set({ allowLateJoin: v })} label={tr('raja.cfg.late.label')} />
        </Setting>}
      </Panel>

      <Panel>
        <T v="h2" style={{ marginBottom: 10 }}>{tr('raja.wrong')}</T>
        {Object.entries(rules).map(([key, r]) => {
          const Icon = RULE_ICON[key];
          const on = cfg.wrongGuessRule === key;
          return (
            <Pressable key={key} onPress={() => { tap(); set({ wrongGuessRule: key }); }} style={[st.rule, on && st.ruleOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
              <View style={[st.ruleIcon, on && { backgroundColor: C.gold2 }]}><Icon size={18} color={on ? C.goldInk : C.gold2} /></View>
              <View style={{ flex: 1 }}>
                <T v="bold">{tr(`raja.wrong.${key}`, undefined, r.label)}</T>
                <T v="small">{tr(`raja.wrong.${key}.text`, undefined, r.description)}</T>
              </View>
            </Pressable>
          );
        })}
        {cfg.wrongGuessRule === 'penalty' && (
          <Setting title={tr('raja.cfg.penalty')} hint={tr('raja.cfg.penalty.text')}>
            <Stepper label={tr('raja.cfg.penalty')} value={cfg.penaltyAmount} min={0} max={5000} step={50} format={money} onChange={(v) => set({ penaltyAmount: v })} />
          </Setting>
        )}
        <Setting title={tr('raja.cfg.misses')} hint={tr('raja.cfg.misses.text')}>
          <Stepper label={tr('raja.cfg.misses')} value={cfg.maxMissesPerTurn} min={0} max={limits.maxMisses} format={(v) => (v ? v : tr('common.off'))} onChange={(v) => set({ maxMissesPerTurn: v })} />
        </Setting>
      </Panel>

      <Panel>
        <T v="h2">{tr('raja.cfg.timer')}</T>
        <T v="small" style={{ marginVertical: 6 }}>{tr('raja.cfg.timer.text')}</T>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {TIMERS.map((s) => <Chip key={s} label={s ? tr('common.sec', { n: s }) : tr('common.off')} on={cfg.turnSeconds === s} onPress={() => set({ turnSeconds: s })} />)}
        </Row>
      </Panel>

      <Sheet open={styling !== null} onClose={() => setStyling(null)} title={cfg.roles[styling]?.name ?? ''}>
        {styling !== null && cfg.roles[styling] && (
          <>
            <View style={{ alignItems: 'center' }}><RoleCard role={cfg.roles[styling]} rank={styling + 1} size="md" /></View>
            <T v="label">{tr('raja.cfg.icon')}</T>
            <View style={st.swatches}>
              {icons.map((ic) => {
                const on = cfg.roles[styling].icon === ic;
                return (
                  <Pressable key={ic} onPress={() => { tap(); setRole(styling, { icon: ic }); }} style={[st.swatch, on && { backgroundColor: C.gold2, borderColor: C.gold2 }]} accessibilityLabel={ic}>
                    <RoleIcon icon={ic} size={22} color={on ? C.goldInk : C.text} />
                  </Pressable>
                );
              })}
            </View>
            <T v="label">{tr('raja.cfg.colour')}</T>
            <View style={st.swatches}>
              {colors.map((c) => (
                <Pressable key={c} onPress={() => { tap(); setRole(styling, { color: c }); }} style={[st.swatch, { backgroundColor: PALETTE[c]?.main }, cfg.roles[styling].color === c && { borderColor: '#fff', borderWidth: 3 }]} accessibilityLabel={c} />
              ))}
            </View>
            <Btn title={tr('common.done')} onPress={() => setStyling(null)} />
          </>
        )}
      </Sheet>
    </View>
  );
}

function Setting({ title, hint, children }) {
  return (
    <View style={st.setting}>
      <View style={{ flex: 1 }}>
        <T v="bold">{title}</T>
        <T v="small">{hint}</T>
      </View>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  role: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
  name: { height: 40, borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.well, paddingHorizontal: 10, color: C.text, fontFamily: F.uiBold, fontSize: 15 },
  amountBox: { flexDirection: 'row', alignItems: 'center', height: 38, borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.well, paddingHorizontal: 10 },
  rupee: { color: C.gold2, fontFamily: F.num, fontSize: 17, marginRight: 4 },
  amount: { flex: 1, color: C.text, fontFamily: F.num, fontSize: 17, paddingVertical: 0 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line },
  rule: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: C.line, marginBottom: 8, backgroundColor: 'rgba(10,4,26,0.3)' },
  ruleOn: { borderColor: C.gold, backgroundColor: 'rgba(233,185,73,0.12)' },
  ruleIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(233,185,73,0.15)' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent', backgroundColor: 'rgba(78,42,145,0.6)' },
});
