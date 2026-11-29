// The strip above the app that says this is the demo. Plain DOM, inserted
// before #app, so the app's components don't know about it.
export function mountBanner({ onReset }) {
  const bar = document.createElement('div');
  bar.className = 'theme-light bg-gray-900 text-white text-sm';
  bar.innerHTML = `
    <div class="max-w-5xl mx-auto px-4 py-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
      <span><strong class="font-semibold">TuneBox demo</strong><span class="text-gray-300"> · sample library, create account to build your own</span></span>
      <span class="flex items-center gap-4">
        <button type="button" data-reset class="text-gray-300 hover:text-white underline cursor-pointer">Reset demo</button>
        <a href="https://tunebox.net/" class="font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md px-3 py-1 no-underline">Sign up free</a>
      </span>
    </div>`;
  bar.querySelector('[data-reset]').addEventListener('click', () => {
    if (confirm('Start the demo over with the sample library?')) onReset();
  });
  document.body.insertBefore(bar, document.getElementById('app'));
}
