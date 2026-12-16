import fs from 'node:fs';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ImportError, openExport } from '../src/lib/importer.js';

const file = (name) => ({ name, data: new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url))) });

describe('openExport', () => {
  it('WhatsApp .txt seul', () => {
    const [c] = openExport([file('whatsapp-android-fr.txt')]);
    const conv = c.load();
    expect(conv.platform).toBe('whatsapp');
    expect(conv.participants.map((p) => p.name)).toHaveLength(5);
  });

  it('WhatsApp .zip avec médias : photos reliées et lisibles', () => {
    const [c] = openExport([file('whatsapp-ios-fr-avec-medias.zip')]);
    const conv = c.load();
    const photos = conv.messages.filter((m) => m.photo);
    expect(photos.map((m) => m.author)).toEqual(['Inès', 'Hugo']);
    expect(conv.readFile(photos[0].photo)[0]).toBe(0x89); // signature PNG
  });

  it('Instagram .zip : une entrée par conversation, pages fusionnées', () => {
    const list = openExport([file('instagram-export.zip')]);
    expect(list.map((c) => [c.platform, c.title, c.size])).toEqual([
      ['instagram', 'Les Galériens', 11],
      ['instagram', 'Malik', 2],
    ]);
    const conv = list[0].load();
    expect(conv.participants.map((p) => p.name).sort()).toEqual(['Jade', 'Malik', 'Noé', 'Zoé']);
    expect(conv.messages.filter((m) => m.photo)).toHaveLength(2);
  });

  it('export HTML de Meta : erreur dédiée', () => {
    const html = { name: 'message_1.html', data: new TextEncoder().encode('<html></html>') };
    expect(() => openExport([html])).toThrow(ImportError);
    try {
      openExport([html]);
    } catch (e) {
      expect(e.code).toBe('html');
    }
  });

  it('fichier inconnu', () => {
    expect(() => openExport([{ name: 'notes.txt', data: new TextEncoder().encode('rien à voir') }])).toThrow('unknown');
  });
});

describe('openExport : Messenger', () => {
  const parts = () => [file('messenger-export-1.zip'), file('messenger-export-2.zip')];

  it('reconnaît Messenger et lit inbox, archived_threads et e2ee_cutover', () => {
    const list = openExport([file('messenger-export-1.zip')]);
    expect(list.map((c) => [c.platform, c.title, c.size])).toEqual([
      ['messenger', 'La Famille Belin 🎄', 13],
      ['messenger', 'Coralie Dumas', 2],
      ['messenger', 'Hélène Belin', 2],
    ]);
  });

  it('export en plusieurs zips : participants, messages et photos', () => {
    const list = openExport(parts());
    const conv = list[0].load();
    expect(conv.platform).toBe('messenger');
    expect(conv.participants).toEqual([
      { name: 'Hélène Belin', count: 5 },
      { name: 'Mamie Josette', count: 3 },
      { name: 'Thomas Belin', count: 3 },
      { name: 'Kévin Belin', count: 2 },
    ]);
    expect(conv.messages.some((m) => /a créé|a ajouté|a quitté|a nommé|a réagi|appel|retiré|envoyé une photo/.test(m.text))).toBe(false);
    const photos = conv.messages.filter((m) => m.photo);
    expect(photos.map((m) => m.author)).toEqual(['Thomas Belin', 'Hélène Belin']);
    expect(conv.readFile(photos[0].photo)[0]).toBe(0x89); // signature PNG, lue dans la 2e partie
    expect(photos[0].reactions).toEqual([{ actor: 'Kévin Belin', emoji: '😂' }]);
    expect(conv.messages.filter((m) => m.attachment?.missing).map((m) => m.attachment.name)).toEqual(['guirlande_3456789012.jpg']);
    const buche = conv.messages.find((m) => m.text.startsWith('Pas Thomas'));
    expect(buche.reactions.map((r) => r.emoji)).toEqual(['😂', '😂', '😆']);
  });

  it('message_1.json seul : reconnu comme Messenger', () => {
    const [c] = openExport([file('messenger-message_1.json')]);
    expect(c.platform).toBe('messenger');
    expect(c.title).toBe('La Famille Belin 🎄');
  });

  it('export Messenger en HTML : erreur dédiée', () => {
    expect(() => openExport([file('messenger-export-html.zip')])).toThrow(expect.objectContaining({ code: 'html' }));
  });

  it('partie Meta sans message_N.json (que des médias) : erreur dédiée', () => {
    const data = zipSync({ 'your_instagram_activity/messages/inbox/marine_1/photos/1.jpg': new Uint8Array([0xff, 0xd8]) });
    expect(() => openExport([{ name: 'instagram-x.zip', data }])).toThrow(expect.objectContaining({ code: 'media' }));
  });

  it('dossier HTML déposé tel quel : erreur dédiée', () => {
    const html = { name: 'your_facebook_activity/messages/archived_threads/x_1/message_1.html', data: new TextEncoder().encode('<html></html>') };
    const photo = { name: 'your_facebook_activity/messages/archived_threads/x_1/photos/p.jpg', data: new Uint8Array([0xff, 0xd8]) };
    expect(() => openExport([photo, html])).toThrow(expect.objectContaining({ code: 'html' }));
  });
});
