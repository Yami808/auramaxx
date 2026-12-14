// Mémoire locale (navigateur de l'hôte) des manches jouées sur une conversation, pour ne pas
// retomber sur les mêmes messages d'une partie à l'autre. Rien n'est envoyé au serveur.
const PREFIX = 'played:';
export const REMEMBERED_GAMES = 5;

// Identifiant de la conversation, stable si on réimporte le même export. Sur Discord, seuls les derniers messages sont lus :
// le premier change d'une fois à l'autre, l'identifiant du salon (conv.id) le remplace.
const convId = (conv) => `${PREFIX}${conv.platform}|${conv.title ?? ''}|${conv.id ?? conv.messages[0]?.timestamp ?? 0}`;

function read(storage, conv) {
  try {
    const games = JSON.parse(storage.getItem(convId(conv)) ?? '[]');
    return Array.isArray(games) ? games.filter(Array.isArray) : [];
  } catch {
    return [];
  }
}

/** @returns {Set<string>} clés des manches des dernières parties */
export function recentRounds(conv, storage = globalThis.localStorage) {
  if (!storage) return new Set();
  return new Set(read(storage, conv).flat());
}

export function rememberRounds(conv, keys, storage = globalThis.localStorage) {
  if (!storage || !keys.length) return;
  const games = [...read(storage, conv), keys].slice(-REMEMBERED_GAMES);
  try {
    storage.setItem(convId(conv), JSON.stringify(games));
  } catch {
    // stockage plein ou bloqué : tant pis, la partie se lance quand même
  }
}
