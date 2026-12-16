import http from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameParser } from '../server/parser.js';
import { DEFAULT_MEDIA_MB, DEFAULT_TIMINGS, MAX_ATTACHMENTS, MIN_MEDIA_MB, clientAddress, hideName, maskContext, mediaLimit, registerRoomHandlers, sanitizeGame } from '../server/rooms.js';

const GAME = {
  participants: ['Alice', 'Bob', 'Chloé'],
  rounds: [
    { author: 'Bob', text: 'j’ai oublié les clés dans le frigo', before: [{ author: 'Alice', text: 'qui ferme ?' }, { author: 'Bob', text: 'pas moi' }, { author: 'Chloé', text: 'ni moi' }], after: [{ author: 'Chloé', text: 'mdr', reacted: true, delayMs: 4000 }, { author: 'Alice', text: 'bravo' }], reactions: [{ actor: 'Alice', emoji: '😂' }], laughs: [{ author: 'Chloé', text: 'mdr', delayMs: 4000 }] },
    { author: 'Chloé', text: 'le chat a mangé mon devoir encore une fois', before: [], after: [], reactions: [], laughs: [] },
  ],
};

describe('sanitizeGame', () => {
  it('écarte les manches invalides et tronque les textes', () => {
    const g = sanitizeGame({
      participants: ['Alice', 'Bob', 'Bob', 42],
      rounds: [
        { author: 'Inconnu', text: 'x' },
        { author: 'Bob', text: 'a'.repeat(5000), reactions: [{ actor: 'Alice', emoji: '😂' }, { nope: 1 }], laughs: 'pas une liste' },
        null,
      ],
    });
    expect(g.participants).toEqual(['Alice', 'Bob']);
    expect(g.rounds).toHaveLength(1);
    expect(g.rounds[0].text).toHaveLength(1500);
    expect(g.rounds[0].reactions).toEqual([{ actor: 'Alice', emoji: '😂' }]);
    expect(g.rounds[0].laughs).toEqual([]);
    expect(g.rounds[0].before).toEqual([]);
    expect(g.rounds[0].after).toEqual([]);
  });

  it('nettoie le contexte : 4 messages avant, 5 après, textes tronqués', () => {
    const line = (k) => ({ author: 'Alice', text: `message ${k} ` + 'x'.repeat(800), reacted: k === 0 ? true : 'oui', delayMs: -5, extra: 1 });
    const g = sanitizeGame({ participants: ['Alice', 'Bob'], rounds: [{ author: 'Bob', text: 'salut', before: Array.from({ length: 9 }, (_, k) => line(k)), after: Array.from({ length: 9 }, (_, k) => line(k)) }] });
    const [r] = g.rounds;
    expect(r.before).toHaveLength(4);
    expect(r.after).toHaveLength(5);
    expect(r.before[0]).toEqual({ author: 'Alice', text: line(0).text.slice(0, 500) });
    expect(r.after[0]).toEqual({ author: 'Alice', text: line(0).text.slice(0, 500), reacted: true, delayMs: 0 });
    expect(r.after[1]).toEqual({ author: 'Alice', text: line(1).text.slice(0, 500) });
    expect(sanitizeGame({ participants: ['Alice', 'Bob'], rounds: [{ author: 'Bob', text: 'salut', before: 'non', after: [{ author: 42 }] }] }).rounds[0]).toMatchObject({ before: [], after: [] });
  });

  it('refuse une partie vide', () => {
    expect(sanitizeGame({ participants: ['A', 'B'], rounds: [] })).toBeNull();
    expect(sanitizeGame(null)).toBeNull();
  });

  it('garde la messagerie d’origine si elle est connue', () => {
    const game = (platform) => sanitizeGame({ platform, participants: ['A', 'B'], rounds: [{ author: 'A', text: 'salut' }] });
    expect(game('whatsapp').platform).toBe('whatsapp');
    expect(game('instagram').platform).toBe('instagram');
    const titled = sanitizeGame({ platform: 'instagram', title: '  Les   Galériens ', participants: ['A', 'B'], rounds: [{ author: 'A', text: 'salut' }] });
    expect(titled.title).toBe('Les Galériens');
    expect(game('whatsapp').title).toBeNull();
    expect(game('messenger').platform).toBe('messenger');
    expect(game('telegram').platform).toBe('telegram');
    expect(game('snapchat').platform).toBe('snapchat');
    expect(game('discord').platform).toBe('discord');
    expect(game('signal').platform).toBeNull();
    expect(game(undefined).platform).toBeNull();
  });
});

