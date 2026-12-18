// Prépare ce que l'hôte envoie au serveur au lancement : uniquement les messages, photos et vidéos retenus pour les manches.
import { scoreWithFunny } from './funny.js';
import { bestCandidates, drawKey, messageKey, pickRounds } from './score.js';
import { MAX_VIDEO_BYTES, secondsOf } from './videos.js';

export const MIN_ROUNDS = 3;
export const MAX_ROUNDS = 30;
export const DEFAULT_ROUNDS = 10;
export const MAX_PHOTOS = 15; // par partie, pour limiter le poids envoyé au serveur
export const MAX_VIDEOS = 5; // par partie : les vidéos ne sont pas recompressées, elles pèsent lourd
export const MAX_STICKERS = 5; // manches sticker par partie
export const MAX_AUDIOS = 3; // manches vocal par partie : un bonus, pas l'essentiel du jeu
export const MAX_REELS = 5; // manches réel par partie : de simples liens, mais chacun prend du temps à regarder
const MAX_AUDIO_TRIES = 15; // vocaux examinés au plus (trop longs ou illisibles sont sautés)
export const MAX_CONTEXT_PHOTOS = 20; // photos des messages autour des manches, par partie (plus petites)
// Autres médias des messages autour des manches, par partie. GIF et vidéos partagent le même quota.
export const CONTEXT_QUOTAS = { photo: MAX_CONTEXT_PHOTOS, sticker: 20, audio: 10, clip: 4 };
const quotaOf = (kind) => (kind === 'gif' || kind === 'video' ? 'clip' : kind);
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

// Seuls MAX_PHOTOS photos, MAX_STICKERS stickers et MAX_REELS réels (tirés au sort) peuvent être proposés à chaque partie ;
// seuls les vidéos et vocaux déjà vérifiés (checked) peuvent l'être.
function pool(scored, photos, checked, draw) {
  const keep = new Set(photos ? [...drawMedia(scored, 'photo', draw).slice(0, MAX_PHOTOS), ...drawMedia(scored, 'sticker', draw).slice(0, MAX_STICKERS)] : []);
  for (const s of drawMedia(scored, 'reel', draw).slice(0, MAX_REELS)) keep.add(s);
  return scored.filter((s) => (s.kind === 'photo' || s.kind === 'sticker' || s.kind === 'reel' ? keep.has(s) : s.kind === 'video' || s.kind === 'audio' ? checked.has(s) : true));
}

// Choisit MAX_VIDEOS vidéos jouables (tirées au sort) : lues dans l'export, assez légères,
// puis contrôlées par checkVideo (durée, format ; renvoie le fichier à envoyer ou null).
async function selectVideos(conv, scored, checkVideo, draw) {
  return selectChecked(conv, drawMedia(scored, 'video', draw), checkVideo, { max: MAX_VIDEOS, tries: MAX_VIDEO_TRIES, maxBytes: MAX_VIDEO_BYTES, file: (m) => m.video });
}

// Même chose pour les vocaux : MAX_AUDIOS vocaux courts et lisibles, contrôlés par checkAudio.
async function selectAudios(conv, scored, checkAudio, draw) {
  return selectChecked(conv, drawMedia(scored, 'audio', draw), checkAudio, { max: MAX_AUDIOS, tries: MAX_AUDIO_TRIES, maxBytes: Infinity, file: (m) => m.audio });
}

async function selectChecked(conv, drawn, check, { max, tries, maxBytes, file }) {
  const chosen = new Map();
  for (const s of drawn.filter((x) => x.score > 0).slice(0, tries)) {
    if (chosen.size >= max) break;
    const data = await conv.readFile(file(s.message));
    if (!data || data.length > maxBytes) continue;
    const ready = await check(data);
    if (ready) chosen.set(s, ready);
  }
  return chosen;
}

// Calculée une fois par conversation : au choix dans la liste, puis par l'écran de partie.
const analyses = new WeakMap();
export function analyze(conv) {
  if (!analyses.has(conv)) analyses.set(conv, analyzeNow(conv));
  return analyses.get(conv);
}

// Faux si aucun message n'a fait réagir : rien à jouer, même avec tous les médias.
export const playable = (analysis) => analysis.maxFor(true, true, true, true) > 0;

function analyzeNow(conv) {
  const scored = scoreWithFunny(conv);
  const retained = bestCandidates(scored);
  // Messages qui ont un peu fait réagir : seulement pour atteindre le nombre minimal de manches.
  const weak = scored.filter((s) => s.kind && s.score > 0 && !s.hyped);
  const count = (list, kind) => list.filter((s) => s.kind === kind).length;
  const texts = count(retained, 'text');
  const photos = count(retained, 'photo');
  const videos = count(retained, 'video');
  const stickers = count(retained, 'sticker');
  const audios = count(retained, 'audio');
  const reels = count(retained, 'reel');
  // Estimation : la durée et le poids des vidéos et des vocaux ne sont vérifiés qu'au lancement.
  const photoPool = Math.min(MAX_PHOTOS, count(scored, 'photo')) + Math.min(MAX_STICKERS, count(scored, 'sticker'));
  const videoPool = Math.min(MAX_VIDEOS, count(scored, 'video'));
  const audioPool = Math.min(MAX_AUDIOS, count(scored, 'audio'));
  const maxFor = (withPhotos, withVideos = false, withAudios = false, withReels = false) => {
    const good =
      texts +
      (withPhotos ? Math.min(photos, MAX_PHOTOS) + Math.min(stickers, MAX_STICKERS) : 0) +
      (withVideos ? Math.min(videos, MAX_VIDEOS) : 0) +
      (withAudios ? Math.min(audios, MAX_AUDIOS) : 0) +
      (withReels ? Math.min(reels, MAX_REELS) : 0);
    const extra =
      count(weak, 'text') +
      (withPhotos ? count(weak, 'photo') + count(weak, 'sticker') : 0) +
      (withVideos ? count(weak, 'video') : 0) +
      (withAudios ? count(weak, 'audio') : 0) +
      (withReels ? count(weak, 'reel') : 0);
    return Math.min(MAX_ROUNDS, Math.max(good, Math.min(MIN_ROUNDS, good + extra)));
  };
  return { scored, texts, photos, videos, stickers, audios, reels, hasPhotos: photoPool > 0, hasVideos: videoPool > 0, hasAudios: audioPool > 0, hasReels: count(scored, 'reel') > 0, maxFor };
}

