// Builds the web demo (dist/duo): the hub console and the phone app side by side in one page,
// both talking to a hub engine that runs in the page. Run `npm run build` first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = (p) => path.join(root, p);
const out = r('dist/duo');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const common = { bundle: true, minify: true, target: ['es2019'], format: 'iife', legalComments: 'none', logLevel: 'warning' };
await build({ ...common, entryPoints: [r('src/duo/page.js')], outfile: path.join(out, 'duo.js') });
await build({ ...common, entryPoints: [r('src/duo/shim.js')], outfile: path.join(out, 'shim.js') });
// Fonts load from the @fontsource packages on jsDelivr instead of being shipped with the page.
const cdnFont = (css) => css.replace(/url\((?:\.\.\/)?(?:app\/)?fonts\/((inter|space-grotesk)-latin-\d+-normal\.woff2)\)/g, (m, file, fam) => `url(https://cdn.jsdelivr.net/npm/@fontsource/${fam}@5.3.1/files/${file})`);
fs.writeFileSync(path.join(out, 'index.html'), cdnFont(fs.readFileSync(r('src/duo/index.html'), 'utf8')));

// Each app gets a duo.html: its own index.html with the shim loaded before the app.
for (const name of ['admin', 'app']) {
  const dst = path.join(out, name);
  fs.cpSync(r(`dist/web/${name}`), dst, { recursive: true });
  fs.rmSync(path.join(dst, 'manifest.webmanifest'), { force: true });
  fs.rmSync(path.join(dst, 'fonts'), { recursive: true, force: true });
  const cssFile = path.join(dst, name + '.css');
  fs.writeFileSync(cssFile, cdnFont(fs.readFileSync(cssFile, 'utf8')));
  let html = fs.readFileSync(path.join(dst, 'index.html'), 'utf8');
  html = html.replace(/<link rel="manifest"[^>]*>\n?/, '');
  html = html.replace('<script src=', '<script src="../shim.js"></script>\n<script src=');
  fs.writeFileSync(path.join(dst, 'duo.html'), html);
  fs.rmSync(path.join(dst, 'index.html'));
}
const files = fs.readdirSync(out, { recursive: true }).filter((f) => fs.statSync(path.join(out, f)).isFile());
const kb = files.reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0) / 1024;
console.log(`built dist/duo: ${files.length} files, ${kb.toFixed(0)} KB`);
