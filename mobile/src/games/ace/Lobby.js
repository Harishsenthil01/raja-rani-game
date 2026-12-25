import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Check, CircleHelp, Copy, Crown, LogOut, Play, Share2, SlidersHorizontal, UserMinus, UserPlus } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn, Header, IconBtn, Link, Page, Panel, Row, Sheet, T } from '../../kit';
import { MicButton, SoundButton, TalkBadge } from '../../kit/Voice';
import Fit from '../../lib/Fit';
import { fail, success, tap } from '../../lib/haptics';
import { useToast } from '../../state/toast';
import { Inlay } from './Deco';
import Suit from './Suit';
import { HowSheet, LeaveSheet } from './Sheets';
import { ruleLabels } from './labels';
import { useAce } from './state';
import { CLUB, IVORY, suitInk } from './theme';
import { MissingTag } from '../../platform/missing/Missing';
import { tr } from '../../platform/language';

const { c, f } = CLUB;

export default function Lobby({ table }) {
  const { send, connected } = useAce();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // 'leave' or 'how'
  const [removing, setRemoving] = useState(null);
  const { players, config, me, hostId, code, minPlayers } = table;
  const isHost = hostId === me;
  const host = players.find((p) => p.userId === hostId)?.username ?? tr('common.host.the');
  const self = players.find((p) => p.userId === me);
  const short = minPlayers - players.length;
  const free = Math.max(0, config.maxPlayers - players.length);
  const ready = players.filter((p) => p.ready).length;

  const run = async (event, payload) => {
    setBusy(true);
    try {
      await send(event, payload);
      success();
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    success();
    toast(tr('common.copied', { code }), 'success');
  };
  const share = () => Share.share({ message: tr('common.share', { game: tr('common.game.ace'), code }) }).catch(() => {});

  return (
    <Page
      header={<Header title={tr('common.lobby')} warn={!connected} sub={!connected ? tr('common.offline.short') : isHost ? tr('common.host.you') : tr('common.host.other', { host })} onBack={() => router.dismissTo('/ace')} right={<Row gap={8}><SoundButton size={42} /><IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setOpen('how')} /><IconBtn icon={LogOut} label={tr('common.leaveRoom')} onPress={() => setOpen('leave')} /></Row>} />}
      footer={isHost ? (
        <>
          <T v="small" style={{ textAlign: 'center' }}>{short > 0 ? tr('common.lobby.short', { n: short }) : ready === players.length ? tr('common.lobby.allReady') : tr('common.lobby.someReady', { ready, n: players.length })}</T>
          <Btn title={tr('common.lobby.start')} icon={Play} size="lg" disabled={short > 0} loading={busy} onPress={() => run('ace:start')} style={{ marginBottom: 5 }} />
        </>
      ) : (
        <>
          <T v="small" style={{ textAlign: 'center' }}>{self?.ready ? tr('common.lobby.waitHost', { host }) : tr('common.lobby.tell')}</T>
          <Btn title={self?.ready ? tr('common.ready') : tr('common.ready.me')} icon={self?.ready ? Check : undefined} variant={self?.ready ? 'second' : 'primary'} size="lg" loading={busy} onPress={() => run('ace:ready', { ready: !self?.ready })} style={{ marginBottom: 5 }} />
        </>
      )}
    >
      <Panel tone="strong" style={{ alignItems: 'center', gap: 10, marginTop: 6 }}>
        <Inlay back="#0d3829" />
        <T v="bold">{tr('common.lobby.code')}</T>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={tr('common.copy.label', { code: code.split('').join(' ') })} style={s.code}>
          {code.split('').map((ch, i) => (
            <View key={i} style={[s.char, { transform: [{ rotate: `${(i - 2.5) * 2.2}deg` }, { translateY: Math.abs(i - 2.5) * 2.4 }] }]}>
              <Text style={[s.charText, { color: suitInk('SHCD'[i % 4]) }]} allowFontScaling={false}>{ch}</Text>
              <Suit suit={'SHCD'[i % 4]} size={12} />
            </View>
          ))}
        </Pressable>
        <Row style={{ alignSelf: 'stretch', marginBottom: 4 }}>
          <Btn title={tr('common.copy')} icon={Copy} variant="second" flex onPress={copy} />
          <Btn title={tr('common.invite')} icon={Share2} flex onPress={share} />
        </Row>
      </Panel>

      <Panel style={{ gap: 4 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2">{tr('common.players.title')}</T>
          <Text style={{ fontFamily: f.num, fontSize: 18, color: c.gold }}>{tr('common.of', { n: players.length, max: config.maxPlayers })}</Text>
        </Row>
        <T v="small" style={{ marginBottom: 3 }}>{tr('common.lobby.order')}</T>
        {players.map((p, i) => (
          <View key={p.userId} style={s.player}>
            <Text style={s.no}>{i + 1}</Text>
            <Avatar name={p.username} size={40} online={p.online} />
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 96, minWidth: 0 }}>
              <Fit style={{ fontFamily: f.uiBold, fontSize: 16, lineHeight: 21, color: c.text }}>{p.username}</Fit>
              <Row gap={7}>
                {p.ready ? <Row gap={3}><Check size={13} color={c.good} strokeWidth={3.4} /><Text style={[s.tag, { color: c.good }]}>{tr('common.ready')}</Text></Row> : !p.missing && <Text style={s.tag}>{tr('common.ready.not')}</Text>}
                {p.userId === hostId && <Row gap={3}><Crown size={13} color={c.gold} strokeWidth={2.4} /><Text style={[s.tag, { color: c.gold }]}>{tr('common.host')}</Text></Row>}
                {p.missing ? <MissingTag missing={p.missing} style={s.tag} /> : !p.online && <Text style={[s.tag, { color: c.bad }]}>{tr('common.offline.tag')}</Text>}
              </Row>
            </View>
            {p.userId === me ? <MicButton room={table} size={40} compact={p.username.length > 11} style={{ marginLeft: 'auto' }} /> : <TalkBadge userId={p.userId} size={26} label />}
            {isHost && p.userId !== me && <IconBtn icon={UserMinus} size={36} label={tr('common.remove.name', { name: p.username })} onPress={() => setRemoving(p)} />}
          </View>
        ))}
        {free > 0 && (
          <Pressable onPress={() => { tap(); share(); }} style={({ pressed }) => [s.empty, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={tr('common.seats.invite', { seats: tr('common.seats', { n: free }) })}>
            <UserPlus size={17} color={c.muted} strokeWidth={2.3} />
            <T v="muted">{tr('common.seats', { n: free })}</T>
            <Text style={{ fontFamily: f.uiBold, fontSize: 14, color: c.link }}>{tr('common.invite')}</Text>
          </Pressable>
        )}
      </Panel>

      <Panel>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2">{tr('common.rules')}</T>
          {isHost && <Link title={tr('common.change')} icon={SlidersHorizontal} onPress={() => router.push(`/ace/create?room=${code}`)} />}
        </Row>
        <View style={s.rules}>{ruleLabels(config).map((label) => <View key={label} style={s.rule}><Text style={s.ruleText}>{label}</Text></View>)}</View>
      </Panel>

      <HowSheet open={open === 'how'} onClose={() => setOpen(null)} />
      <LeaveSheet open={open === 'leave'} onClose={() => setOpen(null)} table={table} />
      <Sheet open={!!removing} onClose={() => setRemoving(null)} title={tr('common.remove.ask', { name: removing?.username ?? '' })}>
        <T v="muted">{tr('common.remove.text')}</T>
        <Row>
          <Btn title={tr('common.keep')} variant="second" flex onPress={() => setRemoving(null)} />
          <Btn title={tr('common.remove')} variant="danger" flex onPress={() => { const { userId } = removing; setRemoving(null); run('ace:kick', { userId }); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

const s = StyleSheet.create({
  code: { flexDirection: 'row', gap: 5, paddingTop: 4, paddingBottom: 10, maxWidth: '100%' },
  char: { width: 44, flexShrink: 1, height: 62, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: IVORY, boxShadow: '0px 3px 7px rgba(0,0,0,0.45)' },
  charText: { fontFamily: f.display, fontSize: 30, lineHeight: 37 },
  player: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: c.line },
  no: { width: 17, fontFamily: f.display, fontSize: 18, lineHeight: 24, color: c.faint, textAlign: 'center' },
  tag: { fontFamily: f.uiSemi, fontSize: 13, lineHeight: 17, color: c.muted },
  empty: { flexDirection: 'row', gap: 8, height: 50, marginTop: 8, borderRadius: 9, borderWidth: 1.4, borderStyle: 'dashed', borderColor: c.line2, alignItems: 'center', justifyContent: 'center' },
  rules: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  rule: { paddingHorizontal: 11, minHeight: 31, borderRadius: 6, backgroundColor: c.well, borderWidth: 1, borderColor: c.line2, justifyContent: 'center' },
  ruleText: { fontFamily: f.uiSemi, fontSize: 13.5, lineHeight: 18, color: c.text },
});
