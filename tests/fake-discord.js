// Faux Discord (inventé) pour les tests : un serveur, trois salons, un bot.
export const IDS = { guild: '100000000000000001', other: '100000000000000002', bot: '200000000000000000', lea: '200000000000000001', tom: '200000000000000002', general: '300000000000000001', secret: '300000000000000002', adult: '300000000000000003' };
export const CONFIG = { clientId: '400000000000000001', clientSecret: 'secret-de-test', botToken: 'bot-de-test' };
const READ = String((1 << 10) | (1 << 16));

const user = (id, username, global_name = null) => ({ id, username, global_name });
export const LEA = user(IDS.lea, 'lea_92', 'Léa');
export const TOM = user(IDS.tom, 'tomtom', 'Tom');
let n = 0;
export const message = (author, content, extra = {}) => {
  n++;
  return { id: String(500000000000000000n + BigInt(n)), type: 0, author, content, timestamp: new Date(Date.UTC(2026, 10, 1, 20, 0, n * 10)).toISOString(), mentions: [], attachments: [], ...extra };
};

/** `messages` : du plus ancien au plus récent. `calls` garde les adresses demandées. */
export function fakeDiscord({ messages = [], files = {}, me = LEA } = {}) {
  const calls = [];
  const guild = {
    id: IDS.guild,
    name: 'Les Potes',
    owner_id: '200000000000000009',
    roles: [{ id: IDS.guild, permissions: READ }, { id: '1', permissions: '0' }],
  };
  const channels = [
    { id: IDS.secret, type: 0, name: 'secret', position: 2, permission_overwrites: [{ id: IDS.guild, type: 0, allow: '0', deny: READ }, { id: IDS.bot, type: 1, allow: READ, deny: '0' }] },
    { id: IDS.general, type: 0, name: 'général', position: 1, permission_overwrites: [] },
    { id: IDS.adult, type: 0, name: 'adulte', position: 3, nsfw: true, permission_overwrites: [] },
    { id: '300000000000000004', type: 2, name: 'Vocal', position: 4, permission_overwrites: [] },
  ];
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const fetch = async (address, options = {}) => {
    const url = new URL(address);
    calls.push(String(address));
    if (url.hostname !== 'discord.com') return files[String(address)] ? new Response(files[String(address)]) : new Response('', { status: 404 });
    const path = url.pathname.replace('/api/v10', '');
    const asBot = options.headers.Authorization === `Bot ${CONFIG.botToken}`;
    if (path === '/oauth2/token') {
      const code = new URLSearchParams(options.body).get('code');
      if (code === 'ajout') return json({ access_token: 'x', guild });
      return code === 'bon' ? json({ access_token: 'x' }) : json({}, 400);
    }
    if (path === '/users/@me') return json(asBot ? user(IDS.bot, 'GuessWho') : me);
    if (path === '/users/@me/guilds') return json(asBot ? [guild] : [guild, { id: IDS.other, name: 'Sans le bot' }]);
    if (path === `/guilds/${IDS.guild}`) return json(guild);
    if (path === `/guilds/${IDS.guild}/channels`) return json(channels);
    if (path.startsWith(`/guilds/${IDS.guild}/members/`)) return json({ roles: [] });
    if (path === `/channels/${IDS.general}/messages`) {
      const before = url.searchParams.get('before');
      return json([...messages].reverse().filter((m) => !before || BigInt(m.id) < BigInt(before)).slice(0, 100));
    }
    return json({}, 404);
  };
  return { fetch, calls, channels };
}
