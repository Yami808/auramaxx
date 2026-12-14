// Score des messages, photos et vidéos qui ont fait réagir, puis choix des manches.
import { hypeStrength, laughStrength, removeAccents, words } from './laughs.js';

const MINUTE = 60_000;
const STRONG_REACTIONS = new Set(['😂', '🤣', '💀']);
const MIN_WORDS = 4;

// Engouement minimal pour qu'un message soit retenu : un gros rire immédiat, deux rires, ou plusieurs réactions.
// À deux ou trois, il y a moins de monde pour rire : un rire franc et rapide suffit.
// En dessous, le message n'est pris que pour atteindre le nombre minimal de manches.
export const HYPE_MIN = 2.5;
export const HYPE_MIN_SMALL = 1.8;
export const hypeMin = (people) => (people <= 3 ? HYPE_MIN_SMALL : HYPE_MIN);
// Une photo ou une vidéo se suffit souvent à elle-même : un rire franc d'une seule personne (ou une réaction) suffit.
export const HYPE_MIN_MEDIA = 1;

// Fenêtre des réponses : les 8 messages suivants (dans les 10 minutes) ou tout ce qui suit dans les 5 minutes.
const WINDOW = { messages: 8, maxMessages: 20, minutes: 5, longMinutes: 10 };
// Un rire vise surtout le dernier message avant lui, un peu celui d'avant (la chute après la mise en place)…
const TARGET_SHARES = [1, 0.35, 0.12];
// Une photo ou une vidéo est souvent ce dont tout le monde rit, même à travers une légende ou un commentaire : part pleine.
// Un message enchaîné par le même auteur (mise en place puis chute) garde une bonne part.
const MEDIA_SHARE = 1;
const BURST_SHARE = 0.6;
const BURST_MS = 2 * MINUTE;
const QUOTE_BOOST = 3; // … sauf s'il en reprend les mots (« mdrrr le parking ») : il passe alors devant
const QUOTE_MIN = 2;
const HYPE_WEIGHT = 0.6; // un « NON » ou un 😱 compte moins qu'un rire
const MIN_SHARE = 0.2; // part minimale d'un rire pour l'afficher comme réaction à ce message
// Sticker envoyé juste après le message de quelqu'un d'autre : c'est souvent une réaction (on ne sait pas ce qu'il montre).
// Il compte comme une petite réaction à ce message, et les rires qui suivent visent d'abord le message d'origine :
// le sticker n'en prend qu'une demi-part, sans occuper de rang. Un sticker envoyé seul est un message comme un autre.
const STICKER_REPLY_MS = 2 * MINUTE;
const STICKER_STRENGTH = 1; // × HYPE_WEIGHT, comme un « NON » ou un 😱
const STICKER_SHARE = 0.5;
// Médias qui se suffisent à eux-mêmes (part pleine des rires, seuil réduit). Le sticker n'en fait pas partie :
// il lui faut un vrai engouement, comme un texte.
const isMediaMessage = (m) => !!(m.photo || m.video || m.audio || m.reel);

// Snapchat n'exporte que les messages enregistrés dans le chat (conv.saved) : s'ils l'ont été, c'est qu'ils valaient le coup.
// Ils sont donc tous retenus, sans contexte (leurs voisins peuvent dater d'un autre mois) ; un rire enregistré juste après compte en plus.
const SAVED_SCORE = 2;

// Contexte affiché autour d'une manche.
export const CONTEXT = { before: 4, after: 5, gapMinutes: 30, afterMinutes: 10, chars: 300 };

const cleanEmoji = (e) => e.replace(/[\ufe0f\u200d]/g, '').replace(/\p{Emoji_Modifier}/gu, '');

export function reactionScore(message) {
  const others = message.reactions.filter((r) => r.actor && r.actor !== message.author);
  let score = 0;
  for (const r of others) score += STRONG_REACTIONS.has(cleanEmoji(r.emoji)) ? 2 : 1;
  return { score, reactions: others };
}

// Intensité de la réaction portée par un message : rire (jusqu'à 1,5) ou engouement (jusqu'à 0,6), 0 sinon.
export function responseStrength(text) {
  const laugh = laughStrength(text);
  if (laugh) return { strength: laugh, laugh: true };
  return { strength: hypeStrength(text) * HYPE_WEIGHT, laugh: false };
}

// Chercher les rires coûte cher sur une grosse conversation, et scoreWithFunny la note deux fois :
// on retient le résultat par message (les messages importés ne changent plus).
const remember = (compute) => {
  const known = new WeakMap();
  return (message) => {
    if (!known.has(message)) known.set(message, compute(message));
    return known.get(message);
  };
};
const messageStrength = remember((m) => responseStrength(m.text));
const isTextRound = remember((m) => words(m.text).filter((w) => !laughStrength(w)).length >= MIN_WORDS);

