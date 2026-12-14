import { useEffect, useMemo, useState } from 'react';
import { Chat, Message, MessageText, ReelCard, mediaLabel } from '../chat.jsx';
import { Stats } from '../components.jsx';
import { formatDelay, useT } from '../i18n.js';
import { scoreWithFunny } from '../lib/funny.js';
import { bestCandidates } from '../lib/score.js';
import { APPS } from './ExportGuide.jsx';

// Aperçu solo : participants, nombre de messages et photos retenus, puis classement des meilleurs.
export default function Preview({ conv, onReset }) {
  const t = useT();
  const best = useMemo(() => bestCandidates(scoreWithFunny(conv)), [conv]);
  const texts = best.filter((b) => b.kind === 'text').length;
  const photos = best.filter((b) => b.kind === 'photo').length;
  const videos = best.filter((b) => b.kind === 'video').length;
  const audios = best.filter((b) => b.kind === 'audio').length;
  const reels = best.filter((b) => b.kind === 'reel').length;
  const [urls, setUrls] = useState({});

  useEffect(() => {
    const made = {};
    let stopped = false;
    const load = async () => {
      for (const b of best) {
        if (b.kind === 'text' || b.kind === 'reel') continue;
        const data = await conv.readFile(b.message.photo ?? b.message.video ?? b.message.sticker ?? b.message.audio);
        if (stopped) return;
        const type = { video: 'video/mp4', audio: 'audio/ogg', sticker: 'image/webp' }[b.kind];
        if (data) made[b.message.id] = URL.createObjectURL(new Blob([data], type ? { type } : {}));
      }
      setUrls(made);
    };
    load();
    return () => {
      stopped = true;
      Object.values(made).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [best]);

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row">
          <h2>{conv.title ?? APPS[conv.platform].name}</h2>
          {conv.title && <span className="tag">{APPS[conv.platform].name}</span>}
        </div>
        <Stats counts={{ participants: conv.participants.length, messages: texts, photos, videos, reels, audios }} />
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
                media={b.kind === 'reel' || (!!urls[b.message.id] && b.kind !== 'audio')}
                reactions={b.reactions.map((r) => r.emoji)}
              >
                {urls[b.message.id] && b.kind === 'photo' && <img src={urls[b.message.id]} alt="" />}
                {urls[b.message.id] && b.kind === 'video' && <video src={urls[b.message.id]} controls muted loop playsInline />}
                {urls[b.message.id] && b.kind === 'sticker' && <img className="round-sticker" src={urls[b.message.id]} alt="" />}
                {urls[b.message.id] && b.kind === 'audio' && <audio className="round-audio" src={urls[b.message.id]} controls preload="metadata" />}
                {b.message.reel && <ReelCard reel={b.message.reel} />}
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
