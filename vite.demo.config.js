// Build of the try-it-without-an-account demo (demo.tunebox.net, hosted on
// Cloudflare, see wrangler.jsonc): the same app, entered through demo.html → src/demo/main.jsx,
// which swaps PocketBase for an in-page fake. No PWA plugin and no prerender.
//   npm run dev:demo     → http://localhost:5174
//   npm run build:demo   → dist-demo/
import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// SPA routing: every page navigation gets demo.html (not index.html).
const serveDemoHtml = {
  name: 'serve-demo-html',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const accept = req.headers.accept || '';
      if (req.method === 'GET' && accept.includes('text/html') && !/\.\w+$/.test(req.url.split('?')[0])) {
        req.url = '/demo.html';
      }
      next();
    });
  },
};

export default defineConfig({
  plugins: [preact(), tailwindcss(), serveDemoHtml],
  resolve: {
    alias: {
      'virtual:pwa-register': fileURLToPath(new URL('./src/demo/pwa-register-stub.js', import.meta.url)),
    },
  },
  server: { port: 5174 },
  build: {
    outDir: 'dist-demo',
    emptyOutDir: true,
    rollupOptions: { input: 'demo.html' },
  },
})
