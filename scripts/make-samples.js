// Génère les exports d'exemple (conversations inventées) dans samples/.
// node scripts/make-samples.js
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { strToU8, zipSync } from 'fflate';
import { tinyMp4 } from './tiny-mp4.js';

const OUT = path.resolve(import.meta.dirname, '../samples');
fs.mkdirSync(OUT, { recursive: true });
const LRM = '\u200e';
const NNBSP = '\u202f';
const pad = (n) => String(n).padStart(2, '0');

// --- Petite image PNG unie (pour simuler les photos) ---------------------------------
function crc32(buf) {
  let c, crc = ~0;
  for (const b of buf) {
    c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}
function png(w, h, [r, g, b]) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3);
  const raw = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const shade = ((x >> 4) + (y >> 4)) % 2 ? 1 : 0.8;
      row[1 + x * 3] = r * shade; row[2 + x * 3] = g * shade; row[3 + x * 3] = b * shade;
    }
    raw.push(Buffer.from(row));
  }
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(raw))), chunk('IEND', Buffer.alloc(0)),
  ]));
}

// --- Conversation inventée « Les Coloc » ------------------------------------------------
// [jour, mois, heure, minute, seconde, auteur (null = système), texte]
const COLOC = [
  [9, 11, 19, 2, 0, null, 'SYS_CRYPTO'],
  [9, 11, 19, 2, 5, null, 'SYS_CREATE'],
  [9, 11, 19, 3, 0, null, 'SYS_ADD'],
  [9, 11, 19, 4, 12, 'Camille', 'Bienvenue dans le groupe officiel de la coloc 🏠'],
  [9, 11, 19, 5, 40, 'Théo', 'Qui a encore laissé une casserole de pâtes dans l\'évier depuis trois jours ?'],
  [9, 11, 19, 6, 2, 'Inès', 'pas moi'],
  [9, 11, 19, 6, 30, 'Hugo', 'Elle est pas sale elle est en train de mariner'],
  [9, 11, 19, 6, 41, 'Léa', 'MDRRR'],
  [9, 11, 19, 6, 55, 'Camille', 'jsjsjsjsj mais non hugo'],
  [9, 11, 19, 7, 20, 'Inès', 'ptdr la marinade de pâtes 💀'],
  [9, 11, 19, 9, 0, 'Théo', 'Je vous préviens je fais une réunion de coloc ce soir'],
  [9, 11, 21, 34, 0, 'Léa', 'Petit rappel : le chat du voisin n\'est PAS notre chat\net il ne doit PAS dormir dans le four'],
  [9, 11, 21, 34, 50, 'Hugo', 'Il avait froid'],
  [9, 11, 21, 35, 2, 'Camille', 'hahahahaha'],
  [9, 11, 21, 35, 10, 'Théo', 'jpp'],
  [9, 11, 21, 35, 30, 'Inès', '😂😂😂'],
  [10, 11, 8, 12, 0, 'Inès', 'MEDIA'],
  [10, 11, 8, 12, 30, 'Inès', 'Regardez ce que j\'ai trouvé dans le frigo ce matin'],
  [10, 11, 8, 14, 0, 'Hugo', 'C\'est mon expérience scientifique touchez pas'],
  [10, 11, 8, 14, 20, 'Léa', 'hdjskdhs je suis morte'],
  [10, 11, 8, 15, 0, 'Camille', 'DELETED'],
  [10, 11, 12, 0, 0, 'Théo', 'Quelqu\'un sait comment on règle la chaudière ? Il fait 12 degrés dans ma chambre EDITED'],
  [10, 11, 12, 3, 0, 'Camille', 'non'],
  [10, 11, 12, 4, 0, 'Léa', 'Mets un pull'],
  [10, 11, 18, 40, 0, 'Hugo', 'https://www.example.com/recette-pates-marinees'],
  [10, 11, 18, 41, 0, 'Inès', 'Arrête'],
  [11, 11, 23, 58, 0, 'Camille', 'Je viens de croiser Hugo dans le couloir il parlait tout seul à la plante verte'],
  [11, 11, 23, 58, 30, 'Hugo', 'On faisait le point sur sa semaine'],
  [11, 11, 23, 58, 40, 'Théo', 'sksksksk'],
  [11, 11, 23, 59, 1, 'Léa', 'ahahahah la plante elle a une meilleure vie sociale que nous'],
  [11, 11, 23, 59, 20, 'Inès', 'lol'],
  [12, 11, 9, 0, 0, null, 'SYS_LEFT'],
  [12, 11, 9, 1, 0, 'Camille', 'Courses ce soir : il manque du lait, des œufs, et de la dignité'],
  [12, 11, 9, 2, 0, 'Théo', 'Je m\'occupe du lait'],
];

