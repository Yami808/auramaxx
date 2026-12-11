import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fixMetaEncoding, parseMeta } from '../src/lib/parsers/meta.js';

describe('fixMetaEncoding', () => {
  it('répare le texte UTF-8 lu comme du latin-1', () => {
    expect(fixMetaEncoding('Ã©tÃ© Ã\u00a0 la plage')).toBe('été à la plage');
    expect(fixMetaEncoding('\u00f0\u009f\u0098\u0082')).toBe('😂');
  });
  it('laisse intact un texte déjà correct', () => {
    expect(fixMetaEncoding('déjà bon')).toBe('déjà bon');
    expect(fixMetaEncoding('plain text')).toBe('plain text');
    expect(fixMetaEncoding('café 😂')).toBe('café 😂');
  });
});

describe('Instagram (message_N.json)', () => {
  const json = JSON.parse(fs.readFileSync(new URL('../samples/instagram-message_1.json', import.meta.url), 'utf8'));

  it('trie par date, corrige les accents et les réactions', () => {
    const conv = parseMeta([json]);
    expect(conv.title).toBe('Les Galériens');
    const times = conv.messages.map((m) => m.timestamp);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(conv.messages[0]).toMatchObject({ author: 'Jade', text: "Rappel : la dernière fois Noé a confondu le gaz et l'anti-moustique" });
    expect(conv.messages[0].reactions).toContainEqual({ actor: 'Zoé', emoji: '🤣' });
  });

  it('ignore appels, messages retirés et textes automatiques', () => {
    const conv = parseMeta([json]);
    expect(conv.messages.some((m) => /lancé un appel|retiré|a aimé/.test(m.text))).toBe(false);
  });

  it('découpe un envoi de plusieurs photos et repère les fichiers absents', () => {
    const files = ['your_instagram_activity/messages/inbox/lesgaleriens_1234567890/photos/tente_2.jpg'];
    const conv = parseMeta([json], { files });
    const photos = conv.messages.filter((m) => m.attachment);
    expect(photos.map((m) => [m.author, m.photo ?? null, m.attachment.missing])).toEqual([
      ['Jade', files[0], false],
      ['Jade', null, true],
    ]);
  });

  it('retrouve les photos même si le zip a un autre dossier racine', () => {
    const msg = { sender_name: 'A', timestamp_ms: 1, photos: [{ uri: 'messages/inbox/x_1/photos/p.jpg' }] };
    const conv = parseMeta([{ participants: [], messages: [msg] }], { files: ['export/your_instagram_activity/messages/inbox/x_1/photos/p.jpg'] });
    expect(conv.messages[0].photo).toBe('export/your_instagram_activity/messages/inbox/x_1/photos/p.jpg');
  });
});

