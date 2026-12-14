// Outils partagés par les parseurs.
// Structure commune d'un message : { id, author, timestamp, text, photo?, attachment?, reactions: [{ actor, emoji }] }
//  - photo : chemin du fichier image dans l'export (seulement si le fichier est présent)
//  - video : chemin du fichier vidéo MP4/MOV dans l'export (seulement si le fichier est présent)
//  - audio : chemin du vocal / fichier audio ; sticker : chemin du sticker WebP ou PNG (seulement si présents)
//  - reel : { id, owner, caption } pour un réel Instagram partagé (l'export n'en donne que le lien, jamais la vidéo)
//  - attachment : { name, kind, missing } pour toute pièce jointe (image, vidéo, audio, sticker, document…)

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const VIDEO_EXT = ['mp4', 'mov', 'm4v'];
const KIND_BY_EXT = {
  jpg: 'image', jpeg: 'image', png: 'image', webp: 'sticker', gif: 'image', heic: 'image',
  mp4: 'video', mov: 'video', m4v: 'video', '3gp': 'video',
  opus: 'audio', ogg: 'audio', m4a: 'audio', mp3: 'audio', aac: 'audio',
  vcf: 'contact',
};

export const extension = (name) => name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
export const isDisplayableImage = (name) => IMAGE_EXT.includes(extension(name));
// Conteneurs MP4/QuickTime : les seuls que l'on propose en manche vidéo (le navigateur vérifie ensuite qu'il sait les lire).
export const isPlayableVideo = (name) => VIDEO_EXT.includes(extension(name));
export const basename = (p) => p.split('/').pop();

// Range le chemin d'une pièce jointe présente dans l'export selon son type (photo, video, audio, sticker).
// Un GIF est une petite vidéo : il peut servir de manche vidéo comme les autres.
export function attachFile(message, kind, path, name = path) {
  if (!path) return;
  if (kind === 'image' && isDisplayableImage(name)) message.photo = path;
  else if ((kind === 'video' || kind === 'gif') && isPlayableVideo(name)) message.video = path;
  else if (kind === 'audio') message.audio = path;
  else if (kind === 'sticker' && ['webp', 'png'].includes(extension(name))) message.sticker = path;
}

export function kindOf(name) {
  const base = basename(name).toUpperCase();
  // Les stickers WhatsApp sont des .webp nommés STK-… (Android) ou …-STICKER-… (iOS)
  if (/^STK-|-STICKER-/.test(base)) return 'sticker';
  if (/-PHOTO-|^IMG-/.test(base)) return 'image';
  if (/-GIF-/.test(base)) return 'gif'; // WhatsApp exporte les GIF en MP4
  return KIND_BY_EXT[extension(name)] ?? 'document';
}

// Marques de direction et caractères invisibles insérés par WhatsApp.
const INVISIBLE = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export const stripInvisible = (s) => s.replace(INVISIBLE, '');
// Espaces insécables (U+00A0, U+202F avant AM/PM, etc.) -> espace normal
export const normalizeSpaces = (s) => s.replace(/[\u00a0\u2007\u202f]/g, ' ');

// Construit un index des fichiers de l'archive : nom de base (minuscule) -> chemin complet.
export function indexFiles(paths) {
  const byBase = new Map();
  for (const p of paths) {
    if (p.endsWith('/')) continue;
    const key = basename(p).toLowerCase();
    if (!byBase.has(key)) byBase.set(key, p);
  }
  return byBase;
}

// Deux personnes peuvent avoir le même nom affiché : la deuxième devient « Hugo (2) ».
export function namer() {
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

export function sortAndNumber(messages) {
  messages.sort((a, b) => a.timestamp - b.timestamp);
  messages.forEach((m, i) => (m.id = `m${i + 1}`));
  return messages;
}

// Participants = personnes ayant envoyé au moins un message, du plus bavard au moins bavard.
export function participantsOf(messages) {
  const counts = new Map();
  for (const m of messages) counts.set(m.author, (counts.get(m.author) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
}
