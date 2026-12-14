import fs from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { openExport, openExportFromFiles } from '../src/lib/importer.js';
import { isTelegramJson, parseTelegram } from '../src/lib/parsers/telegram.js';
import { analyze, buildGame } from '../src/lib/rounds.js';
import { sanitizeGame } from '../server/rooms.js';

const read = (name) => new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url)));
const zip = { name: 'ChatExport_2026-12-12.zip', data: read('telegram-export.zip') };
const unzipped = unzipSync(zip.data);
const JSON_PATH = 'ChatExport_2026-12-12/result.json';
const json = JSON.parse(strFromU8(unzipped[JSON_PATH]));
const chat = (messages) => ({ name: 'Test', type: 'private_group', id: 1, messages: messages.map((m, i) => ({ id: i, type: 'message', date_unixtime: String(1000 + i), from: 'Hugo', from_id: 'user1', text: 'salut', ...m })) });
const parse = (messages, options) => parseTelegram(chat(messages), options).messages;

describe('Telegram', () => {
  it('lit le .zip du dossier ChatExport : conversation, participants, messages', () => {
    const list = openExport([zip]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ platform: 'telegram', title: 'Escape Game 🔐' });
    const conv = list[0].load();
    expect(conv.participants.map((p) => p.name).sort()).toEqual(['Bastien Roux', 'Clara', 'Nadia', 'Yanis']);
    expect(conv.messages[0]).toMatchObject({ author: 'Nadia', text: 'Rendez-vous samedi 20 h, soyez à l’heure cette fois' });
    expect(conv.messages).toHaveLength(json.messages.length - 2); // sans le message système ni le sondage
  });

  it('relie photos, vidéos, vocaux, messages vidéo et stickers animés (aperçu fixe)', () => {
    const conv = openExport([zip])[0].load();
    const of = (key) => conv.messages.filter((m) => m[key]).map((m) => m[key].split('/').slice(1).join('/'));
    expect(of('photo')).toEqual(['photos/photo_1@12-12-2026_19-06-40.jpg']);
    expect(of('video')).toEqual(['video_files/surf.mp4', 'round_video_messages/file_1@12-12-2026_19-26-40.mp4']);
    expect(of('audio')).toEqual(['voice_messages/audio_1@12-12-2026_19-25-00.ogg']);
    expect(of('sticker')).toEqual(['stickers/AnimatedSticker.tgs_thumb.jpg']);
    for (const m of conv.messages) for (const k of ['photo', 'video', 'audio', 'sticker']) if (m[k]) expect(conv.readFile(m[k])?.length).toBeGreaterThan(10);
    expect(conv.messages.filter((m) => m.attachment?.missing).map((m) => m.attachment)).toEqual([{ name: 'animation.gif.mp4', kind: 'gif', missing: true }]);
  });

  it('dossier choisi tel quel : les médias ne sont lus qu’au besoin', async () => {
    let reads = 0;
    const files = Object.entries(unzipped).map(([path, data]) => ({
      name: path.split('/').pop(),
      webkitRelativePath: path,
      arrayBuffer: async () => {
        reads++;
        return data.slice().buffer;
      },
    }));
    const conv = (await openExportFromFiles(files))[0].load();
    expect(reads).toBe(1);
    const photo = conv.messages.find((m) => m.photo);
    expect((await conv.readFile(photo.photo))[0]).toBe(0x89);

    const same = async (d) => d;
    const game = await buildGame(conv, analyze(conv).scored, { rounds: 30, compress: same, compressContext: same, checkVideo: same, checkAudio: same, prepareSticker: same });
    expect(game.platform).toBe('telegram');
    expect(game.rounds.find((r) => r.kind === 'photo').photo[0]).toBe(0x89);
    expect(game.rounds.find((r) => r.kind === 'video').video.length).toBe(unzipped['ChatExport_2026-12-12/video_files/surf.mp4'].length);
    expect(sanitizeGame(game).platform).toBe('telegram');
  });

  it('result.json seul : textes seulement', () => {
    const conv = openExport([{ name: 'result.json', data: unzipped[JSON_PATH] }])[0].load();
    expect(conv.messages.some((m) => m.photo || m.video || m.audio || m.sticker)).toBe(false);
  });

  it('réactions : noms connus, les autres comptées sans nom', () => {
    const [m] = parse([
      {
        reactions: [
          { type: 'emoji', count: 3, emoji: '😂', recent: [{ from: 'Léa', from_id: 'user2' }] },
          { type: 'custom_emoji', count: 1, document_id: '1' },
        ],
      },
    ]);
    expect(m.reactions).toEqual([{ actor: 'Léa', emoji: '😂' }, { actor: '?', emoji: '😂' }, { actor: '?', emoji: '😂' }, { actor: '?', emoji: '' }]);
  });

  it('distingue deux personnes du même nom et ignore les comptes supprimés', () => {
    const list = parse([{}, { from_id: 'user2' }, {}, { from: null, from_id: 'user3' }]);
    expect(list.map((m) => m.author)).toEqual(['Hugo', 'Hugo (2)', 'Hugo']);
  });

  it('date sans date_unixtime (anciens exports), position et contact ignorés', () => {
    const list = parse([{ date_unixtime: undefined, date: '2020-01-02T03:04:05' }, { text: '', location_information: {} }]);
    expect(list.map((m) => m.timestamp)).toEqual([new Date(2020, 0, 2, 3, 4, 5).getTime()]);
  });

  it('export du compte entier : groupes et discussions privées, sans bots ni canaux', () => {
    const account = {
      about: '…',
      chats: { list: [{ ...chat([{ photo: 'chats/chat_1/photos/a.jpg' }]), name: 'Amis' }, { ...chat([{}]), type: 'bot_chat' }, { ...chat([{}]), type: 'public_channel' }] },
      left_chats: { list: [{ ...chat([{}]), name: 'Anciens' }] },
    };
    expect(isTelegramJson(account)).toBe(true);
    const list = openExport([
      { name: 'DataExport/result.json', data: new TextEncoder().encode(JSON.stringify(account)) },
      { name: 'DataExport/chats/chat_1/photos/a.jpg', data: new Uint8Array([1]) },
    ]);
    expect(list.map((c) => c.title)).toEqual(['Amis', 'Anciens']);
    expect(list[0].load().messages[0].photo).toBe('DataExport/chats/chat_1/photos/a.jpg');
  });

  it('export HTML : erreur dédiée, en .zip ou en dossier', () => {
    const html = expect.objectContaining({ code: 'html' });
    expect(() => openExport([{ name: 'x.zip', data: read('telegram-export-html.zip') }])).toThrow(html);
    expect(() => openExport([{ name: 'ChatExport/messages.html', data: new Uint8Array([60]) }, { name: 'ChatExport/photos/a.jpg' }])).toThrow(html);
  });
});
