import http from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_REEL_SECONDS, fetchReelSeconds, readReelSeconds } from '../server/reels.js';
import { MEDIA_MARGIN_MS, registerRoomHandlers, sanitizeGame } from '../server/rooms.js';

describe('durée d’un réel', () => {
  const answer = (status, body = '') => async () => ({ status, text: async () => body });

  it('est lue dans la page du lecteur', () => {
    expect(readReelSeconds('x \\"video_duration\\":46.021,\\"y')).toBe(46.021);
    expect(readReelSeconds('"video_duration":12}')).toBe(12);
    expect(readReelSeconds('"video_duration_on_representation_s":3')).toBeNull();
    expect(readReelSeconds('page sans vidéo')).toBeNull();
  });

  it('distingue un réel illisible d’Instagram injoignable', async () => {
    expect(await fetchReelSeconds('aaaaa1', { fetch: answer(200, '"video_duration":9.5,') })).toBe(9.5);
    expect(await fetchReelSeconds('aaaaa1', { fetch: answer(500) })).toBe(9.5); // déjà connu
    expect(await fetchReelSeconds('aaaaa2', { fetch: answer(200, 'supprimé') })).toBeNull();
    expect(await fetchReelSeconds('aaaaa3', { fetch: answer(302) })).toBe(DEFAULT_REEL_SECONDS);
    expect(await fetchReelSeconds('aaaaa4', { fetch: async () => Promise.reject(new Error('réseau')) })).toBe(DEFAULT_REEL_SECONDS);
  });
});

describe('temps de vote des manches avec un média à lire', () => {
  const open = [];
  afterEach(() => open.splice(0).forEach((close) => close()));

  async function start(rounds, reelSeconds) {
    const server = http.createServer();
    const io = new Server(server);
    const handlers = registerRoomHandlers(io, { revealMs: 60_000, reelSeconds });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const socket = connect(`http://127.0.0.1:${server.address().port}`, { transports: ['websocket'], forceNew: true });
    open.push(() => (socket.disconnect(), handlers.close(), io.close()));
    const states = [];
    socket.on('room:state', (s) => states.push(s));
    const emit = (ev, p) => new Promise((r) => socket.emit(ev, p, r));
    const { code } = await emit('room:create', { name: 'Alice' });
    expect((await emit('game:start', { participants: ['Alice', 'Bob'], rounds, voteSeconds: 10 })).ok).toBe(true);
    await new Promise((r) => setTimeout(r, 100));
    return { state: states.at(-1), room: handlers.rooms.get(code) };
  }
  const reel = { kind: 'reel', author: 'Bob', text: '', reel: { id: 'ABCdef123' } };
  const audio = { kind: 'audio', author: 'Bob', text: '', audio: Buffer.from('OggS0000') };

  it('laisse la durée du réel plus 5 s, même si elle arrive après le début', async () => {
    const { state, room } = await start([reel], () => new Promise((r) => setTimeout(r, 30, 46)));
    expect(state.round.durationMs).toBe(46_000 + MEDIA_MARGIN_MS);
    expect(state.round.timeLeftMs).toBeGreaterThan(50_000);
    expect(room.deadline - room.startedAt).toBe(51_000);
  });

  it('garde le temps de l’hôte pour un réel court ou illisible, et plafonne un réel très long', async () => {
    expect((await start([reel], async () => 3)).state.round.durationMs).toBe(10_000);
    expect((await start([reel], async () => null)).state.round.durationMs).toBe(10_000);
    expect((await start([reel], async () => 900)).state.round.durationMs).toBe(185_000);
  });

  it('vaut aussi pour les vidéos et vocaux, pas pour les textes', async () => {
    expect((await start([{ ...audio, seconds: 12 }])).state.round.durationMs).toBe(17_000);
    expect((await start([{ author: 'Bob', text: 'salut', seconds: 12 }])).state.round.durationMs).toBe(10_000);
    const seconds = (v) => sanitizeGame({ participants: ['Alice', 'Bob'], rounds: [{ ...audio, seconds: v }] }).rounds[0].seconds;
    expect([seconds(9999), seconds(-1), seconds('x'), seconds(Infinity), seconds(undefined)]).toEqual([20, undefined, undefined, 20, undefined]);
  });
});
