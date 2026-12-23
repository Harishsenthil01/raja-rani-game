import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, Check, Crown, Eye, EyeOff, Shuffle, Target, WifiOff, X } from 'lucide-react';
import RoleCard, { RoleChip } from './RoleCard.jsx';
import { TimerRing } from './ui.jsx';
import { roleStyle } from '../lib/roles.js';
import { hueFor, money } from '../lib/format.js';

const MOVE_KINDS = new Set(['correct', 'forced', 'wrong', 'giveup', 'timeout']);
const keyOf = (e) => `${e.at}-${e.kind}-${e.seekerId}-${e.accusedId}`;
const ARROW_MS = 650;
const DURATION = { correct: 1700, forced: 1700, giveup: 1700, timeout: 1700, wrong: 2100 };

/** Others sit on an arc from middle-left, over the top, to middle-right (clockwise from you). */
function seatAngles(n) {
  if (n === 1) return [270];
  if (n === 2) return [195, 345];
  return Array.from({ length: n }, (_, i) => 165 + (i * 210) / (n - 1));
}

/** Curved arrow path between two points, bowed toward the table centre. */
function arcPath(a, b, c, inset = 40) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const s = { x: a.x + (dx / len) * inset, y: a.y + (dy / len) * inset };
  const e = { x: b.x - (dx / len) * inset, y: b.y - (dy / len) * inset };
  const mid = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
  const ctrl = { x: mid.x + (c.x - mid.x) * 0.45, y: mid.y + (c.y - mid.y) * 0.45 };
  return `M ${s.x} ${s.y} Q ${ctrl.x} ${ctrl.y} ${e.x} ${e.y}`;
}

const SIZES = {
  compact: { seatW: 92, seatH: 104, meH: 158, card: 'xs', meCard: 'sm', medal: 150 },
  wide: { seatW: 170, seatH: 140, meH: 210, card: 'sm', meCard: 'md', medal: 232 },
};

