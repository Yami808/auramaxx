// Messages Discord, tels que le serveur les transmet (slimMessage, server/discord.js).
import { attachFile, kindOf, namer, participantsOf, sortAndNumber } from './common.js';

const MAX_REACTIONS = 30; // par message, comme le serveur
// Un salon ouvert à tous peut avoir des centaines d'auteurs : on garde les plus bavards, pour que la liste de vote reste lisible.
export const MAX_AUTHORS = 30;

// Émojis propres à un serveur (« :kekw: ») : leur image n'est pas reprise, mais ceux qui rient comptent comme un 😂.
const LAUGHING = /lul|lol|kek|lmao|rofl|mdr|ptdr|xd|laugh|joy|haha|jaja|kkk/i;
const customEmoji = (name) => (LAUGHING.test(name) ? '😂' : '');

// Lien de GIF seul (bouton GIF de Discord) : affiché comme un GIF, pas comme une adresse.
const GIF_LINK = /^https:\/\/(?:(?:www\.|media\.|c\.)?tenor\.com|(?:www\.|media\d*\.)?giphy\.com|(?:www\.)?klipy\.com)\/\S+$/i;

// Codes de Discord dans le texte : mentions, salons, rôles, émojis du serveur, dates, balises « spoiler ».
function plainText(text, names) {
  return text
    .replace(/<@!?(\d+)>/g, (_, id) => `@${names.get(id) ?? '?'}`)
    .replace(/<@&\d+>/g, '@…')
    .replace(/<#\d+>/g, '#…')
    .replace(/<a?:(\w+):\d+>/g, (_, name) => customEmoji(name) || `:${name}:`)
    .replace(/<t:(\d{1,11})(?::\w)?>/g, (_, s) => new Date(Number(s) * 1000).toLocaleString())
    .replace(/\|\|([\s\S]+?)\|\|/g, '$1')
    .trim();
}

// Discord donne le nombre de réactions, pas les noms : elles comptent sans nom (« ? »), comme sur Telegram.
function readReactions(list) {
  const out = [];
  for (const { emoji, custom, count } of list) {
    const shown = custom ? customEmoji(emoji) : emoji;
    for (let i = 0; i < count && out.length < MAX_REACTIONS; i++) out.push({ actor: '?', emoji: shown });
  }
  return out;
}

const fileKind = ({ type, name }) => {
  if (type === 'image/gif') return 'image';
  const kind = type.match(/^(image|video|audio)\//)?.[1] ?? kindOf(name);
  return kind === 'sticker' ? 'image' : kind; // .webp envoyé comme fichier
};

// Format d'un sticker : 1 PNG, 2 APNG, 3 Lottie (animation illisible ici), 4 GIF.
const stickerUrl = ({ id, format }) =>
  format === 3 ? null : format === 4 ? `https://media.discordapp.net/stickers/${id}.gif` : `https://cdn.discordapp.com/stickers/${id}.png`;

/** @param {object[]} list messages dans n'importe quel ordre */
export function parseDiscord(list) {
  const nameOf = namer();
  const ordered = [...list].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const names = new Map();
  for (const m of ordered) names.set(m.author.id, nameOf(m.author.name, m.author.id));

  const messages = [];
  for (const m of ordered) {
    const author = names.get(m.author.id);
    const timestamp = Date.parse(m.date);
    if (!author || !Number.isFinite(timestamp)) continue;
    const gif = GIF_LINK.test(m.text.trim());
    const text = gif ? '' : plainText(m.text, new Map([...m.mentions.map((u) => [u.id, u.name]), ...names]));
    const [file] = m.files;
    const [sticker] = m.stickers;
    if (!text && !gif && !file && !sticker) continue; // message transféré, sondage…

    const message = { author, timestamp, text, reactions: readReactions(m.reactions) };
    if (file) {
      const kind = fileKind(file);
      attachFile(message, kind, file.url, file.name);
      message.attachment = { name: file.name, kind, missing: false };
    } else if (sticker) {
      const url = stickerUrl(sticker);
      if (url) message.sticker = url;
      message.attachment = { name: null, kind: 'sticker', missing: !url };
    } else if (gif) message.attachment = { name: null, kind: 'gif', missing: true };
    messages.push(message);
  }

  const kept = new Set(participantsOf(messages).slice(0, MAX_AUTHORS).map((p) => p.name));
  return { platform: 'discord', messages: sortAndNumber(messages.filter((m) => kept.has(m.author))) };
}
