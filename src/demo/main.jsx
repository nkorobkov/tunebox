// Entry point of the demo build (demo.html, `npm run build:demo`), served at
// demo.tunebox.net. It wraps the unchanged app: install the in-page fake
// PocketBase first, then load the real entry point.
// The stylesheet main.jsx imports, linked statically: as a dependency of the
// dynamically imported entry it was never fetched in the production build.
import '../index.css';
import { installDemo, resetDemo } from './fake-pb';
import { mountBanner } from './banner';

installDemo();
mountBanner({
  onReset: () => { resetDemo(); location.assign('/'); },
});

// Dynamic imports: the app's PocketBase client reads the (demo) session from
// localStorage when its module loads, so it has to load after installDemo().
import('../main.jsx').then(async () => {
  const { pb } = await import('../lib/pb');
  // "Log out" in the demo leaves the demo for the real site.
  pb.authStore.onChange((token) => {
    if (!token) location.assign('https://tunebox.net/');
  });
});
