import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Check, CircleHelp, Copy, Crown, LogOut, Play, Share2, SlidersHorizontal, UserMinus, UserPlus } from 'lucide-react-native';
import Text from '../../lib/Text';
import { Avatar, Btn, Header, IconBtn, Link, Page, Panel, Row, Sheet, T } from '../../kit';
import { MicButton, SoundButton, TalkBadge } from '../../kit/Voice';
import Fit from '../../lib/Fit';
import { fail, success, tap } from '../../lib/haptics';
import { useToast } from '../../state/toast';
import { HowSheet, LeaveSheet } from './Sheets';
import { ruleLabels } from './labels';
import { useWwe } from './state';
import { themed } from './skin';
import { MissingTag } from '../../platform/missing/Missing';
import { said } from '../../platform/language';

export default function Lobby({ table }) {
  const { gameId, base, c, f, s, tr } = useLook();
  const { send, game, connected } = useWwe();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [how, setHow] = useState(false);
  const [removing, setRemoving] = useState(null);
  const { players, config, me, hostId, code, minPlayers } = table;
  const isHost = hostId === me;
  const host = players.find((p) => p.userId === hostId)?.username ?? tr('common.host.the');
  const self = players.find((p) => p.userId === me);
  const seats = [...players].sort((a, b) => (b.userId === me) - (a.userId === me)); // you first, so your mic is always in view
  const short = minPlayers - players.length;
  const open = Math.max(0, config.maxPlayers - players.length);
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
  const share = () => Share.share({ message: tr('common.share', { game: tr(`common.game.${gameId}`), code }) }).catch(() => {});

  return (
    <Page
      header={<Header title={tr('wwe.lobby')} warn={!connected} sub={!connected ? tr('common.offline.short') : isHost ? tr('common.host.you') : tr('common.host.other', { host })} onBack={() => router.dismissTo(base)} right={<Row gap={8}><SoundButton size={42} /><IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setHow(true)} /><IconBtn icon={LogOut} label={tr('common.leaveRoom')} onPress={() => setLeaving(true)} /></Row>} />}
      footer={isHost ? (
        <>
          <T v="small" style={{ textAlign: 'center' }}>{short > 0 ? tr('common.lobby.short', { n: short }) : ready === players.length ? tr('common.lobby.allReady') : tr('common.lobby.someReady', { ready, n: players.length })}</T>
          <Btn title={tr('wwe.lobby.start')} icon={Play} size="lg" disabled={short > 0} loading={busy} onPress={() => run(`${gameId}:start`)} />
        </>
      ) : (
        <>
          <T v="small" style={{ textAlign: 'center' }}>{self?.ready ? tr('common.lobby.waitHost', { host }) : tr('common.lobby.tell')}</T>
          <Btn title={self?.ready ? tr('common.ready') : tr('common.ready.me')} icon={self?.ready ? Check : undefined} variant={self?.ready ? 'second' : 'primary'} size="lg" loading={busy} onPress={() => run(`${gameId}:ready`, { ready: !self?.ready })} />
        </>
      )}
    >
      <Panel tone="strong" style={{ alignItems: 'center', gap: 10 }}>
        <T v="muted">{tr('common.lobby.code')}</T>
        <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={tr('common.copy.label', { code: code.split('').join(' ') })} style={s.code}>
          {code.split('').map((ch, i) => <View key={i} style={s.char}><Text style={s.charText}>{ch}</Text></View>)}
        </Pressable>
        <Row style={{ alignSelf: 'stretch' }}>
          <Btn title={tr('common.copy')} icon={Copy} variant="second" flex onPress={copy} />
          <Btn title={tr('common.invite')} icon={Share2} flex onPress={share} />
        </Row>
      </Panel>

      <Panel>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2">{tr('common.players.title')}</T>
          <Text style={{ fontFamily: f.num, fontSize: 19, color: c.muted }}>{tr('wwe.card.of', { n: players.length, max: config.maxPlayers })}</Text>
        </Row>
        <View style={{ gap: 8 }}>
          {seats.map((p) => (
            <View key={p.userId} style={[s.player, p.ready && { borderColor: 'rgba(73,214,143,0.55)' }]}>
              <Avatar name={p.username} size={42} online={p.online} />
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 100, minWidth: 0 }}>
                <Fit style={{ fontFamily: f.uiBold, fontSize: 16, color: c.text }}>{p.username}</Fit>
                <Row gap={7}>
                  {p.ready ? <Row gap={3}><Check size={13} color={c.good} strokeWidth={3.4} /><Text style={[s.tag, { color: c.good }]}>{tr('common.ready')}</Text></Row> : !p.missing && <Text style={[s.tag, { color: c.faint }]}>{tr('common.ready.not')}</Text>}
                  {p.userId === hostId && <Row gap={3}><Crown size={13} color={c.gold} /><Text style={[s.tag, { color: c.gold }]}>{tr('common.host')}</Text></Row>}
                  {p.missing ? <MissingTag missing={p.missing} style={s.tag} /> : !p.online && <Text style={[s.tag, { color: c.bad }]}>{tr('common.offline.tag')}</Text>}
                </Row>
              </View>
              {p.userId === me ? <MicButton room={table} size={40} compact={p.username.length > 12} style={{ marginLeft: 'auto' }} /> : <TalkBadge userId={p.userId} size={26} label />}
              {isHost && p.userId !== me && <IconBtn icon={UserMinus} size={36} label={tr('common.remove.name', { name: p.username })} onPress={() => setRemoving(p)} />}
            </View>
          ))}
          {open > 0 && (
            <Pressable onPress={() => { tap(); share(); }} style={({ pressed }) => [s.empty, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={tr('common.seats.invite', { seats: tr('common.seats', { n: open }) })}>
              <UserPlus size={17} color={c.muted} strokeWidth={2.3} />
              <T v="muted">{tr('common.seats', { n: open })}</T>
              <Text style={{ fontFamily: f.uiBold, fontSize: 14, color: c.link }}>{tr('common.invite')}</Text>
            </Pressable>
          )}
        </View>
      </Panel>

      <Panel>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2" style={{ flex: 1 }} numberOfLines={2}>{said(table.set.name)}</T>
          {isHost && <Link title={tr('wwe.lobby.rules')} icon={SlidersHorizontal} onPress={() => router.push(`${base}/create?room=${code}`)} />}
        </Row>
        <View style={s.rules}>
          {ruleLabels(config, game, table.set.cards).map((label) => <View key={label} style={s.rule}><Text style={s.ruleText}>{label}</Text></View>)}
        </View>
      </Panel>

      <HowSheet open={how} onClose={() => setHow(false)} playing />
      <LeaveSheet open={leaving} onClose={() => setLeaving(false)} table={table} />
      <Sheet open={!!removing} onClose={() => setRemoving(null)} title={tr('common.remove.ask', { name: removing?.username ?? '' })}>
        <T v="muted">{tr('common.remove.text')}</T>
        <Row>
          <Btn title={tr('common.keep')} variant="second" flex onPress={() => setRemoving(null)} />
          <Btn title={tr('common.remove')} variant="danger" flex onPress={() => { const { userId } = removing; setRemoving(null); run(`${gameId}:kick`, { userId }); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

const useLook = themed((c, f) => ({
  code: { flexDirection: 'row', gap: 6, maxWidth: '100%' },
  char: { width: 44, flexShrink: 1, height: 56, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f6cf2f', borderBottomWidth: 4, borderBottomColor: '#b3850a' },
  charText: { fontFamily: f.card, fontSize: 34, lineHeight: 38, color: '#17120a' },
  player: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 11, rowGap: 6, padding: 9, borderRadius: 11, borderWidth: 1, borderColor: c.line, backgroundColor: c.well },
  tag: { fontFamily: f.uiSemi, fontSize: 12.5, color: c.muted },
  empty: { flexDirection: 'row', gap: 8, height: 50, borderRadius: 11, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  rules: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  rule: { paddingHorizontal: 10, height: 30, borderRadius: 6, backgroundColor: c.well, borderWidth: 1, borderColor: c.line, justifyContent: 'center' },
  ruleText: { fontFamily: f.uiSemi, fontSize: 13, color: c.text },
}));
