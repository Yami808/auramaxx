import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openExport } from '../src/lib/importer.js';
import { HYPE_MIN, bestCandidates, messageKey, contextAfter, contextBefore, eligibility, laughsAfter, pickRounds, reactionScore, scoreConversation } from '../src/lib/score.js';

const T = Date.UTC(2026, 0, 1, 20, 0);
const s = (sec) => T + sec * 1000;
const msg = (author, sec, text, extra = {}) => ({ author, timestamp: s(sec), text, reactions: [], ...extra });
const load = (name) => openExport([{ name, data: new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url))) }])[0].load();

// Générateur pseudo-aléatoire reproductible
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

describe('réactions', () => {
  it('ignore les réactions de l’auteur et compte double 😂 🤣 💀', () => {
    const m = msg('A', 0, 'x', {
      reactions: [{ actor: 'A', emoji: '😂' }, { actor: 'B', emoji: '😂' }, { actor: 'C', emoji: '❤' }, { actor: 'D', emoji: '💀' }],
    });
    expect(reactionScore(m).score).toBe(5);
    expect(reactionScore(m).reactions.map((r) => r.actor)).toEqual(['B', 'C', 'D']);
  });
});

describe('rires qui suivent', () => {
  it('compte chaque rieur une fois, jamais l’auteur', () => {
    const list = [msg('A', 0, 'blague'), msg('A', 5, 'mdr'), msg('B', 10, 'mdr'), msg('B', 20, 'ptdr'), msg('C', 30, 'haha')];
    expect(laughsAfter(list, 0).laughs.map((l) => l.author)).toEqual(['B', 'C']);
  });

  it('un rire rapide compte plus qu’un rire tardif', () => {
    const fast = laughsAfter([msg('A', 0, 'blague'), msg('B', 5, 'mdr')], 0).score;
    const slow = laughsAfter([msg('A', 0, 'blague'), msg('B', 240, 'mdr')], 0).score;
    expect(fast).toBeGreaterThan(slow);
  });

  it('plus de rieurs différents = score plus haut', () => {
    const one = laughsAfter([msg('A', 0, 'blague'), msg('B', 5, 'mdr')], 0).score;
    const three = laughsAfter([msg('A', 0, 'blague'), msg('B', 5, 'mdr'), msg('C', 6, 'mdr'), msg('D', 7, 'mdr')], 0).score;
    expect(three).toBeGreaterThan(3 * one);
  });

  it('s’arrête après la fenêtre (8 messages / 5 minutes)', () => {
    const late = [msg('A', 0, 'blague'), ...Array.from({ length: 9 }, (_, k) => msg('B', 400 + k, 'bla bla')), msg('C', 420, 'mdr')];
    expect(laughsAfter(late, 0).laughs).toEqual([]);
    // Loin en messages mais rapide : les rires intercalés ne cachent pas la blague.
    const quickButFar = [msg('A', 0, 'blague'), ...Array.from({ length: 9 }, (_, k) => msg('B', 10 + k, 'mdr')), msg('C', 60, 'mdr')];
    expect(laughsAfter(quickButFar, 0).laughs.map((l) => l.author)).toEqual(['B', 'C']);
  });

  it('un rire vise le dernier message, pas toute la conversation avant lui', () => {
    const list = [msg('A', 0, 'Bon qui ramène les chips samedi'), msg('B', 10, 'Moi je ramène mon chat il adore les chips'), msg('C', 15, 'MDRRRR'), msg('A', 20, 'ptdr')];
    const before = laughsAfter(list, 0);
    const joke = laughsAfter(list, 1);
    expect(joke.score).toBeGreaterThan(3 * before.score);
    expect(joke.laughs.map((l) => l.author)).toEqual(['C', 'A']);
  });

  it('un rire qui reprend les mots d’un message plus ancien le vise lui', () => {
    const list = [msg('A', 0, 'On a dormi dans le parking'), msg('B', 10, 'Et on a mangé des pâtes froides'), msg('C', 20, 'mdrrr le parking')];
    expect(laughsAfter(list, 0).score).toBeGreaterThan(laughsAfter(list, 1).score);
  });

  it('une photo garde sa part même suivie de sa légende et d’un commentaire', () => {
    const list = [
      msg('A', 0, '', { photo: 'a.jpg' }),
      msg('A', 5, 'Je me suis entraîné'),
      msg('B', 30, 'c’est une planche à repasser'),
      msg('C', 40, 'MDRRRRR'),
      msg('D', 41, 'ahahahahah'),
      msg('E', 50, 'jpppp'),
    ];
    expect(laughsAfter(list, 0).laughs.map((l) => l.author)).toEqual(['C', 'D', 'E']);
    expect(laughsAfter(list, 0).score).toBeGreaterThanOrEqual(HYPE_MIN);
  });

  it('compte aussi les réactions d’engouement, moins qu’un rire', () => {
    const hype = laughsAfter([msg('A', 0, 'Je me suis fait virer du resto'), msg('B', 5, 'NON 😱')], 0);
    const laugh = laughsAfter([msg('A', 0, 'Je me suis fait virer du resto'), msg('B', 5, 'MDRRRR')], 0);
    expect(hype.laughs.map((l) => l.text)).toEqual(['NON 😱']);
    expect(hype.score).toBeGreaterThan(0);
    expect(hype.score).toBeLessThan(laugh.score);
    expect(laughsAfter([msg('A', 0, 'Je me suis fait virer du resto'), msg('B', 5, 'non je peux pas samedi désolé')], 0).score).toBe(0);
  });
});