const line = ({ author, text, photo, file, reel, caption }) =>
  reel ? { author, text: caption, reel } : photo ? { author, text, file: { kind: 'photo', path: photo }, caption } : file ? { author, text, file, caption } : { author, text };

// Remplace, dans le contexte des manches, le libellé (« [photo] », « [audio] »…) par le média lui-même,
// tant que le quota de son type le permet. `prepare[kind]` lit et prépare le fichier (null s'il ne convient pas) ;
// un média sans préparation, illisible ou hors quota reste affiché en texte.
async function attachContextMedia(conv, rounds, prepare, { reels }) {
  const left = { ...CONTEXT_QUOTAS };
  const cache = new Map();
  const resolve = async (l) => {
    if (l.reel && !reels) {
      const { reel, ...rest } = l; // réels refusés par l'hôte : libellé seul
      return { ...rest, text: l.text || '[réel]' };
    }
    if (!l.file) return l;
    const { file, caption, ...rest } = l;
    const ready = prepare[file.kind];
    const quota = quotaOf(file.kind);
    if (!ready || (left[quota] <= 0 && !cache.has(file.path))) return rest;
    if (!cache.has(file.path)) {
      left[quota]--;
      const data = await conv.readFile(file.path);
      cache.set(file.path, data ? await ready(data) : null);
    }
    const media = cache.get(file.path);
    return media ? { ...rest, text: caption, [file.kind]: media } : rest;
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
    ...(s.kind === 'reel' ? { reel: s.message.reel } : {}),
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
 * @param {Record<string, (data: Uint8Array) => Promise<Uint8Array|null>>} [contextMedia] prépare les autres médias du contexte
 *   (sticker, audio, gif, video) ; un type absent reste en texte
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} [checkVideo] vérifie une vidéo (navigateur) ; sans elle, pas de vidéo
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} [checkAudio] vérifie un vocal (durée, format) ; sans elle, pas de manche vocal
 * @param {(data: Uint8Array) => Promise<Uint8Array|null>} [prepareSticker] prépare un sticker de manche ; sans elle, pas de manche sticker
 * @param {Set<string>} [recent] clés (messageKey) des manches jouées récemment : repassées derrière les autres
 */
export async function buildGame(conv, scored, opts) {
  const { rounds: count, photos = true, videos = true, audios = true, reels = true, compress, compressContext, contextMedia = {}, checkVideo, checkAudio, prepareSticker } = opts;
  const { recent = new Set(), random = Math.random } = opts;
  const draw = { random, recent };
  const videoData = videos && checkVideo ? await selectVideos(conv, scored, checkVideo, draw) : new Map();
  const audioData = audios && checkAudio ? await selectAudios(conv, scored, checkAudio, draw) : new Map();
  const checked = new Map([...videoData, ...audioData]);
  // Sans préparation des stickers, ils ne peuvent pas servir de manche.
  const usable = prepareSticker ? scored : scored.filter((s) => s.kind !== 'sticker');
  const picked = pickRounds(pool(usable, photos, checked, draw), { rounds: count, photos, videos: videoData.size > 0, audios: audioData.size > 0, reels, random, recent });
  const rounds = await Promise.all(
    picked.map(async (s) => {
      const round = toRound(s);
      if (s.kind === 'video') return { ...round, video: videoData.get(s), seconds: secondsOf(videoData.get(s)) };
      if (s.kind === 'audio') return { ...round, audio: audioData.get(s), seconds: secondsOf(audioData.get(s)) };
      if (s.kind === 'sticker') {
        const data = await conv.readFile(s.message.sticker);
        const sticker = data && (await prepareSticker(data));
        return sticker ? { ...round, sticker } : null; // sticker illisible : manche écartée
      }
      if (s.kind !== 'photo') return round;
      const data = await conv.readFile(s.message.photo);
      const photo = data && (await compress(data));
      return photo ? { ...round, photo } : null; // photo illisible : manche écartée
    }),
  );
  await attachContextMedia(conv, rounds, { ...contextMedia, photo: compressContext }, { reels });
  return {
    played: picked.map((s) => messageKey(s.message)),
    platform: conv.platform,
    title: conv.title ?? null, // nom du groupe, affiché en haut de la partie
    participants: conv.participants.map((p) => p.name).sort((a, b) => a.localeCompare(b, 'fr')),
    rounds: rounds.filter(Boolean),
  };
}
