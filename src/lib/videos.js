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
      const type = fourcc(out, o + 4);
      if (size < header || o + size > end) {
        // Boîte abîmée ou données ajoutées en fin de fichier : illisibles ici, donc effacées par prudence
        // (sauf les images d'une vidéo coupée, qui reste en partie lisible).
        if (type !== 'mdat') out.fill(0, o, end);
        return;
      }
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

// Durée lue par le navigateur dans les métadonnées (null si le fichier n'est pas lisible ici).
function probe(data, { type = 'video/mp4', element = 'video' } = {}) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const video = document.createElement(element);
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
    video.onloadedmetadata = () => done(element === 'audio' || video.videoWidth > 0 ? video.duration : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

// Durée, en secondes, des fichiers acceptés par checkVideo et checkVoice : une manche dure au moins ce temps-là.
const durations = new WeakMap();
export const secondsOf = (data) => durations.get(data);
const timed = (data, seconds) => {
  durations.set(data, seconds);
  return data;
};

/** @returns {Promise<Uint8Array|null>} la vidéo prête à envoyer, ou null si elle est trop longue, trop lourde ou illisible */
export async function checkVideo(data, { maxBytes = MAX_VIDEO_BYTES, maxSeconds = MAX_VIDEO_SECONDS } = {}) {
  if (!isMp4(data) || data.length > maxBytes) return null;
  const duration = await probe(data);
  if (!Number.isFinite(duration) || duration <= 0 || duration > maxSeconds) return null;
  return timed(stripVideoMetadata(data), duration);
}

// GIF et vidéos des messages autour de la manche : plus légers que ceux des manches.
export const CONTEXT_CLIP = { maxBytes: 1_000_000, maxSeconds: 15 };

// Vocaux des messages autour de la manche : Ogg/Opus (format des vocaux WhatsApp), envoyés tels quels.
// L'en-tête Opus ne contient que le nom de l'encodeur, aucune position ni identifiant.
export const MAX_AUDIO_BYTES = 300_000;
export const isOgg = (b) => !!b && b.length > 4 && fourcc(b, 0) === 'OggS';
export const checkAudio = async (data) => (isOgg(data) && data.length <= MAX_AUDIO_BYTES ? data : null);

// Vocaux des manches : assez courts pour être écoutés pendant la manche (20 s), et lisibles par ce navigateur.
export const MAX_VOICE_SECONDS = 20;
export async function checkVoice(data) {
  if (!(await checkAudio(data))) return null;
  const duration = await probe(data, { type: 'audio/ogg', element: 'audio' });
  // Certains vocaux Ogg n'annoncent pas leur durée (Infinity) : on se fie alors au poids (~2 Ko/s chez WhatsApp).
  const seconds = Number.isFinite(duration) && duration > 0 ? duration : duration === Infinity ? data.length / 2000 : null;
  return seconds && seconds <= MAX_VOICE_SECONDS ? timed(data, seconds) : null;
}
