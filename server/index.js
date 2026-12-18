// Serveur Node : développement local et Render. Version Cloudflare : worker.js.
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { SOCKET_OPTIONS, setupApp } from './app.js';
import { loadEnv } from './env.js';
import { mediaLimit, registerRoomHandlers } from './rooms.js';
import { siteUrl } from './seo.js';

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
const server = http.createServer(app);
const io = new Server(server, SOCKET_OPTIONS);
// Derrière le proxy de Render (variable RENDER posée automatiquement) ou si TRUST_PROXY=1 :
// l'adresse du client est lue dans l'en-tête du proxy pour les limites de débit (voir clientAddress).
const trustProxy = process.env.RENDER ? 'render' : process.env.TRUST_PROXY === '1';
const roomHandlers = registerRoomHandlers(io, { maxMediaBytes: media.bytes, trustProxy });

// En production (npm run build && npm start), le serveur sert aussi l'interface.
const dist = path.join(root, 'dist');
const built = fs.existsSync(dist);
setupApp(app, {
  roomHandlers,
  env: process.env,
  trustProxy,
  html: built ? fs.readFileSync(path.join(dist, 'index.html'), 'utf8') : null,
  assets: built ? express.static(dist, { index: false }) : null,
  site: siteUrl(process.env),
});

server.listen(PORT, HOST, () =>
  console.log(`guesswho server on http://${HOST}:${PORT} (médias : ${Math.round(media.bytes / 1024 / 1024)} Mo max)`),
);
