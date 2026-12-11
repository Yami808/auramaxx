import { useEffect, useMemo, useState } from 'react';
import { Chat, Message } from '../chat.jsx';
import { formatDelay, useT } from '../i18n.js';
import { bestCandidates, scoreConversation } from '../lib/score.js';

const PLATFORM = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

// Aperçu solo : participants, nombre de messages et photos retenus, puis classement des meilleurs.
export default function Preview({ conv, onReset }) {
  const t = useT();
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
          <div><b>{conv.participants.length}</b><span>{t('stats.participants')}</span></div>
          <div><b>{texts}</b><span>{t('stats.messages')}</span></div>
          <div><b>{photos}</b><span>{t('stats.photos')}</span></div>
          {videos > 0 && <div><b>{videos}</b><span>{t('stats.videos')}</span></div>}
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
          <li key={b.message.id}>
            <div className="row small">
              <span className="muted">#{rank + 1}</span>
              <span className="score">{b.score}</span>
            </div>
            <Chat platform={conv.platform}>
              {b.before.map((l) => (
                <Message key={l.index} platform={conv.platform} author={l.author}>
                  <p className="msg-text">{l.text}</p>
                </Message>
              ))}
              <Message
                platform={conv.platform}
                main
                author={b.message.author}
                media={!!urls[b.message.id]}
                reactions={b.reactions.map((r) => r.emoji)}
              >
                {urls[b.message.id] && b.kind === 'photo' && <img src={urls[b.message.id]} alt="" />}
                {urls[b.message.id] && b.kind === 'video' && <video src={urls[b.message.id]} controls muted loop playsInline />}
                {b.message.text && <p className="msg-text">{b.message.text}</p>}
              </Message>
              {b.after.map((l) => {
                const laugh = b.laughs.find((x) => x.index === l.index);
                return (
                  <Message key={l.index} platform={conv.platform} author={l.author} reacted={!!laugh} meta={laugh ? formatDelay(t, laugh.delayMs) : null}>
                    <p className="msg-text">{l.text}</p>
                  </Message>
                );
              })}
              {b.laughs.length > 0 && (
                <div className="chat-laughs">
                  {b.laughs.map((l) => (
                    <span key={l.author}>
                      <b>{l.author}</b> {l.text} · {formatDelay(t, l.delayMs)}
                    </span>
                  ))}
                </div>
              )}
            </Chat>
          </li>
        ))}
      </ol>

      <button type="button" className="btn btn-secondary" onClick={onReset}>
        {t('home.changeFile')}
      </button>
    </div>
  );
}
