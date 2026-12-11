import { useEffect, useRef, useState } from 'react';

function useNow(intervalMs = 200) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function delay(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

function Countdown({ room }) {
  const now = useNow();
  const left = Math.max(0, room.deadline - now);
  return (
    <div className="timer">
      <div className="timer-bar" style={{ width: `${(left / room.round.durationMs) * 100}%` }} />
      <span>{Math.ceil(left / 1000)} s</span>
    </div>
  );
}

function NextIn({ room }) {
  const now = useNow();
  const s = Math.ceil(Math.max(0, room.nextAt - now) / 1000);
  return <span className="muted small">{s} s</span>;
}

// Vidéo de la manche : en boucle, sans son au départ (sinon le navigateur bloque la lecture automatique).
function RoundVideo({ src, sound, setSound }) {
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
  return (
    <div className="round-video">
      <video ref={ref} className="round-photo" src={src} autoPlay loop muted playsInline preload="auto" />
      <button type="button" className="sound" onClick={() => setSound(!sound)}>
        {sound ? '🔇 Couper le son' : '🔊 Activer le son'}
      </button>
    </div>
  );
}

// Messages autour de la manche. Pendant le vote, les noms d'avant sont masqués par le serveur (« ??? », « A », « B »…).
function Thread({ lines }) {
  return (
    <div className="context small">
      {lines.map((l, k) => (
        <div key={k} className={['line', l.mystery && 'mystery', l.reacted && 'reacted'].filter(Boolean).join(' ')}>
          <b>{l.author}</b> {l.text}
          {l.reacted && <span className="muted"> · {delay(l.delayMs)}</span>}
        </div>
      ))}
    </div>
  );
}

function Scoreboard({ room, me }) {
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  return (
    <ol className="players scoreboard">
      {sorted.map((p, i) => (
        <li key={p.id} className={p.connected ? '' : 'offline'}>
          <span className="rank">{i + 1}</span>
          <span className="grow">
            {p.name}
            {p.id === me && <span className="muted"> (toi)</span>}
          </span>
          <b>{p.score}</b>
        </li>
      ))}
    </ol>
  );
}

function Ended({ room, me, actions }) {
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
          Rejouer
        </button>
      )}
      <button type="button" className="btn btn-ghost" onClick={actions.leave}>
        Quitter
      </button>
    </div>
  );
}

export default function Game({ room, me, actions }) {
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
        <span>{self?.score ?? 0} pts</span>
      </div>

      {room.phase === 'vote' && <Countdown room={room} />}

      <div className="card stack">
        {round.before?.length > 0 && <Thread lines={round.before} />}
        {round.photo && <img className="round-photo" src={round.photo} alt="" />}
        {round.video && <RoundVideo key={round.video} src={round.video} sound={sound} setSound={setSound} />}
        {round.text && (
          <p className="quote">
            {reveal && <b className="quote-author">{reveal.author}</b>}
            {round.text}
          </p>
        )}
        {reveal && reveal.reactions.length > 0 && <div className="reacts small">{reveal.reactions.map((r) => r.emoji).join(' ')}</div>}
        {reveal?.after?.length > 0 && <Thread lines={reveal.after} />}
        {reveal && reveal.laughs.length > 0 && (
          <div className="reacts small">
            {reveal.laughs.map((l) => (
              <span key={l.author}>
                <b>{l.author}</b> {l.text} <span className="muted">· {delay(l.delayMs)}</span>
              </span>
            ))}
          </div>
        )}
      </div>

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
              disabled={!!myVote || !!reveal}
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
          <p className="center points">{reveal.votes[me]?.points ? `+${reveal.votes[me].points}` : 'Raté'}</p>
          <div className="card">
            <Scoreboard room={room} me={me} />
          </div>
          <div className="row">
            <NextIn room={room} />
            {isHost && (
              <button type="button" className="btn btn-secondary btn-inline" onClick={actions.next}>
                Suivant
              </button>
            )}
          </div>
        </>
      )}

      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          if (isHost && !confirm('Quitter ferme le salon pour tout le monde. Continuer ?')) return;
          actions.leave();
        }}
      >
        Quitter
      </button>
    </div>
  );
}