// Mots porteurs d'un texte (4 lettres au moins, sans accents), pour voir si une réaction reprend le message.
const keyWords = (text) => new Set(words(text ?? '').map((w) => removeAccents(w.toLowerCase())).filter((w) => w.length >= 4));

const inWindow = (distance, delay) =>
  (distance <= WINDOW.messages && delay <= WINDOW.longMinutes * MINUTE) || delay <= WINDOW.minutes * MINUTE;

/**
 * Répartit chaque rire (ou réaction d'engouement) entre les messages qu'il peut viser, au lieu de le compter
 * pour tous les messages de la fenêtre : le dernier message d'une autre personne prend l'essentiel,
 * les précédents un peu, et un message dont la réaction reprend les mots passe devant.
 * @returns {Map<number, Array>} index du message visé -> réponses reçues
 */
// Ce sticker répond-il au message juste avant, d'une autre personne ?
const isStickerReply = (messages, i) =>
  !!messages[i].sticker && i > 0 && messages[i - 1].author !== messages[i].author && messages[i].timestamp - messages[i - 1].timestamp <= STICKER_REPLY_MS;

// `creditLaughing` : un vrai message qui contient un rire (« j'ai mis le chat au four mdrr ») peut recevoir les rires des autres,
// au lieu d'être pris pour une simple réaction. Sert seulement à repérer les messages drôles (voir funny.js).
export function attributeResponses(messages, { creditLaughing = false } = {}) {
  const replies = messages.map((_, i) => isStickerReply(messages, i));
  const strengths = messages.map((m, i) => (replies[i] ? { strength: STICKER_STRENGTH * HYPE_WEIGHT, laugh: false } : messageStrength(m)));
  const content = messages.map((m, i) => creditLaughing && strengths[i].laugh && eligibility(m) === 'text');
  const received = new Map();
  for (let j = 0; j < messages.length; j++) {
    const { strength, laugh } = strengths[j];
    if (!strength) continue;
    const r = messages[j];
    const said = keyWords(r.text);
    const targets = [];
    let rank = 0; // les stickers-réponses n'occupent pas de rang
    for (let i = j - 1; i >= 0 && j - i <= WINDOW.maxMessages && rank < TARGET_SHARES.length; i--) {
      const m = messages[i];
      if (!inWindow(j - i, r.timestamp - m.timestamp)) break;
      // On ne réagit pas à ses propres messages, ni à une autre réaction (sauf un sticker-réponse, drôle à son tour).
      if (m.author === r.author || (strengths[i].strength && !replies[i] && !content[i])) continue;
      const base = TARGET_SHARES[rank];
      if (replies[i]) {
        targets.push({ i, share: base * STICKER_SHARE });
        continue;
      }
      rank++;
      const quoted = [...keyWords(m.text)].some((w) => said.has(w));
      const last = targets.at(-1);
      const burst = last && last.i === i + 1 && messages[last.i].author === m.author && messages[last.i].timestamp - m.timestamp <= BURST_MS;
      const share = isMediaMessage(m) ? Math.max(base, MEDIA_SHARE) : burst ? Math.max(base, BURST_SHARE) : base;
      targets.push({ i, share: quoted ? Math.max(share * QUOTE_BOOST, QUOTE_MIN) : share });
    }
    const total = targets.reduce((s, t) => s + t.share, 0);
    for (const t of targets) {
      const delay = r.timestamp - messages[t.i].timestamp;
      const speed = 1 + Math.exp(-delay / (1.5 * MINUTE)); // 2 tout de suite, ~1 après quelques minutes
      const share = t.share / total;
      const list = received.get(t.i) ?? [];
      list.push({ author: r.author, text: replies[j] ? '[sticker]' : r.text, index: j, delayMs: delay, laugh, share, weight: strength * speed * share });
      received.set(t.i, list);
    }
  }
  return received;
}

// Score des réponses reçues : chaque personne compte une fois (sa meilleure réponse), petit bonus si plusieurs réagissent.
function responseScore(responses = []) {
  const byPerson = new Map();
  for (const r of responses) if (!byPerson.has(r.author) || byPerson.get(r.author).weight < r.weight) byPerson.set(r.author, r);
  const best = [...byPerson.values()];
  const score = best.reduce((s, r) => s + r.weight, 0) * (1 + 0.15 * Math.max(0, best.length - 1));
  // À afficher : les rires et réactions qui visent vraiment ce message.
  const shown = best.filter((r) => r.share >= MIN_SHARE).sort((a, b) => a.delayMs - b.delayMs);
  return { score, laughs: shown };
}

