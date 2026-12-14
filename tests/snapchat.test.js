import fs from 'node:fs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openExport, openExportFromFiles } from '../src/lib/importer.js';
import { parseSnapchat } from '../src/lib/parsers/snapchat.js';
import { analyze, buildGame } from '../src/lib/rounds.js';
import { sanitizeGame } from '../server/rooms.js';

const sample = (name) => ({ name, data: new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url))) });
const [jsonZip, mediaZip] = [sample('snapchat-export-1.zip'), sample('snapchat-export-2.zip')];
const GROUP = 'Les Rescapés du Ski ⛷️';
const group = (files = [jsonZip, mediaZip]) => openExport(files).find((c) => c.title === GROUP).load();
const msg = (extra) => ({ From: 'hugo', 'Media Type': 'TEXT', Content: 'salut', 'Created(microseconds)': 1611899191436, IsSaved: true, 'Media IDs': '', ...extra });
const parse = (list, options) => parseSnapchat('hugo', list, options).messages;
const jsonFile = (json, name = 'chat_history.json') => ({ name, data: strToU8(JSON.stringify(json)) });

describe('Snapchat', () => {
  it('liste les conversations qui ont au moins un message lisible, avec les noms des amis', () => {
    const list = openExport([jsonZip, mediaZip]);
    expect(list.map((c) => [c.platform, c.title, c.size])).toEqual([['snapchat', GROUP, 9], ['snapchat', 'Inès', 3]]);
  });

  it('garde les messages enregistrés, du plus ancien au plus récent ; pseudo à défaut de nom', () => {
    const conv = group();
    expect(conv.participants.map((p) => p.name).sort()).toEqual(['Inès', 'Lou', 'Tom', 'sachalebo']);
    expect(conv.messages[0]).toMatchObject({ author: 'sachalebo', text: 'J’ai dévalé la piste noire sur le dos, le moniteur m’a applaudi' });
    expect(conv.messages.some((m) => m.text.startsWith('je reviens'))).toBe(false); // non enregistré
  });

  it('relie les photos et vidéos, même dans un autre .zip', () => {
    const conv = group();
    expect(conv.messages.filter((m) => m.photo).map((m) => m.author)).toEqual(['Inès', 'Inès']);
    expect(conv.messages.filter((m) => m.video)).toHaveLength(1);
    for (const m of conv.messages) if (m.photo ?? m.video) expect(conv.readFile(m.photo ?? m.video).length).toBeGreaterThan(10);
    expect(group([jsonZip]).messages.some((m) => m.attachment)).toBe(false);
  });

  it('retient chaque message enregistré, seul, sans contexte', async () => {
    const conv = group();
    const { scored, texts, photos, videos, maxFor } = analyze(conv);
    expect({ texts, photos, videos }).toEqual({ texts: 5, photos: 2, videos: 1 }); // « mdrrrr » n'est pas une manche
    expect(scored.every((s) => !s.before.length && !s.after.length)).toBe(true);
    const same = async (d) => d;
    const game = await buildGame(conv, scored, { rounds: maxFor(true, true, true), compress: same, checkVideo: same });
    expect(game.rounds).toHaveLength(8);
    expect(sanitizeGame(game).platform).toBe('snapchat');
    expect(game.rounds.find((r) => r.text.includes('piste noire')).laughs).toMatchObject([{ author: 'Inès', text: 'mdrrrr' }]);
  });

  it('dossier décompressé', async () => {
    const files = Object.entries({ ...unzipSync(jsonZip.data), ...unzipSync(mediaZip.data) }).map(([path, data]) => ({
      name: path.split('/').pop(),
      webkitRelativePath: `mydata~1/${path}`,
      arrayBuffer: async () => data.slice().buffer,
    }));
    const conv = (await openExportFromFiles(files))[0].load();
    expect(conv.title).toBe(GROUP);
    expect((await conv.readFile(conv.messages.find((m) => m.photo).photo))[0]).toBe(0x89);
  });

  it('chat_history.json seul, même renommé : pseudos et textes', () => {
    const [conv] = openExport([jsonFile({ hugo: [msg()] }, 'chat_history (1).json')]);
    expect(conv).toMatchObject({ platform: 'snapchat', title: 'hugo', size: 1 });
  });

  it('dates en millisecondes, microsecondes ou texte', () => {
    const times = parse([msg(), msg({ 'Created(microseconds)': 1611899191436000 }), msg({ 'Created(microseconds)': undefined, Created: '2021-01-29 05:46:31 UTC' })]).map((m) => m.timestamp);
    expect(times).toEqual([1611899191000, 1611899191436, 1611899191436]);
  });

  it('messages non enregistrés : gardés seulement s’il n’y a que ça', () => {
    expect(parse([msg({ IsSaved: false }), msg({ Content: 'oui' })]).map((m) => m.text)).toEqual(['oui']);
    expect(parse([msg({ IsSaved: false })])).toHaveLength(1);
  });

  it('groupe sans nom : les prénoms de ses membres', () => {
    const id = '5f1c2d3e-4a5b-5c6d-8e9f-0a1b2c3d4e5f';
    expect(parseSnapchat(id, [msg(), msg({ From: 'lea' })], { names: new Map([['lea', 'Léa']]) }).title).toBe('hugo, Léa');
  });

  it('export sans JSON, ou sans aucun message enregistré : erreurs dédiées', () => {
    expect(() => openExport([sample('snapchat-export-html.zip')])).toThrow(expect.objectContaining({ code: 'html' }));
    const empty = expect.objectContaining({ code: 'empty' });
    expect(() => openExport([jsonFile({})])).toThrow(empty);
    expect(() => openExport([{ name: 'mydata.zip', data: zipSync({ 'json/chat_history.json': strToU8('{"hugo":[]}'), 'html/chat_history.html': strToU8('x') }) }])).toThrow(empty);
  });
});
