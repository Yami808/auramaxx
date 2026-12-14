import http from 'node:http';
import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { channelPermissions, discordConfig, isDiscordFile, makeToken, readToken, registerDiscord, slimMessage } from '../server/discord.js';
import { listChannels, loadChannel, login, loginUrl, readReturn } from '../src/lib/discord.js';
import { MAX_AUTHORS, parseDiscord } from '../src/lib/parsers/discord.js';
import { CONFIG, IDS, LEA, TOM, fakeDiscord, message } from './fake-discord.js';

const realFetch = globalThis.fetch;
let server;
// Démarre le vrai relais devant un faux Discord ; les appels du navigateur (/api/…) y sont dirigés.
async function start(options, config = CONFIG) {
  const discord = fakeDiscord(options);
  const app = express();
  registerDiscord(app, config, { fetch: discord.fetch });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  vi.stubGlobal('fetch', (path, o) => realFetch(base + path, o));
  return discord;
}
afterEach(() => {
  vi.unstubAllGlobals();
  server?.close();
  server = null;
});
const guild = { id: IDS.guild, name: 'Les Potes' };
const enter = (code = 'bon') => login(code, 'https://jeu.test');

describe('relais Discord', () => {
  it('reste éteint sans les trois clés', async () => {
    expect(discordConfig({ DISCORD_CLIENT_ID: '1', DISCORD_CLIENT_SECRET: '2' })).toBeNull();
    await start({}, null);
    expect(await (await fetch('/api/discord/config')).json()).toEqual({ clientId: null });
  });

  it('ne donne au navigateur que l’identifiant public', async () => {
    await start();
    const text = await (await fetch('/api/discord/config')).text();
    expect(text).toContain(CONFIG.clientId);
    expect(text).not.toMatch(/secret-de-test|bot-de-test/);
  });

  it('liste les serveurs communs à l’hôte et au bot, ou celui où le bot vient d’être ajouté', async () => {
    await start();
    expect((await enter()).guilds).toEqual([guild]);
    expect((await enter('ajout')).guilds).toEqual([guild]);
    await expect(enter('faux')).rejects.toMatchObject({ code: 'login' });
  });

  it('ne montre que les salons lisibles par l’hôte, même si le bot en lit d’autres', async () => {
    await start();
    const { token } = await enter();
    const { channels, blocked } = await listChannels(token, guild);
    expect(channels.map((c) => c.name)).toEqual(['général']);
    expect(blocked).toEqual([]); // « secret », que l'hôte ne lit pas, n'est même pas nommé
    await expect(loadChannel(token, guild, { id: IDS.secret, name: 'secret' })).rejects.toMatchObject({ code: 'access' });
    await expect(listChannels(token, { id: IDS.other })).rejects.toMatchObject({ code: 'access' });
    await expect(listChannels('faux.jeton', guild)).rejects.toMatchObject({ code: 'login' });
  });

  it('nomme les salons fermés au bot, et voit tout de suite un droit ajouté', async () => {
    const discord = await start();
    const general = discord.channels.find((c) => c.id === IDS.general);
    general.permission_overwrites = [{ id: IDS.guild, type: 0, allow: '0', deny: '1024' }, { id: IDS.lea, type: 1, allow: '1024', deny: '0' }];
    const { token } = await enter();
    expect(await listChannels(token, guild)).toEqual({ channels: [], blocked: ['général'] });
    general.permission_overwrites.push({ id: IDS.bot, type: 1, allow: '1024', deny: '0' });
    expect(await listChannels(token, guild)).toMatchObject({ channels: [{ name: 'général' }], blocked: [] });
  });

  it('lit un salon page par page, jusqu’au maximum demandé', async () => {
    await start({ messages: Array.from({ length: 250 }, (_, i) => message(i % 2 ? LEA : TOM, `message numéro ${i} du salon`)) });
    const { token } = await enter();
    const progress = [];
    const conv = await loadChannel(token, guild, { id: IDS.general, name: 'général' }, { onProgress: (c) => progress.push(c) });
    expect(progress).toEqual([100, 200, 250]);
    expect(conv).toMatchObject({ platform: 'discord', id: IDS.general, title: '#général · Les Potes' });
    expect(conv.messages[0].text).toBe('message numéro 0 du salon');
    expect(conv.participants.map((p) => p.name).sort()).toEqual(['Léa', 'Tom']);
    expect((await loadChannel(token, guild, { id: IDS.general, name: 'général' }, { max: 100 })).messages).toHaveLength(100);
  });

  it('relaie les fichiers de Discord, et rien d’autre', async () => {
    const url = 'https://cdn.discordapp.com/attachments/1/2/chat.png?ex=a&is=b&hm=c';
    const discord = await start({ messages: [message(LEA, '', { attachments: [{ url, filename: 'chat.png', content_type: 'image/png', size: 3 }] })], files: { [url]: new Uint8Array([1, 2, 3]) } });
    const { token } = await enter();
    const conv = await loadChannel(token, guild, { id: IDS.general, name: 'général' });
    expect(await conv.readFile(conv.messages[0].photo)).toEqual(new Uint8Array([1, 2, 3]));
    const before = discord.calls.length;
    expect(await conv.readFile('http://169.254.169.254/latest')).toBeNull();
    expect(discord.calls).toHaveLength(before);
    expect((await fetch(`/api/discord/file?url=${encodeURIComponent(url)}`)).status).toBe(401);
    for (const bad of ['http://cdn.discordapp.com/attachments/1', 'https://cdn.discordapp.com.evil.test/attachments/1', 'https://cdn.discordapp.com@evil.test/attachments/1', 'https://cdn.discordapp.com/avatars/1', 'file:///etc/passwd', undefined])
      expect(isDiscordFile(bad), String(bad)).toBe(false);
  });

  it('refuse un jeton modifié ou périmé', () => {
    const token = makeToken({ user: '1', guilds: ['2'] }, 'clé', 1000);
    expect(readToken(token, 'clé', 2000)).toMatchObject({ user: '1', guilds: ['2'] });
    expect(readToken(token, 'autre', 2000)).toBeNull();
    expect(readToken(`x${token}`, 'clé', 2000)).toBeNull();
    expect(readToken(token, 'clé', 1000 + 13 * 3600_000)).toBeNull();
  });

  it('calcule les droits comme Discord', () => {
    const READ = 66560n;
    const g = { id: 'g', owner_id: 'chef', roles: [{ id: 'g', permissions: '0' }, { id: 'admin', permissions: '8' }, { id: 'lecteur', permissions: String(READ) }] };
    const can = (roles, overwrites = [], userId = 'u') => (channelPermissions({ guild: g, member: { roles }, userId, channel: { permission_overwrites: overwrites } }) & READ) === READ;
    const no = (id, type) => ({ id, type, allow: '0', deny: String(READ) });
    const yes = (id, type) => ({ id, type, allow: String(READ), deny: '0' });
    expect(can([])).toBe(false);
    expect(can([], [], 'chef')).toBe(true);
    expect(can(['admin'], [no('g', 0)])).toBe(true);
    expect(can(['lecteur'], [no('g', 0)])).toBe(false);
    expect(can(['lecteur'], [no('g', 0), yes('lecteur', 0)])).toBe(true);
    expect(can(['lecteur'], [yes('lecteur', 0), no('u', 1)])).toBe(false);
  });
});

