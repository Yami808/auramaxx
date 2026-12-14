import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { discordConfig, registerDiscord } from './discord.js';
import { loadEnv } from './env.js';
import { sendBuffer } from './media.js';
import { MAX_MESSAGE_BYTES, gameParser } from './parser.js';
import { MAX_ATTACHMENTS, mediaLimit, registerRoomHandlers } from './rooms.js';
import { registerPages, siteUrl } from './seo.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnv(path.join(root, '.env'));

const PORT = Number(process.env.PORT || 3010);
// En local on n'écoute que sur 127.0.0.1 ; chez l'hébergeur HOST=0.0.0.0.
const HOST = process.env.HOST || '127.0.0.1';
// Mémoire maximale des photos et vidéos, en Mo, tous salons confondus (200 par défaut).
// À régler selon la RAM de l'instance : environ (RAM − 150 Mo) × 0,6.
const media = mediaLimit(process.env.MAX_MEDIA_MB);
if (media.warning) console.warn(media.warning);

const app = express();
app.disable('x-powered-by');
const server = http.createServer(app);

// Refuse les connexions socket venant d'un autre site : l'origine de la page doit correspondre à l'hôte contacté.
const sameOrigin = (req) => {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
};
const io = new Server(server, {
  // Plus gros message accepté : le lancement (textes, 15 photos de 450 Ko, 5 stickers de 500 Ko, 3 vocaux de 300 Ko,
  // et pour le contexte 20 photos de 160 Ko, 20 stickers de 80 Ko, 10 vocaux de 300 Ko et 4 GIF ou vidéos de 1 Mo)
  // ou une vidéo de 5 Mo, envoyée seule (game:video). En repli HTTP (long polling), le binaire passe en base64 (+33 %).
  maxHttpBufferSize: MAX_MESSAGE_BYTES,
  parser: gameParser({ maxAttachments: MAX_ATTACHMENTS }),
  allowRequest: (req, cb) => cb(null, sameOrigin(req)),
});
// Derrière le proxy de Render (variable RENDER posée automatiquement) ou si TRUST_PROXY=1 :
// l'adresse du client est lue dans l'en-tête du proxy pour les limites de débit (voir clientAddress).
const trustProxy = process.env.RENDER ? 'render' : process.env.TRUST_PROXY === '1';
const roomHandlers = registerRoomHandlers(io, { maxMediaBytes: media.bytes, trustProxy });

// Aucune ressource externe : tout vient du site lui-même (blob: pour les aperçus de photos et vidéos de l'hôte).
// Seule exception, le lecteur d'Instagram (iframe), chargé quand une manche montre un réel.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  'frame-src https://www.instagram.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': CSP,
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  });
  next();
});

// Photos et vidéos des manches : en mémoire uniquement, jamais mises en cache.
app.get('/photo/:code/:key', (req, res) => {
  const photo = roomHandlers.getPhoto(String(req.params.code), String(req.params.key));
  if (!photo) return res.status(404).end();
  sendBuffer(req, res, photo, 'image/jpeg');
});
// Les requêtes Range sont nécessaires : Safari ne lit pas une vidéo servie d'un seul bloc.
app.get('/video/:code/:key', (req, res) => {
  const video = roomHandlers.getVideo(String(req.params.code), String(req.params.key));
  if (!video) return res.status(404).end();
  sendBuffer(req, res, video, 'video/mp4');
});

// Stickers et vocaux des manches, et médias des messages autour (stickers, vocaux, GIF, vidéos courtes).
app.get('/media/:code/:key', (req, res) => {
  const media = roomHandlers.getContextMedia(String(req.params.code), String(req.params.key));
  if (!media) return res.status(404).end();
  sendBuffer(req, res, media.data, media.type);
});

// Import depuis Discord (bot), proposé seulement si ses trois clés sont renseignées.
registerDiscord(app, discordConfig(process.env), { trustProxy });

// En production (npm run build && npm start), le serveur sert aussi l'interface.
const dist = path.join(root, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false }));
  registerPages(app, fs.readFileSync(path.join(dist, 'index.html'), 'utf8'), siteUrl(process.env));
}

app.use((err, req, res, _next) => {
  console.error('[http]', err.message);
  res.status(500).send('Erreur serveur');
});

server.listen(PORT, HOST, () =>
  console.log(`auramaxx server on http://${HOST}:${PORT} (médias : ${Math.round(media.bytes / 1024 / 1024)} Mo max)`),
);
