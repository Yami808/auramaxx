// Détection des rires dans un message (français et anglais).
// Insensible à la casse, aux accents et aux lettres répétées (« MDRRRR », « looool », « hahahaaa »).

const LAUGH_EMOJI = /😂|🤣|💀|😭|😹/gu;
// Formes « écrasées » (lettres répétées réduites à une seule) : jpp -> jp, mdrrr -> mdr.
const LAUGH_WORDS = new Set(['mdr', 'ptdr', 'xptdr', 'jp', 'lol', 'ptn', 'lmao', 'lmfao', 'rofl', 'xd', 'mdrr']);
const LAUGH_PHRASES =
  /\b(?:je suis|j ?suis|chui|jsui|chuis|jsuis) (?:mort|morte|decede|decedee|plie|pliee|deco?)\b|\bmort de rire\b|\bje (?:meurs|pleure)\b|\b(?:i ?m|i am) (?:dead|dying|crying)\b|\bje suis (?:pt|pt-)?mort\b/;

// Petit dictionnaire : vrais mots pauvres en voyelles qui ressembleraient sinon à du charabia.
const DICTIONARY = new Set(
  `strength strengths length lengths width widths rhythm rhythms twelfth twelfths sixths fifths eighths
  script scripts schmaltz schtroumpf tsktsk https html crypt crypts nymph nymphs lymph glyph glyphs psych
  sphynx thanks french things thinks stretch scratch strict sprint sprints splints straight straights
  rythme rythmes sprint stretching borscht angsts`.split(/\s+/),
);

const VOWELS = /[aeiouy]/g;
// Paires de lettres qui n'existent pratiquement pas en français ni en anglais (sauf « q » suivi de « u »).
const KEYBOARD_PAIR = /jk|kj|jd|js|sj|jh|hj|jq|jf|fj|jz|zj|jx|xj|jg|gj|jl|lj|jm|mj|jp|pj|jr|rj|jt|tj|jv|vj|jw|wj|hd|kd|qk|kq|zk|kz|xk|kx|fk|kf|gk|kg|vk|kv|wk|kw|q[^u]/;

export const removeAccents = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const collapse = (w) => w.replace(/(.)\1+/g, '$1');

// Alternance de deux lettres : haha, ahah, hihi, hehe, jaja (au moins 4 lettres et 3 changements).
function isHaha(word) {
  if (!/^[aeihj]+$/.test(word) || word.length < 4) return false;
  const letters = new Set(word);
  if (letters.size !== 2 || !(letters.has('h') || letters.has('j'))) return false;
  if (!['a', 'e', 'i'].some((v) => letters.has(v))) return false;
  let changes = 0;
  for (let i = 1; i < word.length; i++) if (word[i] !== word[i - 1]) changes++;
  return changes >= 3;
}

// Motif de 2 ou 3 lettres répété au moins 3 fois : « sksksk », « jsjsjsj », « skrskrskr ».
const REPEATED = /(..?.?)\1\1/;

// Suite de lettres tapées au hasard pour exprimer le rire : « hdjskdhs », « qkdjqlsd », « sksksk ».
export function isKeysmash(raw) {
  // Un mot écrit avec une majuscule initiale (nom propre) n'est pas un rire.
  if (/^\p{Lu}\p{Ll}+$/u.test(raw)) return false;
  const word = removeAccents(raw.toLowerCase());
  if (!/^[a-z]+$/.test(word) || DICTIONARY.has(word)) return false;
  const short = collapse(word);
  if (short.length < 5) return false;
  const vowels = (word.match(VOWELS) ?? []).length;
  const ratio = vowels / word.length;
  const repeated = REPEATED.test(short) && ratio <= 0.34;
  if (repeated) return !/^(?:la|na|ta|ba|da|lo|no|ya|ha|he|hi|jo)+/.test(short);
  if (new Set(short).size < 3) return false;
  if (vowels === 0) return true;
  return ratio <= 0.25 && KEYBOARD_PAIR.test(word);
}

const URL = /\bhttps?:\/\/\S+|\bwww\.\S+/gi;
export const words = (text) => text.replace(URL, ' ').match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Le message est-il un rire ? Renvoie 0 (non) ou une intensité : 1 = rire, jusqu'à 1,5 = gros rire
 * (majuscules, lettres très répétées, plusieurs émojis, « je suis mort »).
 */
export function laughStrength(text) {
  if (!text) return 0;
  let hits = 0;
  let strong = false;

  const emojis = text.match(LAUGH_EMOJI)?.length ?? 0;
  if (emojis) hits++;
  if (emojis >= 3) strong = true;

  const plain = removeAccents(text.toLowerCase()).replace(/['’]/g, ' ');
  if (LAUGH_PHRASES.test(plain)) {
    hits++;
    strong = true;
  }

  for (const raw of words(text)) {
    const w = removeAccents(raw.toLowerCase());
    const c = collapse(w);
    if (LAUGH_WORDS.has(c) || isHaha(w) || isKeysmash(raw)) {
      hits++;
      if (w.length >= c.length + 3 || (raw === raw.toUpperCase() && raw.length >= 3) || w.length >= 8) strong = true;
    }
  }
  if (!hits) return 0;
  return strong || hits >= 2 ? 1.5 : 1;
}

export const isLaugh = (text) => laughStrength(text) > 0;
