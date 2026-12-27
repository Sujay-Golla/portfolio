import { readdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'astro/config';

// Writes a zipped copy beside every model, because GitHub Pages sends that kind of file as it is. See src/scripts/files.js.
const zipModels = {
  name: 'zip-models',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const models = new URL('models/', dir);
      for (const f of await readdir(models)) if (f.endsWith('.glb')) await writeFile(new URL(`${f}z`, models), gzipSync(await readFile(new URL(f, models)), { level: 9 }));
    },
  },
};

// SITE_URL and BASE_PATH are set by the deploy workflow. Neither is needed locally.
export default defineConfig({
  site: process.env.SITE_URL || 'https://sujay-golla.github.io',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  integrations: [zipModels],
  // The admin page blocks inline scripts, so always emit script files.
  vite: { build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 900 } },
});
