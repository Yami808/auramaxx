import { useState } from 'react';
import { compressPhoto } from '../lib/photos.js';
import { DEFAULT_ROUNDS, MIN_ROUNDS, buildGame } from '../lib/rounds.js';
import { checkVideo } from '../lib/videos.js';
import { ConvSummary } from './Home.jsx';
import Import from './Import.jsx';

export function Players({ room, me }) {
  return (
    <ul className="players">
      {room.players.map((p) => (
        <li key={p.id} className={p.connected ? '' : 'offline'}>
          <span className="grow">
            {p.name}
            {p.id === me && <span className="muted"> (toi)</span>}
          </span>
          {p.id === room.hostId && <span className="tag">hôte</span>}
        </li>
      ))}
    </ul>
  );
}

// Réglages et lancement, pour l'hôte. S'il a rechargé la page, il doit réimporter la conversation.
export function HostControls({ conv, analysis, onImport, onStart, label }) {
  const [photos, setPhotos] = useState(true);
  const [videos, setVideos] = useState(true);
  const withPhotos = photos && !!analysis?.hasPhotos;
  const withVideos = videos && !!analysis?.hasVideos;
  const max = analysis?.maxFor(withPhotos, withVideos) ?? 0;
  const min = Math.min(MIN_ROUNDS, max);
  const [count, setCount] = useState(DEFAULT_ROUNDS);
  const [busy, setBusy] = useState(false);

  if (!conv) return <Import onLoaded={onImport} />;
  const rounds = Math.min(Math.max(count, min), max);

  return (
    <>
      <ConvSummary conv={conv} analysis={analysis} />
      {max > min && (
        <label className="card setting">
          <span className="row">
            <span>Manches</span>
            <b>{rounds}</b>
          </span>
          <input type="range" min={min} max={max} value={rounds} onChange={(e) => setCount(Number(e.target.value))} />
        </label>
      )}
      {analysis.hasPhotos && (
        <label className="card setting toggle">
          <span className="grow">Photos</span>
          <input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} />
        </label>
      )}
      {analysis.hasVideos && (
        <label className="card setting toggle">
          <span className="grow">
            Vidéos
            <span className="muted small"> · 15 s et 5 Mo maximum</span>
          </span>
          <input type="checkbox" checked={videos} onChange={(e) => setVideos(e.target.checked)} />
        </label>
      )}
      <button
        type="button"
        className="btn"
        disabled={!rounds || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onStart(
              await buildGame(conv, analysis.scored, { rounds, photos: withPhotos, videos: withVideos, compress: compressPhoto, checkVideo }),
            );
          } catch (e) {
            console.error(e);
          }
          setBusy(false);
        }}
      >
        {busy ? '…' : label}
      </button>
    </>
  );
}

export default function Lobby({ room, me, conv, analysis, onImport, actions, error }) {
  const [copied, setCopied] = useState(false);
  const isHost = room.hostId === me;
  const link = `${location.origin}/r/${room.code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt('', link);
    }
  };

  return (
    <div className="stack">
      <div className="card center stack">
        <div className="room-code">{room.code}</div>
        <button type="button" className="btn btn-ghost" onClick={copy}>
          {copied ? 'Lien copié' : 'Copier le lien'}
        </button>
      </div>

      <div className="card">
        <Players room={room} me={me} />
      </div>

      {error && <div className="error">{error}</div>}

      {isHost ? (
        <HostControls conv={conv} analysis={analysis} onImport={onImport} onStart={actions.start} label="Lancer" />
      ) : (
        <p className="center muted">En attente de l’hôte…</p>
      )}

      <button type="button" className="btn btn-ghost" onClick={actions.leave}>
        Quitter
      </button>
    </div>
  );
}