// Rires et réactions envoyés par d'autres personnes juste après le message i.
export function laughsAfter(messages, i) {
  return responseScore(attributeResponses(messages).get(i));
}

// Marqueur de média sans texte, remplacé à l'affichage par un libellé traduit (voir MEDIA_TOKENS dans Game.jsx).
const MEDIA_KINDS = { image: '[photo]', video: '[vidéo]', gif: '[gif]', audio: '[audio]', sticker: '[sticker]', reel: '[réel]' };
const mediaLabel = (m) => MEDIA_KINDS[m.attachment?.kind] ?? (m.photo ? '[photo]' : m.video ? '[vidéo]' : '[média]');
// Fichier à montrer à la place du libellé : photo, sticker, vocal, GIF ou vidéo (chemin dans l'export).
function contextFile(m) {
  if (m.photo) return { kind: 'photo', path: m.photo };
  if (m.sticker) return { kind: 'sticker', path: m.sticker };
  if (m.audio) return { kind: 'audio', path: m.audio };
  if (m.video) return { kind: m.attachment?.kind === 'gif' ? 'gif' : 'video', path: m.video };
  return null;
}
// `photo` : chemin de l'image dans l'export ; `file` : autre média ({ kind, path }). Sans eux, le libellé reste en texte.
const contextLine = (m, index) => {
  const file = contextFile(m);
  const caption = (m.text ?? '').slice(0, CONTEXT.chars);
  return {
    author: m.author,
    text: (m.text || mediaLabel(m)).slice(0, CONTEXT.chars),
    index,
    ...(m.reel ? { reel: m.reel, caption } : {}),
    ...(file?.kind === 'photo' ? { photo: file.path, caption } : file ? { file, caption } : {}),
  };
};

// Messages d'avant : jusqu'à 4, sans remonter au-delà d'un silence de 30 minutes (on changeait de sujet).
export function contextBefore(messages, i) {
  const out = [];
  for (let k = i - 1; k >= 0 && out.length < CONTEXT.before; k--) {
    if (messages[k + 1].timestamp - messages[k].timestamp > CONTEXT.gapMinutes * MINUTE) break;
    out.unshift(contextLine(messages[k], k));
  }
  return out;
}

// Messages d'après : jusqu'à 5, dans les 10 minutes.
export function contextAfter(messages, i) {
  const out = [];
  for (let k = i + 1; k < messages.length && out.length < CONTEXT.after; k++) {
    if (messages[k].timestamp - messages[i].timestamp > CONTEXT.afterMinutes * MINUTE) break;
    out.push(contextLine(messages[k], k));
  }
  return out;
}

// Le message peut-il servir de manche ? 'text', 'photo', 'video', 'sticker', 'audio', 'reel' ou null.
export function eligibility(message) {
  if (message.photo) return 'photo';
  if (message.video) return 'video'; // durée et poids vérifiés plus tard, dans le navigateur
  if (message.sticker) return 'sticker';
  if (message.audio) return 'audio'; // durée vérifiée plus tard, dans le navigateur
  if (message.reel) return 'reel';
  if (message.attachment) return null; // média absent de l'export, document, contact…
  return isTextRound(message) ? 'text' : null;
}

const round2 = (x) => Math.round(x * 100) / 100;

export function scoreConversation(conv, options = {}) {
  const { messages } = conv;
  const received = attributeResponses(messages, options);
  const min = hypeMin(new Set(messages.map((m) => m.author)).size);
  return messages.map((message, i) => {
    const reacted = reactionScore(message);
    const laughed = responseScore(received.get(i));
    const kind = eligibility(message);
    const score = reacted.score + laughed.score + (conv.saved && kind ? SAVED_SCORE : 0);
    const threshold = isMediaMessage(message) ? Math.min(min, HYPE_MIN_MEDIA) : min;
    return {
      message,
      before: conv.saved ? [] : contextBefore(messages, i),
      after: conv.saved ? [] : contextAfter(messages, i),
      alone: !!conv.saved, // sans lien avec ses voisins
      index: i,
      kind,
      reactions: reacted.reactions,
      laughs: laughed.laughs,
      reactionScore: round2(reacted.score),
      laughScore: round2(laughed.score),
      score: round2(score),
      hyped: conv.saved ? !!kind : score >= threshold, // a vraiment fait réagir
    };
  });
}

