import { useEffect, useState } from 'react';
import { Chat, Message, MessageText, ReelCard, mediaLabel } from '../chat.jsx';
import { formatDelay, useT } from '../i18n.js';
import { Sounded } from '../sound.jsx';

function useNow(intervalMs = 200) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

// Chrono du vote, avec à droite combien de joueurs connectés ont voté (« 1 / 2 »).
function Countdown({ room }) {
  const t = useT();
  const now = useNow();
  const left = Math.max(0, room.deadline - now);
  const connected = room.players.filter((p) => p.connected);
  const voted = connected.filter((p) => p.voted).length;
  return (
    <div className="timer">
      <div className="timer-bar" style={{ width: `${(left / room.round.durationMs) * 100}%` }} />
      <span>{t('time.s', { n: Math.ceil(left / 1000) })}</span>
      <span className={`timer-votes${voted === connected.length ? ' all' : ''}`}>
        {voted} / {connected.length}
      </span>
    </div>
  );
}

function NextIn({ room }) {
  const t = useT();
  const now = useNow();
  const s = Math.ceil(Math.max(0, room.nextAt - now) / 1000);
  return <span className="muted small">{t('time.s', { n: s })}</span>;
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
      media={!!(l.photo || l.sticker || l.gif || l.video || l.reel)}
    >
      {l.photo && <img className="round-photo context-photo" src={l.photo} alt="" />}
      {l.sticker && <img className="context-sticker" src={l.sticker} alt="" />}
      {l.gif && <video className="round-photo context-photo" src={l.gif} autoPlay loop muted playsInline preload="auto" />}
      {l.video && <Sounded as="video" className="round-photo context-photo" src={l.video} controls playsInline preload="metadata" />}
      {l.reel && <ReelCard reel={l.reel} />}
      {l.audio && <Sounded as="audio" className="context-audio" src={l.audio} controls preload="metadata" />}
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
  if (room.phase === 'ended') return <Ended room={room} me={me} actions={actions} />;

  const { round, reveal } = room;
  const isHost = room.hostId === me;
  const self = room.players.find((p) => p.id === me);
  const myVote = reveal?.votes[me]?.choice ?? round.myVote;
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

      <Chat platform={room.platform} title={room.title}>
        {round.before?.length > 0 && <Thread platform={room.platform} lines={round.before} prefix={`b${room.roundIndex}-`} />}
        <Message
          platform={room.platform}
          main
          author={reveal ? reveal.author : '???'}
          mystery={!reveal}
          media={!!(round.photo || round.video || round.sticker || round.reel)}
          reactions={reveal?.reactions.map((r) => r.emoji)}
        >
          {round.photo && <img className="round-photo" src={round.photo} alt="" />}
          {round.video && <Sounded as="video" auto key={round.video} className="round-photo" src={round.video} loop playsInline preload="auto" />}
          {round.sticker && <img className="round-sticker" src={round.sticker} alt="" />}
          {round.reel && <ReelCard auto key={room.roundIndex} reel={round.reel} />}
          {round.audio && <Sounded as="audio" auto key={round.audio} className="round-audio" src={round.audio} controls preload="auto" />}
          <MessageText text={round.text} />
        </Message>
        {reveal?.after?.length > 0 && <Thread platform={room.platform} lines={reveal.after} prefix={`a${room.roundIndex}-`} />}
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
