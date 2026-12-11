import { describe, expect, it } from 'vitest';
import { hypeStrength, isKeysmash, isLaugh, laughStrength } from '../src/lib/laughs.js';

describe('rires classiques', () => {
  it.each([
    'mdr', 'MDRRRRR', 'ptdr', 'ptdrrrr', 'xptdr', 'jpp', 'JPPPP', 'lol', 'looool', 'ptn', 'PTNNN',
    'haha', 'hahahaha', 'HAHAHAHAA', 'ahah', 'ahahahah', 'hihi', 'hihihi', 'hehe', 'héhé', 'jajaja', 'lmao',
    'je suis mort', 'je suis morte', "j'suis mort", 'chui mort', 'mort de rire', 'je meurs',
    '😂', '🤣🤣', '💀', '😭', 'non mais mdr', "c'est pas possible ptdr", 'Hahaha t’es grave', 'lol ok',
  ])('« %s » est un rire', (text) => {
    expect(isLaugh(text)).toBe(true);
  });

  it.each([
    'ah ok', 'ha', 'hé', 'aah', 'ahh', 'oh', 'lalala', 'nanana', 'il est mort hier', 'la mort de son chat',
    'lolita', 'Lola', 'bonjour', 'pas moi', 'ok', 'demain 18h', 'mdp', 'haché', 'hihan', 'hahn',
    'mot de passe', '',
  ])('« %s » n’est pas un rire', (text) => {
    expect(isLaugh(text)).toBe(false);
  });
});

describe('lettres tapées au hasard', () => {
  it.each(['jsjsjsj', 'hdjskdhs', 'sksksk', 'qkdjqlsd', 'asdfghjkl', 'JSJSJSJS', 'aksjdhak', 'jdjdjdjd', 'skrskrskr', 'kdjfkdjf'])(
    '« %s » est un rire',
    (word) => {
      expect(isKeysmash(word)).toBe(true);
      expect(isLaugh(word)).toBe(true);
    },
  );

  it.each([
    // vrais mots pauvres en voyelles
    'strengths', 'rythme', 'script', 'thanks', 'french', 'straight', 'schtroumpf', 'https',
    // onomatopées et abréviations
    'pffff', 'grrrr', 'hmmmm', 'zzzzz', 'brrrrr', 'tkt', 'stp', 'bcp', 'jsp', 'psst', 'lalala',
    // mots ordinaires et noms propres
    'bonjour', 'demain', 'Schmidt', 'Kshitij', 'Strasbourg', 'chaudière', 'jsuis', 'jvais', 'trop', 'merci',
  ])('« %s » n’est pas du charabia', (word) => {
    expect(isKeysmash(word)).toBe(false);
  });

  it('les nombres et les liens ne comptent pas', () => {
    expect(isLaugh('rdv 12345 https://www.example.com/xkcd')).toBe(false);
  });
});

describe('intensité', () => {
  it('un rire simple vaut 1, un gros rire 1,5', () => {
    expect(laughStrength('lol')).toBe(1);
    expect(laughStrength('MDRRRRRR')).toBe(1.5);
    expect(laughStrength('😂😂😂')).toBe(1.5);
    expect(laughStrength('je suis morte')).toBe(1.5);
    expect(laughStrength('rien de drôle')).toBe(0);
  });
});

describe('réactions d’engouement (hors rire)', () => {
  it.each(['NON', 'nooon', 'Non !', 'quoi ?!', 'QUOI', 'wsh omg', 'attends quoi', '😱', '🔥🔥', 'ouf 😳', 'c’est dingue !', 'LÉGENDE', 'jamais !!'])(
    '« %s » est une réaction',
    (text) => {
      expect(hypeStrength(text)).toBeGreaterThan(0);
    },
  );

  it.each(['non', 'quoi ?', 'non je peux pas samedi', 'ok', 'oui', 'le resto était vraiment trop bien hier soir 🔥', 'mdr', 'Je viens', ''])(
    '« %s » n’en est pas une',
    (text) => {
      expect(hypeStrength(text)).toBe(0);
    },
  );
});
