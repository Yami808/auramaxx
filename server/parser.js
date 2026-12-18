// Lecture des messages Socket.IO, réglée pour le jeu. Par défaut, Socket.IO coupe la connexion au-delà de
// 10 pièces jointes par message : un lancement avec beaucoup de photos, stickers et vocaux n'arrivait jamais.
// En échange, le poids total d'un message est limité (maxHttpBufferSize ne limite que chaque pièce jointe).
import * as parser from 'socket.io-parser';

export const MAX_MESSAGE_BYTES = 30_000_000;

export function gameParser({ maxAttachments, maxBytes = MAX_MESSAGE_BYTES }) {
  class Decoder extends parser.Decoder {
    constructor() {
      super({ maxAttachments });
      this.bytes = 0;
    }
    add(data) {
      // Sur Cloudflare, engine.io-parser est pris dans sa version navigateur, qui donne un ArrayBuffer au lieu d'un Buffer.
      if (data instanceof ArrayBuffer) data = Buffer.from(data);
      // Un message commence par son texte, puis viennent ses pièces jointes.
      if (typeof data === 'string') this.bytes = 0;
      this.bytes += data?.byteLength ?? data?.length ?? 0;
      if (this.bytes > maxBytes) throw new Error('message trop lourd'); // Socket.IO ferme alors la connexion
      super.add(data);
    }
  }
  return { ...parser, Decoder };
}
