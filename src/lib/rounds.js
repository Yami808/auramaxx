// Prépare ce que l'hôte envoie au serveur au lancement : uniquement les messages, photos et vidéos retenus pour les manches.
import { bestCandidates, drawKey, messageKey, pickRounds, scoreConversation } from './score.js';
import { MAX_VIDEO_BYTES } from './videos.js';

export const MIN_ROUNDS = 3;
export const MAX_ROUNDS = 30;
export const DEFAULT_ROUNDS = 10;
export const MAX_PHOTOS = 15; // par partie, pour limiter le poids envoyé au serveur
export const MAX_VIDEOS = 5; // par partie : les vidéos ne sont pas recompressées, elles pèsent lourd
export const MAX_CONTEXT_PHOTOS = 20; // photos des messages autour des manches, par partie (plus petites)
const MAX_VIDEO_TRIES = 20; // vidéos examinées au plus (trop longues, trop lourdes ou illisibles sont sautées)

// Médias d'un type, dans un ordre tiré au sort : retenus pas encore joués, retenus déjà joués, puis les autres ;
// dans chaque palier, plus un média a fait réagir, plus il a de chances de passer devant.
function drawMedia(scored, kind, { random, recent }) {
  const tier = (s) => (s.hyped ? (recent.has(messageKey(s.message)) ? 1 : 2) : 0);
  return scored
    .filter((s) => s.kind === kind)
    .map((s) => ({ s, key: tier(s) + drawKey(random(), s.score) }))
    .sort((a, b) => b.key - a.key)
    .map(({ s }) => s);
}

// Seules MAX_PHOTOS photos (tirées au sort) peuvent être proposées à chaque partie ;
// seules les vidéos déjà vérifiées (videoData) peuvent l'être.
function pool(scored, photos, videoData, draw) {
  const keep = new Set(photos ? drawMedia(scored, 'photo', draw).slice(0, MAX_PHOTOS) : []);
  return scored.filter((s) => (s.kind === 'photo' ? keep.has(s) : s.kind === 'video' ? videoData.has(s) : true));
}

// Choisit MAX_VIDEOS vidéos jouables (tirées au sort) : lues dans l'export, assez légères,
// puis contrôlées par checkVideo (durée, format ; renvoie le fichier à envoyer ou null).
async function selectVideos(conv, scored, checkVideo, draw) {
  const chosen = new Map();
  const candidates = drawMedia(scored, 'video', draw).filter((s) => s.score > 0).slice(0, MAX_VIDEO_TRIES);
  for (const s of candidates) {
    if (chosen.size >= MAX_VIDEOS) break;
    const data = conv.readFile(s.message.video);
    if (!data || data.length > MAX_VIDEO_BYTES) continue;
    const ready = await checkVideo(data);
    if (ready) chosen.set(s, ready);
  }
  return chosen;
}

export function analyze(conv) {
  const scored = scoreConversation(conv);
  const retained = bestCandidates(scored);
  // Messages qui ont un peu fait réagir : seulement pour atteindre le nombre minimal de manches.
  const weak = scored.filter((s) => s.kind && s.score > 0 && !s.hyped);
  const count = (list, kind) => list.filter((s) => s.kind === kind).length;
  const texts = count(retained, 'text');
  const photos = count(retained, 'photo');
  const videos = count(retained, 'video');
  // Estimation : la durée et le poids des vidéos ne sont vérifiés qu'au lancement.
  const photoPool = Math.min(MAX_PHOTOS, count(scored, 'photo'));
  const videoPool = Math.min(MAX_VIDEOS, count(scored, 'video'));
  const maxFor = (withPhotos, withVideos = false) => {
    const good = texts + (withPhotos ? Math.min(photos, MAX_PHOTOS) : 0) + (withVideos ? Math.min(videos, MAX_VIDEOS) : 0);
    const extra = count(weak, 'text') + (withPhotos ? count(weak, 'photo') : 0) + (withVideos ? count(weak, 'video') : 0);
    return Math.min(MAX_ROUNDS, Math.max(good, Math.min(MIN_ROUNDS, good + extra)));
  };
  return { scored, texts, photos, videos, hasPhotos: photoPool > 0, hasVideos: videoPool > 0, maxFor };
}

