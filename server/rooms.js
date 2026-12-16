// Salons multijoueurs : code pour rejoindre, lobby, manches, votes, révélation, scores.
// Confidentialité : le serveur ne reçoit que les messages (photos et vidéos comprises) retenus pour la partie, les garde en mémoire
// le temps de la partie et les oublie à la fin ou à la fermeture du salon. Rien n'est écrit sur disque.
import crypto from 'node:crypto';
import { fetchReelSeconds } from './reels.js';

export const DEFAULT_TIMINGS = {
  voteMs: 10_000, // temps pour voter, tant que l'hôte ne l'a pas réglé
  revealMs: 12_000, // affichage de la réponse avant la manche suivante (l'hôte peut passer)
  allVotedMs: 3000, // tout le monde a voté : dernières secondes pour changer d'avis
  emptyRoomMs: 2 * 60_000, // salon supprimé après 2 min sans personne
  hostAwayMs: 10 * 60_000, // ou 10 min sans l'hôte (lui seul a la conversation)
  sweepMs: 30_000,
};

// Temps de vote réglable par l'hôte dans le salon, en secondes (mêmes bornes dans src/screens/Lobby.jsx).
const VOTE_SECONDS = { min: 5, max: 60 };

// Une manche réel, vidéo ou vocal dure au moins le temps du média plus cette marge.
export const MEDIA_MARGIN_MS = 5000;
const MAX_REEL_SECONDS = 180; // un réel très long ne bloque pas la partie

const MAX_PLAYERS = 16;
const MAX_ROOMS = 2000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I
const CODE_LENGTH = 5;

const LIMITS = { photos: 15, photoBytes: 450_000, contextPhotos: 20, contextPhotoBytes: 160_000, contextStickers: 20, contextStickerBytes: 80_000, contextAudios: 10, contextAudioBytes: 300_000, contextClips: 4, contextClipBytes: 1_000_000, reels: 5, reelCaption: 300, title: 80, videos: 5, videoBytes: 5 * 1024 * 1024, stickers: 5, stickerBytes: 500_000, audios: 3, audioBytes: 300_000, mediaSeconds: 20, rounds: 50, participants: 200, name: 40, text: 1500, context: 500, reactions: 30, laughs: 15, laughText: 200, emoji: 16, before: 4, after: 5 };

// Pièces jointes d'un lancement, au plus : le média de chaque manche et ceux des messages autour.
export const MAX_ATTACHMENTS = LIMITS.rounds * (1 + LIMITS.before + LIMITS.after);

// Mémoire maximale des photos et vidéos, tous salons confondus. Réglable avec MAX_MEDIA_MB (voir server/index.js).
export const DEFAULT_MEDIA_MB = 200;
export const MIN_MEDIA_MB = 52; // de quoi tenir au moins une partie pleine (5 vidéos de 5 Mo, 15 photos, stickers, vocaux, et le contexte)
const MB = 1024 * 1024;

/**
 * Lit la valeur de MAX_MEDIA_MB (en Mo).
 * @returns {{ bytes: number, warning: string|null }} la valeur par défaut, avec un avertissement, si elle est invalide
 */
export function mediaLimit(value) {
  if (value === undefined || String(value).trim() === '') return { bytes: DEFAULT_MEDIA_MB * MB, warning: null };
  const mb = Number(String(value).trim());
  if (!Number.isInteger(mb) || mb < MIN_MEDIA_MB) {
    return { bytes: DEFAULT_MEDIA_MB * MB, warning: `MAX_MEDIA_MB="${value}" ignoré : un nombre entier de Mo, au moins ${MIN_MEDIA_MB}, est attendu. ${DEFAULT_MEDIA_MB} Mo utilisés.` };
  }
  return { bytes: mb * MB, warning: null };
}

const isJpeg = (b) => Buffer.isBuffer(b) && b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
// MP4 / QuickTime : boîte « ftyp » en tête, à l'octet 4.
export const isMp4 = (b) => Buffer.isBuffer(b) && b.length >= 12 && b.toString('latin1', 4, 8) === 'ftyp';
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const randomToken = () => crypto.randomBytes(16).toString('base64url');

const ms = (v) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