// Le type de manche est-il activé par l'hôte ? Les stickers suivent l'option des photos, les réels celle des vidéos.
const allowed = (kind, { photos = true, videos = true, audios = true, reels = videos }) =>
  kind === 'text' || ((kind === 'photo' || kind === 'sticker') && photos) || (kind === 'video' && videos) || (kind === 'audio' && audios) || (kind === 'reel' && reels);

// Candidats retenus (ayant vraiment fait réagir), du meilleur au moins bon.
export function bestCandidates(scored, options = {}) {
  return scored
    .filter((s) => s.kind && s.hyped && allowed(s.kind, options))
    .sort((a, b) => b.score - a.score || a.index - b.index);
}

// Clé de tirage pondéré (Efraimidis-Spirakis) : u^(1/poids), entre 0 et 1, d'autant plus proche de 1 que le poids est fort.
export const drawKey = (u, weight) => (weight > 0 ? Math.max(u, 1e-12) ** (1 / weight) : 0);

// Identifiant stable d'un message d'une partie à l'autre (les index changent si l'export est refait).
export const messageKey = (m) => `${m.timestamp}|${m.author}`;

/**
 * Choisit les manches par tirage pondéré : un message qui a beaucoup fait réagir a plus de chances de sortir,
 * mais chaque partie pioche une sélection différente parmi tous les messages retenus.
 * Ordre de priorité : messages retenus (hyped) pas encore joués, puis retenus déjà joués récemment (`recent`),
 * puis ceux qui ont peu fait réagir, seulement en complément. Ceux qui n'ont fait réagir personne ne sont jamais proposés.
 * Les auteurs sont répartis et deux messages du même échange ne sortent pas ensemble.
 */
const MEDIA_SHARE_MAX = 0.4;

export function pickRounds(scored, { rounds = 10, photos = true, videos = true, audios = true, reels = videos, random = Math.random, recent = new Set() } = {}) {
  const pool = scored.filter((s) => s.kind && s.score > 0 && allowed(s.kind, { photos, videos, audios, reels }));
  const draw = new Map(pool.map((s) => [s, random()]));
  const picked = [];
  const perAuthor = new Map();
  // Pas deux manches du même échange ; une photo (ou vidéo) et le texte qui la commente peuvent cohabiter.
  const tooClose = (s) => !s.alone && picked.some((p) => p.kind === s.kind && Math.abs(p.index - s.index) <= 2);
  const tier = (s) => (s.hyped ? (recent.has(messageKey(s.message)) ? 1 : 2) : 0);

  const take = (limit, accept) => {
    while (picked.length < limit) {
      let best = null;
      let bestValue = -1;
      for (const s of pool) {
        if (!accept(s) || picked.includes(s) || tooClose(s)) continue;
        const weight = s.score * 0.6 ** (perAuthor.get(s.message.author) ?? 0);
        const value = tier(s) + drawKey(draw.get(s), weight); // la clé reste sous 1 : le palier passe d'abord
        if (value > bestValue) {
          best = s;
          bestValue = value;
        }
      }
      if (!best) return;
      picked.push(best);
      perAuthor.set(best.message.author, (perAuthor.get(best.message.author) ?? 0) + 1);
    }
  };
  // Les médias rapportent moins de points que les textes : on leur réserve une part des manches,
  // à proportion des médias retenus dans la conversation (au plus MEDIA_SHARE_MAX).
  const hyped = pool.filter((s) => s.hyped);
  const isMedia = (s) => s.kind !== 'text';
  const media = hyped.filter(isMedia).length;
  const quota = media ? Math.max(1, Math.round(rounds * Math.min(MEDIA_SHARE_MAX, media / hyped.length))) : 0;
  take(Math.min(quota, rounds), (s) => s.hyped && isMedia(s));
  take(rounds, () => true);
  return orderRounds(picked, random);
}

// Ordre des manches : mélangé, en évitant que le même auteur revienne deux fois de suite.
function orderRounds(list, random) {
  const rest = [...list];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  const out = [];
  while (rest.length) {
    const last = out.at(-1)?.message.author;
    const left = new Map();
    for (const r of rest) left.set(r.message.author, (left.get(r.message.author) ?? 0) + 1);
    // L'auteur qui a le plus de manches restantes passe d'abord, pour ne pas finir coincé sur lui.
    let i = -1;
    for (let k = 0; k < rest.length; k++) {
      const a = rest[k].message.author;
      if (a !== last && (i === -1 || left.get(a) > left.get(rest[i].message.author))) i = k;
    }
    out.push(rest.splice(i === -1 ? 0 : i, 1)[0]);
  }
  return out;
}