describe('hideName', () => {
  it('cache la mention et le prénom, sans tenir compte des majuscules ni des accents', () => {
    expect(hideName('@Hugo f t’es où ?', 'Hugo f')).toBe('@??? t’es où ?');
    expect(hideName('HUGO 😂😂 hugo!', 'Hugo f')).toBe('??? 😂😂 ???!');
    expect(hideName('Hugo fait ça', 'Hugo f')).toBe('??? fait ça');
    expect(hideName('Chloe a raison', 'Chloé')).toBe('??? a raison');
    expect(hideName('@33612345678 réponds', '+33 6 12 34 56 78')).toBe('@??? réponds');
  });

  it('laisse les mots qui contiennent seulement le prénom', () => {
    expect(hideName('hugoboss et Hugues', 'Hugo f')).toBe('hugoboss et Hugues');
    expect(hideName('', 'Hugo')).toBe('');
  });

  it('maskContext cache aussi le nom dans le texte des messages d’avant', () => {
    expect(maskContext([{ author: 'Alice', text: '@Bob tu ramènes quoi ?' }, { author: 'Bob', text: 'bob ramène rien' }], 'Bob')).toEqual([
      { author: 'A', text: '@??? tu ramènes quoi ?' },
      { author: '???', text: '??? ramène rien', mystery: true },
    ]);
  });
});

