// Messages drôles par leur forme, même sans gros rire des autres.
// Règles apprises des choix d'un joueur sur une vraie conversation (une soixantaine d'échanges notés) :
//  - un rire à la FIN d'un vrai message : l'auteur raconte sa propre blague, d'autant plus s'il insiste (« … 😂😂😂 ») ;
//  - un rire au DÉBUT (« mdrr t'es sérieux ») : c'est une réaction, le message drôle est un de ceux d'avant ;
//  - parmi ceux d'avant, c'est le plus travaillé (crié ou long), pas forcément le dernier ;
//  - cette réaction seule ne prouve rien (1 bon sur 12) : il faut aussi que l'auteur rie à la fin de son message.
// Pas encore branché sur les parties : sert à un outil d'aperçu local.
import { laughStrength, words } from './laughs.js';
import { eligibility, scoreConversation } from './score.js';

const MIN_WORDS = 4;
const SELF_LAUGH = { messages: 3, ms: 60_000 }; // l'auteur rit dans les 3 messages suivants, en moins d'une minute
const CAPS_SHARE = 0.6;
const LOOK_BACK = { messages: 4, ms: 20 * 60_000 }; // un rire en début de message vise un des 4 d'avant
const FULL_LENGTH = 12; // au-delà, un message plus long n'est pas plus drôle
const SAME_MOMENT_MS = 30 * 60_000; // un seul message par moment de la conversation
// Rires reçus des autres : un seul petit rire, même immédiat, vaut 2 au plus et ne suffit donc pas…
const MIN_REACTION = 2.1;
const MIN_REACTION_AIMED = 1; // … sauf si quelqu'un répond en plus à ce message en commençant par un rire

// Nombre de mots hors rires (« mdr », « hahaha », « hdjskdhs »…).
export const meaningfulWords = (text) => words(text ?? '').filter((w) => !laughStrength(w)).length;

// Ne dit rien d'autre qu'un rire : « MDRRR », « ptdr mec », 😂😂.
export const isOnlyLaugh = (message) => laughStrength(message.text) > 0 && meaningfulWords(message.text) < MIN_WORDS;

// Mots et émojis, un par un.
const PIECES = /[\p{L}\p{N}]+|\p{Extended_Pictographic}/gu;

/**
 * Où est le rire dans un vrai message ?
 * @returns {{ place: 'start'|'middle'|'end'|null, count: number }} null : pas de rire, ou message trop court pour être autre chose qu'un rire
 */
export function laughPlace(text) {
  if (!text || meaningfulWords(text) < MIN_WORDS) return { place: null, count: 0 };
  const pieces = (text.match(PIECES) ?? []).map((p) => laughStrength(p) > 0);
  const count = pieces.filter(Boolean).length;
  if (!count) return { place: null, count };
  if (pieces.indexOf(true) <= 1) return { place: 'start', count };
  return { place: pieces.length - 1 - pieces.lastIndexOf(true) <= 1 ? 'end' : 'middle', count };
}

function isShouted(text) {
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.length > 0 && (text.match(/\p{Lu}/gu) ?? []).length / letters.length >= CAPS_SHARE;
}

/** Ce qui rend le message i drôle par sa forme. */
export function funnyShape(messages, i) {
  const m = messages[i];
  const text = m.text ?? '';
  const count = meaningfulWords(text);
  const next = messages.slice(i + 1, i + 1 + SELF_LAUGH.messages).filter((x) => x.author === m.author && x.timestamp - m.timestamp <= SELF_LAUGH.ms);
  return {
    words: count,
    onlyLaugh: isOnlyLaugh(m),
    laugh: laughPlace(text),
    laughsAfter: count >= 2 && next.some((x) => isOnlyLaugh(x) || x.attachment?.kind === 'sticker'),
    shouted: count >= 3 && isShouted(text),
  };
}

// L'auteur signale lui-même sa blague.
const ownJoke = ({ laugh, laughsAfter }) =>
  (laugh.place === 'end' ? (laugh.count >= 2 ? 1.6 : 0.6) : laugh.place === 'middle' ? 0.3 : 0) + (laughsAfter ? 1.1 : 0);
