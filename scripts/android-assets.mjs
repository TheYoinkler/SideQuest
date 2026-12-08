// Copies the built phone app (dist/web/app) into the Android project's assets,
// so the APK runs the exact same app offline from file:///android_asset/www/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'dist/web/app');
const dst = path.join(root, 'android/app/src/main/assets/www');

if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error('dist/web/app is missing: run `npm run build` first.');
  process.exit(1);
}
fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(dst, { recursive: true });
fs.cpSync(src, dst, { recursive: true });
const files = fs.readdirSync(dst, { recursive: true }).length;
console.log(`copied ${files} files to android/app/src/main/assets/www`);
