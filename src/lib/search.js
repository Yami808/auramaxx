// Texte comparable : sans accents, majuscules ni polices fantaisie (« 𝓛𝓮𝓼 𝓟𝓸𝓽𝓮𝓼 » -> « les potes »).
const normalize = (s) =>
  (s ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘]/g, "'");

// Conversations dont le nom contient tous les mots cherchés, dans n'importe quel ordre.
export function searchConversations(list, query) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((c) => {
    const name = normalize(c.title ?? c.key);
    return words.every((w) => name.includes(w));
  });
}