const SYS = {
  android: {
    SYS_CRYPTO: 'Les messages et les appels sont chiffrés de bout en bout. Seuls les participants de cette discussion peuvent les lire, les écouter ou les partager. En savoir plus.',
    SYS_CREATE: 'Camille a créé le groupe « Les Coloc »',
    SYS_ADD: 'Camille a ajouté Théo, Inès, Hugo et Léa',
    SYS_LEFT: 'Hugo a changé le sujet de « Les Coloc » en « Les Coloc: saison 2 »',
  },
  iosEn: {
    SYS_CRYPTO: `Les Coloc: ${LRM}Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them.`,
    SYS_CREATE: `Les Coloc: ${LRM}Camille created group “Les Coloc”`,
    SYS_ADD: `Les Coloc: ${LRM}Camille added Théo, Inès, Hugo and Léa`,
    SYS_LEFT: `Hugo: ${LRM}Missed voice call`,
  },
};

function whatsAppText(style) {
  const lines = [];
  COLOC.forEach(([d, mo, h, mi, s, author, text], i) => {
    let header;
    if (style === 'android') header = `${pad(d)}/${pad(mo)}/2026 ${pad(h)}:${pad(mi)} - `;
    else if (style === 'iosEn') {
      const h12 = h % 12 || 12;
      header = `${LRM}[${mo}/${d}/26, ${h12}:${pad(mi)}:${pad(s)}${NNBSP}${h < 12 ? 'AM' : 'PM'}] `;
    } else header = `[${pad(d)}/${pad(mo)}/2026 ${pad(h)}:${pad(mi)}:${pad(s)}] `;

    if (!author) {
      const sys = style === 'android' ? SYS.android : SYS.iosEn;
      lines.push(header + sys[text]);
      return;
    }
    let body = text;
    if (text === 'MEDIA') {
      body = {
        android: '<Médias omis>',
        iosEn: `${LRM}image omitted`,
        iosFr: `${LRM}<joint : 00000017-PHOTO-2026-11-10-08-12-00.jpg>`,
      }[style];
    } else if (text === 'DELETED') {
      body = { android: 'Ce message a été supprimé', iosEn: `${LRM}This message was deleted.`, iosFr: `${LRM}Ce message a été supprimé.` }[style];
    } else if (text.endsWith(' EDITED')) {
      body = text.replace(' EDITED', style === 'iosEn' ? ` ${LRM}<This message was edited>` : ' <Ce message a été modifié>');
    }
    lines.push(`${header}${author}: ${body}`);
    if (style === 'iosFr' && i === 18) lines.push(`[10/11/2026 08:14:10] Hugo: ${LRM}<joint : 00000020-PHOTO-2026-11-10-08-14-10.jpg>`);
  });
  return lines.join(style === 'android' ? '\n' : '\r\n') + '\n';
}

fs.writeFileSync(path.join(OUT, 'whatsapp-android-fr.txt'), whatsAppText('android'));
fs.writeFileSync(path.join(OUT, 'whatsapp-ios-en.txt'), whatsAppText('iosEn'));
fs.writeFileSync(
  path.join(OUT, 'whatsapp-ios-fr-avec-medias.zip'),
  zipSync({
    '_chat.txt': strToU8(whatsAppText('iosFr')),
    '00000017-PHOTO-2026-11-10-08-12-00.jpg': png(320, 240, [90, 170, 120]),
    '00000020-PHOTO-2026-11-10-08-14-10.jpg': png(240, 320, [200, 120, 80]),
  }),
);

// --- Instagram : export « Télécharger vos informations » en JSON ------------------------
// Meta écrit l'UTF-8 comme du latin-1 puis échappe tout en \u00XX : on reproduit ce défaut.
const mojibake = (s) => Buffer.from(s, 'utf8').toString('latin1');
const metaJson = (obj) =>
  JSON.stringify(obj, (k, v) => (typeof v === 'string' ? mojibake(v) : v), 2).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

