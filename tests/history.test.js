import { describe, expect, it } from 'vitest';
import { REMEMBERED_GAMES, recentRounds, rememberRounds } from '../src/lib/history.js';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};
const conv = (title) => ({ platform: 'whatsapp', title, messages: [{ timestamp: 1 }] });

describe('mémoire des parties', () => {
  it('retient les manches des dernières parties, par conversation', () => {
    const store = memory();
    rememberRounds(conv('A'), ['1|x', '2|y'], store);
    expect([...recentRounds(conv('A'), store)]).toEqual(['1|x', '2|y']);
    expect(recentRounds(conv('B'), store).size).toBe(0);
  });

  it('oublie les plus anciennes parties', () => {
    const store = memory();
    for (let g = 0; g <= REMEMBERED_GAMES; g++) rememberRounds(conv('A'), [`g${g}`], store);
    const recent = recentRounds(conv('A'), store);
    expect(recent.has('g0')).toBe(false);
    expect(recent.size).toBe(REMEMBERED_GAMES);
  });

  it('résiste à un stockage abîmé ou absent', () => {
    const store = memory();
    store.setItem('played:whatsapp|A|1', '{oops');
    expect(recentRounds(conv('A'), store).size).toBe(0);
    expect(recentRounds(conv('A'), null).size).toBe(0);
  });
});
