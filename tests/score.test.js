import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openExport } from '../src/lib/importer.js';
import { bestCandidates, eligibility, laughsAfter, pickRounds, reactionScore, scoreConversation } from '../src/lib/score.js';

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
    const quickButFar = [msg('A', 0, 'blague'), ...Array.from({ length: 9 }, (_, k) => msg('B', 10 + k, 'bla bla')), msg('C', 60, 'mdr')];
    expect(laughsAfter(quickButFar, 0).laughs).toHaveLength(1);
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
  // 3 auteurs ; A a tous les meilleurs messages, D ne fait que rire.
  const conv = {
    messages: Array.from({ length: 60 }, (_, k) => {
      if (k % 3) return msg('D', k * 120, 'mdr');
      const author = ['A', 'B', 'C'][(k / 3) % 3];
      const extra = author === 'A' ? { reactions: [{ actor: 'B', emoji: '😂' }, { actor: 'C', emoji: '😂' }] } : {};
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

  it('ne prend pas deux messages du même échange et garde le message précédent', () => {
    const rounds = pickRounds(scoreConversation(conv), { rounds: 9, random: seeded(5) });
    const idx = rounds.map((r) => r.index).sort((a, b) => a - b);
    for (let i = 1; i < idx.length; i++) expect(idx[i] - idx[i - 1]).toBeGreaterThan(2);
    expect(rounds.every((r) => r.index === 0 || r.previous === conv.messages[r.index - 1])).toBe(true);
  });

  it('s’arrête quand il n’y a plus de candidats', () => {
    expect(pickRounds(scoreConversation({ messages: [msg('A', 0, 'un deux trois quatre')] }), { rounds: 5 })).toHaveLength(1);
  });
});