const T0 = Date.UTC(2026, 10, 20, 18, 0, 0);
const at = (min) => T0 + min * 60_000;
const DIR = 'your_instagram_activity/messages/inbox/lesgaleriens_1234567890';
const igMessages = [
  { sender_name: 'Zoé', timestamp_ms: at(0), content: 'Vous êtes prêts pour le week-end au camping ?', reactions: [] },
  { sender_name: 'Malik', timestamp_ms: at(1), content: 'J\'ai acheté une tente pour 2 on sera 5 ça va être convivial', reactions: [{ reaction: '😂', actor: 'Zoé' }, { reaction: '😂', actor: 'Noé' }, { reaction: '💀', actor: 'Jade' }] },
  { sender_name: 'Noé', timestamp_ms: at(2), content: 'ptdrrr', reactions: [] },
  { sender_name: 'Jade', timestamp_ms: at(3), content: 'qkdjqlsd malik non', reactions: [] },
  { sender_name: 'Zoé', timestamp_ms: at(5), content: 'Zoé a envoyé une pièce jointe.', photos: [{ uri: `${DIR}/photos/camping_1.jpg`, creation_timestamp: at(5) / 1000 }], reactions: [{ reaction: '❤', actor: 'Malik' }] },
  { sender_name: 'Malik', timestamp_ms: at(6), content: 'Malik a aimé un message', reactions: [] },
  { sender_name: 'Jade', timestamp_ms: at(20), content: 'Rappel : la dernière fois Noé a confondu le gaz et l\'anti-moustique', reactions: [{ reaction: '🤣', actor: 'Zoé' }, { reaction: '😂', actor: 'Malik' }, { reaction: '😂', actor: 'Jade' }] },
  { sender_name: 'Noé', timestamp_ms: at(21), content: 'Les moustiques ont jamais été aussi bien cuits', reactions: [] },
  { sender_name: 'Zoé', timestamp_ms: at(21.5), content: 'hahahahah', reactions: [] },
  { sender_name: 'Malik', timestamp_ms: at(40), content: 'Ce message a été retiré', is_unsent: true, reactions: [] },
  { sender_name: 'Jade', timestamp_ms: at(41), photos: [{ uri: `${DIR}/photos/tente_2.jpg`, creation_timestamp: at(41) / 1000 }, { uri: `${DIR}/photos/absente_3.jpg`, creation_timestamp: at(41) / 1000 }], reactions: [{ reaction: '😂', actor: 'Noé' }] },
  { sender_name: 'Noé', timestamp_ms: at(42), content: 'Noé a lancé un appel vidéo', call_duration: 120, reactions: [] },
  { sender_name: 'Zoé', timestamp_ms: at(60), content: 'Bon je ramène les chamallows et le ukulélé, pas de négociation', reactions: [{ reaction: '👍', actor: 'Jade' }] },
].reverse(); // Instagram liste du plus récent au plus ancien

const igParticipants = ['Zoé', 'Malik', 'Noé', 'Jade'].map((name) => ({ name }));
const igSplit = 7;
const igFiles = {
  [`${DIR}/message_1.json`]: metaJson({ participants: igParticipants, messages: igMessages.slice(0, igSplit), title: 'Les Galériens', is_still_participant: true, thread_path: 'inbox/lesgaleriens_1234567890', magic_words: [] }),
  [`${DIR}/message_2.json`]: metaJson({ participants: igParticipants, messages: igMessages.slice(igSplit), title: 'Les Galériens', is_still_participant: true, thread_path: 'inbox/lesgaleriens_1234567890', magic_words: [] }),
  'your_instagram_activity/messages/inbox/malik_987654321/message_1.json': metaJson({
    participants: [{ name: 'Malik' }, { name: 'Zoé' }],
    messages: [
      { sender_name: 'Malik', timestamp_ms: at(100), content: 'Tu crois qu\'ils ont remarqué pour la tente ?', reactions: [] },
      { sender_name: 'Zoé', timestamp_ms: at(99), content: 'Évidemment qu\'on a remarqué', reactions: [] },
    ],
    title: 'Malik',
    thread_path: 'inbox/malik_987654321',
  }),
};
fs.writeFileSync(
  path.join(OUT, 'instagram-export.zip'),
  zipSync({
    ...Object.fromEntries(Object.entries(igFiles).map(([k, v]) => [k, strToU8(v)])),
    [`${DIR}/photos/camping_1.jpg`]: png(400, 300, [70, 120, 200]),
    [`${DIR}/photos/tente_2.jpg`]: png(300, 400, [220, 190, 60]),
    'your_instagram_activity/personal_information/personal_information.json': strToU8('{"profile_user":[]}'),
  }),
);
fs.writeFileSync(path.join(OUT, 'instagram-message_1.json'), igFiles[`${DIR}/message_1.json`]);

