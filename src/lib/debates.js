// Détection des débats, guerres d'ego et mésententes : deux personnes qui se répondent du tac au tac,
// avec des signes de désaccord. Le rythme seul ne suffit pas (organiser un resto va vite aussi).
// Pas encore branché sur les parties : sert à un outil d'aperçu local.
import { pickScore } from './funny.js';
import { laughStrength, removeAccents, words } from './laughs.js';

const MINUTE = 60_000;

// Réglages, du plus ferme au plus souple : score à atteindre.
export const DEBATE_LEVELS = { sure: 9, likely: 6, maybe: 2.5 };

const EXCHANGE_GAP = 5 * MINUTE; // au-delà de ce silence entre les deux, ce n'est plus le même échange
const MAX_INTRUDERS = 8; // messages des autres tolérés entre deux réponses
const SIGNAL_GAP = 6; // messages sans signe de désaccord tolérés au milieu d'un débat
const MIN_TURNS = 4; // prises de parole alternées (A, B, A, B)
const PADDING = 2; // messages gardés autour, pour voir comment ça démarre et finit

// Textes comparés en minuscules, sans accents ni apostrophes, lettres étirées réduites (« nooon » -> « non »).
const plain = (text) => removeAccents(text.toLowerCase()).replace(/['’]/g, ' ').replace(/(.)\1{2,}/g, '$1').replace(/\s+/g, ' ').trim();

const any = (list) => new RegExp(`(?:^|[^a-z0-9])(?:${list.join('|')})(?![a-z0-9])`);
const YOU_ARE = '(?:t es|tes|tu es|vous etes|you re|ur|you are)';

// Chaque famille de signes compte une fois par message.
const FAMILIES = [
  {
    id: 'desaccord',
    weight: 1,
    test: any([
      'n importe quoi', 'nimporte quoi', 'nimp', 'rien a voir', 'aucun rapport', 'pas d accord', 'c est faux', 'cest faux', 'archi faux',
      'non mais', 'mais non', 'bah non', 'ben non', 'mais arrete', 'arrete (?:de|un peu|toi|tes)', '(?:tu|t) abuses?', 'tabuses?', 'tu racontes', 'qu est ce que tu racontes',
      'tu dis quoi', 'tu parles', 'de quoi tu parles', 'mensonges?', 'menteur', 'menteuse', 'tu mens', 'mytho', 'prouve(?: le)?', 'source \\?', 'depuis quand',
      'c est pas vrai', 'j ai jamais dit', 'jamais dit (?:ca|sa)', 'tu deformes', 'mauvaise foi', 'tu comprends (?:rien|pas)', 't as (?:rien|pas) compris', 'ca n a aucun sens', 'aucun sens',
      'je te dis que', 'puisque je te dis', 'relis', 't as tort', 'tu as tort', 'j ai raison', 'objectivement', 'c est abuse', 'et alors', 'tu te contredis',
      'you re wrong', 'that s wrong', 'no way', 'makes no sense', 'bullshit', 'i never said', 'prove it', 'disagree', 'what are you talking about',
    ]),
  },
  {
    id: 'ego',
    weight: 1.5,
    test: any([
      '(?:meilleure?s?|plus forte?s?|mieux) que (?:toi|moi|lui|elle|vous|nous)', 'je suis (?:le |la )?(?:meilleure?|plus forte?)', 'c est moi (?:le|la) (?:meilleure?|plus forte?|boss|patron)',
      'je (?:te|t|vous) (?:prends|eclate|demonte|fume|detruis|plie|bats|goume|termine|defonce|demarre)', 'quand tu veux', 'quand vous voulez', '1 ?v ?1', '1 contre 1',
      'tu me bats? (?:pas|jamais)', 'tu fais pas le poids', 'pas le niveau', 'aucun niveau', 't as (?:pas|quel) (?:le )?niveau', 'zero niveau', `${YOU_ARE} (?:nul|nule|nulle|eclate|eclatee|claque|claquee|bidon|guez|mauvais|mauvaise|bad|trash)`,
      'tu sais pas (?:jouer|faire|conduire|cuisiner)', 'reste a ta place', 'tu te prends pour', 'pour qui tu te prends', 'jamais de la vie', 'surcotee?', 'sous cotee?', 'rageux', 'rageuse', 'le seum', 'tu rages',
      'viens on (?:parie|fait)', 'on parie', 'tu paries', 'je parie', 'fais (?:mieux|le) alors', 'et toi alors', 'better than (?:you|me)', 'you suck', 'overrated', 'skill issue', 'wanna bet',
    ]),
  },
  {
    id: 'tension',
    weight: 1.5,
    test: any([
      'ferme (?:la|ta gueule)', 'ta gueule', 'tg', 'ftg', 'tais toi', 'tu (?:me )?(?:saoules?|soules?|casses|gonfles)', 'tu m (?:enerves|agaces|emmerdes)', 'ca me (?:saoule|soule|gonfle|casse)', 'saoulant', 'relou',
      'lache(?: moi|s moi)?', 'laisse (?:moi|tomber)', 'vas y laisse', 'calme toi', 'redescends', 'baisse d un ton', 'parle (?:bien|mieux)', 'me parle pas comme', 'tu me parles', 'respecte',
      'fais pas (?:genre|semblant)', 'fous toi', 'tu te fous', 'tu te moques', 'ca m enerve', 'j en ai marre', 'marre de', 'casse toi', 'degage', 'bref', 'comme tu veux', 'fais comme tu veux', 'si tu le dis',
      'connard', 'connasse', 'con', 'conne', 'debile', 'abruti', 'abrutie', 'batard', 'fdp', 'pd', 'ntm', 'bouffon', 'bouffonne', 'clown', 'idiot', 'idiote', 'gamin', 'gamine', 'shut up', 'stfu', 'calm down', 'whatever',
    ]),
  },
];
const ANGRY_EMOJI = /😡|🤬|😠|😤|🙄|😒|🤡|🖕|🤦/u;
// Les autres commentent la dispute : le meilleur des indices.
const SPECTATORS = any([
  'calmez vous', 'calmos', 'on se calme', 'du calme', 'arretez', 'embrouilles?', 'clash', 'ca clash', 'la guerre', 'vous battez pas', 'battez vous', 'baston', 'ca chauffe', 'reglez (?:ca|sa)', 'allez en (?:mp|prive)', 'en prive',
  'vieux couple', 'drama', 'bagarre', 'tension', 'guys stop', 'fight',
]);
const POPCORN = /🍿|🥊|☠️🍿/u;

/** Signes de désaccord portés par un message : { strength, signs } (0 si aucun). */
export function debateSigns(text) {
  if (!text) return { strength: 0, signs: [] };
  const clean = text.replace(/\bhttps?:\/\/\S+/gi, ' ');
  const p = plain(clean);
  const signs = [];
  let strength = 0;
  const add = (id, weight) => {
    signs.push(id);
    strength += weight;
  };
  for (const f of FAMILIES) if (f.test.test(p)) add(f.id, f.weight);
  // Majuscules : au moins deux mots criés, hors rires (« MDRRR »).
  const shouted = words(clean).filter((w) => w.length >= 3 && /\p{Lu}/u.test(w) && w === w.toUpperCase() && !laughStrength(w));
  if (shouted.length >= 2) add('majuscules', 0.7);
  if (/\?{2,}|!\?|\?!|!{3,}/.test(clean)) add('ponctuation', 0.5);
  if (ANGRY_EMOJI.test(clean)) add('emoji', 0.7);
  return { strength, signs };
}

const median = (list) => {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

// Délais entre deux messages d'auteurs différents, dans un même échange.
function replyDelays(list) {
  const out = [];
  for (let k = 1; k < list.length; k++) {
    const d = list[k].timestamp - list[k - 1].timestamp;
    if (list[k].author !== list[k - 1].author && d <= EXCHANGE_GAP) out.push(d);
  }
  return out;
}

const countTurns = (list) => list.reduce((n, m, k) => n + (k === 0 || m.author !== list[k - 1].author ? 1 : 0), 0);

// Suites de messages (index) où deux personnes se répondent sans longue pause.
function exchanges(messages) {
  const open = new Map(); // paire -> index des messages
  const out = [];
  const lastBy = new Map(); // auteur -> index de ses derniers messages d'affilée
  const close = (key) => {
    out.push(open.get(key));
    open.delete(key);
  };
  for (let j = 0; j < messages.length; j++) {
    const m = messages[j];
    for (const [key, run] of open) {
      const last = run.list.at(-1);
      if (m.timestamp - messages[last].timestamp > EXCHANGE_GAP || j - last > MAX_INTRUDERS) close(key);
    }
    for (const [other, i] of lastBy) {
      if (m.timestamp - messages[i].timestamp > EXCHANGE_GAP || j - i > MAX_INTRUDERS) {
        lastBy.delete(other);
        continue;
      }
      if (other === m.author) continue;
      const key = JSON.stringify([m.author, other].sort());
      if (!open.has(key)) open.set(key, { people: [m.author, other], list: [i] });
    }
    for (const run of open.values()) if (run.people.includes(m.author) && run.list.at(-1) !== j) run.list.push(j);
    lastBy.set(m.author, j);
  }
  for (const key of [...open.keys()]) close(key);
  return out;
}

/**
 * Débats d'une conversation, du plus net au moins net.
 * @returns {{ people: string[], from: number, to: number, key: number, score: number, level: string, signs: object, turns: number, pace: number, spectators: number, laughs: number }[]}
 *  from / to / key : index dans conv.messages (début, fin, phrase la plus forte)
 */
export function findDebates(conv, { min = DEBATE_LEVELS.maybe } = {}) {
  const { messages } = conv;
  const signs = messages.map((m) => debateSigns(m.text));
  // 20 s ajoutées : les exports Android n'ont que les minutes, les délais y valent souvent 0.
  const usual = median(replyDelays(messages)) + 20_000;

  const found = [];
  for (const { people, list } of exchanges(messages)) {
    // Groupes de signes rapprochés : un long échange peut contenir un débat au milieu.
    const groups = [];
    list.forEach((i, pos) => {
      if (!signs[i].strength) return;
      const last = groups.at(-1);
      if (last && pos - last.at(-1) <= SIGNAL_GAP) last.push(pos);
      else groups.push([pos]);
    });
    for (const g of groups) {
      const part = list.slice(Math.max(0, g[0] - PADDING), g.at(-1) + PADDING + 1);
      const turns = countTurns(part.map((i) => messages[i]));
      if (g.length < 2 || turns < MIN_TURNS) continue;

      const perPerson = people.map((p) => part.filter((i) => messages[i].author === p).reduce((s, i) => s + signs[i].strength, 0));
      const total = perPerson[0] + perPerson[1];
      const mutual = Math.min(...perPerson) / total; // 0 : un seul s'énerve, 0,5 : les deux autant
      const pace = Math.min(1.5, Math.max(0.85, usual / (median(replyDelays(part.map((i) => messages[i]))) + 20_000)));
      const density = Math.min(1, total / part.length + 0.4); // signes noyés dans un long échange calme

      const [from, to] = [part[0], part.at(-1)];
      const others = [];
      for (let i = from; i <= Math.min(to + 5, messages.length - 1); i++) if (!people.includes(messages[i].author)) others.push(i);
      const near = others.filter((i) => messages[i].timestamp - messages[to].timestamp <= EXCHANGE_GAP);
      const watching = near.filter((i) => SPECTATORS.test(plain(messages[i].text ?? '')) || POPCORN.test(messages[i].text ?? ''));
      const laughing = new Set(near.filter((i) => laughStrength(messages[i].text)).map((i) => messages[i].author)).size;

      const heat = Math.min(total, 12) * (0.6 + 0.8 * mutual) * density * pace;
      const score = heat + Math.min(turns - MIN_TURNS, 8) * 0.25 + Math.min(watching.length, 3) * 1.5;
      if (score < min) continue;

      const tally = {};
      for (const i of part) for (const s of signs[i].signs) tally[s] = (tally[s] ?? 0) + 1;
      found.push({
        people,
        from,
        to,
        key: strongest(messages, from, to, signs),
        score: Math.round(score * 10) / 10,
        level: score >= DEBATE_LEVELS.sure ? 'sure' : score >= DEBATE_LEVELS.likely ? 'likely' : 'maybe',
        signs: tally,
        turns,
        pace: Math.round(pace * 10) / 10,
        spectators: watching.length,
        laughs: laughing,
      });
    }
  }

  // Un même moment vu par plusieurs paires : on garde la plus nette.
  found.sort((a, b) => b.score - a.score || a.from - b.from);
  const kept = [];
  for (const d of found) if (!kept.some((k) => d.from <= k.to && k.from <= d.to)) kept.push(d);
  return kept;
}

// Phrase à faire deviner, de n'importe quel participant, juste avant l'échange compris : sa forme d'abord
// (l'auteur rit, phrase criée, assez de mots), puis les signes de désaccord. Les majuscules sont déjà dans la forme.
function strongest(messages, from, to, signs) {
  const value = (i) => pickScore(messages, i) + (signs[i].signs.some((s) => ['desaccord', 'ego', 'tension'].includes(s)) ? 1.1 : 0);
  let best = from;
  for (let i = Math.max(0, from - 1); i <= to; i++) if (value(i) > value(best)) best = i;
  return best;
}
