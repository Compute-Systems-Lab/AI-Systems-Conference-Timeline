import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Keeps public/ConferenceTimeline.md synchronized with the root
 * ConferenceTimeline.md file during dev and build without duplicating tracked data.
 */
function syncConferenceMarkdownPlugin(): Plugin {
  const rootMd = path.resolve(__dirname, 'ConferenceTimeline.md');
  const publicDir = path.resolve(__dirname, 'public');
  const publicMd = path.join(publicDir, 'ConferenceTimeline.md');

  const copyMd = () => {
    if (fs.existsSync(rootMd)) {
      fs.mkdirSync(publicDir, { recursive: true });
      fs.copyFileSync(rootMd, publicMd);
    }
  };

  return {
    name: 'sync-conference-markdown',
    buildStart() {
      copyMd();
    },
    configureServer(server) {
      copyMd();
      server.watcher.add(rootMd);
      server.watcher.on('change', (changedPath) => {
        if (path.resolve(changedPath) === rootMd) {
          copyMd();
          server.ws.send({ type: 'full-reload' });
        }
      });
    },
  };
}

export default defineConfig({
  base: '/AI-Systems-Conference-Timeline/',
  plugins: [react(), tailwindcss(), syncConferenceMarkdownPlugin()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
});
