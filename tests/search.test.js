import { describe, expect, it } from 'vitest';
import { searchConversations } from '../src/lib/search.js';

const list = ['La Famille Belin 🎄', 'Hélène Belin', '𝓛𝓮𝓼 𝓟𝓸𝓽𝓮𝓼', 'Les Sœurs'].map((title, i) => ({ key: `k${i}`, title }));
const find = (q) => searchConversations(list, q).map((c) => c.title);

describe('searchConversations', () => {
  it('rend toute la liste si la recherche est vide', () => {
    expect(find('  ')).toHaveLength(4);
  });
  it('ignore accents, majuscules et polices fantaisie', () => {
    expect(find('HELENE')).toEqual(['Hélène Belin']);
    expect(find('potes')).toEqual(['𝓛𝓮𝓼 𝓟𝓸𝓽𝓮𝓼']);
    expect(find('soeurs')).toEqual(['Les Sœurs']);
    expect(find('🎄')).toEqual(['La Famille Belin 🎄']);
  });
  it('cherche tous les mots, dans n’importe quel ordre', () => {
    expect(find('belin fam')).toEqual(['La Famille Belin 🎄']);
    expect(find('belin zzz')).toEqual([]);
  });
  it('utilise la clé quand la conversation n’a pas de nom', () => {
    expect(searchConversations([{ key: 'inbox/lea_123', title: null }], 'lea')).toHaveLength(1);
  });
});
