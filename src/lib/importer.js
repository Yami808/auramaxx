// Ouverture d'un export, entièrement en local (navigateur ou Node pour les tests).
// Détecte le format, liste les conversations trouvées et charge celle qu'on choisit.
import { strFromU8, unzipSync } from 'fflate';
import { participantsOf } from './parsers/common.js';
import { isMetaJson, parseMeta } from './parsers/meta.js';
import { isSnapchatJson, parseSnapchat, snapchatMedia, snapchatNames } from './parsers/snapchat.js';
import { isTelegramJson, parseTelegram, telegramChats } from './parsers/telegram.js';
import { parseWhatsApp, whatsAppScore } from './parsers/whatsapp.js';
import { openZip } from './zip.js';

export class ImportError extends Error {
  constructor(code) {
    super(code);
    this.code = code; // 'html' | 'unknown' | 'empty' | 'media' | 'unreadable'
  }
}

// messages/<inbox|archived_threads|e2ee_cutover|filtered_threads|message_requests>/<conversation>/message_N.json
const THREAD_JSON = /(?:^|\/)messages\/([a-z_0-9]+\/[^/]+)\/message_\d+\.json$/;
const THREAD_HTML = /(?:^|\/)messages\/[a-z_0-9]+\/[^/]+\/message_\d+\.html$/;
// Photos, vidéos… d'une conversation Instagram / Messenger : un export peut n'avoir que ça, sans les message_N.json.
const THREAD_MEDIA = /(?:^|\/)messages\/[a-z_0-9]+\/[^/]+\/(?:photos|videos|audio|gifs|files)\//;
// Telegram Desktop : …/ChatExport_2026-12-14/result.json, ou messages.html, messages2.html… au format HTML
const TELEGRAM_JSON = /(?:^|\/)result\.json$/;
const TELEGRAM_HTML = /(?:^|\/)messages\d*\.html$/;
// Snapchat : mydata~…/json/chat_history.json, ou html/chat_history… si « Exporter des fichiers JSON » n'a pas été coché.
// Les noms des amis sont dans friends.json, celui du propriétaire dans account.json.
const SNAPCHAT_JSON = /(?:^|\/)chat_history\.json$/;
const SNAPCHAT_FRIENDS = /(?:^|\/)friends\.json$/;
const SNAPCHAT_ACCOUNT = /(?:^|\/)account\.json$/;
const SNAPCHAT_HTML = /(?:^|\/)html\/chat_history/;
const FACEBOOK_ONLY = /(?:^|\/)(?:your_facebook_activity|messages\/(?:archived_threads|e2ee_cutover|filtered_threads))\//;
const isZip = (data) => data[0] === 0x50 && data[1] === 0x4b;

const decode = (data) => strFromU8(data).replace(/^\ufeff/, '');
const parseJson = (data) => {
  try {
    return JSON.parse(decode(data));
  } catch {
    return null;
  }
};

// « WhatsApp Chat with Les Coloc.txt », « Discussion WhatsApp avec Les Coloc.txt », « WhatsApp Chat - Les Coloc.zip »
function whatsAppTitle(name) {
  const base = name.split('/').pop().replace(/\.(txt|zip)$/i, '');
  const m = base.match(/^(?:WhatsApp Chat with|Discussion WhatsApp avec|WhatsApp Chat -|Chat de WhatsApp con)\s*(.+)$/i);
  return m ? m[1].trim() : null;
}

// Instagram ou Messenger ? D'abord le chemin des message_N.json, puis des indices dans le contenu
// (seul Messenger a le champ « Messenger Kids » ; les deux ont is_geoblocked_for_viewer),
// puis le reste de l'archive.
function metaPlatform(threadPaths, jsons, files) {
  const byPath = (paths) => {
    if (paths.some((p) => FACEBOOK_ONLY.test(p))) return 'messenger';
    if (paths.some((p) => p.includes('your_instagram_activity/'))) return 'instagram';
    return null;
  };
  const msgs = jsons.flatMap((j) => j.messages ?? []);
  const uris = msgs.flatMap((m) => [...(m.photos ?? []), ...(m.videos ?? []), ...(m.audio_files ?? [])].map((x) => x.uri ?? ''));
  return (
    byPath(threadPaths) ??
    (msgs.some((m) => 'is_unsent_image_by_messenger_kid_parent' in m) ? 'messenger' : null) ??
    byPath(uris) ??
    byPath(files) ??
    (files.some((p) => /(?:^|\/)facebook-[^/]*\//i.test(p)) ? 'messenger' : null) ??
    'instagram'
  );
}

export function finish(conv, readFile) {
  const participants = participantsOf(conv.messages);
  if (!conv.messages.length) throw new ImportError('empty');
  return { ...conv, participants, readFile };
}

function whatsAppConversation(name, text, files, readFile) {
  return {
    key: name,
    platform: 'whatsapp',
    title: whatsAppTitle(name),
    load: () => finish({ ...parseWhatsApp(text, { files }), title: whatsAppTitle(name) }, readFile),
  };
}

// Regroupe des message_N.json par conversation.
function metaConversations(entries, files, readFile) {
  const groups = new Map();
  for (const { path, json } of entries) {
    const key = path.match(THREAD_JSON)?.[1] ?? json.thread_path ?? json.title ?? 'conversation';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ path, json });
  }
  return [...groups.entries()].map(([key, list]) => {
    const jsons = list.map((x) => x.json);
    const platform = metaPlatform(list.map((x) => x.path), jsons, files);
    const conv = parseMeta(jsons, { files, platform });
    return {
      key,
      platform,
      title: conv.title,
      size: conv.messages.length,
      load: () => finish(conv, readFile),
    };
  });
}