describe('engouement minimal', () => {
  it('un message suivi d’un seul « lol » tardif n’est pas retenu', () => {
    const conv = { messages: [msg('A', 0, 'Je prends le pain et le fromage'), msg('B', 200, 'lol'), msg('C', 300, 'ok'), msg('D', 400, 'parfait')] };
    expect(bestCandidates(scoreConversation(conv))).toEqual([]);
  });

  it('à deux ou trois, un rire franc et rapide suffit', () => {
    const conv = { messages: [msg('A', 0, 'Je suis tombé dans la piscine habillé'), msg('B', 5, 'mdrrr')] };
    expect(bestCandidates(scoreConversation(conv))).toHaveLength(1);
  });
});

describe('contexte', () => {
  const list = [
    msg('A', 0, 'hier soir'),
    msg('B', 4000, 'Qui a mangé le dernier croissant ?'),
    msg('C', 4010, '', { photo: 'p.jpg' }),
    msg('A', 4020, 'Pas moi'),
    msg('D', 4030, 'Moi'),
    msg('E', 4040, 'C’était le mien en plus'),
    msg('B', 4050, 'MDRRR'),
    msg('C', 4060, 'mdr'),
    msg('A', 5000, 'bien plus tard'),
  ];

  it('prend jusqu’à 4 messages avant, sans remonter après un long silence', () => {
    expect(contextBefore(list, 2).map((l) => l.text)).toEqual(['Qui a mangé le dernier croissant ?']);
    expect(contextBefore(list, 5).map((l) => l.text)).toEqual(['Qui a mangé le dernier croissant ?', '[photo]', 'Pas moi', 'Moi']);
  });

  it('prend jusqu’à 5 messages après, dans les 10 minutes', () => {
    expect(contextAfter(list, 4).map((l) => l.text)).toEqual(['C’était le mien en plus', 'MDRRR', 'mdr']);
  });
});

describe('filtres', () => {
  it.each([
    ['moins de 4 mots', msg('A', 0, 'pas moi'), null],
    ['lien seul', msg('A', 0, 'https://www.example.com/recette-pates-marinees'), null],
    ['rire seul', msg('A', 0, 'mdrrr ptdr jpp lol'), null],
    ['média absent', msg('A', 0, '', { attachment: { kind: 'image', missing: true } }), null],
    ['vidéo', msg('A', 0, 'regardez ça les amis vite', { attachment: { kind: 'video', missing: false } }), null],
    ['photo présente', msg('A', 0, '', { photo: 'a.jpg', attachment: { kind: 'image', missing: false } }), 'photo'],
    ['vrai message', msg('A', 0, 'Il avait froid le pauvre chat'), 'text'],
  ])('%s', (_, m, expected) => {
    expect(eligibility(m)).toBe(expected);
  });
});