const line = ({ author, text, photo, caption }) => (photo ? { author, text, photoPath: photo, caption } : { author, text });

// Remplace, dans le contexte des manches, le « [photo] » par l'image elle-même (réduite), tant que le quota le permet.
// La photo illisible ou hors quota reste affichée en texte.
async function attachContextPhotos(conv, rounds, compressContext) {
  let left = MAX_CONTEXT_PHOTOS;
  const cache = new Map();
  const resolve = async (l) => {
    if (!l.photoPath) return l;
    const { photoPath, caption, ...rest } = l;
    if (left <= 0 && !cache.has(photoPath)) return rest;
    if (!cache.has(photoPath)) {
      left--;
      const data = conv.readFile(photoPath);
      cache.set(photoPath, data ? await compressContext(data) : null);
    }
    const photo = cache.get(photoPath);
    return photo ? { ...rest, text: caption, photo } : rest;
  };
  for (const r of rounds) {
    if (!r) continue;
    r.before = await Promise.all(r.before.map(resolve));
    r.after = await Promise.all(r.after.map(resolve));
  }
}

// Contexte : messages d'avant (affichés pendant le vote, noms masqués par le serveur) et d'après (à la révélation).
// Les rires et réactions qui tombent dans les messages d'après y sont marqués, les autres restent à part.
const toRound = (s) => {
  const laughAt = new Map(s.laughs.map((l) => [l.index, l]));
  const after = s.after.map((m) => (laughAt.has(m.index) ? { ...line(m), reacted: true, delayMs: laughAt.get(m.index).delayMs } : line(m)));
  const shown = new Set(s.after.map((m) => m.index));
  return {
    kind: s.kind,
    author: s.message.author,
    text: s.message.text ?? '',
    before: s.before.map(line),
    after,
    reactions: s.reactions.map(({ actor, emoji }) => ({ actor, emoji })),
    laughs: s.laughs.filter((l) => !shown.has(l.index)).map(({ author, text, delayMs }) => ({ author, text, delayMs })),
  };
};

/**
 * Les manches vidéo portent le fichier dans `video` (Uint8Array) : l'appelant l'envoie au serveur
 * à part, une vidéo à la fois, avant de lancer la partie.
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} compress réduit une photo (navigateur)
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} [compressContext] réduit une photo du contexte ; sans elle, « [photo] » en texte
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} [checkVideo] vérifie une vidéo (navigateur) ; sans elle, pas de vidéo
 * @param {Set<string>} [recent] clés (messageKey) des manches jouées récemment : repassées derrière les autres
 */
export async function buildGame(conv, scored, { rounds: count, photos = true, videos = true, compress, compressContext, checkVideo, recent = new Set(), random = Math.random }) {
  const draw = { random, recent };
  const videoData = videos && checkVideo ? await selectVideos(conv, scored, checkVideo, draw) : new Map();
  const picked = pickRounds(pool(scored, photos, videoData, draw), { rounds: count, photos, videos: videoData.size > 0, random, recent });
  const rounds = await Promise.all(
    picked.map(async (s) => {
      const round = toRound(s);
      if (s.kind === 'video') return { ...round, video: videoData.get(s) };
      if (s.kind !== 'photo') return round;
      const data = conv.readFile(s.message.photo);
      const photo = data && (await compress(data));
      return photo ? { ...round, photo } : null; // photo illisible : manche écartée
    }),
  );
  if (compressContext) await attachContextPhotos(conv, rounds, compressContext);
  else for (const r of rounds) if (r) for (const l of [...r.before, ...r.after]) (delete l.photoPath, delete l.caption);
  return {
    played: picked.map((s) => messageKey(s.message)),
    platform: conv.platform,
    participants: conv.participants.map((p) => p.name).sort((a, b) => a.localeCompare(b, 'fr')),
    rounds: rounds.filter(Boolean),
  };
}
