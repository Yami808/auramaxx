// Parseur des exports WhatsApp (.txt seul, ou .txt extrait du .zip « avec médias »).
// Gère Android (`10/12/2026 21:34 - Nom: message`) et iOS (`[10/12/2026 21:34:12] Nom: message`),
// en français et en anglais, en 12 h ou 24 h, avec les caractères invisibles d'origine.
import { indexFiles, isDisplayableImage, isPlayableVideo, kindOf, normalizeSpaces, sortAndNumber, stripInvisible } from './common.js';

const DATE = String.raw`(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),? (?:à |a las |um )?(\d{1,2})[:h.](\d{2})(?:[:.](\d{2}))?(?: ?([AaPp])\.? ?[Mm]\.?)?`;
const IOS_LINE = new RegExp(String.raw`^[\u200e\u200f]*\[${DATE}\] (.*)$`);
const ANDROID_LINE = new RegExp(String.raw`^[\u200e\u200f]*${DATE} [-–] (.*)$`);

const MEDIA_OMITTED = /^<(?:médias? omis|media omitted|fichier omis|multimédia omitido)>$/i;
const ANDROID_FILE = /^(.+?\.[a-z0-9]{2,5}) \((?:fichier joint|file attached|archivo adjunto)\)$/i;
// « <attached: 00000001-PHOTO-….jpg> » ou, dans les exports iOS récents en français, « < pièce jointe : 00000001-PHOTO-….jpg > ».
// La légende peut venir avant, sur la même ligne ou au-dessus : la pièce jointe termine alors le message.
const IOS_TAG = String.raw`<\s?(?:attached|joint|pièce jointe|adjunto)\s?:\s?([^<>\n]+?)\s?>`;
const IOS_FILE = new RegExp(String.raw`^${IOS_TAG}$`, 'i');
const IOS_FILE_AT_END = new RegExp(String.raw`(?:^|\s)${IOS_TAG}$`, 'i');
const IOS_OMITTED =
  /^(image|photo|video|vidéo|audio|sticker|autocollant|gif|document|contact card|carte de contact)\s+(?:omitted|omise?s?|absente?s?|manquante?s?|retirée?s?)$/i;
const OMITTED_KIND = { photo: 'image', vidéo: 'video', autocollant: 'sticker', gif: 'image', 'carte de contact': 'contact', 'contact card': 'contact' };

const DELETED =
  /^(?:this message was deleted|you deleted this message|ce message a été supprimé|vous avez supprimé ce message|null)\.?$/i;
