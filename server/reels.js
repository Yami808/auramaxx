// Durée d'un réel Instagram, lue dans la page de son lecteur intégré, pour laisser le temps de le regarder.
// Seul l'identifiant du réel part vers Instagram : rien sur les joueurs ni sur la conversation.
const TIMEOUT_MS = 5000;
const MAX_KNOWN = 500;
// Instagram injoignable (panne, blocage…) : on ignore la durée, on suppose un réel moyen.
export const DEFAULT_REEL_SECONDS = 30;

/** @returns {number|null} durée en secondes, null si le réel n'est pas lisible (supprimé, privé…) */
export function readReelSeconds(html) {
  const seconds = Number(html.match(/\bvideo_duration\\*"\s*:\s*(\d+(?:\.\d+)?)/)?.[1]);
  return seconds > 0 ? seconds : null;
}

const known = new Map();

/** @returns {Promise<number|null>} voir readReelSeconds ; DEFAULT_REEL_SECONDS si Instagram ne répond pas */
export async function fetchReelSeconds(id, { fetch = globalThis.fetch } = {}) {
  if (known.has(id)) return known.get(id);
  try {
    const res = await fetch(`https://www.instagram.com/reel/${encodeURIComponent(id)}/embed/`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      redirect: 'manual', // une redirection mène à la page de connexion
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status !== 200) return res.status === 404 ? null : DEFAULT_REEL_SECONDS;
    const seconds = readReelSeconds(await res.text());
    if (known.size >= MAX_KNOWN) known.delete(known.keys().next().value);
    known.set(id, seconds);
    return seconds;
  } catch {
    return DEFAULT_REEL_SECONDS;
  }
}
