import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useRoom } from '../state/room.jsx';
import { useToast } from '../state/toast.jsx';
import { Avatar, CodeInput, TopBar } from '../components/ui.jsx';

const STATUS = { lobby: 'Waiting in the lobby', playing: 'Game in progress', round_end: 'Between rounds', finished: 'Just finished a game' };

export default function JoinRoom() {
  const params = useParams();
  const [code, setCode] = useState((params.code ?? '').toUpperCase().slice(0, 6));
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { emit } = useRoom();
  const toast = useToast();
  const nav = useNavigate();

  useEffect(() => {
    setInfo(null);
    setError('');
    if (code.length !== 6) return undefined;
    let live = true;
    api(`/rooms/${code}`)
      .then((r) => {
        if (!live) return;
        if (r.member) nav(`/room/${r.code}`, { replace: true });
        else setInfo(r);
      })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [code, nav]);

  const join = async () => {
    setBusy(true);
    try {
      await emit('room:join', { code });
      nav(`/room/${code}`, { replace: true });
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <TopBar title="Join a room" back="/" />
      <main className="stack join">
        <p className="lead">Enter the 6-character Room ID your host shared.</p>
        <CodeInput value={code} onChange={setCode} autoFocus={!params.code} />
        {error && <p className="form__error" role="alert">{error}</p>}
        {info && (
          <section className="panel room-preview">
            <Avatar name={info.hostName ?? '?'} size={48} />
            <div>
              <b>{info.hostName}’s room</b>
              <small>{STATUS[info.status]}</small>
              <span className="room-preview__count"><Users size={14} /> {info.players} / {info.maxPlayers} players</span>
            </div>
          </section>
        )}
        {info && !info.joinable && <p className="form__error">{info.reason}</p>}
        <button type="button" className="btn btn--gold btn--block btn--lg" disabled={!info?.joinable || busy} onClick={join}>
          {busy ? 'Joining…' : 'Join room'}
        </button>
      </main>
    </div>
  );
}
