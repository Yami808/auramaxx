import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En dev, l'interface tourne sur http://127.0.0.1:5180 et relaie les sockets vers le serveur Node.
const backend = `http://127.0.0.1:${process.env.PORT || 3010}`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true,
    proxy: {
      '/socket.io': { target: backend, ws: true },
      '/photo': { target: backend },
      '/video': { target: backend },
    },
  },
  test: {
    include: ['tests/**/*.test.js'],
  },
});
