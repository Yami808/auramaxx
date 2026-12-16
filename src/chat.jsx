// Conversation affichée aux couleurs de la messagerie d'origine (WhatsApp, Instagram, Messenger, Telegram, Snapchat, Discord).
// Les couleurs sont dans styles.css (.chat-whatsapp…), en version claire ou sombre selon le thème.
import { useState } from 'react';
import { useT } from './i18n.js';

const NAME_COLORS = 8; // classes .name-0 à .name-7 : une couleur stable par auteur, comme dans les groupes WhatsApp

function nameColor(name) {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return h % NAME_COLORS;
}

// « 😂 😂 🔥 » → « 😂 2 · 🔥 », comme les réactions groupées sous une bulle.
function groupReactions(emojis) {
  const counts = new Map();
  for (const e of emojis.filter(Boolean)) counts.set(e, (counts.get(e) ?? 0) + 1);
  return [...counts].map(([e, n]) => (n > 1 ? `${e} ${n}` : e)).join(' ');
}

// Médias sans texte (« [photo] », « [audio] »…) : affichés comme un libellé discret et traduit.
const MEDIA_TOKENS = {
  '[photo]': ['📷', 'media.photo'],
  '[vidéo]': ['🎬', 'media.video'],
  '[audio]': ['🎤', 'media.audio'],
  '[sticker]': ['💬', 'media.sticker'],
  '[gif]': ['🎞️', 'media.gif'],
  '[réel]': ['🎬', 'media.reel'],
  '[média]': ['📎', 'media.other'],
};
export const mediaLabel = (t, text) => (MEDIA_TOKENS[text] ? `${MEDIA_TOKENS[text][0]} ${t(MEDIA_TOKENS[text][1])}` : text);

// Texte d'un message, ou libellé du média qu'il remplace.
export function MessageText({ text }) {
  const t = useT();
  if (!text) return null;
  return MEDIA_TOKENS[text] ? <p className="msg-text msg-media-label">{mediaLabel(t, text)}</p> : <p className="msg-text">{text}</p>;
}

// Réel Instagram partagé : une carte, car l'export n'en donne que le lien. La vidéo passe par le lecteur
// d'Instagram (réels publics et encore en ligne seulement), chargé d'office pour le réel à deviner (`auto`), sinon au clic
// sur « Lire le réel ». Instagram interdit la lecture automatique : il reste à appuyer sur sa flèche.
export function ReelCard({ reel, auto = false }) {
  const t = useT();
  const [playing, setPlaying] = useState(auto);
  const url = `https://www.instagram.com/reel/${reel.id}/`;
  return (
    <div className="reel">
      <div className="reel-head">
        <span aria-hidden>🎬</span>
        <b>{t('media.reel')}</b>
        {reel.owner && <span className="reel-owner">{reel.owner}</span>}
      </div>
      {reel.caption && <p className="reel-caption">{reel.caption}</p>}
      {playing ? (
        <>
          <iframe
            className="reel-player"
            src={`${url}embed/`}
            title={t('media.reel')}
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            referrerPolicy="no-referrer"
          />
          <p className="reel-notice">{t('reel.tap')}</p>
        </>
      ) : (
        <>
          <button type="button" className="reel-play" onClick={() => setPlaying(true)}>
            {t('reel.play')}
          </button>
          <p className="reel-notice">{t('reel.notice')}</p>
        </>
      )}
      <a className="reel-link" href={url} target="_blank" rel="noopener noreferrer">
        {t('reel.open')}
      </a>
    </div>
  );
}

// `title` : nom du groupe, en en-tête comme dans la messagerie.
export function Chat({ platform, title, children }) {
  return (
    <div className={`chat chat-${platform ?? 'default'}`}>
      {title && <div className="chat-head">{title}</div>}
      {children}
    </div>
  );
}

// Un message : nom de l'auteur (dans la bulle sur WhatsApp et Telegram, au-dessus ailleurs), contenu,
// délai éventuel, réactions (dans la bulle sur Telegram, à cheval sur son bord ailleurs).
// `main` : le message à deviner, dans la couleur des messages envoyés de la messagerie.
export function Message({ platform, author, mystery, main, reacted, media, meta, reactions, children }) {
  const inside = platform === 'whatsapp' || platform === 'telegram';
  const grouped = groupReactions(reactions ?? []);
  const pill = grouped && <span className="msg-reactions">{grouped}</span>;
  const name = author ? <span className={`msg-author name-${nameColor(author)}${mystery ? ' mystery' : ''}`}>{author}</span> : null;
  return (
    <div className={['msg', main && 'msg-main', reacted && 'msg-reacted'].filter(Boolean).join(' ')}>
      {!inside && name}
      <div className={`bubble${media ? ' media' : ''}`}>
        {inside && name}
        {children}
        {platform === 'telegram' && pill}
        {meta && <span className="msg-meta">{meta}</span>}
      </div>
      {platform !== 'telegram' && pill}
    </div>
  );
}
