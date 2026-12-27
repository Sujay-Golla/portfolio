import { defineConfig } from 'astro/config';

// SITE_URL and BASE_PATH are set by the deploy workflow. Neither is needed locally.
export default defineConfig({
  site: process.env.SITE_URL || 'https://sujay-golla.github.io',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  // The admin page blocks inline scripts, so always emit script files.
  vite: { build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 900 } },
});
