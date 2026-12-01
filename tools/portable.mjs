// Produce a self-contained game that can be opened directly from disk.
import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';

const result = await build({
  build: { write: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
const assets = result.output;
const entry = assets.find((asset) => asset.type === 'chunk' && asset.isEntry);
const worker = assets.find((asset) => asset.fileName.includes('/worker-'));
const css = assets.find((asset) => asset.fileName.endsWith('.css'));
const html = assets.find((asset) => asset.fileName === 'index.html');
if (!entry || !worker || !css || !html) throw Error('Incomplete production build');
const earth = (await readFile(new URL('../public/earth/earth.png', import.meta.url))).toString('base64');
const workerURL =
  'URL.createObjectURL(new Blob([' + JSON.stringify(String(worker.source)) + '],{type:"text/javascript"}))';
let script = entry.code.replace(
  /new URL\(""\+new URL\("worker-[^"]+",import.meta.url\).href,import.meta.url\)/,
  () => workerURL,
);
script = script.replace(
  '],{type:"text/javascript"})),{type:"module"}',
  '],{type:"text/javascript"})),{type:"classic"}',
);
if (script === entry.code) throw Error('Worker was not embedded');
script = script.replace('"./earth/earth.png"', () => JSON.stringify('data:image/png;base64,' + earth));
if (!script.includes(earth)) throw Error('Terrain was not embedded');
const page = String(html.source)
  .replace(/<script type="module"[^>]*src=[^>]*><\/script>/, '')
  .replace(
    /<link rel="stylesheet"[^>]*href="[^"]*assets\/[^"]*"[^>]*>/,
    () => '<style>' + css.source + '</style>',
  )
  .replace(/<link[^>]+https:\/\/fonts\.[^>]+>/g, '')
  .replace(
    '</body>',
    () => '<script type="module">' + script.replace(/<\/script/gi, '<\\/script') + '</script></body>',
  );
await writeFile(process.argv[2] || 'Chronicle.html', page);
