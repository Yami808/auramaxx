import { useEffect, useRef, useState } from 'react';
import { Chat, Message, MessageText, mediaLabel } from '../chat.jsx';
import { formatDelay, useT } from '../i18n.js';

function useNow(intervalMs = 200) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function Countdown({ room }) {
  const t = useT();
  const now = useNow();
  const left = Math.max(0, room.deadline - now);
  return (
    <div className="timer">
      <div className="timer-bar" style={{ width: `${(left / room.round.durationMs) * 100}%` }} />
      <span>{t('time.s', { n: Math.ceil(left / 1000) })}</span>
    </div>
  );
}

function NextIn({ room }) {
  const t = useT();
  const now = useNow();
  const s = Math.ceil(Math.max(0, room.nextAt - now) / 1000);
  return <span className="muted small">{t('time.s', { n: s })}</span>;
}

// Vidéo de la manche : en boucle, sans son au départ (sinon le navigateur bloque la lecture automatique).
function RoundVideo({ src, sound, setSound }) {
  const t = useT();
  const ref = useRef(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = !sound;
    video.play().catch(() => {
      // Lecture avec le son refusée par le navigateur : on repasse en muet.
      if (!video.muted) setSound(false);
    });
  }, [src, sound, setSound]);
  const label = t(sound ? 'game.soundOff' : 'game.soundOn');
  return (
    <div className="round-video">
      <video ref={ref} className="round-photo" src={src} autoPlay loop muted playsInline preload="auto" />
      <button type="button" className="sound" onClick={() => setSound(!sound)} aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6.5 9H3v6h3.5l4.5 4z" fill="currentColor" />
          {sound ? <path d="M15 9.2a4 4 0 0 1 0 5.6M17.8 6.4a8 8 0 0 1 0 11.2" /> : <path d="m15.5 9.5 5 5m0-5-5 5" />}
        </svg>
      </button>
    </div>
  );
}

// Messages autour de la manche. Pendant le vote, les noms d'avant sont masqués par le serveur (« ??? », « A », « B »…).
function Thread({ platform, lines, prefix }) {
  const t = useT();
  return lines.map((l, k) => (
    <Message
      key={`${prefix}${k}`}
      platform={platform}
      author={l.author}
      mystery={l.mystery}
      reacted={l.reacted}
      meta={l.reacted ? formatDelay(t, l.delayMs) : null}
      media={!!(l.photo || l.sticker || l.gif || l.video)}
    >
      {l.photo && <img className="round-photo context-photo" src={l.photo} alt="" />}
      {l.sticker && <img className="context-sticker" src={l.sticker} alt="" />}
      {l.gif && <video className="round-photo context-photo" src={l.gif} autoPlay loop muted playsInline preload="auto" />}
      {l.video && <video className="round-photo context-photo" src={l.video} controls playsInline preload="metadata" />}
      {l.audio && <audio className="context-audio" src={l.audio} controls preload="metadata" />}
      <MessageText text={l.text} />
    </Message>
  ));
}

function Scoreboard({ room, me }) {
  const t = useT();
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  return (
    <ol className="players scoreboard">
      {sorted.map((p, i) => (
        <li key={p.id} className={p.connected ? '' : 'offline'}>
          <span className="rank">{i + 1}</span>
          <span className="grow">
            {p.name}
            {p.id === me && <span className="muted"> {t('you')}</span>}
          </span>
          <b>{p.score}</b>
        </li>
      ))}
    </ol>
  );
}

function Ended({ room, me, actions }) {
  const t = useT();
  const isHost = room.hostId === me;
  const winner = [...room.players].sort((a, b) => b.score - a.score)[0];
  return (
    <div className="stack">
      {winner && (
        <div className="card center stack">
          <div className="winner">{winner.name}</div>
          <div className="score">{winner.score}</div>
        </div>
      )}
      <div className="card">
        <Scoreboard room={room} me={me} />
      </div>
      {isHost && (
        <button type="button" className="btn" onClick={actions.lobby}>
          {t('game.replay')}
        </button>
      )}
      <button type="button" className="btn btn-ghost" onClick={actions.leave}>
        {t('leave')}
      </button>
    </div>
  );
}