// --- Messenger : export Facebook « Télécharger vos informations » en JSON ----------------
// Même lecteur qu'Instagram, mais : dossier your_facebook_activity/, champ « type » (Generic, Share,
// Subscribe, Unsubscribe, Call), photos dont l'uri commence par messages/ (sans le dossier racine),
// conversations aussi dans archived_threads/ et e2ee_cutover/, et gros exports coupés en plusieurs zips.
const FB = 'your_facebook_activity/messages';
const FB_THREAD = 'lafamillebelin_8765432109876543';
const fbAt = (min) => Date.UTC(2026, 11, 1, 19, 0, 0) + min * 60_000;
const fbMsg = (sender_name, min, content, extra = {}) => ({
  sender_name, timestamp_ms: fbAt(min), ...(content !== undefined ? { content } : {}),
  type: 'Generic', is_geoblocked_for_viewer: false, is_unsent_image_by_messenger_kid_parent: false, ...extra,
});
const fbPhoto = (name, min) => ({ uri: `messages/inbox/${FB_THREAD}/photos/${name}`, creation_timestamp: Math.round(fbAt(min) / 1000) });
const fbMessages = [
  fbMsg('Mamie Josette', 0, 'Mamie Josette a créé le groupe.', { type: 'Subscribe', users: [] }),
  fbMsg('Mamie Josette', 0.5, 'Mamie Josette a ajouté Kévin Belin au groupe.', { type: 'Subscribe', users: [{ name: 'Kévin Belin' }] }),
  fbMsg('Mamie Josette', 1, 'Coucou mes chéris, c\'est Mamie, j\'ai réussi à créer le groupe toute seule !!', { reactions: [{ reaction: '❤', actor: 'Hélène Belin' }] }),
  fbMsg('Kévin Belin', 2, 'Bravo mamie 👏', {}),
  fbMsg('Hélène Belin', 3, 'Qui s\'occupe de la bûche pour Noël cette année ?', {}),
  fbMsg('Kévin Belin', 4, 'Pas Thomas, on se souvient tous de la bûche au saumon', {
    reactions: [{ reaction: '😂', actor: 'Hélène Belin' }, { reaction: '😂', actor: 'Mamie Josette' }, { reaction: '😆', actor: 'Thomas Belin' }],
  }),
  fbMsg('Thomas Belin', 5, 'C\'était une bûche salée, c\'est un concept', {}),
  fbMsg('Hélène Belin', 6, 'mdrrr', {}),
  fbMsg('Thomas Belin', 10, 'Thomas Belin a envoyé une photo.', { photos: [fbPhoto('buche_1234567890.jpg', 10)], reactions: [{ reaction: '😂', actor: 'Kévin Belin' }] }),
  fbMsg('Mamie Josette', 11, 'Mamie Josette a réagi 😂 à votre message ', { reactions: [] }),
  fbMsg('Kévin Belin', 12, 'Kévin Belin a nommé le groupe La Famille Belin 🎄.', { reactions: [] }),
  fbMsg('Hélène Belin', 13, undefined, { photos: [fbPhoto('sapin_2345678901.jpg', 13), fbPhoto('guirlande_3456789012.jpg', 13)] }),
  fbMsg('Mamie Josette', 14, 'Il est magnifique ce sapin, il penche un peu à gauche comme ton père', { reactions: [{ reaction: '😂', actor: 'Thomas Belin' }] }),
  fbMsg('Kévin Belin', 15, undefined, { type: 'Call', call_duration: 0, content: 'Kévin Belin a manqué un appel vidéo.' }),
  fbMsg('Thomas Belin', 16, 'https://www.example.com/recette-buche-au-saumon', { type: 'Share', share: { link: 'https://www.example.com/recette-buche-au-saumon' } }),
  fbMsg('Hélène Belin', 17, 'Thomas non.', {}),
  fbMsg('Kévin Belin', 18, 'Vous avez retiré un message', { is_unsent: true }),
  fbMsg('Mamie Josette', 20, 'Bon c\'est moi qui fais la bûche, et Thomas apporte les chaises', {}),
  fbMsg('Thomas Belin', 21, 'Thomas Belin a quitté le groupe.', { type: 'Unsubscribe', users: [{ name: 'Thomas Belin' }] }),
].reverse(); // Messenger aussi liste du plus récent au plus ancien

const fbThread = (title, participants, messages, thread_path) =>
  metaJson({ participants: participants.map((name) => ({ name })), messages, title, is_still_participant: true, thread_path, magic_words: [], image: null, joinable_mode: { mode: 1, link: '' } });
