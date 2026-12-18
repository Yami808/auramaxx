// Import depuis Discord : connexion de l'hôte, salons qu'il peut lire, messages et fichiers, lus par le bot.
// Rien n'est gardé : les messages traversent le serveur jusqu'au navigateur de l'hôte, et la session est un jeton signé
// que seul ce navigateur possède (ni base de données, ni cookie).
// Le bot lit plus de salons que l'hôte : ses droits à lui sont donc vérifiés à chaque demande (readableChannels).
import crypto from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import express from 'express';
import { clientAddress, rateLimiter } from './rooms.js';

const API = 'https://discord.com/api/v10';
const USER_AGENT = 'DiscordBot (https://guesswho-37v5.onrender.com, 1.0)';
const TIMEOUT_MS = 15_000;
const FILE_TIMEOUT_MS = 60_000;
const SESSION_MS = 12 * 3600_000;
const CACHE_MS = 60_000; // droits et listes : un membre exclu ou un salon fermé est pris en compte en une minute
const MAX_WAIT_S = 10; // attente demandée par Discord au-delà de laquelle on rend la main
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const ADMINISTRATOR = 1n << 3n;
const VIEW_CHANNEL = 1n << 10n;
const READ_HISTORY = 1n << 16n;
const READ = VIEW_CHANNEL | READ_HISTORY;
export const BOT_PERMISSIONS = String(READ);

const TEXT_CHANNELS = new Set([0, 5]); // salons textuels et d'annonces
const USER_MESSAGES = new Set([0, 19]); // message, réponse ; les autres types sont des annonces de Discord
const SNOWFLAKE = /^\d{15,21}$/;

class DiscordError extends Error {
  constructor(code, status = 502) {
    super(code);
    this.code = code; // 'login' | 'access' | 'busy' | 'failed'
    this.status = status;
  }
}

/** Les trois clés du portail développeur, ou null : l'import Discord n'est alors pas proposé. */
export function discordConfig(env) {
  const [clientId, clientSecret, botToken] = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_BOT_TOKEN'].map((k) => env[k]?.trim());
  return clientId && clientSecret && botToken ? { clientId, clientSecret, botToken } : null;
}

// ---- Droits ----

/** Droits d'un membre dans un salon, selon la méthode de calcul publiée par Discord. */
export function channelPermissions({ guild, member, userId, channel }) {
  if (guild.owner_id === userId) return ~0n;
  const roles = new Set(member.roles);
  let perms = 0n;
  for (const r of guild.roles) if (r.id === guild.id || roles.has(r.id)) perms |= BigInt(r.permissions);
  if (perms & ADMINISTRATOR) return ~0n;
  const apply = (list) => {
    let allow = 0n;
    let deny = 0n;
    for (const o of list) {
      allow |= BigInt(o.allow);
      deny |= BigInt(o.deny);
    }
    perms = (perms & ~deny) | allow;
  };
  const overwrites = channel.permission_overwrites ?? [];
  apply(overwrites.filter((o) => o.id === guild.id)); // @everyone
  apply(overwrites.filter((o) => Number(o.type) === 0 && o.id !== guild.id && roles.has(o.id)));
  apply(overwrites.filter((o) => Number(o.type) === 1 && o.id === userId));
  return perms;
}
const canRead = (perms) => (perms & READ) === READ;

// ---- Jeton de session ----

const sign = (body, secret) => crypto.createHmac('sha256', `guesswho-discord:${secret}`).update(body).digest('base64url');

export function makeToken(session, secret, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ ...session, exp: now + SESSION_MS })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

/** @returns {{ user: string, guilds: string[] }|null} null si le jeton est faux ou périmé */
export function readToken(token, secret, now = Date.now()) {
  const [body, signature] = String(token ?? '').split('.');
  if (!body || !signature) return null;
  const given = Buffer.from(signature);
  const wanted = Buffer.from(sign(body, secret));
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return null;
  const session = JSON.parse(Buffer.from(body, 'base64url').toString());
  return session.exp > now ? session : null;
}

// ---- Messages et fichiers ----