// Un cri court frappe autant qu'un long : sa longueur ne compte pas.
const length = (s) => (s.shouted ? 0.5 : Math.min(s.words, FULL_LENGTH) / FULL_LENGTH);

/** Choisir LE message d'un échange : note de forme, à comparer entre messages voisins. */
export function pickScore(messages, i) {
  const s = funnyShape(messages, i);
  if (!s.words || s.onlyLaugh) return -1;
  return (s.words >= MIN_WORDS ? 0.5 : 0) + length(s) * 0.6 + ownJoke(s) + (s.shouted ? 1 : 0) - (s.laugh.place === 'start' ? 0.5 : 0);
}

/** Message visé par une réaction qui commence par un rire : le plus travaillé des quelques messages d'avant, ou -1. */
export function reactionTarget(messages, i) {
  let best = -1;
  let bestValue = 0;
  for (let k = i - 1; k >= 0 && i - k <= LOOK_BACK.messages; k--) {
    if (messages[i].timestamp - messages[k].timestamp > LOOK_BACK.ms) break;
    if (eligibility(messages[k]) !== 'text') continue;
    const value = pickScore(messages, k);
    if (value > bestValue) {
      best = k;
      bestValue = value;
    }
  }
  return best;
}

/**
 * Note de chaque message pouvant servir de manche texte (0 : rien de drôle repéré).
 * Il faut que l'auteur rie à la fin de son message ET une vraie réaction de quelqu'un d'autre :
 * l'un sans l'autre se trompe trop souvent. Mieux vaut peu de messages, mais les bons.
 */
export function funnyScores(conv) {
  const { messages } = conv;
  // Un vrai message qui contient un rire peut aussi recevoir ceux des autres.
  const reactions = scoreConversation(conv, { creditLaughing: true });
  const aimed = new Map(); // message visé -> auteurs des réactions qui commencent par un rire
  messages.forEach((m, i) => {
    if (laughPlace(m.text).place !== 'start') return;
    const target = reactionTarget(messages, i);
    if (target !== -1 && messages[target].author !== m.author) aimed.set(target, (aimed.get(target) ?? new Set()).add(m.author));
  });
  return messages.map((m, i) => {
    if (eligibility(m) !== 'text') return 0;
    const s = funnyShape(messages, i);
    if (s.laugh.place !== 'end') return 0;
    const people = aimed.get(i)?.size ?? 0;
    const reaction = reactions[i].score;
    if (reaction < (people ? MIN_REACTION_AIMED : MIN_REACTION)) return 0;
    const others = Math.min(reaction, 4) * 0.6 + Math.min(people, 2) * 1.5;
    // Les majuscules comptent peu ici : certains groupes crient tout le temps.
    return Math.round((ownJoke(s) + others + length(s) * 0.6 + (s.shouted ? 0.3 : 0)) * 100) / 100;
  });
}

/**
 * Messages drôles que la sélection actuelle du jeu ne retient pas, du plus net au moins net.
 * @param {{ max?: number, perAuthor?: number, skip?: (index: number) => boolean }} options
 * @returns {{ index: number, score: number }[]}
 */
export function findFunny(conv, { max = 30, perAuthor = Infinity, skip = () => false } = {}) {
  const { messages } = conv;
  const current = scoreConversation(conv);
  const found = funnyScores(conv)
    .map((score, index) => ({ index, score }))
    .filter((f) => f.score > 0 && !current[f.index].hyped && !skip(f.index))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const kept = [];
  const counts = new Map();
  for (const f of found) {
    if (kept.length >= max) break;
    const { author, timestamp } = messages[f.index];
    if ((counts.get(author) ?? 0) >= perAuthor) continue;
    if (kept.some((k) => Math.abs(messages[k.index].timestamp - timestamp) < SAME_MOMENT_MS)) continue;
    kept.push(f);
    counts.set(author, (counts.get(author) ?? 0) + 1);
  }
  return kept;
}