// Une entrée par conversation de chaque result.json.
function telegramConversations(entries, files, readFile) {
  const present = new Set(files);
  return entries.flatMap(({ path, json }) => {
    const dir = path.slice(0, path.lastIndexOf('/') + 1);
    return telegramChats(json).map((chat, i) => {
      const conv = parseTelegram(chat, { files: present, dir });
      return { key: `${path}#${i}`, platform: 'telegram', title: conv.title ?? 'Telegram', size: conv.messages.length, load: () => finish(conv, readFile) };
    });
  });
}

// Une entrée par conversation de chat_history.json. Un export en plusieurs parties peut le répéter : la première compte.
function snapchatConversations(entries, all, files, readFile) {
  const json = (pattern) => all.find((x) => pattern.test(x.path))?.json;
  const options = { names: snapchatNames(json(SNAPCHAT_FRIENDS), json(SNAPCHAT_ACCOUNT)), media: snapchatMedia(files) };
  const lists = new Map();
  for (const { json } of entries) for (const [key, list] of Object.entries(json)) if (Array.isArray(list) && !lists.has(key)) lists.set(key, list);
  return [...lists]
    .map(([key, list]) => {
      const conv = parseSnapchat(key, list, options);
      return { key, platform: 'snapchat', title: conv.title, size: conv.messages.length, load: () => finish(conv, readFile) };
    })
    .filter((c) => c.size);
}

// Conversations Meta, Snapchat ou Telegram trouvées dans des fichiers JSON (null : aucune).
function jsonConversations(entries, files, readFile) {
  const meta = entries.filter((x) => isMetaJson(x.json));
  if (meta.length) return metaConversations(meta, files, readFile);
  const snapchat = entries.filter((x) => isSnapchatJson(x.json));
  if (snapchat.length) {
    const list = snapchatConversations(snapchat, entries, files, readFile);
    if (!list.length) throw new ImportError('empty');
    return list;
  }
  const telegram = entries.filter((x) => isTelegramJson(x.json));
  if (!telegram.length) {
    // Export Snapchat sans aucun message enregistré.
    if (entries.some((x) => x.json && SNAPCHAT_JSON.test(x.path))) throw new ImportError('empty');
    return null;
  }
  const list = telegramConversations(telegram, files, readFile);
  if (!list.length) throw new ImportError('empty');
  return list;
}

// Un ou plusieurs zips (Facebook coupe les gros exports : facebook-…-1.zip, facebook-…-2.zip, avec
// parfois les photos d'une conversation dans une autre partie que ses message_N.json).
const wanted = (p) => /\.txt$/i.test(p) || [THREAD_JSON, TELEGRAM_JSON, SNAPCHAT_JSON, SNAPCHAT_FRIENDS, SNAPCHAT_ACCOUNT].some((r) => r.test(p));

// Zips déjà en mémoire.
function openZips(zips) {
  const content = {};
  const where = new Map(); // chemin -> données du zip qui le contient
  for (const { data } of zips) {
    const part = unzipSync(data, {
      filter: (f) => {
        if (!f.name.endsWith('/') && !where.has(f.name)) where.set(f.name, data);
        return wanted(f.name);
      },
    });
    for (const [p, bytes] of Object.entries(part)) content[p] ??= bytes;
  }
  const files = [...where.keys()];
  const readFile = (path) => {
    const data = where.get(path);
    return data ? (unzipSync(data, { filter: (f) => f.name === path })[path] ?? null) : null;
  };
  return zipConversations(zips[0].name, content, files, readFile);
}

// Zips du navigateur, lus par morceaux : les textes tout de suite, les médias au besoin.
async function openZipBlobs(zips) {
  const content = {};
  const where = new Map(); // chemin -> zip qui le contient
  for (const { blob } of zips) {
    const zip = await readable(openZip(blob));
    for (const p of zip.names) {
      if (where.has(p)) continue;
      where.set(p, zip);
      if (wanted(p)) content[p] = await readable(zip.read(p));
    }
  }
  const readFile = async (path) => (await where.get(path)?.read(path).catch(() => null)) ?? null;
  return zipConversations(zips[0].name, content, [...where.keys()], readFile);
}

