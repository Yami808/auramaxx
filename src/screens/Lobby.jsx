import { useState } from 'react';
import { useT } from '../i18n.js';
import { recentRounds, rememberRounds } from '../lib/history.js';
import { CONTEXT_PHOTO, compressPhoto, compressSticker, prepareSticker } from '../lib/photos.js';
import { DEFAULT_ROUNDS, MIN_ROUNDS, buildGame } from '../lib/rounds.js';
import { CONTEXT_CLIP, checkAudio, checkVideo, checkVoice } from '../lib/videos.js';
import { ConvSummary } from './Home.jsx';
import Import from './Import.jsx';

export function Players({ room, me }) {
  const t = useT();
  return (
    <ul className="players">
      {room.players.map((p) => (
        <li key={p.id} className={p.connected ? '' : 'offline'}>
          <span className="grow">
            {p.name}
            {p.id === me && <span className="muted"> {t('you')}</span>}
          </span>
          {p.id === room.hostId && <span className="tag">{t('host')}</span>}
        </li>
      ))}
    </ul>
  );
}

// Réglages et lancement, pour l'hôte. S'il a rechargé la page, il doit réimporter la conversation.
const clip = (data) => checkVideo(data, CONTEXT_CLIP);

// Temps de vote, en secondes (mêmes bornes dans server/rooms.js, qui donne aussi la valeur de départ).
const VOTE_SECONDS = { min: 5, max: 60, step: 5 };

export function HostControls({ conv, analysis, voteSeconds, onImport, onStart, label }) {
  const t = useT();
  const [photos, setPhotos] = useState(true);
  const [videos, setVideos] = useState(true);
  const [audios, setAudios] = useState(true);
  const [reels, setReels] = useState(true);
  const withPhotos = photos && !!analysis?.hasPhotos;
  const withVideos = videos && !!analysis?.hasVideos;
  const withAudios = audios && !!analysis?.hasAudios;
  const withReels = reels && !!analysis?.hasReels;
  const max = analysis?.maxFor(withPhotos, withVideos, withAudios, withReels) ?? 0;
  const min = Math.min(MIN_ROUNDS, max);
  const [count, setCount] = useState(DEFAULT_ROUNDS);
  const [seconds, setSeconds] = useState(voteSeconds);
  const [busy, setBusy] = useState(false);

  if (!conv) return <Import onLoaded={onImport} />;
  const rounds = Math.min(Math.max(count, min), max);

  return (
    <>
      <ConvSummary conv={conv} analysis={analysis} />
      {max > min && (
        <label className="card setting">
          <span className="row">
            <span>{t('lobby.rounds')}</span>
            <b>{rounds}</b>
          </span>
          <input type="range" min={min} max={max} value={rounds} onChange={(e) => setCount(Number(e.target.value))} />
        </label>
      )}
      <label className="card setting">
        <span className="row">
          <span>{t('lobby.voteTime')}</span>
          <b>{t('time.s', { n: seconds })}</b>
        </span>
        <input type="range" {...VOTE_SECONDS} value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} />
      </label>
      {analysis.hasPhotos && (
        <label className="card setting toggle">
          <span className="grow">{t('lobby.photos')}</span>
          <input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} />
        </label>
      )}
      {analysis.hasVideos && (
        <label className="card setting toggle">
          <span className="grow">
            {t('lobby.videos')}
            <span className="muted small"> · {t('lobby.videoLimit')}</span>
          </span>
          <input type="checkbox" checked={videos} onChange={(e) => setVideos(e.target.checked)} />
        </label>
      )}
      {analysis.hasReels && (
        <label className="card setting toggle">
          <span className="grow">{t('lobby.reels')}</span>
          <input type="checkbox" checked={reels} onChange={(e) => setReels(e.target.checked)} />
        </label>
      )}
      {analysis.hasAudios && (
        <label className="card setting toggle">
          <span className="grow">
            {t('lobby.audios')}
            <span className="muted small"> · {t('lobby.audioLimit')}</span>
          </span>
          <input type="checkbox" checked={audios} onChange={(e) => setAudios(e.target.checked)} />
        </label>
      )}
      <button
        type="button"
        className="btn"
        disabled={!rounds || busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { played, ...game } = await buildGame(conv, analysis.scored, {
              rounds,
              photos: withPhotos,
              videos: withVideos,
              audios: withAudios,
              reels: withReels,
              compress: compressPhoto,
              prepareSticker,
              checkAudio: checkVoice,
              // Photos des messages autour des manches : seulement si les photos sont permises.
              compressContext: withPhotos ? (data) => compressPhoto(data, CONTEXT_PHOTO) : undefined,
              // Stickers avec les photos, GIF et vidéos avec les vidéos, vocaux avec les vocaux.
              contextMedia: {
                ...(audios ? { audio: checkAudio } : {}),
                ...(photos ? { sticker: compressSticker } : {}),
                ...(videos ? { gif: clip, video: clip } : {}),
              },
              checkVideo,
              recent: recentRounds(conv),
            });
            rememberRounds(conv, played);
            await onStart({ ...game, voteSeconds: seconds });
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
  const t = useT();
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
          {copied ? t('lobby.copied') : t('lobby.copy')}
        </button>
      </div>

      <div className="card">
        <Players room={room} me={me} />
      </div>

      {error && <div className="error">{error}</div>}

      {isHost ? (
        <HostControls conv={conv} analysis={analysis} voteSeconds={room.voteSeconds} onImport={onImport} onStart={actions.start} label={t('lobby.start')} />
      ) : (
        <p className="center muted">{t('lobby.waiting')}</p>
      )}

      <button type="button" className="btn btn-ghost" onClick={actions.leave}>
        {t('leave')}
      </button>
    </div>
  );
}
