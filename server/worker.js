// Version Cloudflare (wrangler.jsonc). Les fichiers du build sont servis directement par Cloudflare ; tout le reste va à un
// seul Durable Object, qui garde les salons en mémoire comme le serveur Node. Un seul : il tient dans l'offre gratuite
// même actif jour et nuit, alors qu'un objet par salon compterait chacun son temps.
import { DurableObject } from 'cloudflare:workers';
import { handleAsNodeRequest } from 'cloudflare:node';
import express from 'express';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { Server } from 'socket.io';
import { SOCKET_OPTIONS, setupApp } from './app.js';
import { mediaLimit, registerRoomHandlers } from './rooms.js';

const PORT = 3010; // n'ouvre aucun port : sert seulement à retrouver le serveur dans handleAsNodeRequest

// WebSocket de Cloudflare, présenté à Socket.IO comme ceux du module « ws ».
class SocketAdapter extends EventEmitter {
  constructor(ws) {
    super();
    this.ws = ws;
    ws.binaryType = 'arraybuffer';
    ws.accept();
    ws.addEventListener('message', ({ data }) => (typeof data === 'string' ? this.emit('message', data, false) : this.emit('message', Buffer.from(data), true)));
    ws.addEventListener('close', ({ code, reason }) => this.closed(code, reason));
    ws.addEventListener('error', () => this.closed(1006, ''));
  }
  closed(code, reason) {
    if (this.done) return;
    this.done = true;
    this.emit('close', code, reason);
  }
  send(data, cb) {
    let error;
    try {
      this.ws.send(data);
    } catch (e) {
      error = e;
    }
    queueMicrotask(() => cb?.(error));
  }
  close() {
    try {
      this.ws.close(1000);
    } catch {
      // déjà fermé
    }
    queueMicrotask(() => this.closed(1000, ''));
  }
}

// Socket.IO a vérifié la demande (origine…) : on lui donne le WebSocket préparé par fetch().
class WsEngine {
  handleUpgrade(req, _socket, _head, done) {
    done(req.accept());
  }
  close() {}
}

export class Game extends DurableObject {
  async start(origin) {
    const index = await this.env.ASSETS.fetch(new URL('/index.html', origin));
    if (!index.ok) throw new Error(`index.html introuvable (${index.status}) : lancer npm run build`);
    const html = await index.text();
    const media = mediaLimit(this.env.MAX_MEDIA_MB);
    if (media.warning) console.warn(media.warning);

    const { protocol } = new URL(origin);
    const app = express();
    const server = http.createServer(app);
    this.io = new Server(server, { ...SOCKET_OPTIONS, transports: ['websocket'], serveClient: false, wsEngine: WsEngine });
    const trustProxy = 'render'; // même en-tête que sur Render : CF-Connecting-IP, posé par Cloudflare
    const roomHandlers = registerRoomHandlers(this.io, { maxMediaBytes: media.bytes, trustProxy });
    setupApp(app, { roomHandlers, env: this.env, trustProxy, html, site: this.env.SITE_URL || ((req) => `${protocol}//${req.headers.host}`) });
    server.listen(PORT);
  }

  async fetch(request) {
    const url = new URL(request.url);
    this.ready ??= this.start(url.origin).catch((e) => {
      this.ready = null; // nouvel essai à la prochaine visite
      throw e;
    });
    await this.ready;
    if (url.pathname.startsWith('/socket.io/') && request.headers.get('upgrade')?.toLowerCase() === 'websocket') return this.upgrade(request, url);
    return handleAsNodeRequest(PORT, request);
  }

  upgrade(request, url) {
    return new Promise((resolve) => {
      const address = request.headers.get('cf-connecting-ip') ?? '';
      const req = {
        url: url.pathname + url.search,
        method: request.method,
        headers: Object.fromEntries(request.headers),
        connection: { remoteAddress: address, encrypted: url.protocol === 'https:' },
        accept() {
          const { 0: client, 1: server } = new WebSocketPair();
          resolve(new Response(null, { status: 101, webSocket: client }));
          return new SocketAdapter(server);
        },
      };
      // Refus de Socket.IO : il ferme la connexion d'origine, qui n'existe pas ici ; on répond à sa place.
      const socket = Object.assign(new EventEmitter(), { writable: false, destroy: () => resolve(new Response(null, { status: 403 })) });
      this.io.engine.handleUpgrade(req, socket, Buffer.alloc(0));
    });
  }
}

export default {
  fetch(request, env) {
    // Salons hébergés dans l'Union européenne, comme l'annoncent les mentions légales.
    // Le simulateur local (cf:dev, variable LOCAL) ne connaît pas cette restriction.
    const games = env.LOCAL ? env.GAME : env.GAME.jurisdiction('eu');
    return games.get(games.idFromName('main')).fetch(request);
  },
};