describe('salon', () => {
  let server, io, handlers, url;
  const clients = [];

  beforeEach(async () => {
    server = http.createServer();
    io = new Server(server, { maxHttpBufferSize: 14_000_000, parser: gameParser({ maxAttachments: MAX_ATTACHMENTS, maxBytes: 14_000_000 }) }); // comme server/index.js
    handlers = registerRoomHandlers(io, { voteMs: 600, revealMs: 60_000 });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(async () => {
    clients.splice(0).forEach((c) => c.disconnect());
    handlers.close();
    io.close();
  });

  // Un joueur simulé qui garde le dernier état reçu.
  function player() {
    const socket = connect(url, { transports: ['websocket'], forceNew: true });
    clients.push(socket);
    const p = { socket, state: null, closed: false, waiters: [] };
    socket.on('room:state', (s) => {
      p.state = s;
      p.waiters = p.waiters.filter((w) => !(w.test(s) && (w.resolve(s), true)));
    });
    socket.on('room:closed', () => (p.closed = true));
    p.emit = (ev, payload) => new Promise((r) => socket.emit(ev, payload, r));
    p.until = (test) => (p.state && test(p.state) ? Promise.resolve(p.state) : new Promise((resolve) => p.waiters.push({ test, resolve })));
    return p;
  }

  it('lance une partie pleine de médias (plus de 10 pièces jointes)', async () => {
    const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(50)]);
    const host = player();
    await host.emit('room:create', { name: 'Alice' });
    const line = { author: 'Alice', text: '', photo };
    const rounds = Array.from({ length: 15 }, () => ({ kind: 'photo', author: 'Bob', text: '', photo, before: Array(4).fill(line), after: Array(5).fill(line) }));
    expect((await host.emit('game:start', { participants: ['Alice', 'Bob'], rounds })).ok).toBe(true);
    expect(host.state.roundCount).toBe(15);
  });

  it('coupe la connexion si un message pèse trop lourd au total', async () => {
    const host = player();
    await host.emit('room:create', { name: 'Alice' });
    const closed = new Promise((r) => host.socket.on('disconnect', r));
    host.socket.emit('game:start', { rounds: [Buffer.alloc(8_000_000), Buffer.alloc(8_000_000)] });
    await closed;
  });

  it('après trop de codes faux, refuse aussi un bon code, sauf à qui retrouve sa place', async () => {
    const host = player();
    const { code, token } = await host.emit('room:create', { name: 'Alice' });
    const intrus = player();
    for (let i = 0; i < 15; i++) expect((await intrus.emit('room:join', { code: '00000', name: 'X' })).error).toBe('noRoom');
    expect((await intrus.emit('room:join', { code, name: 'X' })).error).toBe('tooMany');
    expect((await player().emit('room:join', { code, token })).ok).toBe(true);
  });

  it('une connexion n’occupe qu’une place : rejoindre son propre salon ne crée pas de joueur fantôme', async () => {
    const host = player();
    const { code, playerId } = await host.emit('room:create', { name: 'Alice' });
    expect((await host.emit('room:join', { code, name: 'Fantôme' })).playerId).toBe(playerId);
    expect(handlers.rooms.get(code).players.size).toBe(1);
    const guest = player();
    const seat = await guest.emit('room:join', { code, name: 'Zoé' });
    // Reprendre la place de quelqu'un d'autre avec son jeton libère la sienne.
    const other = player();
    const mine = await other.emit('room:join', { code, name: 'Bob' });
    await other.emit('room:join', { code, token: seat.token });
    expect(handlers.rooms.get(code).players.get(mine.playerId).sockets.size).toBe(0);
    host.socket.disconnect();
    await guest.until((s) => s.players.find((p) => p.id === playerId)?.connected === false);
  });

  it('sert les photos du contexte : celles d’avant pendant le vote, celles d’après à la révélation', async () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(50)]);
    const ogg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(30)]);
    const host = player();
    const guest = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    await guest.emit('room:join', { code, name: 'Zoé' });
    await host.until((s) => s.players.length === 2);
    const game = {
      participants: ['Alice', 'Bob'],
      rounds: [{ author: 'Bob', text: 'mdr', before: [{ author: 'Bob', text: '', photo: jpeg }, { author: 'Alice', text: '', audio: ogg }], after: [{ author: 'Alice', text: 'ptdr', photo: jpeg }] }],
    };
    expect((await host.emit('game:start', game)).ok).toBe(true);
    const vote = await guest.until((s) => s.phase === 'vote');
    const [before] = vote.round.before;
    expect(before).toMatchObject({ author: '???', text: '', mystery: true });
    expect(before.photo).toMatch(new RegExp(`^/photo/${code}/`));
    expect(handlers.getPhoto(code, before.photo.split('/').pop())).toEqual(jpeg);
    const voice = vote.round.before[1];
    expect(voice).toMatchObject({ author: 'A', text: '' });
    expect(voice.audio).toMatch(new RegExp(`^/media/${code}/`));
    expect(handlers.getContextMedia(code, voice.audio.split('/').pop())).toEqual({ data: ogg, type: 'audio/ogg' });
    expect(handlers.getContextMedia(code, 'mauvaise-cle')).toBeNull();
    host.socket.emit('game:vote', { choice: 'Bob' });
    guest.socket.emit('game:vote', { choice: 'Bob' });
    const reveal = await host.until((s) => s.phase === 'reveal');
    const [after] = reveal.reveal.after;
    expect(after.text).toBe('ptdr');
    expect(handlers.getPhoto(code, after.photo.split('/').pop())).toEqual(jpeg);
    expect(JSON.stringify(reveal)).not.toContain('photoKey');
  });

  it('joue une partie complète : votes, révélation, scores, fin', async () => {
    const host = player();
    const guest = player();
    const created = await host.emit('room:create', { name: 'Alice' });
    expect(created.code).toMatch(/^[A-Z2-9]{5}$/);
    const joined = await guest.emit('room:join', { code: created.code.toLowerCase(), name: 'alice' });
    expect(joined.ok).toBe(true);
    await host.until((s) => s.players.length === 2);
    expect(host.state.players.map((p) => p.name)).toEqual(['Alice', 'alice 2']);

    // Seul l'hôte peut lancer.
    expect((await guest.emit('game:start', GAME)).error).toBe('notHost');
    expect((await host.emit('game:start', GAME)).ok).toBe(true);

    const vote = await guest.until((s) => s.phase === 'vote');
    expect(vote.round.text).toContain('frigo');
    expect(vote.round.choices).toEqual(['Alice', 'Bob', 'Chloé']);
    expect(vote.reveal).toBeNull();
    expect(JSON.stringify(vote)).not.toContain('"author":"Bob"'); // l'auteur reste secret pendant le vote
    // Messages d'avant : noms masqués (« ??? » pour l'auteur à deviner, une lettre par autre personne), rien d'après.
    expect(vote.round.before).toEqual([
      { author: 'A', text: 'qui ferme ?' },
      { author: '???', text: 'pas moi', mystery: true },
      { author: 'B', text: 'ni moi' },
    ]);
    expect(JSON.stringify(vote)).not.toContain('bravo');

    guest.socket.emit('game:vote', { choice: 'Bob' });
    host.socket.emit('game:vote', { choice: 'Chloé' });
    const reveal = await host.until((s) => s.phase === 'reveal');
    expect(reveal.reveal.author).toBe('Bob');
    expect(reveal.reveal.laughs[0].author).toBe('Chloé');
    expect(reveal.round.before.map((l) => l.author)).toEqual(['Alice', 'Bob', 'Chloé']);
    expect(reveal.reveal.after).toEqual([{ author: 'Chloé', text: 'mdr', reacted: true, delayMs: 4000 }, { author: 'Alice', text: 'bravo' }]);
    const scores = Object.fromEntries(reveal.players.map((p) => [p.name, p.score]));
    expect(scores.Alice).toBe(0);
    expect(scores['alice 2']).toBeGreaterThan(100);

    // L'hôte passe à la manche suivante ; personne ne vote, le chrono termine la manche.
    host.socket.emit('game:next');
    await host.until((s) => s.phase === 'vote' && s.roundIndex === 1);
    await host.until((s) => s.phase === 'reveal' && s.roundIndex === 1);
    host.socket.emit('game:next');
    const ended = await guest.until((s) => s.phase === 'ended');
    expect(ended.round).toBeNull();

    // Les messages sont oubliés à la fin de la partie.
    const room = handlers.rooms.get(created.code);
    expect(room.rounds).toEqual([]);
    expect(room.participants).toEqual([]);
  });

  it('laisse changer de vote jusqu’à la révélation : seul le dernier compte', async () => {
    const host = player();
    const guest = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    await guest.emit('room:join', { code, name: 'Zoé' });
    await host.emit('game:start', GAME);
    await guest.until((s) => s.phase === 'vote');
    const room = handlers.rooms.get(code);
    const guestVote = () => room.votes.get([...room.players.keys()][1]);

    guest.socket.emit('game:vote', { choice: 'Alice' });
    await guest.until((s) => s.round.myVote === 'Alice');
    guest.socket.emit('game:vote', { choice: 'Bob' });
    const changed = await guest.until((s) => s.round.myVote === 'Bob');
    expect(changed.phase).toBe('vote');
    expect(changed.reveal).toBeNull(); // rien ne dit si la réponse est bonne

    // Revoter pareil ne change rien (le bonus est gardé) ; un choix inconnu est ignoré.
    const before = guestVote();
    guest.socket.emit('game:vote', { choice: 'Bob' });
    guest.socket.emit('game:vote', { choice: 'Inconnu' });

    // L'hôte avait bon, puis change pour une mauvaise réponse : il perd ses points.
    host.socket.emit('game:vote', { choice: 'Bob' });
    host.socket.emit('game:vote', { choice: 'Chloé' });
    const reveal = await host.until((s) => s.phase === 'reveal');
    expect(guestVote()).toBe(before);
    const scores = Object.fromEntries(reveal.players.map((p) => [p.name, p.score]));
    expect(scores.Alice).toBe(0);
    expect(scores['Zoé']).toBe(before.points);
    expect(before.points).toBeGreaterThan(100);

    // Après la révélation, plus de changement.
    host.socket.emit('game:vote', { choice: 'Bob' });
    await host.emit('game:video', {}); // aller-retour : le vote ci-dessus a été traité
    expect(room.votes.get(room.hostId).choice).toBe('Chloé');
  });

  it('passe à 3 s quand tout le monde a voté, et rend le temps si quelqu’un revient sans avoir voté', async () => {
    const host = player();
    const guest = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    const { token } = await guest.emit('room:join', { code, name: 'Zoé' });
    await host.emit('game:start', GAME);
    const room = handlers.rooms.get(code);
    room.roundMs = 60_000; // chrono long : on voit bien le raccourci
    room.deadline = room.startedAt + 60_000;
    const end = room.deadline;
    host.socket.emit('game:vote', { choice: 'Bob' }); // Zoé n'a pas voté
    await host.until((s) => s.round.myVote === 'Bob');
    expect(room.deadline).toBe(end);
    guest.socket.disconnect(); // il ne reste qu'Alice, qui a voté
    await host.until((s) => s.players.some((p) => !p.connected));
    expect(room.deadline).toBeLessThanOrEqual(Date.now() + DEFAULT_TIMINGS.allVotedMs);
    const short = room.deadline;
    host.socket.emit('game:vote', { choice: 'Chloé' }); // changer d'avis ne rallonge pas
    await host.until((s) => s.round.myVote === 'Chloé');
    expect(room.deadline).toBe(short);
    const back = player();
    expect((await back.emit('room:join', { code, token })).ok).toBe(true); // Zoé revient sans avoir voté
    expect(room.deadline).toBe(end);
    back.socket.emit('game:vote', { choice: 'Bob' });
    await host.until((s) => s.phase === 'reveal');
    expect(Date.now()).toBeLessThan(end);
  });

  it('applique le temps de vote choisi par l’hôte, entre 5 et 60 s', async () => {
    const start = async (voteSeconds) => {
      const host = player();
      await host.emit('room:create', { name: 'Alice' });
      await host.emit('game:start', { ...GAME, voteSeconds });
      const s = await host.until((x) => x.phase === 'vote');
      expect(s.round.durationMs).toBe(s.voteSeconds * 1000);
      return s.voteSeconds;
    };
    expect(await start(25)).toBe(25);
    expect(await start(1)).toBe(5);
    expect(await start(9999)).toBe(60);
    expect(await start('25')).toBe(0.6); // valeur invalide : réglage par défaut
    expect(DEFAULT_TIMINGS.voteMs).toBe(10_000);
  });

  it('sert la photo de la manche en cours, et plus rien après la partie', async () => {
    const host = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);
    const game = { participants: ['Alice', 'Bob'], rounds: [{ kind: 'photo', author: 'Bob', text: '', photo }, GAME.rounds[0]] };
    expect((await host.emit('game:start', game)).ok).toBe(true);
    const s = await host.until((x) => x.phase === 'vote');
    expect(s.round.kind).toBe('photo');
    const [, , c, key] = s.round.photo.split('/');
    expect(c).toBe(code);
    expect(handlers.getPhoto(code, key).equals(photo)).toBe(true);
    expect(handlers.getPhoto(code, 'mauvaise-cle')).toBeNull();
    host.socket.emit('game:vote', { choice: 'Bob' });
    await host.until((x) => x.phase === 'reveal');
    host.socket.emit('game:next');
    await host.until((x) => x.phase === 'vote' && x.roundIndex === 1);
    host.socket.emit('game:vote', { choice: 'Bob' });
    await host.until((x) => x.phase === 'reveal' && x.roundIndex === 1);
    host.socket.emit('game:next');
    await host.until((x) => x.phase === 'ended');
    expect(handlers.getPhoto(code, key)).toBeNull();
  });

  it('reçoit les vidéos une par une, puis les sert pendant la partie seulement', async () => {
    const host = player();
    const guest = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    await guest.emit('room:join', { code, name: 'Bob' });

    // Seul l'hôte envoie des vidéos, et seulement des MP4 de 5 Mo au plus.
    expect((await guest.emit('game:video', { data: mp4() })).error).toBe('notHost');
    expect((await host.emit('game:video', { data: Buffer.from('<html>pas une vidéo</html>') })).error).toBe('invalid');
    expect((await host.emit('game:video', { data: 'texte' })).error).toBe('invalid');
    expect((await host.emit('game:video', { data: mp4(5 * 1024 * 1024) })).error).toBe('invalid');

    const video = mp4(3000);
    const up = await host.emit('game:video', { data: video });
    expect(up.ok).toBe(true);
    expect((await host.emit('game:video', { data: mp4(10) })).ok).toBe(true); // envoyée mais jamais utilisée
    expect(handlers.rooms.get(code).uploads.size).toBe(2);

    const game = {
      participants: ['Alice', 'Bob'],
      rounds: [{ kind: 'video', author: 'Bob', text: 'regardez', video: up.id }, { kind: 'video', author: 'Bob', text: '', video: 'inconnue' }, GAME.rounds[0]],
    };
    expect((await host.emit('game:start', game)).ok).toBe(true);
    const s = await guest.until((x) => x.phase === 'vote');
    expect(s.roundCount).toBe(2); // la manche à l'identifiant inconnu est écartée
    expect(s.round.kind).toBe('video');
    expect(s.round.photo).toBeNull();
    const [, kind, c, key] = s.round.video.split('/');
    expect([kind, c]).toEqual(['video', code]);
    expect(key).not.toBe(up.id);
    expect(handlers.getVideo(code, key).equals(video)).toBe(true);
    expect(handlers.getPhoto(code, key)).toBeNull();
    // La vidéo envoyée mais pas utilisée est oubliée au lancement.
    const room = handlers.rooms.get(code);
    expect(room.uploads.size).toBe(0);
    expect(room.rounds.filter((r) => r.video)).toHaveLength(1);

    // Pendant la partie, plus d'envoi.
    expect((await host.emit('game:video', { data: mp4() })).error).toBe('notHost');

    host.socket.emit('game:next'); // ignoré : on est en phase de vote
    guest.socket.emit('game:vote', { choice: 'Bob' });
    host.socket.emit('game:vote', { choice: 'Bob' });
    await host.until((x) => x.phase === 'reveal');
    host.socket.emit('game:next');
    await host.until((x) => x.phase === 'vote' && x.roundIndex === 1);
    host.socket.emit('game:vote', { choice: 'Bob' });
    guest.socket.emit('game:vote', { choice: 'Bob' });
    await host.until((x) => x.phase === 'reveal' && x.roundIndex === 1);
    host.socket.emit('game:next');
    await host.until((x) => x.phase === 'ended');
    expect(handlers.getVideo(code, key)).toBeNull();
  });

  it('limite le nombre de vidéos envoyées avant un lancement', async () => {
    const host = player();
    await host.emit('room:create', { name: 'Alice' });
    for (let i = 0; i < 5; i++) expect((await host.emit('game:video', { data: mp4() })).ok).toBe(true);
    expect((await host.emit('game:video', { data: mp4() })).error).toBe('tooMany');
    // Un lancement raté libère la place.
    expect((await host.emit('game:start', { participants: [], rounds: [] })).error).toBe('invalid');
    expect((await host.emit('game:video', { data: mp4() })).ok).toBe(true);
  });

  it('retrouve sa place avec le jeton après un rechargement', async () => {
    const host = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    const guest = player();
    const first = await guest.emit('room:join', { code, name: 'Bob' });
    guest.socket.disconnect();
    await host.until((s) => s.players.find((p) => p.name === 'Bob')?.connected === false);
    const again = player();
    const back = await again.emit('room:join', { code, token: first.token });
    expect(back.playerId).toBe(first.playerId);
    await host.until((s) => s.players.length === 2 && s.players.every((p) => p.connected));
  });

  it('partie en cours : aucun nouveau joueur, mais on retrouve sa place', async () => {
    const host = player();
    const guest = player();
    const intrus = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    const { token, playerId } = await guest.emit('room:join', { code, name: 'Bob' });
    await host.emit('game:start', { ...GAME, rounds: GAME.rounds.slice(0, 1) });
    const refused = async () => {
      expect(await intrus.emit('room:join', { code, name: 'Bob' })).toEqual({ error: 'playing' });
      expect(await intrus.emit('room:join', { code, name: 'Bob', token: 'faux' })).toEqual({ error: 'playing' });
      expect(await intrus.emit('room:join', { code, name: 'Bob', token: playerId })).toEqual({ error: 'playing' }); // l'identifiant public n'ouvre rien
    };
    await refused();
    guest.socket.disconnect();
    expect((await player().emit('room:join', { code, token })).playerId).toBe(playerId);
    await host.until((s) => s.phase === 'reveal');
    await refused();
    expect(intrus.state).toBeNull(); // aucun message reçu
    expect(host.state.players).toHaveLength(2);

    host.socket.emit('game:next');
    await host.until((s) => s.phase === 'ended');
    expect((await intrus.emit('room:join', { code, name: 'Zoé' })).ok).toBe(true);
    expect(intrus.state.round).toBeNull();
  });

  it('ferme le salon quand l’hôte quitte', async () => {
    const host = player();
    const guest = player();
    const { code } = await host.emit('room:create', { name: 'Alice' });
    await guest.emit('room:join', { code, name: 'Bob' });
    await host.emit('room:leave');
    await new Promise((r) => setTimeout(r, 50));
    expect(guest.closed).toBe(true);
    expect(handlers.rooms.has(code)).toBe(false);
    expect((await guest.emit('room:join', { code, name: 'Bob' })).error).toBe('noRoom');
  });
});