const EDITED = /\s*<(?:this message was edited|ce message a été modifié)>\s*$/i;
const POLL = /^(?:poll|sondage)\s?:/i;
const SYSTEM =
  /chiffrés de bout en bout|end-to-end encrypted|a créé (?:le )?groupe|created (?:the )?group|a ajouté|\badded\b|a quitté|\bleft\b|a retiré|\bremoved\b|a changé (?:le sujet|l'icône|l’icône|la description|le nom|les paramètres|son numéro)|\bchanged (?:the |this )?(?:subject|group|description|icon|their phone)|code de sécurité|security code|a rejoint|\bjoined\b|messages éphémères|disappearing messages|vous avez été ajouté|you were added|\badmin\b|a épinglé|pinned a message/i;

// Une ligne d'en-tête ? Renvoie ses morceaux bruts (la date est interprétée plus tard).
function matchHeader(rawLine) {
  const line = normalizeSpaces(rawLine);
  const m = line.match(IOS_LINE) ?? line.match(ANDROID_LINE);
  if (!m) return null;
  const [, a, b, c, h, min, s, ampm, rest] = m;
  return { parts: [Number(a), Number(b), Number(c)], h: Number(h), min: Number(min), s: Number(s ?? 0), ampm: ampm?.toLowerCase(), rest, yearFirst: a.length === 4 };
}

// Jour/mois ou mois/jour ? On regarde toutes les dates de l'export.
function detectDayFirst(headers) {
  let dayFirst = 0;
  let monthFirst = 0;
  for (const { parts, yearFirst } of headers) {
    if (yearFirst) continue;
    if (parts[0] > 12) dayFirst++;
    if (parts[1] > 12) monthFirst++;
  }
  if (dayFirst || monthFirst) return dayFirst >= monthFirst;
  // Pas d'indice : l'anglais en 12 h est presque toujours américain (mois/jour).
  return !headers.some((x) => x.ampm);
}

function toTimestamp({ parts, h, min, s, ampm, yearFirst }, dayFirst) {
  let [y, mo, d] = yearFirst ? parts : dayFirst ? [parts[2], parts[1], parts[0]] : [parts[2], parts[0], parts[1]];
  if (y < 100) y += 2000;
  let hour = h;
  if (ampm === 'p' && hour < 12) hour += 12;
  if (ampm === 'a' && hour === 12) hour = 0;
  return new Date(y, mo - 1, d, hour, min, s).getTime();
}

const cleanName = (name) => stripInvisible(name).replace(/^~\s*/, '').trim();

// Sépare « Nom: message ». Renvoie null pour une ligne système.
function splitAuthor(rest) {
  const m = rest.match(/^([^:\n]{1,60}?): ([\s\S]*)$/) ?? rest.match(/^([^:\n]{1,60}?):$/);
  if (!m) return null;
  const author = cleanName(m[1]);
  if (!author || /["«»“”]/.test(author)) return null;
  return { author, body: m[2] ?? '' };
}

/**
 * @param {string} text contenu du .txt
 * @param {{ files?: string[] }} [options] chemins des fichiers présents dans le zip
 * @returns {{ platform: 'whatsapp', title: string|null, messages: object[] }}
 */
export function parseWhatsApp(text, { files = [] } = {}) {
  const fileIndex = indexFiles(files);
  const entries = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const header = matchHeader(line);
    if (header) entries.push({ header, lines: [header.rest] });
    else if (entries.length) entries.at(-1).lines.push(line);
  }

  const dayFirst = detectDayFirst(entries.map((e) => e.header));
  const messages = [];

  for (const { header, lines } of entries) {
    const raw = lines.join('\n');
    const split = splitAuthor(raw);
    if (!split) continue; // message système Android (sans « Nom: »)
    const { author } = split;
    let body = split.body;

    // iOS place un U+200E devant les pièces jointes et les messages système.
    const marked = /^[\u200e\u200f]/.test(body);
    body = stripInvisible(body).replace(EDITED, '').trim();
    const [first, ...others] = body.split('\n');
    const firstLine = normalizeSpaces(first).trim();

    if (DELETED.test(body) || POLL.test(body)) continue;
    if (/["«»“”]/.test(author) || SYSTEM.test(author)) continue;

    const message = { author, timestamp: toTimestamp(header, dayFirst), text: body, reactions: [] };

    let name = null;
    let omitted = null;
    if (MEDIA_OMITTED.test(firstLine)) omitted = 'unknown';
    else if (IOS_OMITTED.test(firstLine)) {
      const word = firstLine.match(IOS_OMITTED)[1].toLowerCase();
      omitted = OMITTED_KIND[word] ?? word;
    } else name = firstLine.match(ANDROID_FILE)?.[1] ?? firstLine.match(IOS_FILE)?.[1] ?? null;

    // Légende puis pièce jointe : « Into barbecue ? < pièce jointe : 00050374-PHOTO-….jpg > »
    let caption = others.join('\n').trim();
    if (!omitted && !name) {
      const end = normalizeSpaces(body).match(IOS_FILE_AT_END);
      if (end) {
        name = end[1];
        caption = body.slice(0, end.index).trim();
      }
    }

    if (omitted) {
      message.attachment = { name: null, kind: omitted, missing: true };
      message.text = others.join('\n').trim();
    } else if (name) {
      const path = fileIndex.get(name.trim().toLowerCase()) ?? null;
      const kind = kindOf(name);
      message.attachment = { name: name.trim(), kind, missing: !path };
      if (path && kind === 'image' && isDisplayableImage(name)) message.photo = path;
      if (path && kind === 'video' && isPlayableVideo(name)) message.video = path;
      message.text = caption;
    } else if (marked) {
      continue; // message système iOS (chiffrement, ajouts, appels…)
    }

    messages.push(message);
  }

  return { platform: 'whatsapp', title: null, messages: sortAndNumber(messages) };
}

// Le texte ressemble-t-il à un export WhatsApp ? (nombre de lignes d'en-tête reconnues)
export function whatsAppScore(text) {
  let n = 0;
  for (const line of text.slice(0, 20000).split('\n')) if (matchHeader(line.replace(/\r$/, ''))) n++;
  return n;
}
