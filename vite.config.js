import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Only for the build: the dev server needs inline scripts.
const contentSecurityPolicy = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    injectTo: 'head-prepend',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'self'; script-src 'self' blob: 'wasm-unsafe-eval'; connect-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'",
    },
  }],
};

/** Serves the TeX files byte for byte, as a plain file host does. Vite would unpack the .gz files on the way. */
function serveTex(root) {
  return (request, response, next) => {
    const path = decodeURIComponent(request.url.split('?')[0]);
    if (!path.startsWith('/tex/')) return next();
    const file = normalize(join(root, path));
    if (!file.startsWith(normalize(join(root, 'tex'))) || !existsSync(file) || !statSync(file).isFile()) {
      response.statusCode = 404;
      return response.end();
    }
    const { size } = statSync(file);
    const range = request.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const [start, end] = range ? [Number(range[1]), Math.min(size - 1, Number(range[2] || size - 1))] : [0, size - 1];
    const type = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' }[path.match(/\.\w+$/)?.[0]] ?? 'application/octet-stream';
    response.writeHead(range ? 206 : 200, {
      'Content-Type': type, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes',
      ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }),
    });
    if (request.method === 'HEAD') return response.end();
    return createReadStream(file, { start, end }).pipe(response);
  };
}

const texFiles = {
  name: 'tex-files',
  configureServer: (server) => { server.middlewares.use(serveTex('public')); },
  configurePreviewServer: (server) => { server.middlewares.use(serveTex('dist')); },
};

// Relative base: the build works at a domain root and under /latex-editor/.
export default defineConfig({
  base: './',
  // A missing package has to be a 404, not the start page.
  appType: 'mpa',
  resolve: { alias: { 'blake3-wasm/browser.js': fileURLToPath(new URL('src/tex/hash.js', import.meta.url)) } },
  plugins: [react(), contentSecurityPolicy, texFiles],
  server: { watch: { ignored: ['**/public/tex/**', '**/.runtime/**'] } },
  optimizeDeps: { exclude: ['@siglum/engine'], include: ['@siglum/filesystem', 'xzwasm'] },
  build: { chunkSizeWarningLimit: 1500 },
});