// Conversations d'un export zippé. `content` : ses textes et JSON utiles ; `files` : les chemins de tous ses fichiers.
function zipConversations(name, content, files, readFile) {
  const jsonEntries = Object.keys(content)
    .filter((p) => /\.json$/.test(p))
    .map((path) => ({ path, json: parseJson(content[path]) }));
  const found = jsonConversations(jsonEntries, files, readFile);
  if (found) return found;
  if (files.some((p) => THREAD_HTML.test(p) || SNAPCHAT_HTML.test(p))) throw new ImportError('html');

  // WhatsApp : le .txt qui ressemble le plus à une conversation.
  const best = Object.keys(content)
    .filter((p) => /\.txt$/i.test(p))
    .map((p) => ({ p, text: decode(content[p]) }))
    .map((x) => ({ ...x, score: whatsAppScore(x.text) }))
    .sort((a, b) => b.score - a.score)[0];
  if (best?.score > 0) {
    const conv = whatsAppConversation(whatsAppTitle(best.p) ? best.p : name, best.text, files, readFile);
    return [conv];
  }
  if (files.some((p) => TELEGRAM_HTML.test(p))) throw new ImportError('html');
  if (files.some((p) => THREAD_MEDIA.test(p))) throw new ImportError('media');
  throw new ImportError('unknown');
}

/**
 * @param {{ name: string, data?: Uint8Array, read?: () => Promise<Uint8Array|null> }[]} files fichiers choisis par l'utilisateur ;
 *   dans un dossier, les médias ne sont lus qu'au besoin (`read`) : `readFile` peut alors renvoyer une promesse
 * @returns {{ key: string, platform: string, title: string|null, load: () => object }[]}
 */
export function openExport(files) {
  if (!files.length) throw new ImportError('unknown');
  const zips = files.filter((f) => f.data && isZip(f.data));
  if (zips.length && zips.length === files.length) return openZips(zips);

  const jsonEntries = files
    .filter((f) => f.data && /\.json$/i.test(f.name))
    .map((f) => ({ path: f.name, json: parseJson(f.data) }));
  // Dossier déposé tel quel : les médias sont parmi les fichiers choisis.
  const byName = new Map(files.map((f) => [f.name, f]));
  const names = [...byName.keys()];
  const readFile = (path) => {
    const f = byName.get(path);
    return f?.data ?? f?.read?.() ?? null;
  };
  const found = jsonConversations(jsonEntries, names, readFile);
  if (found) return found;
  if (files.some((f) => /\.html?$/i.test(f.name))) throw new ImportError('html');
  if (names.some((p) => THREAD_MEDIA.test(p))) throw new ImportError('media');

  const txt = files.find((f) => f.data && /\.txt$/i.test(f.name)) ?? files[0];
  if (!txt.data) throw new ImportError('unknown');
  const text = decode(txt.data);
  if (whatsAppScore(text) > 0) return [whatsAppConversation(txt.name, text, names, readFile)];
  throw new ImportError('unknown');
}

const readBytes = async (file) => new Uint8Array(await file.arrayBuffer());
const READ_NOW = /\.(?:txt|json|html?)$/i;

// Fichier trop gros pour le navigateur, déplacé entre-temps, ou zip incomplet : à ne pas confondre avec un format inconnu.
const readable = (promise) =>
  promise.catch((e) => {
    console.error(e);
    throw new ImportError('unreadable');
  });

// Version navigateur : lit les File choisis ou déposés. Seuls les textes sont lus tout de suite, dans un dossier comme dans un zip :
// un export peut contenir des gigaoctets de médias.
export async function openExportFromFiles(fileList) {
  const list = [...fileList];
  const files = await Promise.all(
    list.map(async (f) => {
      const name = f.path ?? (f.webkitRelativePath || f.name);
      const file = f.file ?? f;
      if (READ_NOW.test(name)) return { name, data: await readable(readBytes(file)) };
      if ((list.length === 1 || /\.zip$/i.test(name)) && isZip(await readable(readBytes(file.slice(0, 2))))) return { name, blob: file };
      if (list.length === 1) return { name, data: await readable(readBytes(file)) };
      return { name, read: () => readBytes(file).catch(() => null) }; // fichier déplacé ou effacé entre-temps
    }),
  );
  if (files.length && files.every((f) => f.blob)) return openZipBlobs(files);
  return openExport(files);
}

// Fichiers d'un glisser-déposer, dossiers compris : { path, file }. À appeler pendant l'événement, qui vide sa liste ensuite.
export async function droppedFiles(dataTransfer) {
  const entries = [...(dataTransfer.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return dataTransfer.files;
  const out = [];
  const walk = async (entry) => {
    if (entry.isFile) {
      out.push({ path: entry.fullPath.replace(/^\//, ''), file: await new Promise((resolve, reject) => entry.file(resolve, reject)) });
      return;
    }
    const reader = entry.createReader();
    // readEntries donne au plus 100 éléments à la fois : on recommence jusqu'à une liste vide.
    for (;;) {
      const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) return;
      for (const e of batch) await walk(e);
    }
  };
  for (const e of entries) await walk(e);
  return out;
}
