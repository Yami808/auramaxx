// Parseur de l'export JSON de Snapchat (« Mes données ») : json/chat_history.json, plus chat_media/ si les médias ont été demandés.
// Le fichier réunit toutes les conversations : { <pseudo ou identifiant de groupe>: [message, …] }, du plus récent au plus ancien.
// Snapchat n'exporte que les messages enregistrés dans le chat : il n'y a donc ni suite ni contexte (voir `saved`, score.js).
// Aucune documentation officielle : format relevé dans des outils libres qui lisent cet export (décembre 2026).
import { attachFile, basename, kindOf, namer, sortAndNumber } from './common.js';

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
// snap_history.json a presque la même forme, sans le contenu ni les médias : il n'y a rien à y deviner.
const isMessage = (m) => isObject(m) && 'From' in m && 'Media Type' in m && ('Content' in m || 'IsSaved' in m || 'Media IDs' in m);
export const isSnapchatJson = (json) => isObject(json) && Object.values(json).some((list) => Array.isArray(list) && list.some(isMessage));

/**
 * Noms affichés des amis (friends.json) et du propriétaire de l'export (account.json), présents si « Données utilisateur » est coché.
 * Sans eux, on garde les pseudos.
 * @returns {Map<string, string>} pseudo -> nom
 */
export function snapchatNames(friends, account) {
  const names = new Map();
  const add = (username, name) => {
    if (typeof username === 'string' && typeof name === 'string' && name.trim() && !names.has(username)) names.set(username, name.trim());
  };
  const me = account?.['Basic Information'];
  add(me?.Username, me?.Name);
  // Friends, Deleted Friends, Blocked Users…
  for (const list of isObject(friends) ? Object.values(friends) : []) {
    if (Array.isArray(list)) for (const f of list) add(f?.Username, f?.['Display Name']);
  }
  return names;
}

// Fichiers de chat_media par identifiant : « 2026-12-12_b~Ab12.jpg » -> « b~Ab12 ».
export function snapchatMedia(files) {
  const byId = new Map();
  for (const path of files) {
    const id = path.includes('chat_media/') && basename(path).match(/^\d{4}-\d{2}-\d{2}_(.+)\.\w+$/)?.[1];
    if (id && !byId.has(id)) byId.set(id, path);
  }
  return byId;
}

// « Created(microseconds) » contient en fait des millisecondes, ou de vraies microsecondes selon les exports.
function timeOf(m) {
  const n = Number(m['Created(microseconds)']);
  if (n > 0) return n >= 1e14 ? Math.round(n / 1000) : n;
  return Date.parse(String(m.Created ?? '').replace(/^(\S+) (\S+) UTC$/, '$1T$2Z'));
}

const clean = (s) => (typeof s === 'string' && s !== 'None' ? s.trim() : '');
const TITLE_NAMES = 4; // prénoms montrés à la place du nom d'un groupe qui n'en a pas
const GROUP_ID = /^[0-9a-f]{8}-?(?:[0-9a-f]{4}-?){3}[0-9a-f]{12}$/i;

/**
 * @param {string} key pseudo de l'autre personne, ou identifiant du groupe
 * @param {object[]} list messages de cette conversation
 * @param {{ names?: Map<string, string>, media?: Map<string, string> }} [options] voir snapchatNames et snapchatMedia
 */
export function parseSnapchat(key, list, { names = new Map(), media = new Map() } = {}) {
  const nameOf = namer();
  const all = list.filter(isMessage);
  // Certaines conversations gardent aussi des messages non enregistrés : on les écarte, sauf s'il n'y a que ça.
  const saved = all.filter((m) => m.IsSaved !== false);
  const messages = [];

  for (const m of saved.length ? saved : all) {
    const author = nameOf(names.get(m.From) ?? m.From, m.From);
    const timestamp = timeOf(m);
    if (!author || !Number.isFinite(timestamp)) continue;
    const text = clean(m.Content);
    const base = { author, timestamp, reactions: [] }; // les réactions ne sont pas exportées
    if (m['Media Type'] === 'TEXT') {
      if (text) messages.push({ ...base, text });
      continue;
    }
    if (m['Media Type'] !== 'MEDIA') continue; // appels, captures d'écran, arrivées, stickers, notes vocales…
    // Un envoi de plusieurs photos tient en un message : « b~Ab12 | b~Cd34 ».
    const paths = String(m['Media IDs'] ?? '').split('|').map((id) => media.get(id.trim())).filter(Boolean);
    paths.forEach((path, i) => {
      const kind = kindOf(path) === 'sticker' ? 'image' : kindOf(path); // photo enregistrée en WebP
      const message = { ...base, text: i === 0 ? text : '', attachment: { name: basename(path), kind, missing: false } };
      attachFile(message, kind, path);
      messages.push(message);
    });
  }

  const title = clean(all.find((m) => clean(m['Conversation Title']))?.['Conversation Title']);
  const people = [...new Set(messages.map((m) => m.author))].slice(0, TITLE_NAMES).join(', ');
  return {
    platform: 'snapchat',
    saved: true,
    title: title || names.get(key) || (GROUP_ID.test(key) && people) || key,
    messages: sortAndNumber(messages),
  };
}
