import { useEffect, useMemo, useState } from 'react';
import { bestCandidates, scoreConversation } from '../lib/score.js';

const PLATFORM = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

function delay(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

// Aperçu solo : participants, nombre de messages et photos retenus, puis classement des meilleurs.
export default function Preview({ conv, onReset }) {
  const best = useMemo(() => bestCandidates(scoreConversation(conv)), [conv]);
  const texts = best.filter((b) => b.kind === 'text').length;
  const photos = best.filter((b) => b.kind === 'photo').length;
  const videos = best.filter((b) => b.kind === 'video').length;
  const [urls, setUrls] = useState({});

  useEffect(() => {
    const made = {};
    for (const b of best) {
      if (b.kind !== 'photo' && b.kind !== 'video') continue;
      const data = conv.readFile(b.message.photo ?? b.message.video);
      if (data) made[b.message.id] = URL.createObjectURL(new Blob([data], b.kind === 'video' ? { type: 'video/mp4' } : {}));
    }
    setUrls(made);
    return () => Object.values(made).forEach((u) => URL.revokeObjectURL(u));
  }, [best]);

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row">
          <h2>{conv.title ?? PLATFORM[conv.platform]}</h2>
          {conv.title && <span className="tag">{PLATFORM[conv.platform]}</span>}
        </div>
        <div className={`stats${videos > 0 ? ' stats-4' : ''}`}>
          <div><b>{conv.participants.length}</b><span>participants</span></div>
          <div><b>{texts}</b><span>messages</span></div>
          <div><b>{photos}</b><span>photos</span></div>
          {videos > 0 && <div><b>{videos}</b><span>vidéos</span></div>}
        </div>
        <ul className="players">
          {conv.participants.map((p) => (
            <li key={p.name}>
              <span className="grow">{p.name}</span>
              <span className="muted small">{best.filter((b) => b.message.author === p.name).length}</span>
            </li>
          ))}
        </ul>
      </div>

      <ol className="messages">
        {best.map((b, rank) => (
          <li key={b.message.id} className="card">
            <div className="row small">
              <span className="muted">#{rank + 1}</span>
              <span className="score">{b.score}</span>
            </div>
            {b.before.length > 0 && (
              <div className="context small">
                {b.before.map((l) => (
                  <div key={l.index}>
                    <b>{l.author}</b> {l.text}
                  </div>
                ))}
              </div>
            )}
            <div>
              <b>{b.message.author}</b>
            </div>
            {urls[b.message.id] && b.kind === 'photo' && <img src={urls[b.message.id]} alt="" />}
            {urls[b.message.id] && b.kind === 'video' && <video src={urls[b.message.id]} controls muted loop playsInline />}
            {b.message.text && <p>{b.message.text}</p>}
            {b.after.length > 0 && (
              <div className="context small">
                {b.after.map((l) => (
                  <div key={l.index} className={b.laughs.some((x) => x.index === l.index) ? 'reacted' : ''}>
                    <b>{l.author}</b> {l.text}
                  </div>
                ))}
              </div>
            )}
            {(b.reactions.length > 0 || b.laughs.length > 0) && (
              <div className="reacts small">
                {b.reactions.length > 0 && <span>{b.reactions.map((r) => r.emoji).join(' ')}</span>}
                {b.laughs.map((l) => (
                  <span key={l.author}>
                    <b>{l.author}</b> {l.text} <span className="muted">· {delay(l.delayMs)}</span>
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>

      <button type="button" className="btn btn-secondary" onClick={onReset}>
        Changer de fichier
      </button>
    </div>
  );
}
