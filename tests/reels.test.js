import { describe, expect, it } from 'vitest';
import { maskContext, sanitizeGame } from '../server/rooms.js';
import { parseMeta } from '../src/lib/parsers/meta.js';
import { participantsOf } from '../src/lib/parsers/common.js';
import { MAX_REELS, analyze, buildGame } from '../src/lib/rounds.js';

const reel = (id, extra = {}) => ({ link: `https://www.instagram.com/reel/${id}/?id=123_456`, ...extra });
const parse = (messages, platform) => parseMeta([{ participants: [], messages: messages.map((m, i) => ({ sender_name: 'Jade', timestamp_ms: i * 1000, ...m })) }], { platform });

describe('réels partagés', () => {
  it('lit le lien, le créateur et la légende, sans le texte automatique', () => {
    const [m] = parse([{ content: 'Jade a envoyé une pièce jointe.', share: reel('C1aB_-9xYz', { share_text: 'Le chat Ã\u00a0 la plage', original_content_owner: 'chats.droles' }) }]).messages;
    expect(m).toMatchObject({ text: '', reel: { id: 'C1aB_-9xYz', owner: 'chats.droles', caption: 'Le chat à la plage' }, attachment: { kind: 'reel' } });
  });

  it('reconnaît un lien collé et garde le reste du message', () => {
    const [a, b] = parse([{ content: 'regarde https://www.instagram.com/reels/ABCdef123/?igsh=xx toi tout craché' }, { share: { link: 'https://instagram.com/chats.droles/reel/ABCdef123' } }], 'messenger').messages;
    expect([a.reel.id, b.reel.id]).toEqual(['ABCdef123', 'ABCdef123']);
    expect(a.text).toBe('regarde  toi tout craché');
  });

  it('ignore les autres liens', () => {
    const links = ['https://www.instagram.com/p/ABCdef123/', 'https://www.instagram.com/stories/jade/123456/', 'https://www.instagram.com/share/reel/ABCdef123', 'https://www.instagram.com/reels/audio/123456/', 'https://faux.example/instagram.com/reel/ABCdef123'];
    expect(parse(links.map((link) => ({ content: 'Jade a envoyé une pièce jointe.', share: { link } }))).messages).toEqual([]);
    expect(parse([{ share: {} }, { content: 'salut', share: { link: 42 } }]).messages.map((m) => m.text)).toEqual(['salut']);
  });

  const conversation = () => {
    const names = ['Jade', 'Noé', 'Zoé'];
    const list = [];
    for (let i = 0; i < 12; i++) {
      const t = i * 3_600_000;
      list.push({ sender_name: names[i % 3], timestamp_ms: t, share: reel(`reel${i}xx`) });
      list.push({ sender_name: names[(i + 1) % 3], timestamp_ms: t + 5000, content: 'mdrrrr' });
      list.push({ sender_name: names[(i + 2) % 3], timestamp_ms: t + 9000, content: 'ptdrrr' });
    }
    const conv = parse(list);
    return { ...conv, participants: participantsOf(conv.messages), readFile: () => null };
  };

  it('reçoivent les rires qui suivent et deviennent des manches, 5 au plus', async () => {
    const conv = conversation();
    const a = analyze(conv);
    expect(a).toMatchObject({ reels: 12, hasReels: true, hasVideos: false });
    const game = await buildGame(conv, a.scored, { rounds: a.maxFor(true, false, false, true) });
    expect(game.rounds).toHaveLength(MAX_REELS);
    expect(game.rounds.every((r) => r.kind === 'reel' && r.reel.id)).toBe(true);
    expect(sanitizeGame(game).rounds).toHaveLength(MAX_REELS);
  });

  it('suivent l’option réels, pas celle des vidéos', async () => {
    const conv = conversation();
    const a = analyze(conv);
    expect((await buildGame(conv, a.scored, { rounds: 10, reels: false })).rounds).toEqual([]);
    // Les réels ne dépendent pas de l'option des vidéos.
    expect(a.maxFor(true, true, true, false)).toBe(0);
    expect((await buildGame(conv, a.scored, { rounds: 5, videos: false })).rounds).toHaveLength(5);
    const after = { sender_name: 'Noé', timestamp_ms: 2000, content: 'on dirait trop toi au ski mdrrrr' };
    const c = parse([{ share: reel('ABCdef123') }, { ...after, reactions: [{ actor: 'Jade', reaction: 'ð\u009f\u0098\u0082' }, { actor: 'Zoé', reaction: 'ð\u009f\u0098\u0082' }] }]);
    const conv2 = { ...c, participants: participantsOf(c.messages), readFile: () => null };
    const build = async (reels) => (await buildGame(conv2, analyze(conv2).scored.filter((s) => s.kind === 'text'), { rounds: 1, reels })).rounds[0].before;
    expect(await build(true)).toEqual([{ author: 'Jade', text: '', reel: { id: 'ABCdef123', owner: '', caption: '' } }]);
    expect(await build(false)).toEqual([{ author: 'Jade', text: '[réel]' }]);
  });

  it('côté serveur : identifiant vérifié, nom de l’auteur caché pendant le vote', () => {
    const round = (r, before = []) => ({ author: 'Jade', kind: 'reel', reel: r, before });
    const bad = [null, 'x', { id: 'a"><script>' }, { id: '../../evil' }, { id: 42 }].map((r) => round(r));
    expect(sanitizeGame({ participants: ['Jade', 'Noé'], rounds: bad })).toBeNull();
    const before = [{ author: 'Noé', text: '', reel: { id: 'ABCdef123', owner: 'jade', caption: 'Jade au ski', url: 'https://evil.example' } }, { author: 'Noé', text: '', reel: { id: '?' } }];
    const g = sanitizeGame({ participants: ['Jade', 'Noé'], rounds: [round({ id: 'ABCdef123' }, before)] });
    expect(g.rounds[0]).toMatchObject({ kind: 'reel', reel: { id: 'ABCdef123', owner: '', caption: '' } });
    expect(g.rounds[0].before).toEqual([{ author: 'Noé', text: '', reel: { id: 'ABCdef123', owner: 'jade', caption: 'Jade au ski' } }, { author: 'Noé', text: '[réel]' }]);
    expect(maskContext(g.rounds[0].before, 'Jade')[0]).toEqual({ author: 'A', text: '', reel: { id: 'ABCdef123', owner: '???', caption: '??? au ski' } });
  });
});
