// Parseur des exports JSON de Meta : Instagram (« Télécharger vos informations ») et Messenger (Facebook).
// Fichiers : messages/<dossier>/<conversation>/message_N.json, préfixés par your_instagram_activity/ ou
// your_facebook_activity/ selon les versions de l'export. <dossier> vaut inbox, et chez Facebook aussi
// archived_threads, e2ee_cutover (historique d'avant le chiffrement de bout en bout), filtered_threads, message_requests.
// Messenger ajoute un champ « type » : Generic, Share, Call, Subscribe (arrivée), Unsubscribe (départ).
import { attachFile, basename, kindOf, sortAndNumber } from './common.js';

const UTF8 = new TextDecoder('utf-8', { fatal: true });

// Meta écrit l'UTF-8 octet par octet comme si c'était du latin-1 (« Ã© » au lieu de « é »).
// On remet les octets dans l'ordre et on les relit en UTF-8 ; si ce n'est pas du texte cassé, on ne touche à rien.
export function fixMetaEncoding(s) {
  if (typeof s !== 'string' || !/[\u0080-\u00ff]/.test(s) || /[^\u0000-\u00ff]/.test(s)) return s;
  try {
    return UTF8.decode(Uint8Array.from(s, (c) => c.charCodeAt(0)));
  } catch {
    return s;
  }
}

