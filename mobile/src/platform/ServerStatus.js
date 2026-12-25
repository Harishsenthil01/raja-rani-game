import { ActivityIndicator, View } from 'react-native';
import * as Network from 'expo-network';
import { Globe, Laptop, Radar, RefreshCw, Settings2, Wifi, WifiOff } from 'lucide-react-native';
import Text from '../lib/Text';
import { isLanAddress } from '../lib/discover';
import { showServer } from '../lib/api';
import { useAuth } from '../state/auth';
import { Btn, Panel, Row, T, useKit } from '../kit';
import { tr } from './language';

const host = (url) => String(url || '').replace(/^https?:\/\//, '');

/** "Looking for the game server on your Wi-Fi…" with a progress bar. */
export function ServerSearching() {
  const k = useKit();
  const { searchProgress } = useAuth();
  return (
    <Panel style={{ alignItems: 'center' }}>
      <Radar size={30} color={k.c.accent} />
      <T v="h2" style={{ textAlign: 'center' }}>{tr('account.server.find')}</T>
      <T v="muted" style={{ textAlign: 'center' }}>{tr('account.server.find.text')}</T>
      <View style={{ alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: k.c.well, overflow: 'hidden' }}>
        <View style={{ height: 6, backgroundColor: k.c.accent, width: `${Math.max(4, Math.round(searchProgress * 100))}%` }} />
      </View>
      <ActivityIndicator color={k.c.accent} />
    </Panel>
  );
}

const LAN_STEPS = [
  { icon: Laptop, text: 'account.server.step.on' },
  { icon: Wifi, text: 'account.server.step.wifi' },
  { icon: Settings2, text: 'account.server.step.anywhere' },
];

/** What to do when online play can't start: no server set up, no internet, or the server isn't answering. */
export function ServerDown({ onEdit, compact }) {
  const k = useKit();
  const { server, reach, reconnect, searchWifi, searchResult } = useAuth();
  const net = Network.useNetworkState();
  if (reach === 'searching') return <ServerSearching />;
  if (reach === 'waking') {
    return (
      <Panel style={{ alignItems: 'center' }}>
        <ActivityIndicator color={k.c.accent} size="large" />
        <T v="h2" style={{ textAlign: 'center' }}>{tr('account.server.wake')}</T>
        <T v="muted" style={{ textAlign: 'center' }}>{tr('account.server.wake.text')}</T>
      </Panel>
    );
  }
  const lan = showServer && isLanAddress(server);
  const noInternet = net.isConnected === false || (net.isInternetReachable === false && !lan);
  const notSetUp = !server;
  const title = noInternet ? tr('common.offline') : tr(notSetUp ? 'account.server.unset' : 'account.server.down');
  const text = noInternet
    ? tr('account.server.net')
    : notSetUp
      ? tr('account.server.unset.text')
      : searchResult === 'no-wifi' ? tr('account.server.noWifi')
        : searchResult === 'not-found' ? tr('account.server.notFound')
          : lan ? null : tr('account.server.down.text');
  const Icon = noInternet ? WifiOff : Globe;
  return (
    <Panel>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Icon size={30} color={k.c.bad} />
        <T v="h2" style={{ textAlign: 'center' }}>{title}</T>
        {text ? <T v="muted" style={{ textAlign: 'center' }}>{text}</T> : null}
        {showServer && !!server && <Text style={{ fontFamily: k.f.numSemi, fontSize: 13, color: k.c.faint }} numberOfLines={1}>{tr('account.server.at', { address: host(server) })}</Text>}
      </View>
      {lan && !noInternet && !compact && LAN_STEPS.map(({ icon: Step, text: line }) => (
        <Row key={line}><Step size={17} color={k.c.accent} /><T v="small" style={{ flex: 1 }}>{tr(line)}</T></Row>
      ))}
      {lan && !noInternet && <Btn title={tr('account.server.search')} icon={Radar} variant="second" onPress={searchWifi} />}
      <Row>
        {!notSetUp && <Btn title={tr('common.again')} icon={RefreshCw} variant="ghost" flex onPress={reconnect} />}
        {showServer && <Btn title={tr(notSetUp ? 'account.server.enter' : 'account.server.edit')} icon={Settings2} variant="ghost" flex onPress={onEdit} />}
      </Row>
    </Panel>
  );
}
