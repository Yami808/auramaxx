// Réduit et compresse une photo dans le navigateur avant l'envoi (environ 1280 px maximum, en JPEG).
// Le JPEG recréé ne garde aucune métadonnée de l'original (position GPS, appareil…).
export const MAX_SIDE = 1280;
export const MAX_PHOTO_BYTES = 400_000;

function toJpeg(canvas, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** @returns {Promise<Uint8Array|null>} null si l'image ne peut pas être lue (format non pris en charge, fichier abîmé…) */
export async function compressPhoto(data) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([data]));
  } catch {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let side = MAX_SIDE;
    let quality = 0.8;
    for (let attempt = 0; attempt < 5; attempt++) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = '#fff'; // fond blanc pour les PNG transparents
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await toJpeg(canvas, quality);
      if (blob && blob.size <= MAX_PHOTO_BYTES) return new Uint8Array(await blob.arrayBuffer());
      quality = Math.max(0.4, quality - 0.15);
      side = Math.round(side * 0.8);
    }
    return null;
  } finally {
    bitmap.close?.();
  }
}