export default function GameTable({ room, onPick, aimId, serverNow, hideMine = false, onToggleHide }) {
  const r = room.round;
  const deck = r.deck;
  const byId = new Map(room.players.map((p) => [p.userId, p]));
  const done = r.phase === 'done';
  const amSeeker = !done && r.seekerId === room.me;
  const wrapRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(null);
  const [anim, setAnim] = useState(null);
  const queue = useRef([]);
  const playing = useRef(false);
  const seen = useRef(null);
  const timers = useRef([]);

  // ---- geometry
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const compact = size.w < 560;
  const S = compact ? SIZES.compact : SIZES.wide;
  const center = { x: size.w / 2, y: Math.max(80, (size.h - S.meH) / 2 + 8) };
  const rx = Math.max(60, Math.min(size.w / 2 - S.seatW / 2 - 4, size.h * 0.85));
  const ry = Math.max(60, center.y - S.seatH / 2 - 4);
  const iAmSeated = r.seats.includes(room.me);
  const start = Math.max(0, r.seats.indexOf(room.me));
  const ordered = [...r.seats.slice(start), ...r.seats.slice(0, start)];
  const othersOrdered = iAmSeated ? ordered.slice(1) : ordered;
  const angles = seatAngles(othersOrdered.length);
  const layout = othersOrdered.map((uid, i) => {
    const a = (angles[i] * Math.PI) / 180;
    return { uid, x: center.x + rx * Math.cos(a), y: center.y + ry * Math.sin(a) };
  });
  if (iAmSeated) layout.unshift({ uid: room.me, x: center.x, y: size.h - S.meH / 2 - 2, me: true });
  const pos = new Map(layout.map((s) => [s.uid, s]));

  // Centre of a seat's card, measured from the DOM so arrows and flying cards line up exactly.
  const cardPoint = useCallback((uid) => {
    const wrap = wrapRef.current;
    const card = wrap?.querySelector(`[data-seat="${uid}"] .rcard`);
    if (!wrap || !card) {
      const p = pos.get(uid);
      return p ? { x: p.x, y: p.y } : center;
    }
    const a = wrap.getBoundingClientRect();
    const b = card.getBoundingClientRect();
    return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2 };
  }, [pos, center]);

  // ---- event animations: play each new move in order, one at a time
  const playNext = useCallback(() => {
    const ev = queue.current.shift();
    if (!ev) {
      playing.current = false;
      setAnim(null);
      return;
    }
    playing.current = true;
    const from = cardPoint(ev.seekerId);
    const to = cardPoint(ev.accusedId);
    setAnim({ ev, from, to, startedAt: performance.now(), stage: 'arrow' });
    timers.current.push(setTimeout(() => setAnim((a) => (a && a.ev === ev ? { ...a, stage: 'result' } : a)), ARROW_MS));
    timers.current.push(setTimeout(playNext, DURATION[ev.kind] ?? 1600));
  }, [cardPoint]);

  useEffect(() => {
    if (!seen.current || seen.current.round !== r.number) {
      seen.current = { round: r.number, keys: new Set(r.log.map(keyOf)) }; // don't replay history on load
      return;
    }
    const fresh = r.log.filter((e) => !seen.current.keys.has(keyOf(e)));
    fresh.forEach((e) => seen.current.keys.add(keyOf(e)));
    const moves = fresh.filter((e) => MOVE_KINDS.has(e.kind) && e.accusedId != null);
    if (!moves.length) return;
    queue.current.push(...moves);
    if (!playing.current) playNext();
  }, [r.log, r.number, playNext]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // While a move animates, hold back the new state on the two seats involved.
  const ev = anim?.ev;
  const isSwap = ev?.kind === 'wrong' && ev.rule === 'swap';
  const hideCard = (uid) => isSwap && (uid === ev.seekerId || uid === ev.accusedId);
  const holdDown = (uid) => ev && !isSwap && anim.stage === 'arrow' && uid === ev.accusedId;
  const shuffling = ev?.kind === 'wrong' && ev.rule === 'reshuffle' && anim.stage === 'result';

  // ---- arrows
  const aim = amSeeker ? (aimId ?? hover) : null;
  const aimPath = aim && pos.has(aim) ? arcPath(cardPoint(room.me), cardPoint(aim), center) : null;
  const evPath = anim ? arcPath(anim.from, anim.to, center) : null;
  const evTone = !ev ? '' : ev.kind === 'wrong' ? 'bad' : 'good';
  const arrowTone = anim?.stage === 'arrow' ? 'gold' : evTone; // keep the suspense until the arrow lands
  const shownSeeker = anim?.stage === 'arrow' ? ev.seekerId : r.seekerId;

  // ---- centre text
  const seekerRole = deck[done ? deck.length - 1 : r.step];
  const target = r.targetRole !== null ? deck[r.targetRole] : null;
  const seeker = byId.get(r.seekerId);
  const name = (id) => (id === room.me ? 'You' : byId.get(id)?.username ?? 'Someone');
  const seekerAway = seeker && (!seeker.online || seeker.left);
  const cfg = room.game.config;

  const centreRole = anim ? deck[ev.targetRole] : target ?? seekerRole;
  return (
    <div className={`board ${compact ? 'board--compact' : ''} ${amSeeker ? 'is-my-turn' : ''}`} ref={wrapRef}>
      <div className="board__rug" style={{ left: center.x, top: center.y, width: rx * 1.55, height: ry * 1.5 }} />

      <svg className="gtable__svg" width={size.w} height={size.h} aria-hidden="true">
        <defs>
          {['gold', 'good', 'bad'].map((t) => (
            <marker key={t} id={`arrow-${t}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className={`arrowhead arrowhead--${t}`} />
            </marker>
          ))}
        </defs>
        {aimPath && !anim && <path d={aimPath} className="arrow arrow--aim" markerEnd="url(#arrow-gold)" />}
        {evPath && <path key={keyOf(ev)} d={evPath} pathLength="1" className={`arrow arrow--event arrow--${arrowTone}`} markerEnd={`url(#arrow-${arrowTone})`} />}
      </svg>

      {/* centre medallion: the action of the moment */}
      <div className="board__center" style={{ left: center.x, top: center.y, width: S.medal, height: S.medal, ...roleStyle(centreRole) }}>
        <Swirl />
        <div className="board__medal">
          {anim && anim.stage === 'result' ? (
            <Outcome ev={ev} deck={deck} name={name} />
          ) : anim ? (
            <div className="stage stage--pending">
              <b>{name(ev.seekerId)}</b>
              <span>{ev.seekerId === room.me ? 'point at' : 'points at'}</span>
              <b>{name(ev.accusedId)}</b>
            </div>
          ) : done ? (
            <div className="stage stage--done">
              <Crown size={compact ? 20 : 26} />
              <b>Round over</b>
              <span>Every card is revealed</span>
            </div>
          ) : r.phase === 'seeking' && target ? (
            <div className="stage">
              <RoleChip role={seekerRole} small />
              <ArrowDown size={14} className="stage__arrow" />
              <span className="stage__target"><RoleChip role={target} small /><i>?</i></span>
              <p className="stage__who">
                {amSeeker ? <>Your turn — tap the {target.name}</> : <><b>{seeker?.username}</b> is hunting</>}
              </p>
              {seekerAway && !amSeeker && <p className="stage__away"><WifiOff size={11} /> offline · auto-pick</p>}
              <TimerRing deadline={r.turnDeadline} total={seekerAway ? Math.min(cfg.turnSeconds || 20, 20) : cfg.turnSeconds} serverNow={serverNow} size={compact ? 30 : 38} />
            </div>
          ) : (
            <div className="stage"><span>Dealing…</span></div>
          )}
        </div>
      </div>

      {/* seats */}
      {layout.map((s) => {
        const p = byId.get(s.uid);
        if (!p) return null;
        const revealedIdx = r.revealed[s.uid];
        let revealed = revealedIdx !== undefined;
        const isMe = s.uid === room.me;
        const pickable = amSeeker && !anim && r.candidates.includes(s.uid);
        const isSeeker = !done && s.uid === shownSeeker;
        const cleared = r.cleared.includes(s.uid);
        if (holdDown(s.uid)) revealed = false;
        const role = revealed ? deck[revealedIdx] : isMe && r.myRole !== null ? deck[r.myRole] : null;
        const faceDown = !revealed && !(isMe && !hideMine);
        const accused = ev && s.uid === ev.accusedId;
        const away = !p.online || p.left;
        const classes = [
          'pseat',
          isMe && 'pseat--me',
          isSeeker && 'is-seeker',
          pickable && 'is-pickable',
          cleared && 'is-cleared',
          aim === s.uid && 'is-aimed',
          accused && anim.stage === 'result' && `is-hit is-hit--${evTone}`,
          shuffling && !revealed && !isSeeker && 'is-shuffling',
          away && 'is-away',
        ].filter(Boolean).join(' ');
        const style = {
          left: s.x,
          top: s.y,
          '--hue': hueFor(p.username),
          ...(revealed ? roleStyle(deck[revealedIdx]) : isSeeker ? roleStyle(seekerRole) : isMe && role ? roleStyle(role) : {}),
        };
        const tag = isSeeker ? <><Target size={11} /> Seeking</> : revealed ? deck[revealedIdx].name : cleared ? 'Cleared' : pickable ? 'Tap to accuse' : away ? 'Offline' : '';
        const portrait = (
          <span className="pseat__portrait">
            <span className="pseat__frame"><span className="pseat__face">{p.username.slice(0, 1).toUpperCase()}</span></span>
            {isSeeker && <span className="pseat__badge"><Crown size={compact ? 11 : 14} /></span>}
            <i className={`pseat__dot ${away ? '' : 'is-on'}`} />
          </span>
        );
        const card = (
          <span className={`pseat__card ${hideCard(s.uid) ? 'is-hidden' : ''}`}>
            <RoleCard role={role} rank={role ? deck.indexOf(role) + 1 : undefined} size={isMe ? S.meCard : S.card} faceDown={faceDown} showAmount={isMe ? !faceDown : !compact && !faceDown} />
            {isMe && !revealed && !faceDown && <span className="pseat__mine">only you</span>}
          </span>
        );
        const penaltyFloat = ev?.kind === 'wrong' && ev.rule === 'penalty' && s.uid === ev.seekerId && anim.stage === 'result' && (
          <span className="seat2__float">−{money(ev.penalty)}</span>
        );

        if (isMe) {
          return (
            <div key={s.uid} data-seat={s.uid} className={classes} style={style}>
              <span className="pseat__side">
                {portrait}
                <span className="pseat__name">You</span>
                <span className="pseat__tag">{tag}</span>
              </span>
              {card}
              {role && !revealed && (
                <button type="button" className="pseat__eye" onClick={onToggleHide} aria-label={hideMine ? 'Show my card' : 'Hide my card'} title={hideMine ? 'Show my card' : 'Hide my card'}>
                  {hideMine ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              )}
              {penaltyFloat}
            </div>
          );
        }
        const side = s.x > center.x + 4 ? 'left' : 'right'; // card tucks in toward the centre
        return (
          <button
            key={s.uid}
            type="button"
            data-seat={s.uid}
            className={`${classes} pseat--card-${side}`}
            style={style}
            disabled={!pickable}
            onClick={() => onPick(p)}
            onMouseEnter={() => pickable && setHover(s.uid)}
            onMouseLeave={() => setHover((h) => (h === s.uid ? null : h))}
            aria-label={pickable ? `Accuse ${p.username}` : p.username}
          >
            <span className="pseat__top">{portrait}{card}</span>
            <span className="pseat__name">{p.username}</span>
            <span className="pseat__tag">{tag}</span>
            {penaltyFloat}
          </button>
        );
      })}

      {/* cards flying across the table on a swap */}
      {isSwap && (
        <>
          <span className="ghost" style={{ left: anim.from.x, top: anim.from.y, '--dx': `${anim.to.x - anim.from.x}px`, '--dy': `${anim.to.y - anim.from.y}px` }}>
            <RoleCard role={deck[ev.seekerRole]} rank={ev.seekerRole + 1} size={S.card} showAmount={false} />
          </span>
          <span className="ghost ghost--back" style={{ left: anim.to.x, top: anim.to.y, '--dx': `${anim.from.x - anim.to.x}px`, '--dy': `${anim.from.y - anim.to.y}px` }}>
            <RoleCard role={null} size={S.card} faceDown />
          </span>
        </>
      )}
    </div>
  );
}

/** Two arrows circling the medallion, like a turn-direction ring. */
function Swirl() {
  return (
    <svg className="board__swirl" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="swirl-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff0b8" />
          <stop offset="0.5" stopColor="#e9b949" />
          <stop offset="1" stopColor="#a855f7" />
        </linearGradient>
        <marker id="swirl-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#e9b949" />
        </marker>
      </defs>
      <path d="M 10.2 27 A 46 46 0 0 1 89.8 27" markerEnd="url(#swirl-head)" />
      <path d="M 89.8 73 A 46 46 0 0 1 10.2 73" markerEnd="url(#swirl-head)" />
    </svg>
  );
}

function Outcome({ ev, deck, name }) {
  const target = deck[ev.targetRole];
  const be = (id) => (name(id) === 'You' ? 'are' : 'is');
  if (ev.kind === 'wrong') {
    const Icon = ev.rule === 'reshuffle' ? Shuffle : X;
    return (
      <div className="stage stage--bad">
        <Icon size={24} />
        <b>{ev.cause === 'timeout' ? 'Time’s up — wrong!' : 'Wrong!'}</b>
        <span>
          {ev.rule === 'swap' ? <>Cards swap — <em>{name(ev.accusedId)}</em> {be(ev.accusedId)} now the {deck[ev.seekerRole].name}</>
            : ev.rule === 'reshuffle' ? 'Hidden cards reshuffled'
            : <>{name(ev.seekerId)} pays {money(ev.penalty)}</>}
        </span>
      </div>
    );
  }
  return (
    <div className="stage stage--good">
      <Check size={24} />
      <b>{ev.kind === 'giveup' || ev.kind === 'timeout' ? 'Revealed!' : ev.kind === 'forced' ? 'Caught!' : 'Correct!'}</b>
      <span><em>{name(ev.accusedId)}</em> {be(ev.accusedId)} the {target.name}</span>
    </div>
  );
}
