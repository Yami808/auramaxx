import { describe, expect, it } from 'vitest';
import { isWebp, stripWebpMetadata } from '../src/lib/photos.js';

// WebP minimal : en-tête RIFF puis des blocs (type, taille, données, octet de bourrage si taille impaire).
function webp(chunks) {
  const body = chunks.flatMap(([type, bytes]) => {
    const size = [bytes.length & 0xff, (bytes.length >> 8) & 0xff, 0, 0];
    return [...Buffer.from(type), ...size, ...bytes, ...(bytes.length % 2 ? [0] : [])];
  });
  const total = body.length + 4;
  return new Uint8Array([...Buffer.from('RIFF'), total & 0xff, (total >> 8) & 0xff, 0, 0, ...Buffer.from('WEBP'), ...body]);
}

describe('stickers WebP', () => {
  it('retire les blocs EXIF et XMP, efface leurs drapeaux et garde l’image (animation comprise)', () => {
    const data = webp([
      ['VP8X', [0x0c | 0x02, 0, 0, 0, 1, 0, 0, 1, 0, 0]],
      ['ANIM', [0, 0, 0, 0, 0, 0]],
      ['ANMF', [1, 2, 3]],
      ['EXIF', [9, 9, 9, 9, 9]],
      ['XMP ', [8, 8]],
    ]);
    const out = stripWebpMetadata(data);
    expect(isWebp(out)).toBe(true);
    const text = Buffer.from(out).toString('latin1');
    expect(text).not.toContain('EXIF');
    expect(text).not.toContain('XMP ');
    expect(text).toContain('ANMF');
    expect(out[20] & 0x0c).toBe(0); // drapeaux EXIF / XMP
    expect(out[20] & 0x02).toBe(0x02); // drapeau animation gardé
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
  });

  it('refuse ce qui n’est pas un WebP ou un fichier tronqué', () => {
    expect(stripWebpMetadata(new Uint8Array([1, 2, 3]))).toBeNull();
    const cut = webp([['VP8 ', [1, 2, 3, 4, 5, 6]]]).slice(0, 22);
    expect(stripWebpMetadata(cut)).toBeNull();
  });
});