const fbFamille = ['Mamie Josette', 'Hélène Belin', 'Kévin Belin', 'Thomas Belin'];
const fbSplit = 10;
// Partie 1 : les conversations ; partie 2 : les photos (comme quand Facebook coupe un gros export).
const fbPart1 = {
  [`${FB}/inbox/${FB_THREAD}/message_1.json`]: fbThread('La Famille Belin 🎄', fbFamille, fbMessages.slice(0, fbSplit), `inbox/${FB_THREAD}`),
  [`${FB}/inbox/${FB_THREAD}/message_2.json`]: fbThread('La Famille Belin 🎄', fbFamille, fbMessages.slice(fbSplit), `inbox/${FB_THREAD}`),
  [`${FB}/archived_threads/coralie_1111111111111111/message_1.json`]: fbThread('Coralie Dumas', ['Coralie Dumas', 'Kévin Belin'], [
    fbMsg('Kévin Belin', 31, 'Tu viens au réveillon ?'),
    fbMsg('Coralie Dumas', 30, 'Ça dépend, il y a une bûche au saumon ?'),
  ], 'archived_threads/coralie_1111111111111111'),
  [`${FB}/e2ee_cutover/hlnebelin_2222222222222222/message_1.json`]: fbThread('Hélène Belin', ['Hélène Belin', 'Kévin Belin'], [
    fbMsg('Kévin Belin', 41, 'Je crois que mamie a découvert les réactions'),
    fbMsg('Hélène Belin', 40, 'Elle met 😂 sur l\'annonce de l\'anniversaire de tonton', { reactions: [{ reaction: '😂', actor: 'Kévin Belin' }] }),
  ], 'e2ee_cutover/hlnebelin_2222222222222222'),
};
fs.writeFileSync(
  path.join(OUT, 'messenger-export-1.zip'),
  zipSync({
    ...Object.fromEntries(Object.entries(fbPart1).map(([k, v]) => [k, strToU8(v)])),
    'your_facebook_activity/messages/autofill_information.json': strToU8('{"autofill_information_v2":{}}'),
    'personal_information/profile_information/profile_information.json': strToU8('{"profile_v2":{"name":{"full_name":"K\\u00c3\\u00a9vin Belin"}}}'),
  }),
);
fs.writeFileSync(
  path.join(OUT, 'messenger-export-2.zip'),
  zipSync({
    [`${FB}/inbox/${FB_THREAD}/photos/buche_1234567890.jpg`]: png(400, 300, [150, 90, 60]),
    [`${FB}/inbox/${FB_THREAD}/photos/sapin_2345678901.jpg`]: png(300, 400, [40, 130, 70]),
    // guirlande_3456789012.jpg manque volontairement
  }),
);
fs.writeFileSync(path.join(OUT, 'messenger-message_1.json'), fbPart1[`${FB}/inbox/${FB_THREAD}/message_1.json`]);
// Ce qu'on obtient quand on oublie de choisir le format JSON
fs.writeFileSync(
  path.join(OUT, 'messenger-export-html.zip'),
  zipSync({
    [`${FB}/inbox/${FB_THREAD}/message_1.html`]: strToU8('<html><body><div>La Famille Belin</div></body></html>'),
    [`${FB}/inbox/${FB_THREAD}/photos/buche_1234567890.jpg`]: png(40, 30, [150, 90, 60]),
  }),
);

// --- « Week-end à Biarritz » avec photos (le .txt est écrit à la main dans samples/) --------
// Image PNG dessinée pixel par pixel : fn(x, y) -> [r, g, b]
function scene(w, h, fn) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = fn(x, y);
    const o = y * (1 + w * 3) + 1 + x * 3;
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
  }
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]));
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const noise = (x, y) => ((x * 73856093) ^ (y * 19349663)) % 17 - 8;

// Une « piscine » minuscule au milieu d'une pelouse
const piscine = scene(1600, 1200, (x, y) => {
  const inPool = x > 700 && x < 900 && y > 520 && y < 640;
  const edge = x > 680 && x < 920 && y > 500 && y < 660;
  if (inPool) return mix([60, 170, 220], [30, 110, 190], (y - 520) / 120).map((v) => v + noise(x, y));
  if (edge) return [225, 220, 205];
  return [70 + noise(x, y), 140 + noise(y, x), 60];
});
// Une planche à repasser posée dans le salon
const planche = scene(1200, 1600, (x, y) => {
  const cx = 600, top = 500, bottom = 820;
  const half = 160 + (y - top) * 0.15;
  const board = y > top && y < bottom && Math.abs(x - cx) < half && !(y < top + 80 && Math.abs(x - cx) > (y - top) * 2);
  const leg = y >= bottom && y < 1450 && (Math.abs(x - cx + (y - bottom) * 0.4) < 12 || Math.abs(x - cx - (y - bottom) * 0.4) < 12);
  if (board) return ((x >> 5) + (y >> 5)) % 2 ? [90, 120, 200] : [235, 235, 245];
  if (leg) return [150, 150, 155];
  return y > 1300 ? [150, 110, 80] : [230, 220, 200];
});
// Coucher de soleil sur la plage
const sunset = scene(1600, 1066, (x, y) => {
  const horizon = 600;
  const sun = (x - 800) ** 2 + (y - 540) ** 2 < 110 ** 2;
  if (sun && y < horizon) return [255, 220, 120];
  if (y < horizon) return mix([60, 40, 120], [250, 140, 80], y / horizon);
  if (y < 820) return mix([230, 120, 90], [40, 60, 110], (y - horizon) / 220).map((v) => v + noise(x, y));
  return [220 + noise(x, y), 190, 140];
});

