// Parseur des exports JSON de Telegram Desktop (« Exporter l'historique », format JSON).
// Dossier ChatExport_AAAA-MM-JJ : result.json, photos/, video_files/, voice_messages/, round_video_messages/, stickers/, animations/, files/.
// L'export de tout le compte (DataExport_…) a le même result.json, avec les conversations dans chats.list et left_chats.list.
// Format vérifié dans le code de Telegram Desktop (export_output_json.cpp, décembre 2026).
import { attachFile, basename, extension, kindOf, sortAndNumber } from './common.js';

// Conversations entre personnes : les seules proposées quand l'export contient tout le compte (ni bots, ni canaux).
const PEOPLE = new Set(['personal_chat', 'private_group', 'private_supergroup', 'public_supergroup']);

// media_type -> type de pièce jointe. Un message vidéo rond est un MP4 comme un autre ; les GIF sont aussi des MP4.
const KINDS = { sticker: 'sticker', voice_message: 'audio', audio_file: 'audio', video_message: 'video', video_file: 'video', animation: 'gif' };
const MAX_REACTIONS = 30; // par message, comme le serveur

const isChat = (json) => Array.isArray(json?.messages) && typeof json.type === 'string' && !('participants' in json);
export const isTelegramJson = (json) => isChat(json) || [json?.chats, json?.left_chats].some((c) => Array.isArray(c?.list) && c.list.some(isChat));

// Conversations d'un result.json.
export function telegramChats(json) {
  if (isChat(json)) return [json];
  return [...(json.chats?.list ?? []), ...(json.left_chats?.list ?? [])].filter((c) => isChat(c) && PEOPLE.has(c.type) && c.messages.length);
}

// Texte simple, ou liste de morceaux : chaînes et objets { type, text } (gras, lien, mention…).
const plainText = (text) => (Array.isArray(text) ? text.map((p) => (typeof p === 'string' ? p : (p?.text ?? ''))).join('') : (text ?? '')).trim();

// Deux personnes peuvent avoir le même nom affiché : la deuxième devient « Hugo (2) ».
function namer() {
  const byId = new Map();
  const used = new Set();
  return (name, id) => {
    const clean = name?.trim();
    if (!clean) return null; // compte supprimé
    const key = id ?? clean;
    if (!byId.has(key)) {
      let label = clean;
      for (let n = 2; used.has(label); n++) label = `${clean} (${n})`;
      used.add(label);
      byId.set(key, label);
    }
    return byId.get(key);
  };
}

// Telegram ne nomme que les dernières personnes qui ont réagi ; les autres comptent quand même, sans nom (« ? »).
function readReactions(list, nameOf) {
  const out = [];
  for (const r of list ?? []) {
    const emoji = r.emoji ?? (r.type === 'paid' ? '⭐' : ''); // émoji personnalisé : image absente du JSON
    const actors = (r.recent ?? []).map((x) => nameOf(x.from, x.from_id) ?? '?');
    while (actors.length < Math.min(r.count ?? 0, MAX_REACTIONS)) actors.push('?');
    out.push(...actors.map((actor) => ({ actor, emoji })));
  }
  return out.slice(0, MAX_REACTIONS);
}

// Pièce jointe : { name, kind, path, thumb }, ou null. Un fichier non exporté a pour chemin une phrase (« (File not included…) »).
function readMedia(m, resolve) {
  if (m.photo) return { name: basename(m.photo), kind: 'image', path: resolve(m.photo) };
  if (!m.file) return null;
  const path = resolve(m.file);
  const name = m.file_name ?? (path ? basename(path) : null);
  let kind = KINDS[m.media_type];
  if (!kind) {
    kind = kindOf(path ?? name ?? '');
    if (kind === 'sticker') kind = 'image'; // WebP envoyé comme fichier
  }
  if (kind === 'gif' && extension(path ?? '') === 'gif') kind = 'image';
  return { name, kind, path, thumb: resolve(m.thumbnail) };
}

/**
 * @param {object} chat une conversation (voir telegramChats)
 * @param {{ files?: Iterable<string>, dir?: string }} [options] fichiers de l'export, et dossier qui contient result.json (« ChatExport_…/ »)
 */
export function parseTelegram(chat, { files = [], dir = '' } = {}) {
  const present = files instanceof Set ? files : new Set(files);
  const resolve = (path) => (path && present.has(dir + path) ? dir + path : null);
  const nameOf = namer();
  const messages = [];

  for (const m of chat.messages) {
    if (m.type !== 'message' || m.poll) continue; // « service » : arrivées, appels, messages épinglés…
    const author = nameOf(m.from, m.from_id);
    const timestamp = m.date_unixtime ? Number(m.date_unixtime) * 1000 : new Date(m.date).getTime();
    if (!author || !Number.isFinite(timestamp)) continue;
    const text = plainText(m.text);
    const media = readMedia(m, resolve);
    if (!text && !media) continue; // position, contact, jeu…

    const message = { author, timestamp, text, reactions: readReactions(m.reactions, nameOf) };
    if (media) {
      const { name, kind, path, thumb } = media;
      attachFile(message, kind, path);
      // Sticker animé (.tgs) ou vidéo (.webm), illisible partout : son aperçu fixe le remplace.
      if (kind === 'sticker' && !message.sticker && thumb) message.sticker = thumb;
      message.attachment = { name, kind, missing: !path && !message.sticker };
    }
    messages.push(message);
  }

  return { platform: 'telegram', title: chat.name ?? null, messages: sortAndNumber(messages) };
}
