// Détection des rires dans un message, dans le plus de langues possible :
// français et anglais (le plus fin), espagnol, portugais, italien, allemand, néerlandais, polonais, turc, russe, grec,
// arabe, hébreu, indonésien, thaï, japonais, chinois, coréen.
// Insensible à la casse, aux accents et aux lettres répétées (« MDRRRR », « looool », « hahahaaa », « kkkkkk »).

const LAUGH_EMOJI = /😂|🤣|💀|😭|😹/gu;
// Formes « écrasées » (lettres répétées réduites à une seule) : jpp -> jp, mdrrr -> mdr, лоооол -> лол.
const LAUGH_WORDS = new Set([
  // français, anglais
  'mdr', 'ptdr', 'xptdr', 'jp', 'lol', 'ptn', 'lmao', 'lmfao', 'rofl', 'rotfl', 'roflmao', 'xd', 'mdrr', 'kek', 'lul', 'lel', 'lulz',
  'jsjs', 'sksk',
  // polonais, indonésien, turc
  'ngakak', 'koptum', 'kopdum', 'kopuyorum',
  // russe : « лол », « ржу », « ору » (je hurle de rire), « угар »
  'лол', 'ржу', 'ору', 'ржака', 'угар', 'кек', 'ржунимагу',
]);
// Rire fait d'une seule lettre répétée, avec le nombre minimal : « kkkk » (portugais), « hhhh » (Maghreb, Chine),
// « ههههه » et « خخخ » (arabe, persan), « חחחח » (hébreu), « www » (japonais).
const ONE_LETTER = new Map([['k', 3], ['h', 3], ['ه', 3], ['خ', 3], ['ח', 3], ['w', 3], ['ｗ', 2]]);
// Phrases (texte en minuscules, sans accents). Pas de \b autour des lettres non latines : il ne les voit pas.
const LAUGH_PHRASES_LIST = [
  /\b(?:je suis|j ?suis|chui|jsui|chuis|jsuis) (?:mort|morte|decede|decedee|plie|pliee|deco?)\b|\bmort de rire\b|\bje (?:meurs|pleure)\b|\bje suis (?:pt|pt-)?mort\b/,
  /\b(?:i ?m|i am) (?:dead|dying|crying|weak|screaming|wheezing)\b/,
  // espagnol, portugais, italien
  /\bme (?:muero|meo|parto|descojono|troncho|cago de risa|mato de risa)\b|\bme estoy muriendo\b|\bque risa\b|\bmuert[oa] de risa\b/,
  /\b(?:to|tou|estou|ja) morrendo\b|\bmorrendo de rir\b|\bchorando de rir\b|\bmorri\b|\bmort[oa] de rir\b/,
  /\bsto (?:morendo|piangendo)\b|\bche ridere\b|\bmuoio\b|\bcrepo\b|\bmort[oa] dal ridere\b/,
  // allemand, néerlandais, turc, polonais
  /\bich (?:lach|lache) mich (?:tot|weg|kaputt|schlapp)\b|\bich sterbe\b|\bich kann nicht mehr\b|\bich bin tot\b/,
  /\bik (?:ga dood|lig dubbel|lig in een deuk|kom niet meer bij)\b/,
  /\bgulmekten (?:oldum|olecegim|geberdim)\b|\bumieram\b|\bpad(?:l|ł)em\b/,
  // russe
  /(?<!\p{L})(?:я (?:умер|умерла|умираю|рыдаю)|в голос|до слез|ржу не могу)(?!\p{L})/u,
];
// Une seule expression : bien plus rapide sur des dizaines de milliers de messages.
const LAUGH_PHRASES = new RegExp(LAUGH_PHRASES_LIST.map((re) => re.source).join('|'), 'u');
// Le message entier n'est que ça : « dead », « muerto », « morri », « öldüm »… (« il est mort hier » n'en est pas un).
const DEAD_ALONE =
  /^(?:(?:i m|im|i am) )?(?:dead|ded|deceased|weak|crying|screaming)$|^i can ?t(?: even)?$|^(?:morto|morta|muerto|muerta|morri|muoio|umieram|oldum|умер|умерла|умираю)$/;
// Émoticônes : « =))) » (vietnamien, roumain), « ))))) » (russe), « :DD ». « :)) » reste un sourire.
const EMOTICON = /(?:^|\s)(?:=\){2,}|[:=]-?D{2,}(?![\p{L}\p{N}]))|\){5,}/u;
const OTHER_SCRIPT = /[^\u0000-\u024f\u2000-\u206f]|\d/u;
// Écritures sans espaces ni majuscules : repérées dans le texte entier.
//  - chinois : « 哈哈 », « 呵呵 », « 笑死 » (mort de rire), « 233333 » (pas un nombre dans une phrase) ; japonais : « 笑 » ou « 草 » en fin de message, « ワロタ » ;
//  - coréen : « ㅋㅋㅋ », « ㅎㅎ » ; thaï : « 555 » (5 se dit « ha »), « ฮ่าๆ », « ขำ » (drôle).
const SCRIPT_LAUGH = new RegExp(
  [
    '笑(?:死|哭|爆|疯|喷|尿)',
    '(?<![微可玩好别开嘲讪冷苦傻偷])笑+(?=[\\s!！。、…~～wｗ]*$)',
    '[（(]笑[)）]',
    '(?<!\\p{Script=Han})草+(?=[\\s!！。wｗ]*$)',
    '([哈呵嘿嘻])\\1+',
    `(?<![\\d.,:/-]|\\p{Script=Latin}\\s{0,3})(?:23{3,}|5{3,})(?![\\d.,:/-]|\\s*[€$£¥%]|\\s*\\p{Script=Latin})`,
    'ワロ[タスチ]|わろ[たす]|ウケる|爆笑',
    '[ㅋㅎ]{2,}',
    '(?:ฮ่?า){2,}|ฮ่?าๆ|ขำ',
  ].join('|'),
  'gu',
);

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

