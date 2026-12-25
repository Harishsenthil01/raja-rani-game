import { useCallback, useMemo, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Plus, Search, WifiOff } from 'lucide-react-native';
import { formatName } from '../../../games/cricket/figures';
import { FORMATS } from '../../../games/cricket/local/formats';
import { ORIGINALS, cardOf } from '../../../games/cricket/local/players';
import CardGrid from '../../../games/wwe/CardGrid';
import { CreditsButton } from '../../../games/wwe/CreditsPage';
import Viewer from '../../../games/wwe/Viewer';
import { Btn, Chip, Empty, Header, Notice, Page, Row, T } from '../../../kit';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime } from '../../../lib/format';
import { tap } from '../../../lib/haptics';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

const APP = { players: ORIGINALS.map((p) => ({ ...p, id: p.no, enabled: true })), admin: false, most: 150 }; // before this phone has ever been online
const isOff = (p) => !p.enabled || FORMATS.every((f) => !p[f.key]?.enabled);

/** All the cricketers, to look at. An admin (ADMIN_USERS on the server) can also add, change and switch them off. */
export default function Players() {
  useLanguage();
  const [data, setData] = useState(APP);
  const [show, setShow] = useState('all'); // all | ipl | odi | off
  const [find, setFind] = useState('');
  const [view, setView] = useState(null);
  useFocusEffect(useCallback(() => { cachedApi('/cricket/players').then((d) => d.players && setData(d)).catch(() => {}); }, []));
  const { players, admin, most, offlineAt } = data;

  // Every card is made once for each choice at the top, so that typing in the search box only leaves some of them out.
  const all = useMemo(() => players.filter((p) => (show === 'off' ? isOff(p) : show === 'all' || p[show])).map((p) => ({ player: p, card: cardOf(p, show === 'ipl' || show === 'odi' ? show : p.ipl ? 'ipl' : 'odi') })), [players, show]);
  const cards = useMemo(() => {
    const q = find.trim().toLowerCase();
    return q ? all.filter(({ player: p }) => [p.name, p.country, p.ipl?.team].some((x) => x?.toLowerCase().includes(q))) : all;
  }, [all, find]);
  const press = useCallback(({ player }, index) => { tap(); if (admin) router.push(`/cricket/player/${player.id}`); else setView(index); }, [admin]);
  const full = players.length >= most;
  return (
    <Page
      scroll={false}
      maxWidth={860}
      header={<Header title={tr('cricket.manager')} sub={tr('cricket.players.sub', { n: players.length, most })} right={<CreditsButton base="/cricket" />} />}
      footer={admin && (
        <>
          {full && <T v="small" style={{ textAlign: 'center' }}>{tr('cricket.players.full', { most })}</T>}
          <Btn title={tr('cricket.players.add')} icon={Plus} disabled={full} onPress={() => router.push('/cricket/player/new')} />
        </>
      )}
    >
      <CardGrid
        items={cards}
        keyOf={(x) => x.player.id}
        cardOf={(x) => x.card}
        find={{ value: find, onChange: setFind, label: tr('cricket.players.find') }}
        above={(
          <>
            {offlineAt && <Notice icon={WifiOff} title={tr('common.offline')} text={tr('common.offline.saved', { date: dateTime(offlineAt) })} />}
            {admin && <T v="muted">{tr('cricket.players.admin')}</T>}
            <Row gap={8}>
              {[['all', tr('cricket.players.all')], ...FORMATS.map((f) => [f.key, formatName(f.key, true)]), ...(admin ? [['off', tr('cricket.players.off')]] : [])].map(([id, label]) => <Chip key={id} even label={label} on={show === id} onPress={() => setShow(id)} />)}
            </Row>
          </>
        )}
        empty={<Empty icon={Search} title={find.trim() ? tr('cricket.players.none', { name: find.trim() }) : tr('cricket.players.noneOff')} />}
        onPress={press}
        labelOf={({ player }) => (isOff(player) ? tr('wwe.one.offLabel', { name: player.name }) : player.name)}
        isDim={({ player }) => isOff(player)}
      />
      <Viewer cards={cards.map((x) => x.card)} attributes={FORMATS[0].attributes} start={view} onClose={() => setView(null)} />
    </Page>
  );
}
