import { describe, expect, it } from 'vitest';
import { DICTS, formatCount, makeT } from '../src/i18n.js';

describe('traductions', () => {
  it('ont les mêmes clés dans toutes les langues', () => {
    const keys = Object.keys(DICTS.fr).sort();
    for (const [lang, dict] of Object.entries(DICTS)) expect(Object.keys(dict).sort(), lang).toEqual(keys);
  });

  it('accordent le nom avec le nombre', () => {
    const fr = makeT('fr');
    expect(formatCount(fr, 'stats.videos', 1)).toBe('1 vidéo');
    expect(formatCount(fr, 'stats.audios', 3)).toBe('3 vocaux');
    expect(formatCount(makeT('en'), 'stats.messages', 0)).toBe('0 messages');
    const ru = makeT('ru');
    expect([1, 3, 5, 21].map((n) => formatCount(ru, 'stats.participants', n))).toEqual([
      '1 участник',
      '3 участника',
      '5 участников',
      '21 участник',
    ]);
  });

  it('ont une forme du nom pour chaque nombre', () => {
    for (const lang of Object.keys(DICTS))
      for (const key of Object.keys(DICTS.fr).filter((k) => k.startsWith('stats.')))
        for (const n of [0, 1, 2, 5, 11, 21, 1000000]) expect(formatCount(makeT(lang), key, n), `${lang} ${key}`).not.toMatch(/undefined|\|/);
  });
});
