import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseWhatsApp, whatsAppScore } from '../src/lib/parsers/whatsapp.js';

const sample = (name) => fs.readFileSync(new URL(`../samples/${name}`, import.meta.url), 'utf8');
const at = (y, mo, d, h, mi, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();
const authors = (conv) => [...new Set(conv.messages.map((m) => m.author))].sort();

describe('WhatsApp Android (français, 24 h)', () => {
  const conv = parseWhatsApp(sample('whatsapp-android-fr.txt'));

  it('ignore les messages système et garde les vrais auteurs', () => {
    expect(authors(conv)).toEqual(['Camille', 'Hugo', 'Inès', 'Léa', 'Théo']);
    expect(conv.messages.some((m) => /chiffrés|a créé|a ajouté|a changé le sujet/.test(m.text))).toBe(false);
  });

  it('lit la date au format jour/mois', () => {
    expect(conv.messages[0]).toMatchObject({ id: 'm1', author: 'Camille', timestamp: at(2026, 11, 9, 19, 4) });
  });

  it('recolle les messages sur plusieurs lignes', () => {
    const m = conv.messages.find((x) => x.text.startsWith('Petit rappel'));
    expect(m.text).toBe("Petit rappel : le chat du voisin n'est PAS notre chat\net il ne doit PAS dormir dans le four");
  });

  it('repère les médias omis, enlève les messages supprimés et la mention « modifié »', () => {
    const media = conv.messages.find((m) => m.attachment);
    expect(media).toMatchObject({ author: 'Inès', text: '', attachment: { kind: 'unknown', missing: true } });
    expect(media.photo).toBeUndefined();
    expect(conv.messages.some((m) => /supprimé/.test(m.text))).toBe(false);
    expect(conv.messages.find((m) => m.text.startsWith('Quelqu')).text).toBe(
      "Quelqu'un sait comment on règle la chaudière ? Il fait 12 degrés dans ma chambre",
    );
  });
});

describe('WhatsApp iOS (anglais, 12 h, caractères invisibles)', () => {
  const conv = parseWhatsApp(sample('whatsapp-ios-en.txt'));

  it('ignore le nom du groupe, le chiffrement et les appels', () => {
    expect(authors(conv)).toEqual(['Camille', 'Hugo', 'Inès', 'Léa', 'Théo']);
    expect(conv.messages.some((m) => /encrypted|created group|voice call/.test(m.text))).toBe(false);
  });

  it('lit la date au format mois/jour et l\'horloge 12 h (avec U+202F)', () => {
    expect(conv.messages[0].timestamp).toBe(at(2026, 11, 9, 19, 4, 12));
    expect(conv.messages.find((m) => m.text.startsWith('Je viens de croiser')).timestamp).toBe(at(2026, 11, 11, 23, 58));
    expect(conv.messages.find((m) => m.text === 'Courses ce soir : il manque du lait, des œufs, et de la dignité').timestamp).toBe(
      at(2026, 11, 12, 9, 1),
    );
  });

  it('ne laisse aucun caractère invisible dans le texte', () => {
    expect(conv.messages.every((m) => !/[\u200e\u200f\u202f]/.test(m.text + m.author))).toBe(true);
  });

  it('repère « image omitted » et enlève « This message was edited »', () => {
    expect(conv.messages.find((m) => m.attachment)).toMatchObject({ author: 'Inès', attachment: { kind: 'image', missing: true } });
    expect(conv.messages.find((m) => m.text.startsWith('Quelqu')).text.endsWith('chambre')).toBe(true);
  });
});

describe('Variantes de lignes', () => {
  it('Android anglais 12 h avec virgule', () => {
    const conv = parseWhatsApp('12/24/26, 9:05 PM - Bob: Merry christmas everyone\n12/24/26, 11:59 PM - Ann: same');
    expect(conv.messages.map((m) => [m.author, m.timestamp])).toEqual([
      ['Bob', at(2026, 12, 24, 21, 5)],
      ['Ann', at(2026, 12, 24, 23, 59)],
    ]);
  });

  it('12 AM vaut minuit, 12 PM vaut midi', () => {
    const conv = parseWhatsApp('[1/2/26, 12:10:00\u202fAM] A: un\n[1/2/26, 12:20:00\u202fPM] B: deux');
    expect(conv.messages.map((m) => new Date(m.timestamp).getHours())).toEqual([0, 12]);
  });

  it('pièce jointe Android liée au fichier du zip, avec légende', () => {
    const text = '10/12/2026 21:34 - Léa: IMG-20261210-WA0003.jpg (fichier joint)\nla vue depuis le balcon\n10/12/2026 21:35 - Léa: VID-20261210-WA0004.mp4 (fichier joint)';
    const conv = parseWhatsApp(text, { files: ['WhatsApp Chat/IMG-20261210-WA0003.jpg'] });
    expect(conv.messages[0]).toMatchObject({
      text: 'la vue depuis le balcon',
      photo: 'WhatsApp Chat/IMG-20261210-WA0003.jpg',
      attachment: { name: 'IMG-20261210-WA0003.jpg', kind: 'image', missing: false },
    });
    expect(conv.messages[1]).toMatchObject({ attachment: { kind: 'video', missing: true } });
    expect(conv.messages[1].photo).toBeUndefined();
  });

  it('pièce jointe en anglais et nom de contact non enregistré', () => {
    const conv = parseWhatsApp('[10/12/2026 21:34:12] ~\u202fMax: \u200e<attached: 00000001-PHOTO-2026-12-10-21-34-12.jpg>');
    expect(conv.messages[0]).toMatchObject({ author: 'Max', attachment: { kind: 'image', missing: true } });
  });

  it('pièce jointe iOS récente en français (espaces autour), seule ou après une légende', () => {
    const text = [
      '\u200e[02/02/2026 11:01:05] Lionel: \u200e< pièce jointe : 00037677-VIDEO-2026-02-02-11-01-04.mov >',
      '\u200e[16/08/2026 12:17:21] Emen: Into barbecue ? \u200e< pièce jointe : 00050374-PHOTO-2026-08-16-12-17-21.jpg >',
      '\u200e[31/08/2026 20:00:00] Joris: première ligne',
      'deuxième ligne \u200e< pièce jointe : 00050784-PHOTO-2026-08-31-20-00-00.jpg >',
      '[31/08/2026 20:01:00] Emen: un < pièce jointe : rien > au milieu, pas à la fin',
    ].join('\n');
    const files = ['00037677-VIDEO-2026-02-02-11-01-04.mov', '00050374-PHOTO-2026-08-16-12-17-21.jpg', '00050784-PHOTO-2026-08-31-20-00-00.jpg'];
    const [video, photo, multi, plain] = parseWhatsApp(text, { files }).messages;
    expect(video).toMatchObject({ text: '', video: files[0], attachment: { kind: 'video', missing: false } });
    expect(photo).toMatchObject({ text: 'Into barbecue ?', photo: files[1], attachment: { name: files[1], kind: 'image' } });
    expect(multi).toMatchObject({ text: 'première ligne\ndeuxième ligne', photo: files[2] });
    expect(plain.attachment).toBeUndefined();
  });

  it('range vocaux, stickers et GIF présents dans le zip', () => {
    const files = ['00000020-AUDIO-2024-11-16-14-59-22.opus', '00000024-STICKER-2024-11-16-19-20-21.webp', '00050582-GIF-2026-08-22-13-48-23.mp4', '00000025-STICKER-2024-11-16-19-21-00.was'];
    const text = files.map((f, i) => `[16/11/2024 19:2${i}:00] Emen: \u200e<pièce jointe : ${f}>`).join('\n');
    const [audio, sticker, gif, lottie] = parseWhatsApp(text, { files }).messages;
    expect(audio).toMatchObject({ audio: files[0], attachment: { kind: 'audio', missing: false } });
    expect(sticker).toMatchObject({ sticker: files[1], attachment: { kind: 'sticker' } });
    expect(gif).toMatchObject({ video: files[2], attachment: { kind: 'gif' } });
    expect(lottie.sticker).toBeUndefined(); // sticker animé .was : pas affichable, reste un libellé
  });

  it('ligne Android système sans auteur', () => {
    const conv = parseWhatsApp('10/12/2026 21:34 - Max a quitté le groupe\n10/12/2026 21:35 - Lou: bye max');
    expect(conv.messages).toHaveLength(1);
  });

  it('score : reconnaît un export WhatsApp et rejette un texte quelconque', () => {
    expect(whatsAppScore(sample('whatsapp-android-fr.txt'))).toBeGreaterThan(20);
    expect(whatsAppScore('Bonjour,\nceci est une lettre.\n')).toBe(0);
  });
});