export default function Game({ room, me, actions }) {
  const t = useT();
  // Le choix du son vaut pour toutes les vidéos de la partie.
  const [sound, setSound] = useState(false);
  if (room.phase === 'ended') return <Ended room={room} me={me} actions={actions} />;

  const { round, reveal } = room;
  const isHost = room.hostId === me;
  const self = room.players.find((p) => p.id === me);
  const myVote = reveal?.votes[me]?.choice ?? round.myVote;
  const connected = room.players.filter((p) => p.connected);
  const votedCount = connected.filter((p) => p.voted).length;
  const names = Object.fromEntries(room.players.map((p) => [p.id, p.name]));

  return (
    <div className="stack">
      <div className="row muted small">
        <span>
          {room.roundIndex + 1} / {room.roundCount}
        </span>
        <span>{t('game.pts', { n: self?.score ?? 0 })}</span>
      </div>

      {room.phase === 'vote' && <Countdown room={room} />}

      <Chat platform={room.platform}>
        {round.before?.length > 0 && <Thread platform={room.platform} lines={round.before} prefix="b" />}
        <Message
          platform={room.platform}
          main
          author={reveal ? reveal.author : '???'}
          mystery={!reveal}
          media={!!(round.photo || round.video || round.sticker)}
          reactions={reveal?.reactions.map((r) => r.emoji)}
        >
          {round.photo && <img className="round-photo" src={round.photo} alt="" />}
          {round.video && <RoundVideo key={round.video} src={round.video} sound={sound} setSound={setSound} />}
          {round.sticker && <img className="round-sticker" src={round.sticker} alt="" />}
          {round.audio && <audio key={round.audio} className="round-audio" src={round.audio} controls preload="auto" />}
          <MessageText text={round.text} />
        </Message>
        {reveal?.after?.length > 0 && <Thread platform={room.platform} lines={reveal.after} prefix="a" />}
        {reveal && reveal.laughs.length > 0 && (
          <div className="chat-laughs">
            {reveal.laughs.map((l) => (
              <span key={l.author}>
                <b>{l.author}</b> {mediaLabel(t, l.text)} · {formatDelay(t, l.delayMs)}
              </span>
            ))}
          </div>
        )}
      </Chat>

      <div className="choices">
        {round.choices.map((c) => {
          const pickedBy = reveal
            ? Object.entries(reveal.votes)
                .filter(([, v]) => v.choice === c)
                .map(([id]) => names[id])
                .filter(Boolean)
            : [];
          const state = reveal
            ? c === reveal.author
              ? 'correct'
              : myVote === c
                ? 'wrong'
                : 'dim'
            : myVote === c && 'selected';
          return (
            <button
              key={c}
              type="button"
              className={['choice', state].filter(Boolean).join(' ')}
              aria-pressed={myVote === c}
              disabled={!!reveal}
              onClick={() => actions.vote(c)}
            >
              <span className="grow">{c}</span>
              {pickedBy.length > 0 && <span className="picked small">{pickedBy.join(', ')}</span>}
            </button>
          );
        })}
      </div>

      {room.phase === 'vote' && myVote && (
        <p className="center muted small">
          {votedCount} / {connected.length}
        </p>
      )}

      {reveal && (
        <>
          <p className="center points">{reveal.votes[me]?.points ? `+${reveal.votes[me].points}` : t('game.missed')}</p>
          <div className="card">
            <Scoreboard room={room} me={me} />
          </div>
          <div className="row">
            <NextIn room={room} />
            {isHost && (
              <button type="button" className="btn btn-secondary btn-inline" onClick={actions.next}>
                {t('game.next')}
              </button>
            )}
          </div>
        </>
      )}

      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          if (isHost && !confirm(t('game.leaveConfirm'))) return;
          actions.leave();
        }}
      >
        {t('leave')}
      </button>
    </div>
  );
}