// Messages automatiques d'Instagram et Messenger, en anglais et en français.
const SYSTEM = [
  /^.{0,60} (?:liked a message|a aimé un message)\.?$/i,
  /^(?:liked a message|a aimé un message)$/i,
  /reacted .{1,8} to (?:your|a) message/i,
  /a réagi .{1,8} (?:à|a) (?:votre|un|son|leur) message/i,
  /^.{0,60} (?:sent an attachment|a envoyé une pièce jointe)\.?$/i,
  /^(?:you )?sent an attachment\.?$/i,
  /^vous avez envoyé une pièce jointe\.?$/i,
  // Messenger : « X a envoyé une photo. », « Vous avez envoyé un lien. », « X sent a sticker. »…
  /^.{0,60} (?:a|avez) envoyé (?:une? |des |\d+ )?(?:photos?|vidéos?|liens?|autocollants?|stickers?|gifs?|messages? vocal|messages? vocaux|pièces? jointes?|fichiers?)\.?$/i,
  /^.{0,60} sent (?:an? |\d+ )?(?:photos?|videos?|links?|stickers?|gifs?|voice messages?|attachments?|files?)\.?$/i,
  /(?:started|missed|joined) (?:an? )?(?:audio |video )?(?:call|chat)/i,
  /(?:a lancé|a démarré|a manqué|a rejoint) (?:un |l['’])?appel/i,
  /^.{0,60} (?:named the group|changed the group|changed the theme|set the emoji|set (?:the|your) nickname|added .{1,60} to the group|left the group|removed .{1,60} from the group)/i,
  /^.{0,60} (?:a nommé le groupe|a modifié le (?:nom|thème)|a changé le (?:nom|thème)|a défini|a ajouté .{1,60} au groupe|a quitté le groupe|a retiré .{1,60} du groupe)/i,
  /^.{0,60} (?:created the group|changed the group photo|a créé le groupe|a (?:changé|modifié) la photo du groupe|a mis à jour la photo du groupe)/i,
  /^(?:this message was unsent|ce message a été retiré)\.?$/i,
  /^(?:you unsent a message|vous avez retiré un message|.{0,60} (?:unsent a message|a retiré un message))\.?$/i,
];
const isSystemText = (text) => SYSTEM.some((r) => r.test(text));

// Réel Instagram : /reel/ID, /reels/ID, /tv/ID ou /compte/reel/ID. Les liens courts /share/reel/… ne donnent pas
// l'identifiant du réel, et /reels/audio/… mène à une musique : ignorés.
const REEL_URL = /https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:(?!share\/)[\w.]+\/)?(?:reels?|tv)\/(?!audio\/)([\w-]{5,40})(?![\w-])[^\s]*/i;

// Réel partagé dans un message : par le bouton Partager (share.link) ou en collant son lien dans le texte.
function reelOf(share, text) {
  const id = (share?.link?.match?.(REEL_URL) ?? text.match(REEL_URL))?.[1];
  if (!id) return null;
  return { id, owner: fixMetaEncoding(share?.original_content_owner ?? '').trim(), caption: fixMetaEncoding(share?.share_text ?? '').trim() };
}

// Types Messenger qui ne sont jamais un vrai message (arrivées, départs, appels).
const SYSTEM_TYPES = new Set(['Subscribe', 'Unsubscribe', 'Call']);

// Résout un chemin « uri » de l'export vers un fichier réellement présent dans l'archive.
// L'uri n'a pas toujours le même dossier racine que l'archive (messages/… contre your_facebook_activity/messages/…),
// et un export coupé en plusieurs zips peut ranger les photos ailleurs : en dernier recours, on cherche
// le nom du fichier (unique chez Meta, ex. 123456789_987654321.jpg).
function makeResolver(files) {
  const set = new Set(files);
  const byTail = new Map();
  const byBase = new Map();
  for (const f of files) {
    const i = f.indexOf('messages/');
    if (i >= 0) byTail.set(f.slice(i), f);
    const b = basename(f);
    byBase.set(b, byBase.has(b) ? null : f); // null = nom ambigu
  }
  return (uri) => {
    if (!uri) return null;
    const clean = uri.replace(/^\.?\//, '');
    if (set.has(clean)) return clean;
    const i = clean.indexOf('messages/');
    if (i >= 0 && byTail.has(clean.slice(i))) return byTail.get(clean.slice(i));
    return byBase.get(basename(clean)) ?? null;
  };
}

/**
 * @param {object[]} jsons contenu des message_N.json d'une même conversation
 * @param {{ files?: string[], platform?: 'instagram'|'messenger' }} [options]
 */
export function parseMeta(jsons, { files = [], platform = 'instagram' } = {}) {
  const resolve = makeResolver(files);
  const title = fixMetaEncoding(jsons.find((j) => j.title)?.title ?? null);
  const messages = [];

  for (const json of jsons) {
    for (const m of json.messages ?? []) {
      if (m.is_unsent || m.call_duration !== undefined || SYSTEM_TYPES.has(m.type)) continue;
      const author = fixMetaEncoding(m.sender_name ?? '').trim();
      if (!author) continue;
      const text = fixMetaEncoding(m.content ?? '').trim();
      const media = [
        ...(m.photos ?? []).map((p) => ({ ...p, type: 'image' })),
        ...(m.videos ?? []).map((p) => ({ ...p, type: 'video' })),
        ...(m.audio_files ?? []).map((p) => ({ ...p, type: 'audio' })),
        ...(m.gifs ?? []).map((p) => ({ ...p, type: 'image' })),
        ...(m.sticker ? [{ ...m.sticker, type: 'sticker' }] : []),
        ...(m.files ?? []).map((p) => ({ ...p, type: 'document' })),
      ];
      const reel = media.length ? null : reelOf(m.share, text);
      if (!media.length && !reel && (!text || isSystemText(text))) continue;

      const reactions = (m.reactions ?? []).map((r) => ({
        actor: fixMetaEncoding(r.actor ?? '').trim(),
        emoji: fixMetaEncoding(r.reaction ?? ''),
      }));

      const base = { author, timestamp: m.timestamp_ms, reactions };
      if (reel) {
        const own = isSystemText(text) ? '' : text.replace(REEL_URL, '').trim();
        messages.push({ ...base, text: own, reel, attachment: { name: null, kind: 'reel', missing: false } });
        continue;
      }
      if (!media.length) {
        messages.push({ ...base, text });
        continue;
      }
      // Une photo par message : un envoi de plusieurs photos devient plusieurs messages (même réactions).
      // Le texte automatique « X a envoyé une pièce jointe » n'est pas gardé comme légende.
      const caption = isSystemText(text) ? '' : text;
      media.forEach((item, i) => {
        const path = resolve(item.uri);
        const kind = item.type === 'document' ? kindOf(item.uri ?? '') : item.type;
        const message = { ...base, text: i === 0 ? caption : '', attachment: { name: item.uri ? basename(item.uri) : null, kind, missing: !path } };
        attachFile(message, kind, path);
        messages.push(message);
      });
    }
  }

  return { platform, title, messages: sortAndNumber(messages) };
}

// Un objet JSON ressemble-t-il à un message_N.json de Meta ?
export const isMetaJson = (json) =>
  !!json && Array.isArray(json.messages) && Array.isArray(json.participants) && json.messages.every((m) => 'sender_name' in m || 'timestamp_ms' in m);