// Vidéo de 2,4 s : une « planche de surf » qui avance sur les vagues puis bascule.
// Une position GPS inventée est rangée dans les métadonnées, comme sur un vrai téléphone :
// l'appli doit l'effacer avant l'envoi.
const surf = tinyMp4({
  width: 160,
  height: 96,
  fps: 5,
  location: '+43.4832-001.5586/',
  frames: Array.from({ length: 12 }, (_, t) => (x, y) => {
    const wave = 52 + Math.round(4 * Math.sin((x + t * 9) / 9));
    const bx = 20 + t * 10;
    const tilt = t > 7 ? (t - 7) * 3 : 0; // la chute
    const by = wave - 6 + tilt;
    const onBoard = x >= bx && x < bx + 26 && y >= by + Math.round(((x - bx) * tilt) / 26) && y < by + 4 + Math.round(((x - bx) * tilt) / 26);
    const rider = t <= 7 && x >= bx + 10 && x < bx + 16 && y >= by - 18 && y < by;
    if (rider) return [240, 200, 160];
    if (onBoard) return [250, 240, 90];
    if (y < wave) return mix([120, 190, 240], [200, 230, 250], y / wave);
    if (y < wave + 3) return [245, 250, 255];
    return mix([30, 120, 170], [10, 60, 110], (y - wave) / (96 - wave));
  }),
});

const BIARRITZ = 'Discussion WhatsApp avec Week-end à Biarritz';
const biarritzTxt = fs.readFileSync(path.join(OUT, `${BIARRITZ}.txt`), 'utf8')
  .replace('07/10/2026 19:30 - Julien: <Médias omis>', '07/10/2026 19:30 - Julien: IMG-20261007-WA0001.jpg (fichier joint)')
  .replace('17/10/2026 17:45 - Chloé: On est arrivés', '17/10/2026 17:44 - Chloé: IMG-20261017-WA0002.jpg (fichier joint)\n17/10/2026 17:45 - Chloé: On est arrivés')
  .replace('18/10/2026 14:20 - Julien: Le moniteur de surf', [
    '18/10/2026 14:17 - Karim: VID-20261018-WA0004.mp4 (fichier joint)',
    'La légende du surf en action',
    '18/10/2026 14:17 - Sarah: MDRRRRRRR',
    '18/10/2026 14:18 - Manon: ptdrrr il a tenu deux secondes',
    '18/10/2026 14:18 - Chloé: 😂😂😂',
    '18/10/2026 14:20 - Julien: Le moniteur de surf',
  ].join('\n'))
  .replace('18/10/2026 20:00 - Manon: Dernier soir', [
    '18/10/2026 19:58 - Manon: IMG-20261018-WA0003.jpg (fichier joint)',
    '18/10/2026 19:58 - Sarah: hahaha la photo de calendrier de La Poste',
    '18/10/2026 19:59 - Karim: mdrrr',
    '18/10/2026 19:59 - Lucas: 😂',
    '18/10/2026 20:00 - Manon: Dernier soir',
  ].join('\n'));
fs.writeFileSync(
  path.join(OUT, `${BIARRITZ}.zip`),
  zipSync({
    [`${BIARRITZ}.txt`]: strToU8(biarritzTxt),
    'IMG-20261007-WA0001.jpg': planche,
    'IMG-20261017-WA0002.jpg': piscine,
    'IMG-20261018-WA0003.jpg': sunset,
    'VID-20261018-WA0004.mp4': surf,
  }),
);

fs.writeFileSync(path.join(OUT, 'surf.mp4'), surf);

