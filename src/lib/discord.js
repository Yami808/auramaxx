// Import depuis Discord, côté navigateur : connexion, choix du serveur et du salon, lecture des messages par /api/discord.
import { finish } from './importer.js';
import { parseDiscord } from './parsers/discord.js';

export const DISCORD_PATH = '/discord'; // adresse de retour, déclarée dans le portail développeur de Discord
export const MAX_MESSAGES = 10_000; // les plus récents
const STATE_KEY = 'auramaxx_discord_state';
const STATE_MS = 15 * 60_000;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // comme le serveur

const CODES = ['login', 'access', 'busy', 'failed'];
export class DiscordImportError extends Error {
  constructor(code) {
    super(code);
    this.code = CODES.includes(code) ? code : 'failed';
  }
}

async function api(path, { token, ...options } = {}) {
  let res;
  try {
    res = await fetch(`/api/discord${path}`, { ...options, headers: { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new DiscordImportError('failed');
  }
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw new DiscordImportError(error);
}

/** @returns {Promise<{ clientId: string, permissions: string }|null>} null si l'import Discord n'est pas activé sur ce serveur */
export async function discordSettings() {
  try {
    const settings = await (await api('/config')).json();
    return settings.clientId ? settings : null;
  } catch {
    return null;
  }
}

// `addBot` : ajoute le bot à un serveur (droit « Gérer le serveur ») ; sinon, liste les serveurs où il est déjà.
// `state` prouve au retour que la demande vient bien de ce navigateur. Gardé en localStorage : sur téléphone,
// l'app Discord peut rouvrir le site dans un autre onglet.
export function loginUrl({ clientId, permissions }, { addBot, origin = location.origin, storage = localStorage, now = Date.now() }) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  storage.setItem(STATE_KEY, JSON.stringify({ state, at: now }));
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: origin + DISCORD_PATH,
    scope: addBot ? 'identify bot' : 'identify guilds',
    state,
    ...(addBot ? { permissions } : { prompt: 'none' }), // none : pas d'écran d'autorisation s'il a déjà dit oui
  });
  return `https://discord.com/oauth2/authorize?${query}`;
}

/** Lit l'adresse de retour. @returns {{ code: string }|{ error: string|null }} error null : l'utilisateur a annulé */
export function readReturn(search, { storage = localStorage, now = Date.now() } = {}) {
  const query = new URLSearchParams(search);
  let asked = null;
  try {
    asked = JSON.parse(storage.getItem(STATE_KEY));
  } catch {
    // valeur abîmée : traitée comme absente
  }
  storage.removeItem(STATE_KEY);
  if (query.get('error') === 'access_denied') return { error: null };
  const code = query.get('code');
  const valid = code && asked && asked.state === query.get('state') && now - asked.at < STATE_MS;
  return valid ? { code } : { error: 'login' };
}

/** @returns {Promise<{ token: string, guilds: { id: string, name: string }[] }>} */
export async function login(code, origin = location.origin) {
  const res = await api('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, redirect: origin + DISCORD_PATH }),
  });
  return res.json();
}

/** @returns {Promise<{ channels: { id: string, name: string }[], blocked: string[] }>} blocked : salons lus par l'hôte, pas par le bot */
export async function listChannels(token, guild) {
  return (await api(`/guilds/${guild.id}/channels`, { token })).json();
}

/** Lit les derniers messages du salon, par pages de 100. `onProgress` reçoit le nombre de messages lus. */
export async function loadChannel(token, guild, channel, { onProgress, signal, max = MAX_MESSAGES } = {}) {
  const list = [];
  for (let before = null; list.length < max; ) {
    const page = await (await api(`/guilds/${guild.id}/channels/${channel.id}/messages${before ? `?before=${before}` : ''}`, { token, signal })).json();
    list.push(...page.messages);
    onProgress?.(list.length);
    before = page.next;
    if (!before) break;
  }
  const sizes = new Map(list.flatMap((m) => m.files.map((f) => [f.url, f.size])));
  const readFile = async (url) => {
    if (sizes.get(url) > MAX_FILE_BYTES) return null;
    try {
      return new Uint8Array(await (await api(`/file?url=${encodeURIComponent(url)}`, { token })).arrayBuffer());
    } catch {
      return null; // fichier effacé, session finie : la manche est écartée
    }
  };
  return finish({ ...parseDiscord(list), id: channel.id, title: `#${channel.name} · ${guild.name}` }, readFile);
}
