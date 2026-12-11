// Vidéos des manches : on ne les recompresse pas (trop lourd pour un navigateur de téléphone).
// On garde seulement les vidéos courtes et légères, au format MP4/QuickTime, et on efface
// leurs métadonnées (position GPS, appareil…) avant l'envoi.
export const MAX_VIDEO_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 15;
const PROBE_TIMEOUT_MS = 8000;

const fourcc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

// Signature MP4 / QuickTime : une boîte « ftyp » en tête de fichier.
export const isMp4 = (b) => !!b && b.length >= 12 && fourcc(b, 4) === 'ftyp';

// Boîtes où se cachent les métadonnées : udta (©xyz = position chez Android), meta (Apple :
// com.apple.quicktime.location.ISO6709…) et le XMP rangé dans une boîte uuid.
const METADATA = new Set(['udta', 'meta']);
const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf']);

const hex = (b, o, n) => Array.from(b.subarray(o, o + n), (x) => x.toString(16).padStart(2, '0')).join('');

/**
 * Copie du fichier où chaque boîte de métadonnées devient une boîte « free » remplie de zéros.
 * La taille et la position des autres boîtes ne changent pas : la vidéo reste lisible.
 */
export function stripVideoMetadata(data) {
  const out = new Uint8Array(data);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  const walk = (start, end) => {
    let o = start;
    while (o + 8 <= end) {
      let size = view.getUint32(o);
      let header = 8;
      if (size === 1) {
        if (o + 16 > end) return;
        size = Number(view.getBigUint64(o + 8));
        header = 16;
      } else if (size === 0) size = end - o;
      if (size < header || o + size > end) return; // fichier abîmé : on s'arrête là
      const type = fourcc(out, o + 4);
      const isXmp = type === 'uuid' && size >= header + 16 && hex(out, o + header, 16) === XMP_UUID;
      if (METADATA.has(type) || isXmp) {
        out.set([0x66, 0x72, 0x65, 0x65], o + 4); // « free »
        out.fill(0, o + header, o + size);
      } else if (CONTAINERS.has(type)) walk(o + header, o + size);
      o += size;
    }
  };
  walk(0, out.length);
  return out;
}

// Durée lue par le navigateur dans les métadonnées (null si la vidéo n'est pas lisible ici).
function probe(data) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
    const video = document.createElement('video');
    let timer;
    const done = (value) => {
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    timer = setTimeout(() => done(null), PROBE_TIMEOUT_MS);
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => done(video.videoWidth > 0 ? video.duration : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

/** @returns {Promise<Uint8Array|null>} la vidéo prête à envoyer, ou null si elle est trop longue, trop lourde ou illisible */
export async function checkVideo(data) {
  if (!isMp4(data) || data.length > MAX_VIDEO_BYTES) return null;
  const duration = await probe(data);
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_SECONDS) return null;
  return stripVideoMetadata(data);
}