describe('Messenger (message_N.json de Facebook)', () => {
  const json = JSON.parse(fs.readFileSync(new URL('../samples/messenger-message_1.json', import.meta.url), 'utf8'));
  const THREAD = 'your_facebook_activity/messages/inbox/lafamillebelin_8765432109876543';

  it('répare les accents et les emojis des noms, textes, titre et réactions', () => {
    const conv = parseMeta([json], { platform: 'messenger' });
    expect(conv.platform).toBe('messenger');
    expect(conv.title).toBe('La Famille Belin 🎄');
    expect(new Set(conv.messages.map((m) => m.author))).toEqual(new Set(['Hélène Belin', 'Mamie Josette', 'Thomas Belin']));
    const sapin = conv.messages.find((m) => m.text.startsWith('Il est magnifique'));
    expect(sapin.text).toBe('Il est magnifique ce sapin, il penche un peu à gauche comme ton père');
    expect(sapin.reactions).toEqual([{ actor: 'Thomas Belin', emoji: '😂' }]);
  });

  it('ignore les messages système de Messenger (groupe, appels, réactions, retraits)', () => {
    const sys = (sender_name, content, extra = {}) => ({ sender_name, timestamp_ms: 1, content, type: 'Generic', ...extra });
    const messages = [
      sys('Mamie Josette', 'Mamie Josette a créé le groupe.', { type: 'Subscribe' }),
      sys('Mamie Josette', 'Mamie Josette a ajouté Kévin Belin au groupe.', { type: 'Subscribe' }),
      sys('Thomas Belin', 'Thomas Belin a quitté le groupe.', { type: 'Unsubscribe' }),
      sys('Kévin Belin', 'Kévin Belin a manqué un appel vidéo.', { type: 'Call', call_duration: 0 }),
      sys('Kévin Belin', 'Kévin Belin a nommé le groupe La Famille.'),
      sys('Kévin Belin', 'Kévin Belin a changé la photo du groupe.'),
      sys('Mamie Josette', 'Mamie Josette a réagi 😂 à votre message '),
      sys('Mamie Josette', 'Mamie Josette reacted 😂 to your message '),
      sys('Kévin Belin', 'Vous avez retiré un message', { is_unsent: true }),
      sys('Kévin Belin', 'You unsent a message'),
      sys('Mamie Josette', 'Mamie Josette created the group.'),
      sys('Mamie Josette', 'Mamie Josette a envoyé une photo.'),
      sys('Kévin Belin', 'Vous avez envoyé un lien.'),
      sys('Kévin Belin', 'Kévin sent a sticker.'),
      sys('Kévin Belin', 'Vrai message'),
    ];
    const conv = parseMeta([{ participants: [], messages }], { platform: 'messenger' });
    expect(conv.messages.map((m) => m.text)).toEqual(['Vrai message']);
  });

  it('relie les photos (uri sans dossier racine) et ne garde pas « a envoyé une photo » en légende', () => {
    const files = [`${THREAD}/photos/buche_1234567890.jpg`, `${THREAD}/photos/sapin_2345678901.jpg`];
    const all = JSON.parse(fs.readFileSync(new URL('../samples/messenger-message_1.json', import.meta.url), 'utf8'));
    const conv = parseMeta([all], { files, platform: 'messenger' });
    const photos = conv.messages.filter((m) => m.attachment);
    expect(photos.map((m) => [m.author, m.text, m.photo ?? null, m.attachment.missing])).toEqual([
      ['Hélène Belin', '', files[1], false],
      ['Hélène Belin', '', null, true],
    ]);
  });

  it('retrouve une photo rangée ailleurs que son uri, par son nom de fichier', () => {
    const msg = { sender_name: 'A', timestamp_ms: 1, photos: [{ uri: 'messages/inbox/x_1/photos/123_456.jpg' }] };
    const files = ['facebook-moi-2026/your_facebook_activity/messages/photos/123_456.jpg'];
    const conv = parseMeta([{ participants: [], messages: [msg] }], { files, platform: 'messenger' });
    expect(conv.messages[0].photo).toBe(files[0]);
  });
});

describe('vidéos Meta', () => {
  const json = {
    participants: [{ name: 'Jade' }, { name: 'Noé' }],
    messages: [
      { sender_name: 'Jade', timestamp_ms: 2000, videos: [{ uri: 'your_instagram_activity/messages/inbox/x_1/videos/chute.mp4' }] },
      { sender_name: 'Noé', timestamp_ms: 1000, videos: [{ uri: 'your_instagram_activity/messages/inbox/x_1/videos/absente.mp4' }] },
    ],
  };

  it('garde le chemin de la vidéo présente dans l’archive', () => {
    const conv = parseMeta([json], { files: ['your_instagram_activity/messages/inbox/x_1/videos/chute.mp4'] });
    const [missing, present] = conv.messages;
    expect(present).toMatchObject({ video: 'your_instagram_activity/messages/inbox/x_1/videos/chute.mp4', attachment: { kind: 'video', missing: false } });
    expect(missing.video).toBeUndefined();
    expect(missing.attachment).toMatchObject({ kind: 'video', missing: true });
  });
});