// --- Telegram Desktop : « Exporter l'historique » au format JSON (dossier ChatExport_…, ici zippé) --------
const TG = 'ChatExport_2026-12-12';
const TG_T0 = Date.UTC(2026, 11, 12, 18, 0, 0) / 1000;
const TG_IDS = { Nadia: 'user101', 'Bastien Roux': 'user102', Yanis: 'user103', Clara: 'user104' };
const NOT_INCLUDED = '(File not included. Change data exporting settings to download.)';
let tgId = 1;
const tgDate = (sec) => ({ date: new Date((TG_T0 + sec) * 1000).toISOString().slice(0, 19), date_unixtime: String(TG_T0 + sec) });
const tgText = (text) => ({ text, text_entities: (Array.isArray(text) ? text : [text]).filter(Boolean).map((x) => (typeof x === 'string' ? { type: 'plain', text: x } : x)) });
const tgMsg = (from, sec, text = '', extra = {}) => ({ id: tgId++, type: 'message', ...tgDate(sec), from, from_id: TG_IDS[from], ...extra, ...tgText(text) });
const tgReact = (emoji, names, count = names.length) => ({ type: 'emoji', count, emoji, recent: names.map((n) => ({ from: n, from_id: TG_IDS[n], date: tgDate(0).date })) });
const tgFile = (file, media_type, mime_type, extra = {}) => ({ file, file_name: file.split('/').pop(), file_size: 1000, media_type, mime_type, ...extra });
// Vocal factice : signature Ogg seule, sans son.
const oggHead = new Uint8Array(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(60)]));
const telegramJson = {
  name: 'Escape Game 🔐',
  type: 'private_supergroup',
  id: 1234567890,
  messages: [
    { id: tgId++, type: 'service', ...tgDate(0), actor: 'Nadia', actor_id: 'user101', action: 'create_group', title: 'Escape Game 🔐', members: Object.keys(TG_IDS), text: '', text_entities: [] },
    tgMsg('Nadia', 60, ['Rendez-vous samedi 20 h, ', { type: 'bold', text: 'soyez à l’heure' }, ' cette fois']),
    tgMsg('Bastien Roux', 95, 'La dernière fois on est restés enfermés parce que Yanis lisait le règlement', { reactions: [tgReact('😂', ['Nadia', 'Clara']), tgReact('🔥', ['Yanis'])] }),
    tgMsg('Yanis', 120, 'Il y avait 14 pages et personne ne les a lues'),
    tgMsg('Clara', 130, 'mdrrrr'),
    tgMsg('Nadia', 400, 'La seule photo de nous avant la panique', { photo: 'photos/photo_1@12-12-2026_19-06-40.jpg', photo_file_size: 1000, width: 400, height: 300, reactions: [tgReact('🤣', ['Clara'], 3)] }),
    tgMsg('Yanis', 420, 'ptdrr bastien a déjà peur'),
    tgMsg('Bastien Roux', 900, '', tgFile('video_files/surf.mp4', 'video_file', 'video/mp4', { duration_seconds: 2, width: 160, height: 96, reactions: [tgReact('😂', ['Nadia', 'Yanis'])] })),
    tgMsg('Clara', 915, 'MDRRR'),
    tgMsg('Yanis', 1500, '', tgFile('voice_messages/audio_1@12-12-2026_19-25-00.ogg', 'voice_message', 'audio/ogg', { duration_seconds: 4 })),
    tgMsg('Clara', 1520, '', tgFile('stickers/AnimatedSticker.tgs', 'sticker', 'application/x-tgsticker', { thumbnail: 'stickers/AnimatedSticker.tgs_thumb.jpg', thumbnail_file_size: 900, sticker_emoji: '😂', width: 512, height: 512 })),
    tgMsg('Nadia', 1600, '', tgFile('round_video_messages/file_1@12-12-2026_19-26-40.mp4', 'video_message', 'video/mp4', { duration_seconds: 2, width: 96, height: 96 })),
    tgMsg('Nadia', 1700, '', { file: NOT_INCLUDED, file_name: 'animation.gif.mp4', file_size: 1000, media_type: 'animation', mime_type: 'video/mp4' }),
    tgMsg('Yanis', 2000, '', { poll: { question: 'On y retourne ?', closed: false, total_voters: 0, answers: [] } }),
    tgMsg('Bastien Roux', 2400, 'J’ai retrouvé la clé de la salle 3 dans ma poche, je fais quoi'),
    tgMsg('Nadia', 2410, 'NON 😂😂😂'),
    tgMsg('Clara', 2420, 'je suis morte'),
    tgMsg('Yanis', 2460, 'C’était écrit page 9 de rendre la clé'),
    tgMsg('Nadia', 2470, 'ptdrrr'),
    tgMsg('Clara', 2480, 'hahahaha la page 9'),
  ],
};
const telegramFiles = {
  [`${TG}/result.json`]: strToU8(JSON.stringify(telegramJson, null, 1)),
  [`${TG}/photos/photo_1@12-12-2026_19-06-40.jpg`]: png(400, 300, [120, 100, 170]),
  [`${TG}/photos/photo_1@12-12-2026_19-06-40_thumb.jpg`]: png(40, 30, [120, 100, 170]),
  [`${TG}/video_files/surf.mp4`]: surf,
  [`${TG}/round_video_messages/file_1@12-12-2026_19-26-40.mp4`]: surf,
  [`${TG}/voice_messages/audio_1@12-12-2026_19-25-00.ogg`]: oggHead,
  [`${TG}/stickers/AnimatedSticker.tgs`]: new Uint8Array([0x1f, 0x8b]),
  [`${TG}/stickers/AnimatedSticker.tgs_thumb.jpg`]: png(128, 128, [250, 200, 60]),
};
fs.writeFileSync(path.join(OUT, 'telegram-export.zip'), zipSync(telegramFiles));
fs.writeFileSync(path.join(OUT, 'telegram-export-html.zip'), zipSync({ [`${TG}/messages.html`]: strToU8('<html><body>Escape Game</body></html>') }));

