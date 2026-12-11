import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openExport } from '../src/lib/importer.js';
import { MAX_PHOTOS, MAX_VIDEOS, analyze, buildGame } from '../src/lib/rounds.js';

const load = (name) => openExport([{ name, data: new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url))) }])[0].load();
const fakeCompress = async () => new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);

describe('préparation des manches', () => {
  const conv = load('Discussion WhatsApp avec Week-end à Biarritz.zip');

  it('compte les photos et les messages retenus', () => {
    const a = analyze(conv);
    expect(a.hasPhotos).toBe(true);
    expect(a.photos).toBe(3);
    expect(a.maxFor(true)).toBeGreaterThanOrEqual(a.maxFor(false));
  });

  it('envoie les photos compressées, sans le message précédent', async () => {
    const a = analyze(conv);
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: true, compress: fakeCompress });
    const photos = game.rounds.filter((r) => r.kind === 'photo');
    expect(photos.length).toBe(3);
    expect(photos.length).toBeLessThanOrEqual(MAX_PHOTOS);
    for (const p of photos) {
      expect(p.photo).toBeInstanceOf(Uint8Array);
      expect(p.previous).toBeNull();
    }
    expect(game.participants).toHaveLength(6);
  });

  it('sans photos, aucune manche photo', async () => {
    const a = analyze(conv);
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: false, compress: fakeCompress });
    expect(game.rounds.every((r) => r.kind === 'text')).toBe(true);
  });

  it('écarte une photo illisible', async () => {
    const a = analyze(conv);
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: true, compress: async () => null });
    expect(game.rounds.some((r) => r.kind === 'photo')).toBe(false);
    expect(game.rounds.length).toBeGreaterThan(0);
  });

  it('repère la vidéo présente dans le zip', () => {
    const video = conv.messages.find((m) => m.video);
    expect(video).toMatchObject({ author: 'Karim', video: 'VID-20261018-WA0004.mp4', text: 'La légende du surf en action' });
    const a = analyze(conv);
    expect(a.hasVideos).toBe(true);
    expect(a.videos).toBe(1);
    expect(a.maxFor(true, true)).toBeGreaterThanOrEqual(a.maxFor(true, false));
  });

  it('ajoute la vidéo vérifiée, sans le message précédent', async () => {
    const a = analyze(conv);
    const seen = [];
    const checkVideo = async (data) => (seen.push(data), new Uint8Array([9, 9, 9]));
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: true, videos: true, compress: fakeCompress, checkVideo });
    const videos = game.rounds.filter((r) => r.kind === 'video');
    expect(videos).toHaveLength(1);
    expect(videos[0]).toMatchObject({ author: 'Karim', previous: null, video: new Uint8Array([9, 9, 9]) });
    expect(seen[0].length).toBeGreaterThan(100_000); // le fichier lu dans le zip
  });

  it('écarte une vidéo refusée, ou toutes si les vidéos sont désactivées', async () => {
    const a = analyze(conv);
    const refused = await buildGame(conv, a.scored, { rounds: 30, compress: fakeCompress, checkVideo: async () => null });
    expect(refused.rounds.some((r) => r.kind === 'video')).toBe(false);
    let called = false;
    const off = await buildGame(conv, a.scored, { rounds: 30, videos: false, compress: fakeCompress, checkVideo: async (d) => ((called = true), d) });
    expect(off.rounds.some((r) => r.kind === 'video')).toBe(false);
    expect(called).toBe(false);
  });
});

describe('limite de vidéos', () => {
  // Conversation inventée : 8 vidéos qui font rire, chacune suivie de rires.
  const names = ['Alice', 'Bob', 'Chloé'];
  const messages = [];
  for (let i = 0; i < 8; i++) {
    const t = i * 3_600_000;
    messages.push({ author: names[i % 3], timestamp: t, text: '', video: `v${i}.mp4`, attachment: { name: `v${i}.mp4`, kind: 'video', missing: false }, reactions: [] });
    messages.push({ author: names[(i + 1) % 3], timestamp: t + 10_000, text: 'mdrrr', reactions: [] });
    messages.push({ author: names[(i + 2) % 3], timestamp: t + 60_000, text: `Bon on se retrouve où demain pour le ${i}`, reactions: [] });
  }
  messages.forEach((m, i) => (m.id = `m${i + 1}`));
  const fake = { messages, participants: names.map((name) => ({ name })), readFile: (p) => new Uint8Array(p.length) };
  const tooBig = { ...fake, readFile: (p) => (p === 'v0.mp4' ? new Uint8Array(6 * 1024 * 1024) : new Uint8Array(10)) };

  it(`garde au plus ${MAX_VIDEOS} vidéos`, async () => {
    const a = analyze(fake);
    expect(a.videos).toBe(8);
    const game = await buildGame(fake, a.scored, { rounds: 30, compress: fakeCompress, checkVideo: async (d) => d });
    expect(game.rounds.filter((r) => r.kind === 'video')).toHaveLength(MAX_VIDEOS);
  });

  it('ne lit même pas une vidéo trop lourde', async () => {
    const checked = [];
    const a = analyze(tooBig);
    await buildGame(tooBig, a.scored, { rounds: 30, compress: fakeCompress, checkVideo: async (d) => (checked.push(d.length), d) });
    expect(checked.every((n) => n === 10)).toBe(true);
    expect(checked).toHaveLength(MAX_VIDEOS);
  });
});