describe('variété des manches', () => {
  // 40 messages qui ont tous bien fait rire, de 4 auteurs, espacés d'une heure.
  const authors = ['A', 'B', 'C', 'D'];
  const list = [];
  for (let k = 0; k < 40; k++) {
    const a = authors[k % 4];
    list.push(msg(a, k * 3600, `histoire numéro ${k} vraiment très drôle`));
    list.push(msg(authors[(k + 1) % 4], k * 3600 + 5, 'MDRRRR'));
    list.push(msg(authors[(k + 2) % 4], k * 3600 + 6, 'ptdrrr'));
  }
  const scored = scoreConversation({ messages: list });

  it('deux parties ne tirent pas les mêmes messages', () => {
    const one = pickRounds(scored, { rounds: 10, random: seeded(1) }).map((r) => r.index);
    const two = pickRounds(scored, { rounds: 10, random: seeded(2) }).map((r) => r.index);
    expect(one.filter((i) => two.includes(i)).length).toBeLessThan(7);
  });

  it('les messages joués récemment passent après les autres', () => {
    const first = pickRounds(scored, { rounds: 10, random: seeded(1) });
    const recent = new Set(first.map((r) => messageKey(r.message)));
    const next = pickRounds(scored, { rounds: 10, random: seeded(2), recent });
    expect(next.some((r) => recent.has(messageKey(r.message)))).toBe(false);
  });
});

describe('médias', () => {
  it('un seul rire franc suffit à retenir une photo, pas un texte', () => {
    const list = [
      msg('A', 0, '', { photo: 'a.jpg' }), msg('B', 30, 'AHAHAHAHAHA'),
      msg('C', 3600, 'Je ramène les boissons demain soir'), msg('D', 3800, 'mdr'),
      msg('E', 7200, 'ok'),
    ];
    const scored = scoreConversation({ messages: list });
    expect(scored[0].hyped).toBe(true);
    expect(scored[2].hyped).toBe(false);
  });

  it('réserve des manches aux photos même si les textes font plus rire', () => {
    const list = [];
    for (let k = 0; k < 20; k++) {
      list.push(msg('A', k * 3600, `histoire numéro ${k} vraiment très drôle`), msg('B', k * 3600 + 5, 'MDRRRR'), msg('C', k * 3600 + 6, 'ptdrrr'), msg('D', k * 3600 + 7, 'jpppp'));
      if (k < 8) list.push(msg('D', k * 3600 + 1800, '', { photo: `${k}.jpg` }), msg('A', k * 3600 + 1830, 'mdr'));
    }
    const rounds = pickRounds(scoreConversation({ messages: list }), { rounds: 10, random: seeded(4) });
    expect(rounds.filter((r) => r.kind === 'photo').length).toBeGreaterThanOrEqual(2);
  });
});

describe('sur les exemples', () => {
  it('WhatsApp : les messages qui ont fait rire sont en tête', () => {
    const best = bestCandidates(scoreConversation(load('whatsapp-android-fr.txt')));
    const top = best.slice(0, 3).map((b) => b.message.text.slice(0, 30));
    expect(top).toContain('Elle est pas sale elle est en ');
    expect(best.every((b) => b.score > 0)).toBe(true);
    expect(best.some((b) => b.message.text === 'pas moi')).toBe(false);
  });

  it('Instagram : réactions et rires additionnés', () => {
    const best = bestCandidates(scoreConversation(load('instagram-export.zip')));
    expect(best[0].message.text).toMatch(/tente pour 2/);
    expect(best[0].reactionScore).toBe(6);
    expect(best[0].laughs.map((l) => l.author)).toEqual(['Noé', 'Jade']);
    expect(bestCandidates(scoreConversation(load('instagram-export.zip')), { photos: false }).some((b) => b.kind === 'photo')).toBe(false);
  });
});