// --- Snapchat : « Mes données » avec JSON, données utilisateur, historique des Chats et médias de chat (en deux .zip) --------
const SC_T0 = Date.UTC(2026, 10, 3, 18, 0, 0);
const SC_GROUP = '5f1c2d3e-4a5b-5c6d-8e9f-0a1b2c3d4e5f';
const scMsg = (From, day, Content, { title = null, type = 'TEXT', ids = '', saved = true, sec = 0 } = {}) => {
  const at = SC_T0 + day * 86_400_000 + sec * 1000;
  return {
    From, 'Media Type': type, Created: `${new Date(at).toISOString().slice(0, 19).replace('T', ' ')} UTC`, Content,
    'Conversation Title': title, IsSender: From === 'lou.mrtn', 'Created(microseconds)': at, IsSaved: saved, 'Media IDs': ids,
  };
};
const SC_TITLE = { title: 'Les Rescapés du Ski ⛷️' };
const snapchatJson = {
  [SC_GROUP]: [
    scMsg('sachalebo', 0, 'J’ai dévalé la piste noire sur le dos, le moniteur m’a applaudi', SC_TITLE),
    scMsg('ines_vdl', 0, 'mdrrrr', { ...SC_TITLE, sec: 12 }),
    scMsg('lou.mrtn', 3, 'Qui a mis la raclette dans le sèche-chaussures', SC_TITLE),
    scMsg('tomtomski', 3, 'C’était pour gagner du temps, vous me remercierez', { ...SC_TITLE, sec: 40 }),
    scMsg('ines_vdl', 9, '', { ...SC_TITLE, type: 'MEDIA', ids: 'b~EiQSFWx1c2thZ2U | b~EiQSFWx1c2thZ2Y' }),
    scMsg('tomtomski', 15, '', { ...SC_TITLE, type: 'MEDIA', ids: 'b~EiQSFXZpZGVvMQ' }),
    scMsg('sachalebo', 15, '', { ...SC_TITLE, type: 'STATUSCONVERSATIONCAPTURESCREENSHOT' }),
    scMsg('ines_vdl', 21, 'Le télésiège s’est arrêté et Tom a commencé à faire son testament', SC_TITLE),
    scMsg('sachalebo', 28, 'je reviens dans deux minutes attendez moi', { ...SC_TITLE, saved: false }),
    scMsg('lou.mrtn', 30, 'On est interdits de fondue dans trois restaurants différents', SC_TITLE),
  ].reverse(),
  ines_vdl: [
    scMsg('ines_vdl', 5, 'J’ai dit je t’aime au livreur en raccrochant'),
    scMsg('lou.mrtn', 6, 'Le prof a lu mon message à toute la classe, avec l’accent'),
    scMsg('ines_vdl', 12, 'Mon chat a appelé les pompiers, longue histoire'),
  ].reverse(),
  tomtomski: [scMsg('tomtomski', 2, '', { type: 'MEDIA', ids: 'b~introuvable' })],
};
const scFriend = (Username, name) => ({ Username, 'Display Name': name, 'Creation Timestamp': '2024-01-01 00:00:00 UTC', Source: 'Added by Username' });
fs.writeFileSync(
  path.join(OUT, 'snapchat-export-1.zip'),
  zipSync({
    'index.html': strToU8('<html><body>My Data</body></html>'),
    'html/chat_history.html': strToU8('<html><body>Chat History</body></html>'),
    'json/chat_history.json': strToU8(JSON.stringify(snapchatJson, null, 1)),
    'json/snap_history.json': strToU8(JSON.stringify({ ines_vdl: [{ From: 'ines_vdl', 'Media Type': 'IMAGE', Created: '2026-11-03 18:00:00 UTC', 'Conversation Title': null, IsSender: false, 'Created(microseconds)': SC_T0 }] })),
    'json/friends.json': strToU8(JSON.stringify({ Friends: [scFriend('ines_vdl', 'Inès'), scFriend('tomtomski', 'Tom')], 'Deleted Friends': [] })),
    'json/account.json': strToU8(JSON.stringify({ 'Basic Information': { Username: 'lou.mrtn', Name: 'Lou' } })),
  }),
);
fs.writeFileSync(
  path.join(OUT, 'snapchat-export-2.zip'),
  zipSync({
    'chat_media/2026-11-12_b~EiQSFWx1c2thZ2U.png': png(300, 400, [90, 150, 210]),
    'chat_media/2026-11-12_b~EiQSFWx1c2thZ2Y.png': png(300, 400, [210, 120, 90]),
    'chat_media/2026-11-18_b~EiQSFXZpZGVvMQ.mp4': surf,
    'chat_media/2026-11-18_overlay~zip-0A1B2C3D.png': png(30, 40, [0, 0, 0]),
  }),
);
fs.writeFileSync(path.join(OUT, 'snapchat-export-html.zip'), zipSync({ 'index.html': strToU8('<html></html>'), 'html/chat_history.html': strToU8('<html></html>') }));

console.log('Exemples écrits dans', OUT);