// Messages de contexte autour d'une manche : { author, text, photo? }. Une ligne invalide coupe la liste
// (garder l'ordre exact compte plus que de garder le reste). Une photo (JPEG, petite) peut remplacer le texte ;
// `budget.photos` compte celles qu'il reste à accepter pour toute la partie. Hors quota, la ligne devient « [photo] ».
// Les autres médias du contexte (sticker en PNG, vocal en Ogg/Opus, GIF ou vidéo courte en MP4) suivent la même règle,
// chacun avec son quota ; ils sont gardés dans `media` ({ kind, type, data, key }) et servis par /media/:code/:key.
const isPng = (b) => Buffer.isBuffer(b) && b.length > 8 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a;
const isOgg = (b) => Buffer.isBuffer(b) && b.length > 4 && b.toString('latin1', 0, 4) === 'OggS';
const isWebp = (b) => Buffer.isBuffer(b) && b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
const asBuffer = (v) => (Buffer.isBuffer(v) ? v : v instanceof Uint8Array ? Buffer.from(v) : null);
export const CONTEXT_MEDIA = {
  sticker: { check: isPng, type: 'image/png', bytes: 'contextStickerBytes', budget: 'stickers', label: '[sticker]' },
  audio: { check: isOgg, type: 'audio/ogg', bytes: 'contextAudioBytes', budget: 'audios', label: '[audio]' },
  gif: { check: isMp4, type: 'video/mp4', bytes: 'contextClipBytes', budget: 'clips', label: '[gif]' },
  video: { check: isMp4, type: 'video/mp4', bytes: 'contextClipBytes', budget: 'clips', label: '[vidéo]' },
};
export const contextBudget = () => ({ photos: LIMITS.contextPhotos, stickers: LIMITS.contextStickers, audios: LIMITS.contextAudios, clips: LIMITS.contextClips });

// Réel Instagram : seul son identifiant est accepté, jamais une adresse (la page construit elle-même le lien vers Instagram).
function cleanReel(reel) {
  if (typeof reel?.id !== 'string' || !/^[\w-]{5,40}$/.test(reel.id)) return null;
  return { id: reel.id, owner: str(reel.owner, LIMITS.name), caption: str(reel.caption, LIMITS.reelCaption) };
}
const hideInReel = (reel, name) => ({ ...reel, owner: hideName(reel.owner, name), caption: hideName(reel.caption, name) });

function contextLines(list, max, budget = { photos: 0 }) {
  const out = [];
  for (const x of Array.isArray(list) ? list.slice(0, max) : []) {
    const author = str(x?.author, LIMITS.name);
    const text = str(x?.text, LIMITS.context);
    const kind = Object.keys(CONTEXT_MEDIA).find((k) => x?.[k]);
    if (!author || (!text && !x?.photo && !kind && !x?.reel)) break; // média refusé (format, poids) : son libellé plus bas
    if (x.reel) {
      const reel = cleanReel(x.reel);
      out.push(reel ? { author, text, reel } : { author, text: text || '[réel]' });
      continue;
    }
    if (x.photo) {
      const hasPhoto = isJpeg(x.photo) && x.photo.length <= LIMITS.contextPhotoBytes;
      if (hasPhoto && budget.photos > 0) {
        budget.photos--;
        out.push({ author, text, photo: Buffer.from(x.photo), photoKey: randomToken() });
      } else out.push({ author, text: text || '[photo]' });
      continue;
    }
    if (kind) {
      const spec = CONTEXT_MEDIA[kind];
      const data = Buffer.isBuffer(x[kind]) ? x[kind] : x[kind] instanceof Uint8Array ? Buffer.from(x[kind]) : null;
      if (data && spec.check(data) && data.length <= LIMITS[spec.bytes] && budget[spec.budget] > 0) {
        budget[spec.budget]--;
        out.push({ author, text, media: { kind, type: spec.type, data: Buffer.from(data), key: randomToken() } });
      } else out.push({ author, text: text || spec.label });
      continue;
    }
    out.push({ author, text });
  }
  return out;
}

// Minuscules et sans accents, caractère par caractère : la longueur ne change pas,
// les positions trouvées dans le texte replié valent donc dans le texte d'origine.
const fold = (text) => text.split('').map((c) => c.normalize('NFD')[0].toLowerCase()[0] ?? c).join('');
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Cache le nom de l'auteur à deviner dans un texte : « @Hugo f », « @Hugo », « hugo », « HUGO », « Chloe » pour Chloé…
 * On cherche le nom complet et le prénom (premier mot), en mot entier, sans tenir compte des majuscules ni des accents.
 * Pour un numéro de téléphone (contact non enregistré), on cherche aussi ses chiffres (« @33612345678 »).
 */