// Faux MP4 : seule la signature compte pour le serveur.
function mp4(n = 1000) {
  return Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(n)]);
}

describe('photos du contexte', () => {
  const jpeg = (n = 10) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(n)]);
  const base = { participants: ['Alice', 'Bob'] };

  it('garde les petites photos JPEG, avec ou sans légende ; les autres restent « [photo] »', () => {
    const g = sanitizeGame({
      ...base,
      rounds: [
        {
          author: 'Bob',
          text: 'mdr',
          before: [
            { author: 'Alice', text: '', photo: jpeg() },
            { author: 'Bob', text: 'regarde', photo: jpeg() },
            { author: 'Alice', text: '', photo: Buffer.from('pas une image') },
            { author: 'Alice', text: '', photo: jpeg(200_000) },
          ],
          after: [{ author: 'Alice', text: '', photo: jpeg() }],
        },
      ],
    });
    const [r] = g.rounds;
    expect(r.before.map((l) => [l.text, !!l.photo])).toEqual([['', true], ['regarde', true], ['[photo]', false], ['[photo]', false]]);
    expect(r.before[0].photoKey).toBeTruthy();
    expect(r.after[0].photo).toBeInstanceOf(Buffer);
  });

  it('en accepte au plus 20 par partie', () => {
    const rounds = Array.from({ length: 6 }, () => ({ author: 'Bob', text: 'x', before: Array.from({ length: 4 }, () => ({ author: 'Alice', text: '', photo: jpeg() })) }));
    const lines = sanitizeGame({ ...base, rounds }).rounds.flatMap((r) => r.before);
    expect(lines.filter((l) => l.photo)).toHaveLength(20);
    expect(lines.filter((l) => !l.photo).every((l) => l.text === '[photo]')).toBe(true);
  });
});