// Seuls les champs utiles au jeu partent vers le navigateur ; bots, webhooks et annonces de Discord sont écartés.
export function slimMessage(m) {
  if (!USER_MESSAGES.has(m.type) || m.author?.bot || m.webhook_id) return null;
  const name = (u) => u.global_name || u.username;
  return {
    id: m.id,
    author: { id: m.author.id, name: name(m.author) },
    date: m.timestamp,
    text: m.content ?? '',
    mentions: (m.mentions ?? []).map((u) => ({ id: u.id, name: name(u) })),
    files: (m.attachments ?? []).map((a) => ({ url: a.url, name: a.filename, type: a.content_type ?? '', size: a.size })),
    stickers: (m.sticker_items ?? []).map((s) => ({ id: s.id, format: s.format_type })),
    reactions: (m.reactions ?? []).map((r) => ({ emoji: r.emoji?.name ?? '', custom: Boolean(r.emoji?.id), count: r.count })),
  };
}

// Le relais ne sert que les fichiers de Discord : jamais une autre adresse, ni une redirection.
export function isDiscordFile(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      ['cdn.discordapp.com', 'media.discordapp.net'].includes(url.hostname) &&
      /^\/(?:attachments|stickers)\//.test(url.pathname)
    );
  } catch {
    return false;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Adresses /api/discord/… ; `config` vient de discordConfig (null : import désactivé). */
export function registerDiscord(app, config, { trustProxy = false, fetch = globalThis.fetch, now = Date.now } = {}) {
  const router = express.Router();
  app.use('/api/discord', router);
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/config', (req, res) => res.json(config ? { clientId: config.clientId, permissions: BOT_PERMISSIONS } : { clientId: null }));
  if (!config) return;

  async function call(path, { auth = `Bot ${config.botToken}`, ...options } = {}) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${API}${path}`, {
        ...options,
        headers: { Authorization: auth, 'User-Agent': USER_AGENT, ...options.headers },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return res.json();
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const seconds = Number(body.retry_after) || 1;
        if (attempt >= 3 || seconds > MAX_WAIT_S) throw new DiscordError('busy', 503);
        await wait(seconds * 1000);
        continue;
      }
      if (res.status === 403 || res.status === 404) throw new DiscordError('access', 403);
      console.error(`[discord] ${path.split('?')[0].replace(/\d{15,}/g, '…')} : ${res.status}`);
      throw new DiscordError('failed');
    }
  }

  // Réponses de Discord gardées une minute : chaque page de messages revérifie les droits sans tout redemander.
  const cache = new Map();
  setInterval(() => {
    for (const [k, v] of cache) if (v.until <= now()) cache.delete(k);
  }, CACHE_MS).unref();
  function cached(path) {
    const hit = cache.get(path);
    if (hit && hit.until > now()) return hit.value;
    const value = call(path);
    cache.set(path, { value, until: now() + CACHE_MS });
    value.catch(() => cache.delete(path));
    return value;
  }

  // Serveurs où se trouve le bot (200 par page).
  async function botGuilds() {
    const ids = new Set();
    for (let after = '0'; ; ) {
      const page = await cached(`/users/@me/guilds?limit=200&after=${after}`);
      for (const g of page) ids.add(g.id);
      if (page.length < 200) return ids;
      after = page.at(-1).id;
    }
  }

  // Salons textuels du serveur que l'hôte ET le bot peuvent lire. Les salons à limite d'âge ne sont pas proposés.
  // `blocked` : ceux que l'hôte lit mais pas le bot, pour lui dire où donner l'accès. `fresh` : sans attendre la fin du cache,
  // car on ouvre souvent cette liste juste après avoir changé les droits.
  async function readableChannels(guildId, userId, fresh = false) {
    if (fresh) for (const path of cache.keys()) if (path.startsWith(`/guilds/${guildId}`)) cache.delete(path);
    const bot = await cached('/users/@me');
    const [guild, channels, member, botMember] = await Promise.all([
      cached(`/guilds/${guildId}`),
      cached(`/guilds/${guildId}/channels`),
      cached(`/guilds/${guildId}/members/${userId}`),
      cached(`/guilds/${guildId}/members/${bot.id}`),
    ]);
    const mine = channels
      .filter((c) => TEXT_CHANNELS.has(c.type) && !c.nsfw && canRead(channelPermissions({ guild, member, userId, channel: c })))
      .sort((a, b) => a.position - b.position);
    const botReads = (channel) => canRead(channelPermissions({ guild, member: botMember, userId: bot.id, channel }));
    return { visible: mine.filter(botReads), blocked: mine.filter((c) => !botReads(c)) };
  }

  const canLogin = rateLimiter(10, 60_000);
  const canRefresh = rateLimiter(20, 60_000);
  const canRequest = rateLimiter(600, 60_000);

  const route = (handler) => async (req, res) => {
    try {
      await handler(req, res);
    } catch (e) {
      if (!(e instanceof DiscordError)) console.error('[discord]', e.message);
      if (res.headersSent) return res.destroy();
      res.status(e.status ?? 502).json({ error: e.code && e instanceof DiscordError ? e.code : 'failed' });
    }
  };
  const session = (req) => {
    const found = readToken(req.get('authorization')?.replace(/^Bearer /, ''), config.clientSecret, now());
    if (!found) throw new DiscordError('login', 401);
    if (!canRequest(found.user)) throw new DiscordError('busy', 429);
    return found;
  };
  const guildOf = (req, { guilds }) => {
    if (!guilds.includes(req.params.guild)) throw new DiscordError('access', 403);
    return req.params.guild;
  };

  // Retour de Discord : le code reçu par la page est échangé contre l'identité de l'hôte, puis l'accès est oublié.
  router.post(
    '/login',
    express.json({ limit: '4kb' }),
    route(async (req, res) => {
      if (!canLogin(clientAddress({ headers: req.headers, address: req.socket.remoteAddress }, trustProxy))) throw new DiscordError('busy', 429);
      const { code, redirect } = req.body ?? {};
      if (typeof code !== 'string' || typeof redirect !== 'string') throw new DiscordError('login', 400);
      const answer = await fetch(`${API}/oauth2/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
          Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
        },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect }).toString(),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!answer.ok) {
        console.error(`[discord] connexion refusée : ${answer.status}`);
        throw new DiscordError('login', 401);
      }
      const access = await answer.json();
      const auth = `Bearer ${access.access_token}`;
      const user = await call('/users/@me', { auth });
      let guilds;
      if (access.guild) guilds = [access.guild]; // le bot vient d'être ajouté à ce serveur
      else {
        const [mine, withBot] = [await call('/users/@me/guilds', { auth }), await botGuilds()];
        guilds = mine.filter((g) => withBot.has(g.id));
      }
      guilds = guilds.map(({ id, name }) => ({ id, name }));
      res.json({ token: makeToken({ user: user.id, guilds: guilds.map((g) => g.id) }, config.clientSecret, now()), guilds });
    }),
  );

  router.get(
    '/guilds/:guild/channels',
    route(async (req, res) => {
      const s = session(req);
      const { visible, blocked } = await readableChannels(guildOf(req, s), s.user, canRefresh(s.user));
      res.json({ channels: visible.map(({ id, name }) => ({ id, name })), blocked: blocked.map((c) => c.name) });
    }),
  );

  // Une page de 100 messages, du plus récent au plus ancien. `next` : à redonner dans `before`, null à la fin du salon.
  router.get(
    '/guilds/:guild/channels/:channel/messages',
    route(async (req, res) => {
      const s = session(req);
      const { visible } = await readableChannels(guildOf(req, s), s.user);
      const { channel } = req.params;
      if (!visible.some((c) => c.id === channel)) throw new DiscordError('access', 403);
      const { before } = req.query;
      if (before !== undefined && !SNOWFLAKE.test(before)) throw new DiscordError('failed', 400);
      const page = await call(`/channels/${channel}/messages?limit=100${before ? `&before=${before}` : ''}`);
      res.json({ messages: page.map(slimMessage).filter(Boolean), next: page.length === 100 ? page.at(-1).id : null });
    }),
  );

  // Photos, vidéos, vocaux et stickers, relayés au navigateur de l'hôte (qui ne contacte jamais Discord lui-même).
  router.get(
    '/file',
    route(async (req, res) => {
      session(req);
      const { url } = req.query;
      if (!isDiscordFile(url)) throw new DiscordError('access', 403);
      const file = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'manual', signal: AbortSignal.timeout(FILE_TIMEOUT_MS) });
      if (!file.ok || !file.body || Number(file.headers.get('content-length')) > MAX_FILE_BYTES) {
        await file.body?.cancel();
        throw new DiscordError('access', 404);
      }
      res.type('application/octet-stream');
      let sent = 0;
      const limit = new Transform({
        transform(chunk, _encoding, done) {
          sent += chunk.length;
          done(sent > MAX_FILE_BYTES ? new Error('fichier trop lourd') : null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(file.body), limit, res);
    }),
  );
}
