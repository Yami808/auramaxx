// Score des messages, photos et vidéos qui ont fait réagir, puis choix des manches.
import { laughStrength, words } from './laughs.js';

const MINUTE = 60_000;
const STRONG_REACTIONS = new Set(['😂', '🤣', '💀']);
const MIN_WORDS = 4;

// Fenêtre des réponses : les 8 messages suivants (dans les 10 minutes) ou tout ce qui suit dans les 5 minutes.
const WINDOW = { messages: 8, maxMessages: 20, minutes: 5, longMinutes: 10 };

const cleanEmoji = (e) => e.replace(/[\ufe0f\u200d]/g, '').replace(/\p{Emoji_Modifier}/gu, '');

export function reactionScore(message) {
  const others = message.reactions.filter((r) => r.actor && r.actor !== message.author);
  let score = 0;
  for (const r of others) score += STRONG_REACTIONS.has(cleanEmoji(r.emoji)) ? 2 : 1;
  return { score, reactions: others };
}

// Rires envoyés par d'autres personnes juste après le message.
// Un rire rapide pèse plus lourd ; chaque message intercalé divise le rire (il vise sans doute ce message-là).
export function laughsAfter(messages, i) {
  const m = messages[i];
  const byLaugher = new Map();
  let between = 0;
  for (let j = i + 1; j < messages.length && j - i <= WINDOW.maxMessages; j++) {
    const next = messages[j];
    const delay = next.timestamp - m.timestamp;
    const inWindow = (j - i <= WINDOW.messages && delay <= WINDOW.longMinutes * MINUTE) || delay <= WINDOW.minutes * MINUTE;
    if (!inWindow) break;
    if (next.author === m.author) continue;
    const strength = laughStrength(next.text);
    if (!strength) {
      between++;
      continue;
    }
    const speed = 1 + Math.exp(-delay / (1.5 * MINUTE)); // 2 tout de suite, ~1 après quelques minutes
    const weight = (strength * speed) / (1 + between);
    const prev = byLaugher.get(next.author);
    if (!prev || prev.weight < weight) byLaugher.set(next.author, { author: next.author, text: next.text, delayMs: delay, weight });
  }
  const laughs = [...byLaugher.values()].sort((a, b) => a.delayMs - b.delayMs);
  // Plusieurs rieurs différents : petit bonus en plus de la somme.
  const score = laughs.reduce((s, l) => s + l.weight, 0) * (1 + 0.1 * Math.max(0, laughs.length - 1));
  return { score, laughs };
}

// Le message peut-il servir de manche ? 'text', 'photo', 'video' ou null.
export function eligibility(message) {
  if (message.photo) return 'photo';
  if (message.video) return 'video'; // durée et poids vérifiés plus tard, dans le navigateur
  if (message.attachment) return null; // média absent de l'export, audio, sticker…
  const meaningful = words(message.text).filter((w) => !laughStrength(w));
  return meaningful.length >= MIN_WORDS ? 'text' : null;
}

const round2 = (x) => Math.round(x * 100) / 100;

export function scoreConversation(conv) {
  const { messages } = conv;
  return messages.map((message, i) => {
    const reacted = reactionScore(message);
    const laughed = laughsAfter(messages, i);
    return {
      message,
      previous: messages[i - 1] ?? null,
      index: i,
      kind: eligibility(message),
      reactions: reacted.reactions,
      laughs: laughed.laughs,
      reactionScore: round2(reacted.score),
      laughScore: round2(laughed.score),
      score: round2(reacted.score + laughed.score),
    };
  });
}

// Le type de manche est-il activé par l'hôte ?
const allowed = (kind, { photos = true, videos = true }) =>
  kind === 'text' || (kind === 'photo' && photos) || (kind === 'video' && videos);

// Candidats retenus (ayant fait réagir), du meilleur au moins bon.
export function bestCandidates(scored, options = {}) {
  return scored
    .filter((s) => s.kind && s.score > 0 && allowed(s.kind, options))
    .sort((a, b) => b.score - a.score || a.index - b.index);
}

/**
 * Choisit les manches : les meilleurs scores, répartis entre les auteurs, sans deux messages du même échange.
 * S'il n'y a pas assez de messages qui ont fait réagir, on complète avec d'autres messages valables.
 */
export function pickRounds(scored, { rounds = 10, photos = true, videos = true, random = Math.random } = {}) {
  const pool = scored.filter((s) => s.kind && allowed(s.kind, { photos, videos }));
  const picked = [];
  const perAuthor = new Map();
  // Pas deux manches du même échange ; une photo (ou vidéo) et le texte qui la commente peuvent cohabiter.
  const tooClose = (s) => picked.some((p) => p.kind === s.kind && Math.abs(p.index - s.index) <= 2);

  while (picked.length < rounds) {
    let best = null;
    let bestValue = -1;
    for (const s of pool) {
      if (picked.includes(s) || tooClose(s)) continue;
      const base = s.score > 0 ? s.score : 0.01 * random(); // messages sans réaction : en dernier, au hasard
      const value = base * 0.6 ** (perAuthor.get(s.message.author) ?? 0);
      if (value > bestValue) {
        best = s;
        bestValue = value;
      }
    }
    if (!best) break;
    picked.push(best);
    perAuthor.set(best.message.author, (perAuthor.get(best.message.author) ?? 0) + 1);
  }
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