describe('autres médias du contexte', () => {
  const base = { participants: ['Alice', 'Bob'] };
  const png = (n = 10) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n)]);
  const ogg = (n = 10) => Buffer.concat([Buffer.from('OggS'), Buffer.alloc(n)]);

  it('garde stickers PNG, vocaux Ogg et GIF MP4 ; les autres gardent leur libellé', () => {
    const g = sanitizeGame({
      ...base,
      rounds: [
        {
          author: 'Bob',
          text: 'mdr',
          before: [
            { author: 'Alice', text: '', sticker: png() },
            { author: 'Bob', text: '', audio: ogg() },
            { author: 'Alice', text: '', gif: mp4() },
            { author: 'Alice', text: '', audio: Buffer.from('pas un vocal') },
          ],
          after: [{ author: 'Alice', text: '', sticker: png(100_000) }],
        },
      ],
    });
    const [r] = g.rounds;
    expect(r.before.map((l) => [l.text, l.media?.kind ?? null])).toEqual([['', 'sticker'], ['', 'audio'], ['', 'gif'], ['[audio]', null]]);
    expect(r.after[0]).toEqual({ author: 'Alice', text: '[sticker]' });
  });

  it('manches sticker (WebP ou PNG) et vocal : format, poids et nombre contrôlés', () => {
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(20)]);
    const rounds = [
      { kind: 'sticker', author: 'Bob', text: '', sticker: webp },
      { kind: 'sticker', author: 'Bob', text: '', sticker: png() },
      { kind: 'sticker', author: 'Bob', text: '', sticker: Buffer.from('pas une image') },
      ...Array.from({ length: 4 }, () => ({ kind: 'audio', author: 'Alice', text: '', audio: ogg() })),
      { kind: 'audio', author: 'Alice', text: '', audio: ogg(400_000) },
    ];
    const g = sanitizeGame({ ...base, rounds });
    expect(g.rounds.map((r) => r.kind)).toEqual(['sticker', 'sticker', 'audio', 'audio', 'audio']);
    expect(g.rounds.map((r) => r.stickerType ?? null)).toEqual(['image/webp', 'image/png', null, null, null]);
  });

});

