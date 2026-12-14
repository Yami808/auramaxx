import fs from 'node:fs';
import http from 'node:http';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseRange, sendBuffer } from '../server/media.js';
import { isMp4, stripVideoMetadata } from '../src/lib/videos.js';

const surf = new Uint8Array(fs.readFileSync(new URL('../samples/surf.mp4', import.meta.url)));
const has = (bytes, text) => Buffer.from(bytes).includes(Buffer.from(text, 'latin1'));

describe('fichiers vidéo', () => {
  it('reconnaît la signature MP4', () => {
    expect(isMp4(surf)).toBe(true);
    expect(isMp4(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
    expect(isMp4(new Uint8Array(4))).toBe(false);
  });

  it('efface la position GPS sans déplacer le reste du fichier', () => {
    expect(has(surf, '+43.4832-001.5586')).toBe(true);
    const clean = stripVideoMetadata(surf);
    expect(clean.length).toBe(surf.length);
    expect(has(clean, '+43.4832-001.5586')).toBe(false);
    expect(has(clean, 'udta')).toBe(false);
    // Les boîtes utiles à la lecture sont intactes.
    for (const box of ['ftyp', 'moov', 'avcC', 'stco', 'mdat']) expect(has(clean, box)).toBe(true);
    expect(Buffer.from(clean.subarray(clean.length - 1000)).equals(Buffer.from(surf.subarray(surf.length - 1000)))).toBe(true);
    // L'original n'est pas modifié.
    expect(has(surf, '+43.4832-001.5586')).toBe(true);
  });

  it('ne plante pas sur un fichier abîmé', () => {
    const broken = surf.slice(0, 300);
    expect(stripVideoMetadata(broken).length).toBe(300);
  });

  it('efface ce qui traîne après une boîte abîmée (position GPS ajoutée en fin de fichier)', () => {
    const trailer = new Uint8Array([...surf, 0xff, 0xff, 0xff, 0xff, ...Buffer.from('SEFH+48.8566+002.3522/')]);
    const clean = stripVideoMetadata(trailer);
    expect(has(clean, '+48.8566')).toBe(false);
    expect(has(clean, 'mdat')).toBe(true);
  });
});

describe('requêtes Range', () => {
  it('interprète les plages', () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange('bytes=0-1', 100)).toEqual({ start: 0, end: 1 });
    expect(parseRange('bytes=10-500', 100)).toEqual({ start: 10, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=100-', 100)).toBe('invalid');
    expect(parseRange('bytes=5-2', 100)).toBe('invalid');
    expect(parseRange('bytes=0-1,5-6', 100)).toBeNull(); // plusieurs plages : fichier entier
  });

  let server;
  let url;
  const data = Buffer.from(surf);
  beforeAll(async () => {
    const app = express();
    app.get('/v', (req, res) => sendBuffer(req, res, data, 'video/mp4'));
    server = http.createServer(app);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${server.address().port}/v`;
  });
  afterAll(() => server.close());

  it('sert le fichier entier ou un morceau', async () => {
    const whole = await fetch(url);
    expect(whole.status).toBe(200);
    expect(whole.headers.get('accept-ranges')).toBe('bytes');
    expect(whole.headers.get('cache-control')).toBe('no-store');
    expect(Buffer.from(await whole.arrayBuffer()).equals(data)).toBe(true);

    // Première requête de Safari : les deux premiers octets.
    const probe = await fetch(url, { headers: { Range: 'bytes=0-1' } });
    expect(probe.status).toBe(206);
    expect(probe.headers.get('content-range')).toBe(`bytes 0-1/${data.length}`);
    expect(Buffer.from(await probe.arrayBuffer()).equals(data.subarray(0, 2))).toBe(true);

    const tail = await fetch(url, { headers: { Range: 'bytes=1000-' } });
    expect(tail.status).toBe(206);
    expect(Number(tail.headers.get('content-length'))).toBe(data.length - 1000);

    const out = await fetch(url, { headers: { Range: `bytes=${data.length}-` } });
    expect(out.status).toBe(416);
    expect(out.headers.get('content-range')).toBe(`bytes */${data.length}`);
  });
});
