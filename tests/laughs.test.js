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

describe('rires des autres langues', () => {
  it.each([
    // anglais, espagnol, portugais, italien, allemand, néerlandais, polonais, turc
    'dead', 'i cant', 'im weak 😭', 'kek', 'me muero', 'que risa', 'muerto', 'jsjsjs', 'kkkkk', 'KKKKKKK', 'rsrsrs',
    'huehuehue', 'hauhauhau', 'to morrendo', 'morri', 'sto morendo', 'muoio', 'che ridere', 'ich lach mich tot',
    'ich kann nicht mehr', 'ik lig dubbel', 'xDDD', 'umieram', 'koptum', 'gülmekten öldüm',
    // russe, grec, arabe, hébreu, Maghreb
    'хахаха', 'АХАХАХ', 'лол', 'ору', 'я умер', 'в голос', ')))))', 'χαχαχα', 'ههههه', 'خخخخ', 'חחחח', 'hhhhhh',
    // indonésien, vietnamien, thaï
    'wkwkwk', 'awokwokwok', 'ngakak', 'xixixi', '=)))', ':DDD', '55555', 'ฮ่าๆๆ', 'ขำมาก555',
    // japonais, chinois, coréen
    'www', 'ｗｗｗ', '草', 'これは草', '今日やばかった笑', 'ワロタ', '（笑）', '哈哈哈', '笑死我了', '233333', '呵呵',
    'ㅋㅋㅋㅋ', 'ㅎㅎ', '진짜ㅋㅋㅋ', 'ca va hhh je rigole',
  ])('« %s » est un rire', (text) => {
    expect(isLaugh(text)).toBe(true);
  });

  it.each([
    'kaka', 'Kaká', 'k', 'kk', 'hh', 'xixi', 'huhu', 'hashes', 'nossa', 'tôt', ':)', 'voilà :))', 'Euhhhh non', 'Le nouveau ww', 'L’équipe de Beka Hair', 'ww2', 'rs',
    'morto ieri il nonno?', '555-1234 appelle', 'ça coûte 5555 €', 'plus de 2333 messages', '5 juin',
    '草莓很好吃', '我在微笑',
  ])('« %s » n’est pas un rire', (text) => {
    expect(isLaugh(text)).toBe(false);
  });

  it('un long rire d’une seule lettre est un gros rire', () => {
    expect(laughStrength('kkk')).toBe(1);
    expect(laughStrength('kkkkkkkk')).toBe(1.5);
    expect(laughStrength('ㅋㅋㅋㅋㅋㅋ')).toBe(1.5);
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

  it.each([
    'no way', 'WOW', 'madre!!', 'joder!!', 'caralho!', 'krass!', 'pazzesco!', 'kurwa!!', 'aynen!', 'блин!', 'ЧТО',
    'что?!', '대박!', '헐 대박', '卧槽!', 'マジでヤバい', 'やばい！', 'wallah!!',
  ])('« %s » est une réaction (autres langues)', (text) => {
    expect(hypeStrength(text)).toBeGreaterThan(0);
  });

  it.each(['non', 'quoi ?', 'non je peux pas samedi', 'ok', 'oui', 'le resto était vraiment trop bien hier soir 🔥', 'mdr', 'Je viens', '', 'no', 'que', 'was', 'cosa fai stasera?', '대박', '是的', 'Non je ne crois pas', 'A la CO', 'Si je ne m’abuse', 'NE NIE PAS'])(
    '« %s » n’en est pas une',
    (text) => {
      expect(hypeStrength(text)).toBe(0);
    },
  );
});