describe('vidéos', () => {
  const base = { participants: ['Alice', 'Bob'] };

  it('ne garde que les vidéos envoyées avant, chacune une seule fois', () => {
    const uploads = new Map([['a', mp4()], ['b', mp4()]]);
    const g = sanitizeGame(
      {
        ...base,
        rounds: [
          { kind: 'video', author: 'Bob', text: 'x', video: 'a', before: [{ author: 'Alice', text: 'avant' }] },
          { kind: 'video', author: 'Bob', text: '', video: 'a' },
          { kind: 'video', author: 'Bob', text: '', video: 'z' },
          { kind: 'video', author: 'Bob', text: '', video: mp4() }, // fichier glissé dans le lancement : refusé
          { kind: 'video', author: 'Alice', text: '', video: 'b' },
        ],
      },
      uploads,
    );
    expect(g.rounds.map((r) => r.kind)).toEqual(['video', 'video']);
    expect(g.rounds[0].video).toBe(uploads.get('a'));
    expect(g.rounds[0].before).toEqual([{ author: 'Alice', text: 'avant' }]);
    expect(g.rounds[0].videoKey).toBeTruthy();
  });

  it('limite le nombre de vidéos par partie', () => {
    const uploads = new Map(Array.from({ length: 8 }, (_, i) => [`v${i}`, mp4(10)]));
    const rounds = [...uploads.keys()].map((video) => ({ kind: 'video', author: 'Alice', text: '', video }));
    expect(sanitizeGame({ ...base, rounds }, uploads).rounds).toHaveLength(5);
  });

  it('lit le plafond mémoire dans MAX_MEDIA_MB', () => {
    const MB = 1024 * 1024;
    expect(mediaLimit(undefined)).toEqual({ bytes: DEFAULT_MEDIA_MB * MB, warning: null });
    expect(mediaLimit('')).toEqual({ bytes: DEFAULT_MEDIA_MB * MB, warning: null });
    expect(mediaLimit('600')).toEqual({ bytes: 600 * MB, warning: null });
    expect(mediaLimit(' 1200 ')).toEqual({ bytes: 1200 * MB, warning: null });
    for (const bad of ['beaucoup', '600Mo', '1.5', '-5', '0', String(MIN_MEDIA_MB - 1)]) {
      const r = mediaLimit(bad);
      expect(r.bytes).toBe(DEFAULT_MEDIA_MB * MB);
      expect(r.warning).toContain('MAX_MEDIA_MB');
    }
    // Le minimum tient une partie pleine : 5 vidéos de 5 Mo et 15 photos de 450 Ko.
    expect(MIN_MEDIA_MB * MB).toBeGreaterThanOrEqual(5 * 5 * MB + 15 * 450_000 + 20 * 160_000);
  });
});

