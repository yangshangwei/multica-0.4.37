import react from '../../../packages/views/node_modules/@vitejs/plugin-react/dist/index.js';
import tailwind from '../../../apps/web/node_modules/@tailwindcss/postcss/dist/index.mjs';
export default {
  root: new URL('.', import.meta.url).pathname,
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query', 'i18next', 'react-i18next'] },
  plugins: [react()],
  css: { postcss: { plugins: [tailwind()] } },
  build: { outDir: new URL('../../../output/playwright/collaboration-conversion-a/preview/', import.meta.url).pathname, emptyOutDir: true },
  server: { host: '127.0.0.1', port: 18749, strictPort: true, fs: { allow: [new URL('../../../', import.meta.url).pathname] } },
};
