// Réduit et compresse une photo dans le navigateur avant l'envoi (environ 1280 px maximum, en JPEG).
// Le JPEG recréé ne garde aucune métadonnée de l'original (position GPS, appareil…).
export const MAX_SIDE = 1280;
export const MAX_PHOTO_BYTES = 400_000;

function toJpeg(canvas, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Photos des messages autour de la manche : plus petites, elles ne servent qu'à situer la scène.
export const CONTEXT_PHOTO = { maxSide: 720, maxBytes: 140_000 };

// Stickers des messages autour de la manche : petits, en PNG pour garder la transparence
// (le PNG recréé, comme le JPEG, ne garde aucune métadonnée). Un sticker animé ne garde que sa première image.
export const CONTEXT_STICKER = { maxSide: 256, maxBytes: 80_000 };

function toPng(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** @returns {Promise<Uint8Array|null>} null si le sticker ne peut pas être lu ou reste trop lourd */
export async function compressSticker(data, { maxSide = CONTEXT_STICKER.maxSide, maxBytes = CONTEXT_STICKER.maxBytes } = {}) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([data]));
  } catch {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (let side = maxSide; side >= 96; side = Math.round(side * 0.75)) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await toPng(canvas);
      if (blob && blob.size <= maxBytes) return new Uint8Array(await blob.arrayBuffer());
    }
    return null;
  } finally {
    bitmap.close?.();
  }
}

// Stickers des manches : le WebP d'origine (animé ou non), débarrassé de ses blocs EXIF et XMP.
export const MAX_STICKER_BYTES = 500_000;
const tag = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
export const isWebp = (b) => !!b && b.length >= 12 && tag(b, 0) === 'RIFF' && tag(b, 8) === 'WEBP';

/** Copie du WebP sans ses blocs de métadonnées ; null si le fichier est abîmé. */
export function stripWebpMetadata(data) {
  if (!isWebp(data)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const parts = [];
  let o = 12;
  while (o + 8 <= data.length) {
    const type = tag(data, o);
    const size = view.getUint32(o + 4, true);
    const end = o + 8 + size + (size % 2);
    if (o + 8 + size > data.length) return null;
    if (type !== 'EXIF' && type !== 'XMP ') {
      const chunk = data.slice(o, Math.min(end, data.length));
      if (type === 'VP8X' && size >= 1) chunk[8] &= ~0x0c; // drapeaux « contient EXIF / XMP » effacés
      parts.push(chunk);
    }
    o = end;
  }
  const length = 12 + parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(length);
  out.set(data.subarray(0, 12));
  new DataView(out.buffer).setUint32(4, length - 8, true);
  let at = 12;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Sticker de manche : WebP d'origine nettoyé, sinon (PNG, WebP trop lourd) PNG recréé de 512 px. */
export async function prepareSticker(data) {
  const webp = stripWebpMetadata(data);
  if (webp && webp.length <= MAX_STICKER_BYTES) return webp;
  return compressSticker(data, { maxSide: 512, maxBytes: MAX_STICKER_BYTES });
}

/** @returns {Promise<Uint8Array|null>} null si l'image ne peut pas être lue (format non pris en charge, fichier abîmé…) */
export async function compressPhoto(data, { maxSide = MAX_SIDE, maxBytes = MAX_PHOTO_BYTES } = {}) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([data]));
  } catch {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let side = maxSide;
    let quality = 0.8;
    for (let attempt = 0; attempt < 5; attempt++) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = '#fff'; // fond blanc pour les PNG transparents
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await toJpeg(canvas, quality);
      if (blob && blob.size <= maxBytes) return new Uint8Array(await blob.arrayBuffer());
      quality = Math.max(0.4, quality - 0.15);
      side = Math.round(side * 0.8);
    }
    return null;
  } finally {
    bitmap.close?.();
  }
}
