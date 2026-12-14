import { useEffect, useMemo, useState } from 'react';
import { Chat, Message, MessageText, mediaLabel } from '../chat.jsx';
import { formatDelay, useT } from '../i18n.js';
import { scoreWithFunny } from '../lib/funny.js';
import { bestCandidates } from '../lib/score.js';

const PLATFORM = { whatsapp: 'WhatsApp', instagram: 'Instagram', messenger: 'Messenger' };

// Aperçu solo : participants, nombre de messages et photos retenus, puis classement des meilleurs.
export default function Preview({ conv, onReset }) {
  const t = useT();
  const best = useMemo(() => bestCandidates(scoreWithFunny(conv)), [conv]);
  const texts = best.filter((b) => b.kind === 'text').length;
  const photos = best.filter((b) => b.kind === 'photo').length;
  const videos = best.filter((b) => b.kind === 'video').length;
  const audios = best.filter((b) => b.kind === 'audio').length;
  const [urls, setUrls] = useState({});

  useEffect(() => {
    const made = {};
    for (const b of best) {
      if (b.kind === 'text') continue;
      const data = conv.readFile(b.message.photo ?? b.message.video ?? b.message.sticker ?? b.message.audio);
      const type = { video: 'video/mp4', audio: 'audio/ogg', sticker: 'image/webp' }[b.kind];
      if (data) made[b.message.id] = URL.createObjectURL(new Blob([data], type ? { type } : {}));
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
        <div className={`stats stats-${3 + [videos, audios].filter((n) => n > 0).length}`}>
          <div><b>{conv.participants.length}</b><span>{t('stats.participants')}</span></div>
          <div><b>{texts}</b><span>{t('stats.messages')}</span></div>
          <div><b>{photos}</b><span>{t('stats.photos')}</span></div>
          {videos > 0 && <div><b>{videos}</b><span>{t('stats.videos')}</span></div>}
          {audios > 0 && <div><b>{audios}</b><span>{t('stats.audios')}</span></div>}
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
                  <MessageText text={l.text} />
                </Message>
              ))}
              <Message
                platform={conv.platform}
                main
                author={b.message.author}
                media={!!urls[b.message.id] && b.kind !== 'audio'}
                reactions={b.reactions.map((r) => r.emoji)}
              >
                {urls[b.message.id] && b.kind === 'photo' && <img src={urls[b.message.id]} alt="" />}
                {urls[b.message.id] && b.kind === 'video' && <video src={urls[b.message.id]} controls muted loop playsInline />}
                {urls[b.message.id] && b.kind === 'sticker' && <img className="round-sticker" src={urls[b.message.id]} alt="" />}
                {urls[b.message.id] && b.kind === 'audio' && <audio className="round-audio" src={urls[b.message.id]} controls preload="metadata" />}
                <MessageText text={b.message.text} />
              </Message>
              {b.after.map((l) => {
                const laugh = b.laughs.find((x) => x.index === l.index);
                return (
                  <Message key={l.index} platform={conv.platform} author={l.author} reacted={!!laugh} meta={laugh ? formatDelay(t, laugh.delayMs) : null}>
                    <MessageText text={l.text} />
                  </Message>
                );
              })}
              {b.laughs.length > 0 && (
                <div className="chat-laughs">
                  {b.laughs.map((l) => (
                    <span key={l.author}>
                      <b>{l.author}</b> {mediaLabel(t, l.text)} · {formatDelay(t, l.delayMs)}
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
