import { useEffect, useRef, useState } from 'react';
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
import Fill, { Sizes } from './Fill';
import { Tape } from './Paper';
import { Status } from './People';
import { HowSheet, LeaveSheet } from './Sheets';
import { useRoomSheet } from './fillIn';
import { ruleLabels } from './labels';
import { useBingo } from './state';
import { INK, NOTE, PAPER } from './theme';
import { MissingTag } from '../../platform/missing/Missing';
import { tr } from '../../platform/language';

const { c, f } = PAPER;

/** The waiting room: everybody fills in their sheet and gets ready, and then the host can start. */
export default function Lobby({ table }) {
  const { send, game, connected, saveRules } = useBingo();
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
  const everybody = ready === players.length;
  const sheet = useRoomSheet(table);
  const { mode } = sheet;

  // Somebody who had begun a sheet should know why it is empty again.
  const size = useRef(mode.id);
  useEffect(() => {
    if (size.current !== mode.id && !isHost) toast(tr('bingo.fill.size.changed', { size: mode.size }));
    size.current = mode.id;
  }, [mode.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const resize = (id) => {
    const next = { ...config, mode: id };
    saveRules(next);
    run('bingo:config', { config: next });
  };
  const share = () => Share.share({ message: tr('common.share', { game: tr('common.game.bingo'), code }) }).catch(() => {});

  // The host needs the code first. Whoever has joined with it needs their sheet first.
  const invite = (
    <Panel tone="strong" style={{ alignItems: 'center', gap: 10, marginTop: 6 }}>
      <Tape w={80} turn={-4} style={{ top: -12, left: 22 }} />
      <T v="bold">{tr('common.lobby.code')}</T>
      <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={tr('common.copy.label', { code: code.split('').join(' ') })} style={s.code}>
        {code.split('').map((ch, i) => <View key={i} style={[s.char, { transform: [{ rotate: `${((i * 5) % 7) - 3}deg` }] }]}><Text style={s.charText}>{ch}</Text></View>)}
      </Pressable>
      <Row style={{ alignSelf: 'stretch', marginBottom: 4 }}>
        <Btn title={tr('common.copy')} icon={Copy} variant="second" flex onPress={copy} />
        <Btn title={tr('common.invite')} icon={Share2} flex onPress={share} />
      </Row>
    </Panel>
  );
  const mine = (
    <Panel>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="h2">{tr('bingo.sheet', { you: true })}</T>
        <Text style={{ fontFamily: f.num, fontSize: 17, color: c.muted }}>{mode.size} × {mode.size}</Text>
      </Row>
      {!self?.ready && (isHost
        ? <View style={{ gap: 7 }}><Sizes value={mode.id} modes={game?.modes} onChange={resize} /><T v="small">{tr('bingo.fill.size.lines', mode)} {tr('bingo.fill.size.host')}</T></View>
        : <T v="small">{tr('bingo.fill.size.other', { host, ...mode })}</T>)}
      <Fill sheet={sheet} locked={Boolean(self?.ready)} onChange={() => run('bingo:ready', { ready: false, mode: mode.id })} />
    </Panel>
  );

  return (
    <Page
      header={<Header title={config.name || tr('bingo.lobby')} warn={!connected} sub={!connected ? tr('common.offline.short') : isHost ? tr('common.host.you') : tr('common.host.other', { host })} onBack={() => router.dismissTo('/bingo')} right={<Row gap={8}><SoundButton size={42} /><IconBtn icon={CircleHelp} label={tr('common.how')} onPress={() => setOpen('how')} /><IconBtn icon={LogOut} label={tr('common.leaveRoom')} onPress={() => setOpen('leave')} /></Row>} />}
      footer={(
        <>
          <T v="small" style={{ textAlign: 'center' }}>{!self?.ready ? tr(sheet.full ? 'bingo.fill.confirm' : 'bingo.fill.first') : short > 0 ? tr('common.lobby.short', { n: short }) : !everybody ? tr('bingo.fill.some', { ready, n: players.length }) : isHost ? tr('common.lobby.allReady') : tr('common.lobby.waitHost', { host })}</T>
          {!self?.ready ? <Btn title={tr('common.ready.me')} icon={Check} size="lg" disabled={!sheet.full} loading={busy} onPress={() => run('bingo:ready', { ready: true, mode: mode.id })} style={{ marginBottom: 5 }} />
            : isHost && <Btn title={tr('common.lobby.start')} icon={Play} size="lg" disabled={short > 0 || !everybody} loading={busy} onPress={() => run('bingo:start', { mode: mode.id })} style={{ marginBottom: 5 }} />}
        </>
      )}
    >
      {isHost && invite}
      {mine}

      <Panel style={{ gap: 4 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2">{tr('common.players.title')}</T>
          <Text style={{ fontFamily: f.num, fontSize: 17, color: c.muted }}>{tr('common.of', { n: players.length, max: config.maxPlayers })}</Text>
        </Row>
        <T v="small" style={{ marginBottom: 3 }}>{tr('bingo.lobby.order')}</T>
        {players.map((p, i) => (
          <View key={p.userId} style={s.player}>
            <Text style={s.no}>{i + 1}</Text>
            <Avatar name={p.username} size={40} online={p.online} />
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 96, minWidth: 0 }}>
              <Fit style={{ fontFamily: f.uiBold, fontSize: 16, lineHeight: 21, color: INK }} min={0.5}>{p.username}</Fit>
              <Row gap={7}>
                <Status ready={p.ready} />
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

      {!isHost && invite}

      <Panel>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="h2">{tr('common.rules')}</T>
          {isHost && <Link title={tr('common.change')} icon={SlidersHorizontal} onPress={() => router.push(`/bingo/create?room=${code}`)} />}
        </Row>
        <View style={s.rules}>{ruleLabels(config, game).map((label) => <View key={label} style={s.rule}><Text style={s.ruleText}>{label}</Text></View>)}</View>
      </Panel>

      <HowSheet open={open === 'how'} onClose={() => setOpen(null)} />
      <LeaveSheet open={open === 'leave'} onClose={() => setOpen(null)} table={table} />
      <Sheet open={!!removing} onClose={() => setRemoving(null)} title={tr('common.remove.ask', { name: removing?.username ?? '' })}>
        <T v="muted">{tr('common.remove.text')}</T>
        <Row>
          <Btn title={tr('common.keep')} variant="second" flex onPress={() => setRemoving(null)} />
          <Btn title={tr('common.remove')} variant="danger" flex onPress={() => { const { userId } = removing; setRemoving(null); run('bingo:kick', { userId }); }} />
        </Row>
      </Sheet>
    </Page>
  );
}

const s = StyleSheet.create({
  code: { flexDirection: 'row', gap: 6, paddingVertical: 4, maxWidth: '100%' },
  char: { width: 43, flexShrink: 1, height: 53, borderRadius: 4, borderBottomRightRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: NOTE, borderWidth: 1.6, borderColor: INK, boxShadow: '1px 3px 4px rgba(43,42,90,0.25)' },
  charText: { fontFamily: f.display, fontSize: 32, lineHeight: 42, color: INK },
  player: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6, paddingVertical: 9, borderBottomWidth: 1.5, borderBottomColor: '#cfe0ee' },
  no: { width: 17, fontFamily: f.display, fontSize: 19, lineHeight: 25, color: c.faint, textAlign: 'center' },
  tag: { fontFamily: f.uiSemi, fontSize: 13, lineHeight: 17, color: c.muted },
  empty: { flexDirection: 'row', gap: 8, height: 50, marginTop: 8, borderRadius: 11, borderWidth: 1.8, borderStyle: 'dashed', borderColor: 'rgba(43,42,90,0.35)', alignItems: 'center', justifyContent: 'center' },
  rules: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  rule: { paddingHorizontal: 10, minHeight: 31, borderRadius: 7, borderTopRightRadius: 3, backgroundColor: '#ffffff', borderWidth: 1.4, borderColor: 'rgba(43,42,90,0.4)', justifyContent: 'center' },
  ruleText: { fontFamily: f.uiSemi, fontSize: 13.5, lineHeight: 18, color: INK },
});
