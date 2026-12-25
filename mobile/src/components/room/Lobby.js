import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Copy, Crown, Play, Settings2, Share2, UserMinus, Users } from 'lucide-react-native';
import Text from '../../lib/Text';
import { useRoom } from '../../state/room';
import { useAuth } from '../../state/auth';
import { useToast } from '../../state/toast';
import { Avatar, Btn, Header, IconBtn, Page, Panel, Row, T } from '../ui';
import { RoleChip } from '../RoleCard';
import LeaveButton from './LeaveButton';
import { HowButton } from '../../games/raja-rani/HowTo';
import { MicButton, SoundButton, TalkBadge } from '../Voice';
import Fit from '../../lib/Fit';
import { money } from '../../lib/format';
import { C, F } from '../../lib/theme';
import { fail, success } from '../../lib/haptics';
import { MissingTag } from '../../platform/missing/Missing';
import { tr } from '../../platform/language';

export default function Lobby({ room }) {
  const { emit, connected } = useRoom();
  const { meta, server } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const isHost = room.hostId === room.me;
  const seated = room.players.filter((p) => !p.left);
  const cfg = room.config;
  const enough = seated.length >= 3;
  const webLink = /^https?:\/\//.test(server) ? `${server}/join/${room.code}` : null;
  const invite = [tr('raja.lobby.invite', { code: room.code }), webLink && tr('raja.lobby.invite.web', { link: webLink })].filter(Boolean).join('\n');

  const copy = async () => {
    await Clipboard.setStringAsync(room.code);
    success();
    toast(tr('raja.lobby.copied', { code: room.code }), 'success');
  };
  const share = () => Share.share({ message: invite }).catch(() => {});
  const start = async () => {
    setBusy(true);
    try {
      await emit('game:start');
      success();
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const ruleLabel = tr(`raja.wrong.${cfg.wrongGuessRule}`, undefined, meta?.rules?.[cfg.wrongGuessRule]?.label ?? cfg.wrongGuessRule);

  return (
    <Page
      header={<Header title={tr('common.lobby')} warn={!connected} sub={connected ? tr('raja.lobby.count', { n: seated.length, max: cfg.maxPlayers }) : tr('common.offline.short')} onBack={() => router.dismissTo('/home')} right={<Row gap={6}><HowButton /><LeaveButton room={room} /></Row>} />}
      footer={isHost ? (
        <>
          <T v="small" style={{ textAlign: 'center' }}>{enough ? tr('raja.lobby.enough', { players: tr('common.players', { n: seated.length }) }) : tr('raja.lobby.need', { n: 3 - seated.length })}</T>
          <Btn title={tr('raja.lobby.start', { players: tr('common.players', { n: seated.length }) })} icon={Play} size="lg" disabled={!enough} loading={busy} onPress={start} />
        </>
      ) : (
        <View style={s.waiting}><Text style={s.waitingText}>{tr('raja.lobby.wait', { host: room.players.find((p) => p.userId === room.hostId)?.username ?? tr('common.host.the') })}</Text></View>
      )}
    >
      <Panel crest tone="royal" style={{ alignItems: 'center', gap: 12 }}>
        <T v="label" style={{ marginTop: 8 }}>{tr('raja.lobby.id')}</T>
        <Pressable onPress={copy} style={s.code} accessibilityLabel={tr('raja.lobby.id.label', { code: room.code })}>
          {room.code.split('').map((c, i) => (
            <View key={i} style={s.codeBox}><Text style={s.codeChar}>{c}</Text></View>
          ))}
        </Pressable>
        <Row style={{ width: 236 }}>
          <Btn title={tr('common.copy')} icon={Copy} variant="violet" size="sm" flex onPress={copy} />
          <Btn title={tr('common.invite')} icon={Share2} size="sm" flex onPress={share} />
        </Row>
      </Panel>

      <Panel>
        <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <Row gap={8}><Users size={18} color={C.gold2} /><T v="h2">{tr('common.players.title')}</T></Row>
          <Row gap={8}>
            <SoundButton />
            <T v="num" style={{ fontSize: 18 }}>{seated.length}/{cfg.maxPlayers}</T>
          </Row>
        </Row>
        {seated.map((p) => (
          <View key={p.userId} style={[s.player, p.userId === room.me && s.me]}>
            <View>
              <Avatar name={p.username} size={40} online={p.online} missing={p.missing} />
              <TalkBadge userId={p.userId} style={{ position: 'absolute', top: -6, left: -8 }} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Fit style={s.name} min={0.5}>{p.username}</Fit>
              <View style={s.status}>
                {p.missing ? <MissingTag missing={p.missing} style={s.statusText} /> : (
                  <>
                    <View style={[s.statusDot, { backgroundColor: p.online ? C.good : C.faint }]} />
                    <Text style={[s.statusText, { color: p.online ? C.good : C.faint }]}>{p.online ? tr('raja.lobby.online') : tr('common.offline.tag')}</Text>
                  </>
                )}
                {p.userId === room.me && <View style={s.you}><Text style={s.youText}>{tr('common.you')}</Text></View>}
                {p.userId === room.hostId && <View style={s.host}><Crown size={10} color={C.goldInk} /><Text style={s.hostText}>{tr('common.host')}</Text></View>}
              </View>
            </View>
            {p.userId === room.me && <MicButton room={room} size={38} />}
            {isHost && p.userId !== room.me && (
              <IconBtn icon={UserMinus} size={34} color={C.bad} label={tr('common.remove.name', { name: p.username })} onPress={() => emit('room:kick', { userId: p.userId }).catch((e) => toast(e.message, 'error'))} />
            )}
          </View>
        ))}
        {Array.from({ length: Math.max(0, cfg.maxPlayers - seated.length) }, (_, i) => (
          <View key={i} style={s.empty}><View style={s.emptyDot} /><T v="small">{tr('raja.lobby.empty')}</T></View>
        ))}
      </Panel>

      <Panel>
        <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <T v="h2">{tr('raja.lobby.settings')}</T>
          {isHost && <Btn title={tr('raja.lobby.edit')} icon={Settings2} size="sm" variant="ghost" onPress={() => router.push('/room-settings')} />}
        </Row>
        <View style={s.chips}>
          {cfg.roles.filter((r) => r.enabled).map((r) => (
            <View key={r.id} style={s.chipRow}>
              <RoleChip role={r} small />
              <Text style={s.amount}>{money(r.amount)}</Text>
            </View>
          ))}
        </View>
        <T v="small" style={{ marginTop: 10 }}>{[tr('common.rounds', { n: cfg.rounds }), tr('raja.lobby.rule', { rule: ruleLabel }), cfg.turnSeconds ? tr('common.turns', { n: cfg.turnSeconds }) : tr('raja.lobby.noTimer'), cfg.allowLateJoin && tr('raja.lobby.late')].filter(Boolean).join(' · ')}</T>
      </Panel>
    </Page>
  );
}

const s = StyleSheet.create({
  code: { flexDirection: 'row', gap: 6, maxWidth: '100%' },
  codeBox: { width: 44, flexShrink: 1, height: 56, borderRadius: 12, backgroundColor: 'rgba(10,4,26,0.6)', borderWidth: 1, borderColor: 'rgba(233,185,73,0.5)', alignItems: 'center', justifyContent: 'center' },
  codeChar: { fontFamily: F.displayX, fontSize: 28, color: C.gold2 },
  player: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 10, paddingRight: 8, minHeight: 62, borderRadius: 16, marginTop: 6, backgroundColor: 'rgba(10,4,26,0.35)', borderWidth: 1, borderColor: C.line },
  me: { borderColor: 'rgba(233,185,73,0.4)' },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontFamily: F.uiX, fontSize: 15.5, color: C.text },
  you: { paddingHorizontal: 5, paddingVertical: 0, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(233,185,73,0.6)' },
  youText: { fontFamily: F.num, fontSize: 10.5, letterSpacing: 1, textTransform: 'uppercase', color: C.gold2 },
  host: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, backgroundColor: C.gold2 },
  hostText: { fontFamily: F.num, fontSize: 10.5, letterSpacing: 1, textTransform: 'uppercase', color: C.goldInk },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 3 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontFamily: F.uiSemi, fontSize: 12.5 },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, marginTop: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2 },
  emptyDot: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8, borderRadius: 99, backgroundColor: 'rgba(10,4,26,0.4)' },
  amount: { fontFamily: F.num, fontSize: 15, color: C.gold2 },
  waiting: { height: 54, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(30,12,64,0.6)' },
  waitingText: { fontFamily: F.uiSemi, fontSize: 14, color: C.muted },
});
