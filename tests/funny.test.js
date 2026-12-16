import { describe, expect, it } from 'vitest';
import { findDebates } from '../src/lib/debates.js';
import { findFunny, funnyScores, funnyShape, isOnlyLaugh, laughPlace, pickScore, reactionTarget, scoreWithFunny } from '../src/lib/funny.js';
import { analyze, buildGame, playable } from '../src/lib/rounds.js';
import { HYPE_MIN_SMALL, attributeResponses, scoreConversation } from '../src/lib/score.js';

const T = Date.UTC(2026, 0, 1, 20, 0);
const list = (lines) => lines.map(([author, sec, text, extra]) => ({ author, timestamp: T + sec * 1000, text, reactions: [], ...extra }));

const OVEN = list([
  ['Ana', 0, 'vous êtes rentrés ?'],
  ['Tom', 10, 'j’ai mis le chat dans la machine à laver mdrr 😂😂'],
  ['Max', 15, 'PTDRRRR'],
]);

describe('forme drôle', () => {
  it('voit que l’auteur rit dans son message, ou juste après', () => {
    expect(funnyShape(OVEN, 1)).toMatchObject({ laugh: { place: 'end', count: 3 }, laughsAfter: false, onlyLaugh: false });
    const after = list([['Tom', 0, 'je me suis trompé de mariage'], ['Max', 5, 'quoi'], ['Tom', 8, 'mdrrr']]);
    expect(funnyShape(after, 0).laughsAfter).toBe(true);
    const sticker = list([['Tom', 0, 'je me suis trompé de mariage'], ['Tom', 8, '', { attachment: { kind: 'sticker' } }]]);
    expect(funnyShape(sticker, 0).laughsAfter).toBe(true);
  });
  it('ne compte ni le rire d’un autre, ni un rire trop tardif', () => {
    expect(funnyShape(list([['Tom', 0, 'je rentre chez moi'], ['Max', 5, 'mdr']]), 0).laughsAfter).toBe(false);
    expect(funnyShape(list([['Tom', 0, 'je rentre chez moi'], ['Tom', 300, 'mdr']]), 0).laughsAfter).toBe(false);
  });
  it('un simple rire n’est jamais le message à deviner', () => {
    expect(isOnlyLaugh({ text: 'MDRRRR mec' })).toBe(true);
    expect(isOnlyLaugh(OVEN[1])).toBe(false);
    expect(pickScore(list([['Tom', 0, 'MDRRRR 😂😂']]), 0)).toBe(-1);
    expect(pickScore(list([['Tom', 0, '', { photo: 'a.jpg' }]]), 0)).toBe(-1);
  });
});

describe('place du rire', () => {
  it('au début c’est une réaction, à la fin c’est sa propre blague', () => {
    expect(laughPlace('mdrr t’es sérieux avec ton chat').place).toBe('start');
    expect(laughPlace('frère mdrr t’es sérieux avec ton chat').place).toBe('start');
    expect(laughPlace('j’ai mis le chat au four 😂😂😂')).toEqual({ place: 'end', count: 3 });
    expect(laughPlace('j’ai mis le chat mdr au four de la cuisine').place).toBe('middle');
  });
  it('ignore les messages sans rire et les simples rires', () => {
    for (const t of ['on mange où ce soir ?', 'mdrrr', 'ptdr mec', '', undefined]) expect(laughPlace(t).place, String(t)).toBeNull();
  });
});

describe('réaction qui commence par un rire', () => {
  const wedding = list([
    ['Tom', 0, 'JE ME SUIS TROMPÉ DE MARIAGE'],
    ['Ana', 5, 'hein'],
    ['Ana', 9, 'mais t’es où là'],
    ['Max', 14, 'mdrrr mais comment tu fais ça'],
  ]);
  it('vise le message le plus travaillé d’avant, pas le dernier', () => {
    expect(reactionTarget(wedding, 3)).toBe(0);
  });
  it('ne suffit pas à elle seule : l’auteur doit rire de sa blague', () => {
    expect(findFunny({ messages: wedding })).toEqual([]);
    const own = wedding.map((m, i) => (i ? m : { ...m, text: 'je me suis trompé de mariage mdr' }));
    expect(findFunny({ messages: [own[0], own[3]] }).map((f) => f.index)).toEqual([0]);
  });
  it('n’est jamais proposée elle-même, même si elle fait rire', () => {
    const scores = funnyScores({ messages: [...wedding, ...list([['Ana', 18, 'ptdr']])] });
    expect(scores[3]).toBe(0);
  });
  it('ne remonte pas au-delà de 4 messages ni de 20 minutes', () => {
    expect(reactionTarget(list([['Tom', 0, 'je me suis trompé de mariage'], ['Max', 1500, 'mdrrr mais comment tu fais ça']]), 1)).toBe(-1);
    const far = list([['Tom', 0, 'JE ME SUIS TROMPÉ DE MARIAGE'], ...[1, 2, 3, 4].map((k) => ['Ana', k, 'ok ok']), ['Max', 9, 'mdrrr mais comment tu fais ça']]);
    expect(reactionTarget(far, 5)).not.toBe(0);
  });
});