describe('connexion Discord', () => {
  const storage = () => {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  };
  it('n’accepte que le retour de sa propre demande', () => {
    const store = storage();
    const ask = (addBot) => new URL(loginUrl({ clientId: '1', permissions: '66560' }, { addBot, origin: 'https://jeu.test', storage: store })).searchParams;
    let q = ask(true);
    expect(Object.fromEntries(q)).toMatchObject({ scope: 'identify bot', permissions: '66560', redirect_uri: 'https://jeu.test/discord' });
    expect(readReturn(`?code=abc&state=${q.get('state')}`, { storage: store })).toEqual({ code: 'abc' });
    expect(readReturn(`?code=abc&state=${q.get('state')}`, { storage: store })).toEqual({ error: 'login' });
    q = ask(false);
    expect(q.get('scope')).toBe('identify guilds');
    expect(readReturn('?code=abc&state=autre', { storage: store })).toEqual({ error: 'login' });
    expect(readReturn('?error=access_denied', { storage: store })).toEqual({ error: null });
  });
});

describe('messages Discord', () => {
  const parse = (...list) => parseDiscord(list.map(slimMessage).filter(Boolean)).messages;
  it('écarte bots, webhooks et annonces', () => {
    expect(parse(message({ ...TOM, bot: true }, 'bip'), message(TOM, 'x', { webhook_id: '1' }), message(TOM, '', { type: 7 }), message(TOM, 'salut'), message(LEA, 'yo', { type: 19 })).map((m) => m.text)).toEqual(['salut', 'yo']);
  });
  it('remplace les codes du texte', () => {
    const [m] = parse(message(LEA, `<@${IDS.tom}> regarde ||ça|| <:kekw:123456> <:pomme:123> <#12>`, { mentions: [TOM] }));
    expect(m.text).toBe('@Tom regarde ça 😂 :pomme: #…');
  });
  it('compte les réactions sans nom, émojis rieurs compris', () => {
    const [m] = parse(message(LEA, 'blague', { reactions: [{ count: 2, emoji: { id: null, name: '💀' } }, { count: 1, emoji: { id: '1', name: 'OMEGALUL' } }, { count: 1, emoji: { id: '2', name: 'pomme' } }] }));
    expect(m.reactions).toEqual([{ actor: '?', emoji: '💀' }, { actor: '?', emoji: '💀' }, { actor: '?', emoji: '😂' }, { actor: '?', emoji: '' }]);
  });
  it('range photos, vidéos, vocaux, stickers et GIF', () => {
    const file = (filename, content_type) => ({ attachments: [{ url: `https://cdn.discordapp.com/attachments/${filename}?ex=1`, filename, content_type, size: 1 }] });
    const [photo, webp, video, voice, doc, sticker, lottie, gif] = parse(
      message(LEA, 'légende', file('a.png', 'image/png')),
      message(LEA, '', file('b.webp', 'image/webp')),
      message(LEA, '', file('c.mp4', 'video/mp4')),
      message(LEA, '', file('voice-message.ogg', 'audio/ogg')),
      message(LEA, '', file('d.pdf', 'application/pdf')),
      message(LEA, '', { sticker_items: [{ id: '9', format_type: 1 }] }),
      message(LEA, '', { sticker_items: [{ id: '8', format_type: 3 }] }),
      message(LEA, 'https://tenor.com/view/chat-drole-gif-123'),
    );
    expect(photo).toMatchObject({ text: 'légende', photo: expect.stringContaining('a.png?ex=1') });
    expect(webp.photo).toContain('b.webp');
    expect(video.video).toContain('c.mp4');
    expect(voice.audio).toContain('voice-message.ogg');
    expect(doc.attachment.kind).toBe('document');
    expect(sticker.sticker).toBe('https://cdn.discordapp.com/stickers/9.png');
    expect(lottie).toMatchObject({ attachment: { kind: 'sticker', missing: true } });
    expect(gif).toMatchObject({ text: '', attachment: { kind: 'gif', missing: true } });
  });
  it('distingue deux personnes du même nom, et garde les plus bavardes d’un grand salon', () => {
    expect(parse(message(TOM, 'a'), message({ ...TOM, id: '7' }, 'b')).map((m) => m.author)).toEqual(['Tom', 'Tom (2)']);
    const crowd = Array.from({ length: 50 }, (_, i) => message({ id: String(i), username: `u${i}` }, 'coucou'));
    expect(new Set(parse(...crowd).map((m) => m.author)).size).toBe(MAX_AUTHORS);
  });
});