export function hideName(text, name) {
  if (!text || !name) return text;
  const full = fold(name.replace(/^[\s~@]+/, '').trim());
  if (!full) return text;
  const targets = new Set([full]);
  const first = full.split(/\s+/)[0];
  if (first.length >= 2) targets.add(first);
  if (/^[+\d\s().-]+$/.test(full)) {
    const digits = full.replace(/\D/g, '');
    if (digits.length >= 6) targets.add(digits);
  }
  // Le plus long d'abord : « Hugo f » entier plutôt que « Hugo » suivi d'un « f » qui traîne.
  const alternatives = [...targets].sort((a, b) => b.length - a.length).map((t) => escapeRegExp(t).replace(/\s+/g, '\\s+'));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}_])`, 'gu');
  const folded = fold(text);
  let out = '';
  let last = 0;
  for (const m of folded.matchAll(pattern)) {
    out += text.slice(last, m.index) + '???';
    last = m.index + m[0].length;
  }
  return last ? out + text.slice(last) : text;
}

// Pendant le vote, les noms des messages d'avant sont masqués : « ??? » pour l'auteur à deviner,
// une lettre par autre personne (sinon on devinerait par élimination). Les vrais noms arrivent à la révélation.
// Le nom de l'auteur à deviner est aussi caché dans le texte de ces messages (mention ou prénom écrit en clair).
export function maskContext(lines, author) {
  const letters = new Map();
  return lines.map(({ text, author: a, photo, ...rest }) => {
    const hidden = hideName(text, author);
    const media = photo ? { photo } : {};
    if (rest.reel) media.reel = hideInReel(rest.reel, author);
    for (const k of Object.keys(CONTEXT_MEDIA)) if (rest[k]) media[k] = rest[k];
    if (a === author) return { author: '???', text: hidden, mystery: true, ...media };
    if (!letters.has(a)) letters.set(a, String.fromCharCode(65 + letters.size));
    return { author: letters.get(a), text: hidden, ...media };
  });
}

// Nettoie ce que l'hôte envoie au lancement : on ne fait jamais confiance au client.
// Les vidéos ont été envoyées avant, une par une (game:video) : une manche vidéo ne donne que
// l'identifiant reçu alors, retrouvé dans `uploads` (chaque vidéo ne sert qu'une fois).
// Messagerie d'origine, pour afficher les messages à ses couleurs.
export const PLATFORMS = ['whatsapp', 'instagram', 'messenger', 'telegram', 'snapchat', 'discord'];

export function sanitizeGame(payload, uploads = new Map()) {
  if (!payload || !Array.isArray(payload.participants) || !Array.isArray(payload.rounds)) return null;
  const participants = [...new Set(payload.participants.slice(0, LIMITS.participants).map((p) => str(p, LIMITS.name)).filter(Boolean))];
  if (participants.length < 2) return null;
  const known = new Set(participants);
  const rounds = [];
  let photos = 0;
  let stickers = 0;
  let audios = 0;
  let reels = 0;
  const used = new Set();
  const budget = contextBudget();
  for (const r of payload.rounds.slice(0, LIMITS.rounds)) {
    if (!r || typeof r !== 'object') continue;
    const author = str(r.author, LIMITS.name);
    const text = str(r.text, LIMITS.text);
    const isPhoto = r.kind === 'photo';
    const isVideo = r.kind === 'video';
    const isSticker = r.kind === 'sticker';
    const isAudio = r.kind === 'audio';
    if (!known.has(author)) continue;
    let media = {};
    if (isPhoto) {
      if (photos >= LIMITS.photos || !isJpeg(r.photo) || r.photo.length > LIMITS.photoBytes) continue;
      photos++;
      // Copie : on ne garde pas une vue sur le tampon reçu par Socket.IO.
      media = { photo: Buffer.from(r.photo), photoKey: randomToken() };
    } else if (isVideo) {
      const video = typeof r.video === 'string' && !used.has(r.video) ? uploads.get(r.video) : null;
      if (!video || used.size >= LIMITS.videos) continue;
      used.add(r.video);
      media = { video, videoKey: randomToken() };
    } else if (isSticker) {
      // Sticker en WebP (animé ou non) ou en PNG.
      const data = asBuffer(r.sticker);
      if (stickers >= LIMITS.stickers || !data || !(isWebp(data) || isPng(data)) || data.length > LIMITS.stickerBytes) continue;
      stickers++;
      media = { sticker: Buffer.from(data), stickerKey: randomToken(), stickerType: isPng(data) ? 'image/png' : 'image/webp' };
    } else if (isAudio) {
      const data = asBuffer(r.audio);
      if (audios >= LIMITS.audios || !data || !isOgg(data) || data.length > LIMITS.audioBytes) continue;
      audios++;
      media = { audio: Buffer.from(data), audioKey: randomToken() };
    } else if (r.kind === 'reel') {
      const reel = cleanReel(r.reel);
      if (reels >= LIMITS.reels || !reel) continue;
      reels++;
      media = { reel };
    } else if (!text) continue;
    rounds.push({
      kind: media.reel ? 'reel' : isPhoto ? 'photo' : isVideo ? 'video' : isSticker ? 'sticker' : isAudio ? 'audio' : 'text',
      author,
      text,
      ...media,
      // Durée de la vidéo ou du vocal, mesurée par l'hôte ; celle d'un réel est demandée à Instagram au lancement.
      ...((isVideo || isAudio) && r.seconds > 0 ? { seconds: Math.min(Number(r.seconds), LIMITS.mediaSeconds) } : {}),
      before: contextLines(r.before, LIMITS.before, budget),
      after: contextLines(r.after, LIMITS.after, budget).map((line, k) => (r.after[k]?.reacted === true ? { ...line, reacted: true, delayMs: ms(r.after[k].delayMs) } : line)),
      reactions: (Array.isArray(r.reactions) ? r.reactions : [])
        .slice(0, LIMITS.reactions)
        .map((x) => ({ actor: str(x?.actor, LIMITS.name), emoji: str(x?.emoji, LIMITS.emoji) }))
        .filter((x) => x.actor && x.emoji),
      laughs: (Array.isArray(r.laughs) ? r.laughs : [])
        .slice(0, LIMITS.laughs)
        .map((x) => ({
          author: str(x?.author, LIMITS.name),
          text: str(x?.text, LIMITS.laughText),
          delayMs: ms(x?.delayMs),
        }))
        .filter((x) => x.author && x.text),
    });
  }
  const platform = PLATFORMS.includes(payload.platform) ? payload.platform : null;
  const title = str(payload.title, LIMITS.title).replace(/\s+/g, ' ') || null;
  return rounds.length ? { platform, title, participants, rounds } : null;
}

export function cleanName(name) {
  return str(name, 20).replace(/\s+/g, ' ');
}

// Limite simple de débit : au plus `max` actions par fenêtre de `windowMs`, par clé.
// `.blocked(clé)` dit si la limite est déjà atteinte, sans compter une action de plus.
export function rateLimiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, h] of hits) if (now - h.start > windowMs) hits.delete(k);
  }, windowMs).unref();
  const hit = (key) => {
    const now = Date.now();
    let h = hits.get(key);
    if (!h || now - h.start > windowMs) hits.set(key, (h = { start: now, count: 0 }));
    return ++h.count <= max;
  };
  hit.blocked = (key) => {
    const h = hits.get(key);
    return Boolean(h) && Date.now() - h.start <= windowMs && h.count >= max;
  };
  return hit;
}

// Même limite pour une seule connexion : sans minuterie, qui survivrait à la déconnexion.
function socketLimiter(max, windowMs) {
  let start = 0;
  let count = 0;
  return () => {
    const now = Date.now();
    if (now - start > windowMs) {
      start = now;
      count = 0;
    }
    return ++count <= max;
  };
}

const isConnected = (p) => p.sockets.size > 0;

/**
 * Adresse du client, pour les limites de débit. Derrière un proxy, l'adresse de la connexion est celle du proxy,
 * la même pour tout le monde : on lit alors un en-tête posé par le proxy.
 * - 'render' : CF-Connecting-IP, que Cloudflare (devant Render) réécrit toujours. Le début de X-Forwarded-For
 *   vient du visiteur, qui peut y mettre ce qu'il veut : il ne sert qu'en repli.
 * - true (autre proxy) : la dernière adresse de X-Forwarded-For, celle que le proxy a ajoutée lui-même.
 */
export function clientAddress(handshake, trustProxy) {
  const headers = handshake?.headers ?? {};
  const forwarded = String(headers['x-forwarded-for'] ?? '').split(',').map((a) => a.trim()).filter(Boolean);
  if (trustProxy === 'render') return String(headers['cf-connecting-ip'] ?? '').trim() || forwarded[0] || handshake?.address;
  if (trustProxy) return forwarded.at(-1) || handshake?.address;
  return handshake?.address;
}

export function registerRoomHandlers(io, { maxMediaBytes = DEFAULT_MEDIA_MB * MB, trustProxy = false, reelSeconds = fetchReelSeconds, ...timings } = {}) {
  const T = { ...DEFAULT_TIMINGS, ...timings };
  const rooms = new Map();
  const canCreate = rateLimiter(5, 60_000);
  const canTryJoin = rateLimiter(15, 60_000);

  function newCode() {
    let code;
    do code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
    while (rooms.has(code));
    return code;
  }

  // ---- État envoyé aux joueurs ----

  // Lignes de contexte telles que les joueurs les reçoivent : l'adresse de la photo au lieu de ses octets.
  const publicLines = (room, lines) =>
    lines.map(({ photo, photoKey, media, ...line }) =>
      photo ? { ...line, photo: `/photo/${room.code}/${photoKey}` } : media ? { ...line, [media.kind]: `/media/${room.code}/${media.key}` } : line,
    );

  function publicState(room, viewerId) {
    const round = room.rounds[room.index];
    const inRound = round && (room.phase === 'vote' || room.phase === 'reveal');
    return {
      code: room.code,
      hostId: room.hostId,
      phase: room.phase, // lobby | vote | reveal | ended
      platform: room.platform,
      title: room.title,
      voteSeconds: room.voteMs / 1000,
      players: [...room.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        connected: isConnected(p),
        score: p.score,
        voted: room.phase === 'vote' && room.votes.has(p.id),
      })),
      roundIndex: room.index,
      roundCount: room.rounds.length,
      round: inRound
        ? {
            kind: round.kind,
            text: room.phase === 'vote' ? hideName(round.text, round.author) : round.text,
            photo: round.photo ? `/photo/${room.code}/${round.photoKey}` : null,
            video: round.video ? `/video/${room.code}/${round.videoKey}` : null,
            sticker: round.sticker ? `/media/${room.code}/${round.stickerKey}` : null,
            audio: round.audio ? `/media/${room.code}/${round.audioKey}` : null,
            reel: round.reel ? (room.phase === 'vote' ? hideInReel(round.reel, round.author) : round.reel) : null,
            before: room.phase === 'vote' ? maskContext(publicLines(room, round.before), round.author) : publicLines(room, round.before),
            choices: room.participants,
            myVote: room.votes.get(viewerId)?.choice ?? null,
            timeLeftMs: room.phase === 'vote' ? Math.max(0, room.deadline - Date.now()) : 0,
            durationMs: room.roundMs,
          }
        : null,
      // L'auteur n'est envoyé qu'une fois les votes terminés.
      reveal:
        room.phase === 'reveal'
          ? {
              author: round.author,
              reactions: round.reactions,
              laughs: round.laughs,
              after: publicLines(room, round.after),
              votes: Object.fromEntries(room.votes),
              nextInMs: Math.max(0, room.nextAt - Date.now()),
            }
          : null,
    };
  }

  const broadcast = (room) => {
    for (const p of room.players.values()) {
      if (!p.sockets.size) continue;
      const state = publicState(room, p.id);
      for (const sid of p.sockets) io.to(sid).emit('room:state', state);
    }
  };

  const contextBytes = (r) => [...r.before, ...r.after].reduce((n, l) => n + (l.photo?.length ?? 0) + (l.media?.data.length ?? 0), 0);
  const roundBytes = (rounds) =>
    rounds.reduce((n, r) => n + (r.photo?.length ?? 0) + (r.video?.length ?? 0) + (r.sticker?.length ?? 0) + (r.audio?.length ?? 0) + contextBytes(r), 0);
  const uploadBytes = (room) => [...room.uploads.values()].reduce((n, b) => n + b.length, 0);
  const roomBytes = (room) => roundBytes(room.rounds) + uploadBytes(room);
  const totalMediaBytes = () => [...rooms.values()].reduce((n, r) => n + roomBytes(r), 0);

  // Photo ou vidéo de la manche en cours (ou déjà jouée), pour les adresses /photo/:code/:key et /video/:code/:key.
  function getMedia(code, kind, key) {
    const room = rooms.get(code);
    if (!room || (room.phase !== 'vote' && room.phase !== 'reveal')) return null;
    const i = room.rounds.findIndex((r) => r[`${kind}Key`] === key);
    return i !== -1 && i <= room.index ? room.rounds[i][kind] : null;
  }
  // Photo d'un message autour d'une manche : celles d'avant dès le vote, celles d'après à la révélation seulement.
  function findContextLine(code, match) {
    const room = rooms.get(code);
    if (!room || (room.phase !== 'vote' && room.phase !== 'reveal')) return null;
    for (let i = 0; i <= room.index && i < room.rounds.length; i++) {
      const r = room.rounds[i];
      const open = i < room.index || room.phase === 'reveal';
      const line = r.before.find(match) ?? (open ? r.after.find(match) : null);
      if (line) return line;
    }
    return null;
  }
  const getContextPhoto = (code, key) => findContextLine(code, (l) => l.photoKey === key)?.photo ?? null;
  // Sticker ou vocal d'une manche, ou média d'un message autour (sticker, vocal, GIF, vidéo) : { data, type },
  // mêmes règles que les photos. Servi par /media/:code/:key.
  const getContextMedia = (code, key) => {
    const sticker = getMedia(code, 'sticker', key);
    if (sticker) return { data: sticker, type: rooms.get(code).rounds.find((r) => r.stickerKey === key).stickerType };
    const audio = getMedia(code, 'audio', key);
    if (audio) return { data: audio, type: 'audio/ogg' };
    const media = findContextLine(code, (l) => l.media?.key === key)?.media;
    return media ? { data: media.data, type: media.type } : null;
  };
  const getPhoto = (code, key) => getMedia(code, 'photo', key) ?? getContextPhoto(code, key);
  const getVideo = (code, key) => getMedia(code, 'video', key);

  function closeRoom(room) {
    clearTimeout(room.timer);
    rooms.delete(room.code);
    room.rounds = [];
    room.uploads = new Map();
    room.participants = [];
    for (const p of room.players.values()) {
      for (const sid of p.sockets) {
        const s = io.sockets.sockets.get(sid);
        if (s) s.data.roomCode = null;
        io.to(sid).emit('room:closed');
      }
    }
  }

  // ---- Déroulé ----

  function startGame(room, game) {
    room.platform = game.platform;
    room.title = game.title;
    room.participants = game.participants;
    room.rounds = game.rounds;
    room.index = -1;
    for (const p of room.players.values()) p.score = 0;
    nextRound(room);
    for (const round of room.rounds) if (round.reel) timeReel(room, round);
  }

  // Durée d'un réel : si elle arrive alors que sa manche a commencé (la première, en général), le vote est rallongé.
  async function timeReel(room, round) {
    const seconds = await reelSeconds(round.reel.id);
    if (!(seconds > 0)) return; // réel illisible : temps de vote habituel
    round.seconds = Math.min(seconds, MAX_REEL_SECONDS);
    if (room.phase !== 'vote' || room.rounds[room.index] !== round) return;
    startClock(room);
    broadcast(room);
  }

  function startClock(room) {
    const { seconds } = room.rounds[room.index];
    room.roundMs = Math.max(room.voteMs, seconds ? Math.round(seconds * 1000) + MEDIA_MARGIN_MS : 0);
    scheduleReveal(room);
  }

  // Fin du vote : au bout du chrono, ou 3 s après que tout le monde a voté (jamais plus tard que le chrono).
  // Rappelée à chaque vote, arrivée ou départ : si quelqu'un doit encore voter, il retrouve tout son temps.
  function scheduleReveal(room) {
    if (room.phase !== 'vote') return;
    const now = Date.now();
    const list = voters(room);
    const allVoted = list.length > 0 && list.every((p) => room.votes.has(p.id));
    const end = room.startedAt + room.roundMs;
    room.allVotedAt = allVoted ? (room.allVotedAt ?? now) : null; // changer d'avis ensuite ne rallonge pas
    room.deadline = allVoted ? Math.min(end, room.allVotedAt + T.allVotedMs) : end;
    clearTimeout(room.timer);
    room.timer = setTimeout(() => reveal(room), Math.max(0, room.deadline - now) + 300);
  }

  const voters = (room) => [...room.players.values()].filter(isConnected);

  function nextRound(room) {
    clearTimeout(room.timer);
    room.index += 1;
    if (room.index >= room.rounds.length) return endGame(room);
    room.phase = 'vote';
    room.votes = new Map();
    room.startedAt = Date.now();
    room.allVotedAt = null;
    startClock(room);
    broadcast(room);
  }

  // On peut changer de vote jusqu'à la révélation : seul le dernier compte, avec le bonus de rapidité de ce moment-là.
  function vote(room, playerId, choice) {
    if (room.phase !== 'vote' || !room.participants.includes(choice)) return;
    if (room.votes.get(playerId)?.choice === choice) return; // même réponse : elle garde son bonus
    const round = room.rounds[room.index];
    const speed = Math.max(0, 1 - (Date.now() - room.startedAt) / room.roundMs);
    room.votes.set(playerId, { choice, points: choice === round.author ? 100 + Math.round(50 * speed) : 0 });
    scheduleReveal(room);
    broadcast(room);
  }

  function reveal(room) {
    if (room.phase !== 'vote') return;
    clearTimeout(room.timer);
    for (const [id, v] of room.votes) {
      const p = room.players.get(id);
      if (p) p.score += v.points;
    }
    room.phase = 'reveal';
    room.nextAt = Date.now() + T.revealMs;
    room.timer = setTimeout(() => nextRound(room), T.revealMs);
    broadcast(room);
  }

  function endGame(room) {
    clearTimeout(room.timer);
    room.phase = 'ended';
    // La partie est finie : on oublie les messages.
    room.rounds = [];
    room.uploads = new Map();
    room.participants = [];
    room.votes = new Map();
    broadcast(room);
  }

  // ---- Entrée / sortie ----

  function attach(socket, room, player) {
    // Une connexion n'occupe qu'une place : sinon l'ancienne resterait « connectée » et le salon ne s'effacerait jamais.
    if (socket.data.roomCode && socket.data.playerId !== player.id) detach(socket, { explicit: socket.data.roomCode !== room.code });
    player.sockets.add(socket.id);
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    if (player.id === room.hostId) room.hostSeenAt = Date.now();
    room.emptySince = null;
    scheduleReveal(room);
    broadcast(room);
    return { ok: true, code: room.code, playerId: player.id, token: player.token };
  }

  function addPlayer(room, name) {
    const taken = new Set([...room.players.values()].map((p) => p.name.toLowerCase()));
    let unique = name;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;
    const p = { id: randomToken().slice(0, 10), token: randomToken(), name: unique, score: 0, sockets: new Set() };
    room.players.set(p.id, p);
    return p;
  }

  function detach(socket, { explicit }) {
    const room = rooms.get(socket.data.roomCode);
    const playerId = socket.data.playerId;
    socket.data.roomCode = null;
    socket.data.playerId = null;
    if (!room) return;
    const p = room.players.get(playerId);
    if (!p) return;
    p.sockets.delete(socket.id);
    if (explicit) {
      // L'hôte qui quitte ferme le salon : lui seul a la conversation.
      if (playerId === room.hostId) return closeRoom(room);
      room.players.delete(playerId);
    }
    if (playerId === room.hostId && !isConnected(p)) room.hostSeenAt = Date.now();
    if (!voters(room).length) room.emptySince = Date.now();
    scheduleReveal(room);
    broadcast(room);
  }

  const sweep = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      const host = room.players.get(room.hostId);
      const hostAway = !host || (!isConnected(host) && now - room.hostSeenAt > T.hostAwayMs);
      const empty = room.emptySince && now - room.emptySince > T.emptyRoomMs;
      if (hostAway || empty) closeRoom(room);
    }
  }, T.sweepMs);
  sweep.unref();

  // ---- Sockets ----

  io.on('connection', (socket) => {
    const flood = socketLimiter(30, 5000);
    socket.use((_packet, next) => (flood() ? next() : undefined));
    const key = clientAddress(socket.handshake, trustProxy) || socket.id;
    const reply = (cb, value) => typeof cb === 'function' && cb(value);
    const currentRoom = () => rooms.get(socket.data.roomCode);
    const isHost = (room) => room && room.hostId === socket.data.playerId;

    socket.on('room:create', (payload, cb) => {
      const name = cleanName(payload?.name);
      if (!name) return reply(cb, { error: 'name' });
      if (!canCreate(key) || rooms.size >= MAX_ROOMS) return reply(cb, { error: 'tooMany' });
      const room = {
        code: newCode(),
        hostId: null,
        phase: 'lobby',
        players: new Map(),
        platform: null,
        title: null,
        voteMs: T.voteMs,
        participants: [],
        rounds: [],
        uploads: new Map(), // vidéos envoyées par l'hôte pour la partie qu'il va lancer
        index: -1,
        votes: new Map(),
        hostSeenAt: Date.now(),
        emptySince: null,
      };
      rooms.set(room.code, room);
      const host = addPlayer(room, name);
      room.hostId = host.id;
      reply(cb, attach(socket, room, host));
    });

    socket.on('room:join', (payload, cb) => {
      const code = str(payload?.code, CODE_LENGTH).toUpperCase();
      const room = rooms.get(code);
      // Reconnexion (rechargement de la page) : on retrouve sa place grâce au jeton.
      const token = typeof payload?.token === 'string' ? payload.token : null;
      const existing = room && token && [...room.players.values()].find((p) => p.token === token);
      if (existing) return reply(cb, attach(socket, room, existing));
      // Trop de codes faux : même un bon code est refusé, sinon on pourrait les essayer tous.
      if (canTryJoin.blocked(key)) return reply(cb, { error: 'tooMany' });
      if (!room || (token && !payload?.name)) {
        canTryJoin(key);
        return reply(cb, { error: 'noRoom' });
      }
      // Déjà assis dans ce salon (double clic) : on garde sa place.
      const seat = socket.data.roomCode === code && room.players.get(socket.data.playerId);
      if (seat) return reply(cb, attach(socket, room, seat));
      // Partie en cours : personne de nouveau n'entre, pour ne pas lire des messages sans y avoir été attendu.
      if (room.phase === 'vote' || room.phase === 'reveal') return reply(cb, { error: 'playing' });
      const name = cleanName(payload?.name);
      if (!name) return reply(cb, { error: 'name' });
      if (room.players.size >= MAX_PLAYERS) return reply(cb, { error: 'full' });
      reply(cb, attach(socket, room, addPlayer(room, name)));
    });

    socket.on('room:leave', (_payload, cb) => {
      detach(socket, { explicit: true });
      reply(cb, { ok: true });
    });

    // Une vidéo de la partie à venir, envoyée seule pour ne pas gonfler game:start.
    socket.on('game:video', (payload, cb) => {
      const room = currentRoom();
      if (!isHost(room) || (room.phase !== 'lobby' && room.phase !== 'ended')) return reply(cb, { error: 'notHost' });
      const data = payload?.data;
      if (!isMp4(data) || data.length > LIMITS.videoBytes) return reply(cb, { error: 'invalid' });
      if (room.uploads.size >= LIMITS.videos) return reply(cb, { error: 'tooMany' });
      if (totalMediaBytes() + data.length > maxMediaBytes) return reply(cb, { error: 'busy' });
      const id = randomToken();
      room.uploads.set(id, Buffer.from(data));
      reply(cb, { ok: true, id });
    });

    socket.on('game:start', (payload, cb) => {
      const room = currentRoom();
      if (!isHost(room) || (room.phase !== 'lobby' && room.phase !== 'ended')) return reply(cb, { error: 'notHost' });
      // Les vidéos envoyées servent à ce lancement seulement : celles qui ne sont pas utilisées sont oubliées.
      const uploads = room.uploads;
      room.uploads = new Map();
      const game = sanitizeGame(payload, uploads);
      if (!game) return reply(cb, { error: 'invalid' });
      if (totalMediaBytes() - roundBytes(room.rounds) + roundBytes(game.rounds) > maxMediaBytes) {
        return reply(cb, { error: 'busy' });
      }
      const { voteSeconds } = payload;
      if (Number.isInteger(voteSeconds)) room.voteMs = Math.min(Math.max(voteSeconds, VOTE_SECONDS.min), VOTE_SECONDS.max) * 1000;
      startGame(room, game);
      reply(cb, { ok: true });
    });

    socket.on('game:vote', (payload) => {
      const room = currentRoom();
      if (room && typeof payload?.choice === 'string') vote(room, socket.data.playerId, payload.choice);
    });

    socket.on('game:next', () => {
      const room = currentRoom();
      if (isHost(room) && room.phase === 'reveal') nextRound(room);
    });

    socket.on('game:lobby', () => {
      const room = currentRoom();
      if (!isHost(room) || room.phase !== 'ended') return;
      room.phase = 'lobby';
      room.index = -1;
      for (const [id, p] of room.players) if (!isConnected(p) && id !== room.hostId) room.players.delete(id);
      broadcast(room);
    });

    socket.on('disconnect', () => detach(socket, { explicit: false }));
  });

  return {
    rooms,
    maxMediaBytes,
    getPhoto,
    getVideo,
    getContextMedia,
    close: () => {
      clearInterval(sweep);
      for (const room of rooms.values()) clearTimeout(room.timer);
    },
  };
}
