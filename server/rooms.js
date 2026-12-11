// Salons multijoueurs : code pour rejoindre, lobby, manches, votes, révélation, scores.
// Confidentialité : le serveur ne reçoit que les messages (photos et vidéos comprises) retenus pour la partie, les garde en mémoire
// le temps de la partie et les oublie à la fin ou à la fermeture du salon. Rien n'est écrit sur disque.
import crypto from 'node:crypto';

export const DEFAULT_TIMINGS = {
  voteMs: 20_000, // temps pour voter
  revealMs: 12_000, // affichage de la réponse avant la manche suivante (l'hôte peut passer)
  allVotedMs: 600, // petit délai quand tout le monde a voté
  emptyRoomMs: 2 * 60_000, // salon supprimé après 2 min sans personne
  hostAwayMs: 10 * 60_000, // ou 10 min sans l'hôte (lui seul a la conversation)
  sweepMs: 30_000,
};

const MAX_PLAYERS = 16;
const MAX_ROOMS = 2000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I
const CODE_LENGTH = 5;

const LIMITS = { photos: 15, photoBytes: 450_000, videos: 5, videoBytes: 5 * 1024 * 1024, rounds: 50, participants: 200, name: 40, text: 1500, context: 500, reactions: 30, laughs: 15, laughText: 200, emoji: 16, before: 4, after: 5 };

// Mémoire maximale des photos et vidéos, tous salons confondus. Réglable avec MAX_MEDIA_MB (voir server/index.js).
export const DEFAULT_MEDIA_MB = 200;
export const MIN_MEDIA_MB = 32; // de quoi tenir au moins une partie pleine (5 vidéos de 5 Mo + 15 photos)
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

// Messages de contexte autour d'une manche : { author, text }. Une ligne invalide coupe la liste
// (garder l'ordre exact compte plus que de garder le reste).
function contextLines(list, max) {
  const out = [];
  for (const x of Array.isArray(list) ? list.slice(0, max) : []) {
    const author = str(x?.author, LIMITS.name);
    const text = str(x?.text, LIMITS.context);
    if (!author || !text) break;
    out.push({ author, text });
  }
  return out;
}

// Pendant le vote, les noms des messages d'avant sont masqués : « ??? » pour l'auteur à deviner,
// une lettre par autre personne (sinon on devinerait par élimination). Les vrais noms arrivent à la révélation.
export function maskContext(lines, author) {
  const letters = new Map();
  return lines.map(({ text, author: a }) => {
    if (a === author) return { author: '???', text, mystery: true };
    if (!letters.has(a)) letters.set(a, String.fromCharCode(65 + letters.size));
    return { author: letters.get(a), text };
  });
}

// Nettoie ce que l'hôte envoie au lancement : on ne fait jamais confiance au client.
// Les vidéos ont été envoyées avant, une par une (game:video) : une manche vidéo ne donne que
// l'identifiant reçu alors, retrouvé dans `uploads` (chaque vidéo ne sert qu'une fois).
// Messagerie d'origine, pour afficher les messages à ses couleurs.
export const PLATFORMS = ['whatsapp', 'instagram', 'messenger'];

export function sanitizeGame(payload, uploads = new Map()) {
  if (!payload || !Array.isArray(payload.participants) || !Array.isArray(payload.rounds)) return null;
  const participants = [...new Set(payload.participants.slice(0, LIMITS.participants).map((p) => str(p, LIMITS.name)).filter(Boolean))];
  if (participants.length < 2) return null;
  const known = new Set(participants);
  const rounds = [];
  let photos = 0;
  const used = new Set();
  for (const r of payload.rounds.slice(0, LIMITS.rounds)) {
    if (!r || typeof r !== 'object') continue;
    const author = str(r.author, LIMITS.name);
    const text = str(r.text, LIMITS.text);
    const isPhoto = r.kind === 'photo';
    const isVideo = r.kind === 'video';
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
    } else if (!text) continue;
    rounds.push({
      kind: isPhoto ? 'photo' : isVideo ? 'video' : 'text',
      author,
      text,
      ...media,
      before: contextLines(r.before, LIMITS.before),
      after: contextLines(r.after, LIMITS.after).map((line, k) => (r.after[k]?.reacted === true ? { ...line, reacted: true, delayMs: ms(r.after[k].delayMs) } : line)),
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
  return rounds.length ? { platform, participants, rounds } : null;
}

export function cleanName(name) {
  return str(name, 20).replace(/\s+/g, ' ');
}

// Limite simple de débit : au plus `max` actions par fenêtre de `windowMs`, par clé.
function rateLimiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, h] of hits) if (now - h.start > windowMs) hits.delete(k);
  }, windowMs).unref();
  return (key) => {
    const now = Date.now();
    let h = hits.get(key);
    if (!h || now - h.start > windowMs) hits.set(key, (h = { start: now, count: 0 }));
    return ++h.count <= max;
  };
}

