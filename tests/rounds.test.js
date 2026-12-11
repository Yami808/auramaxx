import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openExport } from '../src/lib/importer.js';
import { MAX_CONTEXT_PHOTOS, MAX_PHOTOS, MAX_VIDEOS, analyze, buildGame } from '../src/lib/rounds.js';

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

  it('envoie les photos compressées, avec leur contexte', async () => {
    const a = analyze(conv);
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: true, compress: fakeCompress });
    const photos = game.rounds.filter((r) => r.kind === 'photo');
    expect(photos.length).toBe(3);
    expect(photos.length).toBeLessThanOrEqual(MAX_PHOTOS);
    for (const p of photos) {
      expect(p.photo).toBeInstanceOf(Uint8Array);
      expect(Array.isArray(p.before)).toBe(true);
      expect(p.after.length).toBeGreaterThan(0);
    }
    expect(game.participants).toHaveLength(6);
  });

  it('remplace « [photo] » par l’image dans le contexte des manches', async () => {
    const a = analyze(conv);
    const small = async () => new Uint8Array([0xff, 0xd8, 0xff, 9]);
    const game = await buildGame(conv, a.scored, { rounds: 30, compress: fakeCompress, compressContext: small });
    const lines = game.rounds.flatMap((r) => [...r.before, ...r.after]);
    const withPhoto = lines.filter((l) => l.photo);
    expect(withPhoto.length).toBeGreaterThan(0);
    expect(withPhoto.length).toBeLessThanOrEqual(MAX_CONTEXT_PHOTOS);
    expect(withPhoto.every((l) => l.photo instanceof Uint8Array && l.text !== '[photo]')).toBe(true);
    expect(lines.some((l) => 'photoPath' in l || 'caption' in l)).toBe(false);

    // Sans compressContext (photos désactivées) : le contexte reste en texte.
    const plain = await buildGame(conv, a.scored, { rounds: 30, compress: fakeCompress });
    const plainLines = plain.rounds.flatMap((r) => [...r.before, ...r.after]);
    expect(plainLines.some((l) => l.photo || 'photoPath' in l)).toBe(false);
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

  it('ajoute la vidéo vérifiée', async () => {
    const a = analyze(conv);
    const seen = [];
    const checkVideo = async (data) => (seen.push(data), new Uint8Array([9, 9, 9]));
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: true, videos: true, compress: fakeCompress, checkVideo });
    const videos = game.rounds.filter((r) => r.kind === 'video');
    expect(videos).toHaveLength(1);
    expect(videos[0]).toMatchObject({ author: 'Karim', video: new Uint8Array([9, 9, 9]) });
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

describe('contexte des manches', () => {
  const conv = load('Discussion WhatsApp avec Week-end à Biarritz.zip');

  it('envoie les messages d’avant et d’après, les rires marqués dans la suite', async () => {
    const a = analyze(conv);
    const game = await buildGame(conv, a.scored, { rounds: 30, photos: false, compress: fakeCompress });
    const round = game.rounds.find((r) => r.text === "Le +4 c'est une philosophie de vie");
    expect(round.before.length).toBeGreaterThan(0);
    expect(round.before.length).toBeLessThanOrEqual(4);
    expect(round.after.length).toBeLessThanOrEqual(5);
    expect(round.after.filter((l) => l.reacted).map((l) => l.author)).toEqual(expect.arrayContaining(['Sarah', 'Manon']));
    // Un rire déjà visible dans la suite n'est pas répété à part.
    const inThread = new Set(round.after.filter((l) => l.reacted).map((l) => l.author));
    expect(round.laughs.some((l) => inThread.has(l.author))).toBe(false);
    for (const r of game.rounds) for (const l of [...r.before, ...r.after]) expect(Object.keys(l).every((k) => ['author', 'text', 'reacted', 'delayMs'].includes(k))).toBe(true);
  });

  it('ne retient que les messages qui ont vraiment fait réagir', () => {
    const a = analyze(conv);
    const texts = a.scored.filter((s) => s.hyped && s.kind === 'text').map((s) => s.message.text);
    expect(texts).not.toContain("C'est réservé ! Arrivée vendredi 17h, départ dimanche midi");
    expect(texts).not.toContain("Merci à toi d'avoir tout organisé");
    expect(texts).toContain("Le +4 c'est une philosophie de vie");
    expect(a.maxFor(false)).toBe(a.texts);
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
