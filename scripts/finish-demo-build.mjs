// Post-build step of `npm run build:demo`: turn dist-demo/ into a site for
// demo.tunebox.net (Cloudflare Pages). demo.html becomes index.html (Pages
// serves it for every unknown path, which is the SPA fallback), and files
// that belong only to tunebox.net are dropped: its CNAME, sitemap, the
// standalone tune-collection pages and the PWA manifest.
import { readdirSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist-demo';

renameSync(join(dist, 'demo.html'), join(dist, 'index.html'));

const drop = ['CNAME', 'sitemap.xml', 'robots.txt', 'manifest.json', 'tune-index', 'collections'];
// every standalone tune-index page is a folder holding tunes-abc.json
for (const entry of readdirSync(dist, { withFileTypes: true })) {
  if (entry.isDirectory() && existsSync(join(dist, entry.name, 'tunes-abc.json'))) drop.push(entry.name);
}
for (const name of drop) rmSync(join(dist, name), { recursive: true, force: true });

writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log(`demo build ready in ${dist}/ (dropped: ${drop.join(', ')})`);
