import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Paths from this file, not from the folder Vite was started in.
  const webDir = fileURLToPath(new URL('.', import.meta.url));
  const rootDir = resolve(webDir, '../..');
  // Priority: real environment variables (Docker ARG / ENV, shell) >
  // apps/web/.env > the repo-root .env shared with the server.
  const webEnv = loadEnv(mode, webDir, 'VITE_');
  const rootEnv = loadEnv(mode, rootDir, 'VITE_');
  Object.entries(rootEnv).forEach(([key, value]) => {
    if (!(key in webEnv)) process.env[key] = value;
  });
  const processEnv = { ...rootEnv, ...webEnv };

  return {
    envDir: webDir,
    plugins: [tailwindcss(), react({ include: /\.[jt]sx?$/ })],
    preview: {
      allowedHosts: ['football.b4f.site'],
    },
    define: {
      'process.env': processEnv,
    },
  };
});