// Cyrillique et grec vers l'alphabet latin, pour reconnaître « хахаха » et « χαχαχα » comme « hahaha ».
const LATIN = { х: 'h', а: 'a', е: 'e', и: 'i', χ: 'h', α: 'a', ε: 'e', ι: 'i' };
const toLatin = (w) => (/^[\u0000-\u007f]*$/.test(w) ? w : w.replace(/[хаеиχαει]/g, (c) => LATIN[c]));

// Alternance de deux lettres : haha, ahah, hihi, hehe, jaja, хаха (au moins 4 lettres et 3 changements),
// et, à partir de 6 lettres, kekeke, kakaka (portugais, coréen), xixixi (indonésien, chinois).
function isHaha(word) {
  if (!/^[aeihjkx]+$/.test(word) || word.length < 4) return false;
  const letters = new Set(word);
  if (letters.size !== 2 || !['h', 'j', 'k', 'x'].some((c) => letters.has(c))) return false;
  if (!['a', 'e', 'i'].some((v) => letters.has(v))) return false;
  if ((letters.has('k') || letters.has('x')) && collapse(word).length < 6) return false;
  let changes = 0;
  for (let i = 1; i < word.length; i++) if (word[i] !== word[i - 1]) changes++;
  return changes >= 3;
}

// Autres rires écrits en lettres latines : « rsrsrs », « huehuehue », « hauhauhau » (portugais), « wkwkwk », « awokwok » (indonésien).
function isOtherLaugh(w) {
  if (w.length < 4 || !/^[rsahuewko]+$/.test(w)) return false;
  if (/^(?:rs){2,}r?$/.test(w)) return true;
  const count = (c) => w.split(c).length - 1;
  if (/^[ahuse]+$/.test(w) && collapse(w).length >= 6 && count('h') >= 2 && w.includes('u')) return true;
  return /^[wkoa]+$/.test(w) && /wk|kw|wok/.test(w) && count('w') >= 2 && count('k') >= 2;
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
// Chinois, japonais, thaï… s'écrivent sans espaces : le navigateur sait les couper en mots.
const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
// Rires et réactions coréens collés au mot d'avant (« 진짜ㅋㅋㅋ ») : séparés.
const JAMO = /[ㅋㅎㅠㅜㄷ]+/g;
let segmenter;
function split(text, pattern) {
  let t = text.replace(URL, ' ');
  if (/[ㄱ-ㅣ]/.test(t)) t = t.replace(JAMO, ' $& ');
  const list = t.match(pattern) ?? [];
  if (!SPACELESS.test(t)) return list;
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
  return list.flatMap((w) => (SPACELESS.test(w) ? [...segmenter.segment(w)].filter((s) => s.isWordLike).map((s) => s.segment) : [w]));
}
// \p{M} : signes des écritures comme le thaï ou l'hindi, qui font partie du mot.
export const words = (text) => split(text, /[\p{L}\p{M}\p{N}]+/gu);
// Mots et émojis, un par un.
export const pieces = (text) => split(text, /[\p{L}\p{M}\p{N}]+|\p{Extended_Pictographic}/gu);
// Majuscules possibles seulement dans les écritures qui en ont (pas en chinois, arabe, coréen…).
const isShout = (w) => /\p{Lu}/u.test(w) && w === w.toUpperCase();

/**
 * Le message est-il un rire ? Renvoie 0 (non) ou une intensité : 1 = rire, jusqu'à 1,5 = gros rire
 * (majuscules, lettres très répétées, plusieurs émojis, « je suis mort »).
 */
export function laughStrength(text) {
  if (!text) return 0;
  let strength = known.get(text);
  if (strength === undefined) {
    if (known.size >= MAX_KNOWN) known.clear();
    strength = measureLaugh(text);
    known.set(text, strength);
  }
  return strength;
}

// Le même texte (« mdr », « ok », les mots qui reviennent) est analysé des centaines de fois par conversation :
// chaque réponse est gardée. Environ deux fois moins d'attente à l'import d'une grosse conversation.
const known = new Map();
const MAX_KNOWN = 200_000;

function measureLaugh(text) {
  let hits = 0;
  let strong = false;

  const emojis = text.match(LAUGH_EMOJI)?.length ?? 0;
  if (emojis) hits++;
  if (emojis >= 3) strong = true;

  const plain = removeAccents(text.toLowerCase()).replace(/['’]/g, ' ');
  const list = words(text);
  const alone = list.length <= 3 && DEAD_ALONE.test(list.map((w) => removeAccents(w.toLowerCase())).join(' '));
  if (alone || LAUGH_PHRASES.test(plain)) {
    hits++;
    strong = true;
  }
  if (EMOTICON.test(text)) hits++;
  // Seulement s'il y a des chiffres ou d'autres lettres que latines (la plupart des messages s'arrêtent là).
  if (OTHER_SCRIPT.test(text)) for (const [match] of text.replace(URL, ' ').matchAll(SCRIPT_LAUGH)) {
    hits++;
    if (match.length >= 6) strong = true;
  }

  for (const raw of list) {
    const w = removeAccents(raw.toLowerCase());
    const c = collapse(w);
    if (c.length === 1 && w.length >= (ONE_LETTER.get(c) ?? Infinity)) {
      hits++;
      if (w.length >= 7) strong = true;
    } else if (LAUGH_WORDS.has(c) || isHaha(toLatin(w)) || isOtherLaugh(w) || isKeysmash(raw)) {
      hits++;
      if (w.length >= c.length + 3 || (isShout(raw) && raw.length >= 3) || w.length >= 8) strong = true;
    }
  }
  if (!hits) return 0;
  return strong || hits >= 2 ? 1.5 : 1;
}

export const isLaugh = (text) => laughStrength(text) > 0;

// Réactions d'engouement qui ne sont pas des rires : choc, admiration, « NON », « wsh », 🔥 😱…
const HYPE_EMOJI = /😱|😳|🤯|🔥|👏|🙌|😮|😲|🫢|🫣|🙈|💯|🥵|😍|🤩|‼|⁉|🐐|👑|😵/gu;
// Formes écrasées (lettres répétées réduites à une seule) : « nooon » -> non, « wshhh » -> wsh.
const HYPE_WORDS = new Set(
  `omg wsh wesh wtf quoi non nan serieux serieu jure abuse abus dingue ouf incroyable enorme genial bravo
  legende legendaire culte mythique fou folle oh oula olala ohlala putain what way gg jamais impossible
  honte attends attend wallah wlh
  no wow woah whoa sheesh bruh insane crazy wild nah goated damn holy
  hostia ostia joder flipo flipante increible brutal dios madre neta nmms alv
  caralho nossa eita vish socorro mentira incrivel serio mds pqp
  krass alter digga boah wahnsinn geil nein unglaublich heftig was
  cazzo madonna mamma assurdo pazzesco incredibile davvero minchia oddio cosa
  wauw jeetje wat
  kurwa masakra petarda
  aynen vay oha efsane inanilmaz inanılmaz harbi artik artık
  anjir anjay gila parah gokil astaga
  блин капец жесть офигеть обалдеть охренеть ахренеть вау что серьезно имба легенда пипец нет
  والله
  대박 헐 미쳤다 미쳤어 미친 ㄷ`.split(/\s+/).map((w) => collapse(removeAccents(w))),
);
// Chinois et japonais : cherchés dans le texte, que le découpage en mots coupe parfois mal (« 卧槽 » -> « 卧 », « 槽 »).
const SCRIPT_HYPE = /卧槽|我靠|牛逼|牛b|天哪|天啊|我的天|真的假的|绝了|离谱|やば|ヤバ|マジ|まじ|すご|すげ|スゴ|えぐ|エグ|うそ|嘘|まさか/gu;
const MAX_HYPE_WORDS = 5;

/**
 * Le message est-il une réaction d'engouement (hors rire) ? 0 ou une intensité de 0,6 à 1.
 * Seuls les messages courts comptent : une longue phrase avec un 🔥 à la fin parle d'autre chose.
 */
export function hypeStrength(text) {
  if (!text || laughStrength(text)) return 0;
  const list = words(text);
  if (list.length > MAX_HYPE_WORDS) return 0;
  const emojis = text.match(HYPE_EMOJI)?.length ?? 0;
  const hypeWords = list.filter((w) => HYPE_WORDS.has(collapse(removeAccents(w.toLowerCase()))));
  const found = hypeWords.length + (text.match(SCRIPT_HYPE)?.length ?? 0);
  const punct = /[!！]|[?？]{2,}/.test(text);
  // Un mot isolé comme « non » ou « quoi » ne suffit que s'il est crié, étiré ou ponctué (« NON », « nooon », « quoi ?! ») ;
  // deux mots d'engouement (« wsh omg », « attends quoi ») suffisent.
  const shouted = hypeWords.some((w) => (isShout(w) && w.length >= 2) || w.length >= collapse(w).length + 2);
  const wordsHype = found * 3 >= list.length && (found >= 2 || (found === 1 && (shouted || punct)));
  if (!emojis && !wordsHype) return 0;
  return emojis >= 2 || shouted || (emojis && wordsHype) ? 1 : 0.6;
}
