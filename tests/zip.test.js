import fs from 'node:fs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { openExport, openExportFromFiles } from '../src/lib/importer.js';
import { openZip } from '../src/lib/zip.js';

const sample = (name) => new Uint8Array(fs.readFileSync(new URL(`../samples/${name}`, import.meta.url)));
const summary = (list) => list.map((c) => [c.key, c.platform, c.title, c.size]);
const unreadable = expect.objectContaining({ code: 'unreadable' });

// Petit zip dont les tailles et positions sont écrites au format Zip64, comme dans une archive de plus de 4 Gio.
function zip64(name, data) {
  const n = strToU8(name);
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(26, n.length, true);
  const entry = new DataView(new ArrayBuffer(46));
  entry.setUint32(0, 0x02014b50, true);
  for (const o of [20, 24, 42]) entry.setUint32(o, 0xffffffff, true);
  entry.setUint16(28, n.length, true);
  entry.setUint16(30, 28, true);
  const extra = new DataView(new ArrayBuffer(28));
  extra.setUint16(0, 1, true);
  extra.setUint16(2, 24, true);
  extra.setBigUint64(4, BigInt(data.length), true);
  extra.setBigUint64(12, BigInt(data.length), true);
  const dirAt = 30 + n.length + data.length;
  const dirSize = 46 + n.length + 28;
  const end64 = new DataView(new ArrayBuffer(56));
  end64.setUint32(0, 0x06064b50, true);
  end64.setBigUint64(32, 1n, true);
  end64.setBigUint64(40, BigInt(dirSize), true);
  end64.setBigUint64(48, BigInt(dirAt), true);
  const locator = new DataView(new ArrayBuffer(20));
  locator.setUint32(0, 0x07064b50, true);
  locator.setBigUint64(8, BigInt(dirAt + dirSize), true);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(10, 0xffff, true);
  end.setUint32(12, 0xffffffff, true);
  end.setUint32(16, 0xffffffff, true);
  return new Blob([local, n, data, entry, n, extra, end64, locator, end]);
}

describe('openZip', () => {
  it('lit les fichiers compressés ou non, sans les dossiers', async () => {
    const files = { 'a/': new Uint8Array(), 'a/é.txt': strToU8('bonjour '.repeat(50)), 'b.jpg': [new Uint8Array([1, 2, 3]), { level: 0 }] };
    const zip = await openZip(new Blob([zipSync(files, { comment: 'fin' })]));
    expect(zip.names).toEqual(['a/é.txt', 'b.jpg']);
    expect(await zip.read('a/é.txt')).toEqual(files['a/é.txt']);
    expect(await zip.read('b.jpg')).toEqual(new Uint8Array([1, 2, 3]));
    expect(await zip.read('absent')).toBeNull();
  });

  it('lit une archive Zip64', async () => {
    const zip = await openZip(zip64('x.txt', strToU8('salut')));
    expect(zip.names).toEqual(['x.txt']);
    expect(await zip.read('x.txt')).toEqual(strToU8('salut'));
  });
});

describe('openExportFromFiles : .zip lu par morceaux', () => {
  it.each([
    ['instagram-export.zip'],
    ['messenger-export-1.zip', 'messenger-export-2.zip'],
    ['snapchat-export-1.zip', 'snapchat-export-2.zip'],
    ['telegram-export.zip'],
    ['whatsapp-ios-fr-avec-medias.zip'],
  ])('même résultat qu’en mémoire : %s', async (...names) => {
    const expected = openExport(names.map((name) => ({ name, data: sample(name) })));
    const list = await openExportFromFiles(names.map((name) => new File([sample(name)], name)));
    expect(summary(list)).toEqual(summary(expected));
    const [a, b] = [list[0].load(), expected[0].load()];
    expect(a.messages).toEqual(b.messages);
    const media = b.messages.map((m) => m.photo ?? m.video).filter(Boolean);
    expect(media.length).toBeGreaterThan(0);
    for (const path of media) expect(await a.readFile(path)).toEqual(b.readFile(path));
    expect(await a.readFile('absent.jpg')).toBeNull();
  });

  it('ne charge jamais le fichier entier', async () => {
    const file = new File([sample('instagram-export.zip')], 'instagram.zip');
    file.arrayBuffer = () => Promise.reject(new DOMException('trop gros', 'NotReadableError'));
    expect(await openExportFromFiles([file])).toHaveLength(2);
  });

  it('zip incomplet ou fichier illisible : erreur dédiée', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const data = sample('instagram-export.zip');
    await expect(openExportFromFiles([new File([data.slice(0, data.length / 2)], 'x.zip')])).rejects.toEqual(unreadable);
    const gone = { name: 'x.txt', arrayBuffer: () => Promise.reject(new Error('NotReadableError')) };
    await expect(openExportFromFiles([gone])).rejects.toEqual(unreadable);
    log.mockRestore();
  });
});