const isConnected = (p) => p.sockets.size > 0;

export function registerRoomHandlers(io, { maxMediaBytes = DEFAULT_MEDIA_MB * MB, ...timings } = {}) {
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

  function publicState(room, viewerId) {
    const round = room.rounds[room.index];
    const inRound = round && (room.phase === 'vote' || room.phase === 'reveal');
    return {
      code: room.code,
      hostId: room.hostId,
      phase: room.phase, // lobby | vote | reveal | ended
      platform: room.platform,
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
            text: round.text,
            photo: round.photo ? `/photo/${room.code}/${round.photoKey}` : null,
            video: round.video ? `/video/${room.code}/${round.videoKey}` : null,
            before: room.phase === 'vote' ? maskContext(round.before, round.author) : round.before,
            choices: room.participants,
            myVote: room.votes.get(viewerId)?.choice ?? null,
            timeLeftMs: room.phase === 'vote' ? Math.max(0, room.deadline - Date.now()) : 0,
            durationMs: T.voteMs,
          }
        : null,
      // L'auteur n'est envoyé qu'une fois les votes terminés.
      reveal:
        room.phase === 'reveal'
          ? {
              author: round.author,
              reactions: round.reactions,
              laughs: round.laughs,
              after: round.after,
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

  const roundBytes = (rounds) => rounds.reduce((n, r) => n + (r.photo?.length ?? 0) + (r.video?.length ?? 0), 0);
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
  const getPhoto = (code, key) => getMedia(code, 'photo', key);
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
    room.participants = game.participants;
    room.rounds = game.rounds;
    room.index = -1;
    for (const p of room.players.values()) p.score = 0;
    nextRound(room);
  }

  const voters = (room) => [...room.players.values()].filter(isConnected);

  function nextRound(room) {
    clearTimeout(room.timer);
    room.index += 1;
    if (room.index >= room.rounds.length) return endGame(room);
    room.phase = 'vote';
    room.votes = new Map();
    room.startedAt = Date.now();
    room.deadline = room.startedAt + T.voteMs;
    room.timer = setTimeout(() => reveal(room), T.voteMs + 300);
    broadcast(room);
  }

  function maybeAllVoted(room) {
    const list = voters(room);
    if (room.phase === 'vote' && list.length && list.every((p) => room.votes.has(p.id))) {
      clearTimeout(room.timer);
      room.timer = setTimeout(() => reveal(room), T.allVotedMs);
    }
  }

  function vote(room, playerId, choice) {
    if (room.phase !== 'vote' || room.votes.has(playerId) || !room.participants.includes(choice)) return;
    const round = room.rounds[room.index];
    const speed = Math.max(0, 1 - (Date.now() - room.startedAt) / T.voteMs);
    room.votes.set(playerId, { choice, points: choice === round.author ? 100 + Math.round(50 * speed) : 0 });
    broadcast(room);
    maybeAllVoted(room);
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
    if (socket.data.roomCode && socket.data.roomCode !== room.code) detach(socket, { explicit: true });
    player.sockets.add(socket.id);
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    if (player.id === room.hostId) room.hostSeenAt = Date.now();
    room.emptySince = null;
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
    broadcast(room);
    maybeAllVoted(room);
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
    const flood = rateLimiter(30, 5000);
    socket.use((_packet, next) => (flood('x') ? next() : undefined));
    const key = socket.handshake.address || socket.id;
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
      if (!room && !canTryJoin(key)) return reply(cb, { error: 'tooMany' });
      if (!room) return reply(cb, { error: 'noRoom' });
      // Reconnexion (rechargement de la page) : on retrouve sa place grâce au jeton.
      const token = typeof payload?.token === 'string' ? payload.token : null;
      const existing = token && [...room.players.values()].find((p) => p.token === token);
      if (existing) return reply(cb, attach(socket, room, existing));
      if (token && !payload?.name) return reply(cb, { error: 'noRoom' });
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
    close: () => {
      clearInterval(sweep);
      for (const room of rooms.values()) clearTimeout(room.timer);
    },
  };
}