describe('choix des manches', () => {
  // 3 auteurs ; A a tous les meilleurs messages, B et C font un peu rire, D ne fait que rire.
  const conv = {
    messages: Array.from({ length: 60 }, (_, k) => {
      if (k % 3) return msg('D', k * 120, 'mdr');
      const author = ['A', 'B', 'C'][(k / 3) % 3];
      const extra = { reactions: author === 'A' ? [{ actor: 'B', emoji: '😂' }, { actor: 'C', emoji: '😂' }] : [{ actor: 'D', emoji: '😂' }] };
      return msg(author, k * 120, `message numéro ${k} assez long pour jouer`, extra);
    }),
  };

  it('répartit entre les auteurs et évite deux fois le même à la suite', () => {
    const rounds = pickRounds(scoreConversation(conv), { rounds: 9, random: seeded(3) });
    expect(rounds).toHaveLength(9);
    const authors = rounds.map((r) => r.message.author);
    expect(new Set(authors).size).toBe(3);
    expect(authors.filter((a) => a === 'A').length).toBeLessThan(9);
    for (let i = 1; i < authors.length; i++) expect(authors[i]).not.toBe(authors[i - 1]);
  });

  it('ne prend pas deux messages du même échange et garde les messages d’avant', () => {
    const rounds = pickRounds(scoreConversation(conv), { rounds: 9, random: seeded(5) });
    const idx = rounds.map((r) => r.index).sort((a, b) => a - b);
    for (let i = 1; i < idx.length; i++) expect(idx[i] - idx[i - 1]).toBeGreaterThan(2);
    expect(rounds.every((r) => r.index === 0 || r.before.at(-1).text === conv.messages[r.index - 1].text)).toBe(true);
  });

  it('ne propose jamais un message qui n’a fait réagir personne', () => {
    expect(pickRounds(scoreConversation({ messages: [msg('A', 0, 'un deux trois quatre')] }), { rounds: 5 })).toHaveLength(0);
  });

  it('prend d’abord les messages qui ont vraiment fait réagir, les autres seulement en complément', () => {
    const list = [
      msg('A', 0, 'Le chat a mangé tout le gâteau'), msg('B', 5, 'MDRRRR'), msg('C', 6, 'ptdr'),
      msg('B', 3600, 'Je ramène les boissons demain soir'), msg('D', 3800, 'lol'), msg('A', 3900, 'ok'),
      msg('C', 7200, 'Mon frère a repeint la voiture en rose'), msg('A', 7205, 'JPPPP'), msg('D', 7206, 'hahaha'),
    ];
    const scored = scoreConversation({ messages: list });
    expect(pickRounds(scored, { rounds: 2 }).map((r) => r.message.author).sort()).toEqual(['A', 'C']);
    expect(pickRounds(scored, { rounds: 5 })).toHaveLength(3);
  });
});

describe('stickers et vocaux', () => {
  const sticker = (author, sec) => msg(author, sec, '', { sticker: 's.webp', attachment: { kind: 'sticker' } });
  const voice = (author, sec) => msg(author, sec, '', { audio: 'v.opus', attachment: { kind: 'audio' } });
  const conv = (messages) => ({ messages });

  it('un sticker ou un vocal peut servir de manche', () => {
    expect(eligibility(sticker('A', 0))).toBe('sticker');
    expect(eligibility(voice('A', 0))).toBe('audio');
  });

  it('un sticker-réponse compte comme petite réaction et laisse les rires à la blague', () => {
    const list = [msg('A', 0, 'le chat a mangé mes clés'), sticker('B', 5), msg('C', 10, 'mdrrr'), msg('D', 12, 'ptdr')];
    const [joke, reply] = scoreConversation(conv(list));
    expect(joke.laughs.map((l) => l.author)).toEqual(['B', 'C', 'D']);
    expect(joke.score).toBeGreaterThan(reply.score * 2);
  });

  it('un sticker envoyé seul qui fait rire est retenu', () => {
    const list = [msg('A', 0, 'bon on se voit ce soir ?'), sticker('B', 600), msg('A', 605, 'mdrrr'), msg('C', 607, 'ptdrrr'), msg('D', 610, 'MDRRR')];
    const s1 = scoreConversation(conv(list))[1];
    expect(s1.kind).toBe('sticker');
    expect(s1.hyped).toBe(true);
  });

  it('un vocal se suffit à lui-même : un rire franc suffit, comme une photo', () => {
    const list = [voice('A', 0), msg('B', 5, 'MDRRRR')];
    const [v] = scoreConversation(conv(list));
    expect(v.kind).toBe('audio');
    expect(v.hyped).toBe(true);
  });

  it('l’option vocaux et l’option photos (stickers) filtrent les manches', () => {
    const list = [voice('A', 0), msg('B', 5, 'MDRRRR'), sticker('C', 900), msg('A', 905, 'mdrrr'), msg('B', 907, 'ptdrrr'), msg('D', 909, 'mdrrr')];
    const scored = scoreConversation(conv(list));
    const kinds = (o) => pickRounds(scored, { rounds: 5, random: seeded(), ...o }).map((r) => r.kind).sort();
    expect(kinds({})).toEqual(['audio', 'sticker']);
    expect(kinds({ audios: false })).toEqual(['sticker']);
    expect(kinds({ photos: false })).toEqual(['audio']);
  });
});
