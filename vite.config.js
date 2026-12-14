import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En dev, l'interface tourne sur http://127.0.0.1:5180 et relaie les sockets vers le serveur Node.
// Certains outils lancent l'interface avec PORT=5180, son propre port : on garde alors 3010, sinon elle se relaierait elle-même.
const WEB_PORT = 5180;
const serverPort = Number(process.env.PORT) === WEB_PORT ? 3010 : process.env.PORT || 3010;
const backend = `http://127.0.0.1:${serverPort}`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: WEB_PORT,
    strictPort: true,
    proxy: {
      '/socket.io': { target: backend, ws: true },
      '/api': { target: backend },
      '/photo': { target: backend },
      '/video': { target: backend },
      '/media': { target: backend },
    },
  },
  test: {
    include: ['tests/**/*.test.js'],
  },
});
