// Conversation affichée aux couleurs de la messagerie d'origine (WhatsApp, Instagram, Messenger).
// Les couleurs sont dans styles.css (.chat-whatsapp…), en version claire ou sombre selon le thème.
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
  for (const e of emojis) counts.set(e, (counts.get(e) ?? 0) + 1);
  return [...counts].map(([e, n]) => (n > 1 ? `${e} ${n}` : e)).join(' ');
}

// Médias sans texte (« [photo] », « [audio] »…) : affichés comme un libellé discret et traduit.
const MEDIA_TOKENS = {
  '[photo]': ['📷', 'media.photo'],
  '[vidéo]': ['🎬', 'media.video'],
  '[audio]': ['🎤', 'media.audio'],
  '[sticker]': ['💬', 'media.sticker'],
  '[gif]': ['🎞️', 'media.gif'],
  '[média]': ['📎', 'media.other'],
};
export const mediaLabel = (t, text) => (MEDIA_TOKENS[text] ? `${MEDIA_TOKENS[text][0]} ${t(MEDIA_TOKENS[text][1])}` : text);

// Texte d'un message, ou libellé du média qu'il remplace.
export function MessageText({ text }) {
  const t = useT();
  if (!text) return null;
  return MEDIA_TOKENS[text] ? <p className="msg-text msg-media-label">{mediaLabel(t, text)}</p> : <p className="msg-text">{text}</p>;
}

export function Chat({ platform, children }) {
  return <div className={`chat chat-${platform ?? 'default'}`}>{children}</div>;
}

// Un message : nom de l'auteur (dans la bulle sur WhatsApp, au-dessus ailleurs), contenu, délai éventuel, réactions.
// `main` : le message à deviner, dans la couleur des messages envoyés de la messagerie.
export function Message({ platform, author, mystery, main, reacted, media, meta, reactions, children }) {
  const inside = platform === 'whatsapp';
  const name = author ? <span className={`msg-author name-${nameColor(author)}${mystery ? ' mystery' : ''}`}>{author}</span> : null;
  return (
    <div className={['msg', main && 'msg-main', reacted && 'msg-reacted'].filter(Boolean).join(' ')}>
      {!inside && name}
      <div className={`bubble${media ? ' media' : ''}`}>
        {inside && name}
        {children}
        {meta && <span className="msg-meta">{meta}</span>}
      </div>
      {reactions?.length > 0 && <span className="msg-reactions">{groupReactions(reactions)}</span>}
    </div>
  );
}
