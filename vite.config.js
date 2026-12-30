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
      content: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; worker-src 'self'; object-src 'none'; base-uri 'none';",
    },
  }],
};

// Relative base: the build works at a domain root and under /latex-editor/.
export default defineConfig({
  base: './',
  plugins: [react(), contentSecurityPolicy],
  build: { chunkSizeWarningLimit: 900 },
});
