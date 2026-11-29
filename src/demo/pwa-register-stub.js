// The demo build has no service worker; this stands in for vite-plugin-pwa's
// `virtual:pwa-register` so src/lib/sw-update.js resolves and does nothing.
export function registerSW() {
  return () => Promise.resolve();
}
