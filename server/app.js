// Application commune aux deux hébergements : serveur Node (index.js) et Cloudflare (worker.js).
import express from 'express';
import { discordConfig, registerDiscord } from './discord.js';
import { sendBuffer } from './media.js';
import { MAX_MESSAGE_BYTES, gameParser } from './parser.js';
import { MAX_ATTACHMENTS } from './rooms.js';
import { registerPages } from './seo.js';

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

export const SOCKET_OPTIONS = {
  // Plus gros message accepté : le lancement (textes, 15 photos de 450 Ko, 5 stickers de 500 Ko, 3 vocaux de 300 Ko,
  // et pour le contexte 20 photos de 160 Ko, 20 stickers de 80 Ko, 10 vocaux de 300 Ko et 4 GIF ou vidéos de 1 Mo)
  // ou une vidéo de 5 Mo, envoyée seule (game:video). En repli HTTP (long polling), le binaire passe en base64 (+33 %).
  maxHttpBufferSize: MAX_MESSAGE_BYTES,
  parser: gameParser({ maxAttachments: MAX_ATTACHMENTS }),
  allowRequest: (req, cb) => cb(null, sameOrigin(req)),
};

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

/**
 * Remplit `app` : médias des manches, relais Discord, pages.
 * `html` : index.html du build (null en développement, où Vite sert l'interface) ; `assets` : middleware des fichiers du build.
 */
export function setupApp(app, { roomHandlers, env, trustProxy, html = null, assets = null, site }) {
  app.disable('x-powered-by');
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
  registerDiscord(app, discordConfig(env), { trustProxy });

  if (assets) app.use(assets);
  if (html) registerPages(app, html, site);

  app.use((err, req, res, _next) => {
    console.error('[http]', err.message);
    res.status(500).send('Erreur serveur');
  });
}
