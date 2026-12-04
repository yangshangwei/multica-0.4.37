import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';

const root = dirname(fileURLToPath(import.meta.url));
let repo = root;
while (!existsSync(resolve(repo, 'package.json')) || JSON.parse(readFileSync(resolve(repo, 'package.json'), 'utf8')).name !== 'multica') {
  const parent = dirname(repo);
  if (parent === repo) throw new Error('Multica checkout not found');
  repo = parent;
}
const req = createRequire(resolve(repo, 'apps/desktop/package.json'));
const { createServer } = await import(req.resolve('vite'));
const { default: react } = await import(req.resolve('@vitejs/plugin-react'));
const { default: tailwindcss } = await import(req.resolve('@tailwindcss/vite'));
const server = await createServer({
  configFile: false, root, plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@preview-repo': repo,
      '@multica/ui/i18n-types': resolve(repo, 'packages/ui/types/i18next.ts'),
      '@multica/core': resolve(repo, 'packages/core'),
      '@multica/ui': resolve(repo, 'packages/ui'),
      'react-dom/client': req.resolve('react-dom/client'),
      'react-dom': dirname(req.resolve('react-dom/package.json')),
      'react': dirname(req.resolve('react/package.json')),
      '@tanstack/react-query': dirname(req.resolve('@tanstack/react-query/package.json')),
      'lucide-react': dirname(req.resolve('lucide-react/package.json')),
    },
    dedupe: ['react', 'react-dom', '@tanstack/react-query'],
  },
  server: { host: '127.0.0.1', port: 55539, strictPort: true, fs: { allow: [repo] } },
});
await server.listen();
server.printUrls();