describe('rires reçus par un message qui rit lui-même', () => {
  it('sont comptés seulement si on le demande', () => {
    expect(attributeResponses(OVEN).has(1)).toBe(false);
    expect(attributeResponses(OVEN, { creditLaughing: true }).get(1)[0].author).toBe('Max');
    expect(scoreConversation({ messages: OVEN })[1].score).toBe(0);
    expect(scoreConversation({ messages: OVEN }, { creditLaughing: true })[1].score).toBeGreaterThan(1);
  });
});

describe('findFunny', () => {
  it('trouve le message oublié par la sélection actuelle', () => {
    expect(findFunny({ messages: OVEN }).map((f) => f.index)).toEqual([1]);
    expect(findFunny({ messages: OVEN }, { skip: (i) => i === 1 })).toEqual([]);
    expect(findFunny({ messages: [] })).toEqual([]);
  });
  it('ignore un message qui ne fait réagir que son auteur', () => {
    expect(findFunny({ messages: OVEN.slice(0, 2) })).toEqual([]);
  });
  it('un seul petit rire en réponse ne suffit pas', () => {
    expect(findFunny({ messages: [...OVEN.slice(0, 2), { ...OVEN[2], text: 'mdr' }] })).toEqual([]);
  });
  it('ignore un rire au milieu du message, même bien accueilli', () => {
    const middle = { ...OVEN[1], text: 'j’ai mis le chat mdrr dans la machine à laver' };
    expect(findFunny({ messages: [OVEN[0], middle, OVEN[2]] })).toEqual([]);
  });
  it('un seul message par moment, et respecte les maximums', () => {
    const twice = [...OVEN, ...OVEN.map((m) => ({ ...m, timestamp: m.timestamp + 60_000 }))];
    expect(findFunny({ messages: twice })).toHaveLength(1);
    const days = Array.from({ length: 5 }, (_, d) => OVEN.map((m) => ({ ...m, timestamp: m.timestamp + d * 86_400_000 }))).flat();
    expect(findFunny({ messages: days })).toHaveLength(5);
    expect(findFunny({ messages: days }, { max: 3 })).toHaveLength(3);
    expect(findFunny({ messages: days }, { perAuthor: 2 })).toHaveLength(2);
  });
});

describe('dans les parties', () => {
  it('conversation sans aucune réaction : rien à jouer', () => {
    const dull = list([['Ana', 0, 'tu passes à quelle heure ?'], ['Tom', 60, 'vers 18 h'], ['Ana', 120, 'ok']]);
    expect(playable(analyze({ messages: dull }))).toBe(false);
    expect(playable(analyze({ messages: OVEN }))).toBe(true);
  });
  it('le message drôle rejoint les messages retenus, les autres ne changent pas', () => {
    const before = scoreConversation({ messages: OVEN });
    const after = scoreWithFunny({ messages: OVEN });
    expect(before[1].hyped).toBe(false);
    expect(after[1]).toMatchObject({ index: 1, kind: 'text', hyped: true });
    expect(after[1].score).toBeGreaterThanOrEqual(HYPE_MIN_SMALL);
    expect([after[0], after[2]]).toEqual([before[0], before[2]]);
  });
  it('il peut être joué, avec la réaction montrée à la révélation', async () => {
    const conv = { messages: OVEN, platform: 'whatsapp', participants: ['Ana', 'Tom', 'Max'].map((name) => ({ name })) };
    const a = analyze(conv);
    expect(a.texts).toBe(1);
    const { rounds } = await buildGame(conv, a.scored, { rounds: 3 });
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ author: 'Tom', text: OVEN[1].text });
    expect(rounds[0].after[0]).toMatchObject({ author: 'Max', reacted: true });
  });
});

describe('message choisi dans un échange', () => {
  it('préfère la phrase où l’auteur rit à la phrase seulement criée, même venant d’un autre', () => {
    const messages = list([
      ['Max', 0, 'n’importe quoi toi'],
      ['Tom', 5, 'tu racontes quoi'],
      ['Max', 10, 'REGARDEZ LE DEVANT TOUT LE MONDE'],
      ['Ana', 14, 'moi je regarde ça avec mes chips depuis mon lit mdrrr 😂😂'],
      ['Tom', 18, 'j’ai jamais dit ça'],
      ['Max', 22, 'mais arrête'],
    ]);
    const [d] = findDebates({ messages });
    expect(messages[d.key].author).toBe('Ana');
  });
});