describe('photos', () => {
  const jpeg = (n = 1000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n)]);
  const base = { participants: ['Alice', 'Bob'] };

  it('accepte un JPEG et refuse le reste', () => {
    const g = sanitizeGame({
      ...base,
      rounds: [
        { kind: 'photo', author: 'Bob', text: '', photo: jpeg() },
        { kind: 'photo', author: 'Bob', text: '', photo: Buffer.from('<svg onload=alert(1)>') },
        { kind: 'photo', author: 'Bob', text: '', photo: jpeg(500_000) },
        { kind: 'photo', author: 'Bob', text: '', photo: 'pas un fichier' },
      ],
    });
    expect(g.rounds).toHaveLength(1);
    expect(g.rounds[0].kind).toBe('photo');
    expect(g.rounds[0].before).toEqual([]);
  });

  it('limite le nombre de photos par partie', () => {
    const rounds = Array.from({ length: 20 }, () => ({ kind: 'photo', author: 'Alice', text: '', photo: jpeg(10) }));
    expect(sanitizeGame({ ...base, rounds }).rounds).toHaveLength(15);
  });
});

describe('plafond mémoire', () => {
  let server, io, handlers, url;
  beforeEach(async () => {
    server = http.createServer();
    io = new Server(server, { maxHttpBufferSize: 8_000_000 });
    handlers = registerRoomHandlers(io, { maxMediaBytes: 2500, voteMs: 600, revealMs: 60_000 });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${server.address().port}`;
  });
  afterEach(() => {
    handlers.close();
    io.close();
  });

  it('refuse les médias au-delà du plafond réglé', async () => {
    expect(handlers.maxMediaBytes).toBe(2500);
    const socket = connect(url, { transports: ['websocket'], forceNew: true });
    const emit = (ev, payload) => new Promise((r) => socket.emit(ev, payload, r));
    await emit('room:create', { name: 'Alice' });
    const video = (n) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(n)]);
    expect((await emit('game:video', { data: video(1000) })).ok).toBe(true); // 1012 octets
    expect((await emit('game:video', { data: video(1000) })).ok).toBe(true); // 2024 octets au total
    expect((await emit('game:video', { data: video(1000) })).error).toBe('busy');
    // Les photos du lancement comptent aussi.
    const photo = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000)]);
    const game = { participants: ['Alice', 'Bob'], rounds: [{ kind: 'photo', author: 'Bob', text: '', photo }] };
    expect((await emit('game:start', game)).error).toBe('busy');
    socket.disconnect();
  });
});


describe('clientAddress', () => {
  const hs = { address: '10.0.0.1', headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' } };
  it('sur Render, lit CF-Connecting-IP et ignore un X-Forwarded-For falsifié', () => {
    expect(clientAddress({ ...hs, headers: { ...hs.headers, 'cf-connecting-ip': '198.51.100.9' } }, 'render')).toBe('198.51.100.9');
    expect(clientAddress(hs, 'render')).toBe('203.0.113.7');
  });
  it('derrière un autre proxy, lit la dernière adresse (celle que le proxy ajoute) et ignore CF-Connecting-IP', () => {
    const headers = { 'x-forwarded-for': 'faux, 203.0.113.7', 'cf-connecting-ip': 'faux' };
    expect(clientAddress({ address: '10.0.0.1', headers }, true)).toBe('203.0.113.7');
  });
  it("ignore X-Forwarded-For sans proxy de confiance (en-tête falsifiable)", () => {
    expect(clientAddress(hs, false)).toBe('10.0.0.1');
  });
  it("retombe sur l'adresse de la connexion sans en-tête", () => {
    expect(clientAddress({ address: '10.0.0.1', headers: {} }, true)).toBe('10.0.0.1');
  });
});
