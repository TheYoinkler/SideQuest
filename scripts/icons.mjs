// Renders the SideQuest logo into the Android launcher icons and the desktop app icon.
// Needs rsvg-convert (librsvg) and ImageMagick's `convert` for the .ico file.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIME = '#C6F432';
const INK = '#0D0E17';

const mark = (fg) => `
  <path d="M17 47 C 17 35, 32 40, 32 30 S 42 21, 44 21" fill="none" stroke="${fg}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="0.01 8.2"/>
  <circle cx="17" cy="47" r="5" fill="${fg}"/>
  <path d="M44 14 V 33" stroke="${fg}" stroke-width="4" stroke-linecap="round"/>
  <path d="M45.5 13.5 H 55 L 51.6 18.7 L 55 23.9 H 45.5 Z" fill="${fg}"/>`;

const svgs = {
  square: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 70 70"><rect width="64" height="64" rx="16" fill="${LIME}"/>${mark(INK)}</svg>`,
  round: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68"><circle cx="32" cy="32" r="32" fill="${LIME}"/>${mark(INK)}</svg>`,
  // Adaptive icon foreground: 108dp canvas, the logo's 64 units span the middle 72dp.
  foreground: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 96 96">${mark(INK)}</svg>`,
  desktop: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68"><rect width="64" height="64" rx="16" fill="${LIME}"/>${mark(INK)}</svg>`,
};

const tmp = fs.mkdtempSync('/tmp/sq-icons-');
for (const [name, svg] of Object.entries(svgs)) fs.writeFileSync(path.join(tmp, name + '.svg'), svg);

function render(name, size, out) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), '-o', out, path.join(tmp, name + '.svg')]);
}

const res = path.join(root, 'android/app/src/main/res');
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
  render('square', 48 * k, path.join(res, `mipmap-${d}`, 'ic_launcher.png'));
  render('round', 48 * k, path.join(res, `mipmap-${d}`, 'ic_launcher_round.png'));
  render('foreground', 108 * k, path.join(res, `mipmap-${d}`, 'ic_launcher_foreground.png'));
}

const desk = path.join(root, 'desktop/assets');
fs.mkdirSync(desk, { recursive: true });
render('desktop', 512, path.join(desk, 'icon.png'));
const sizes = [16, 24, 32, 48, 64, 128, 256];
const parts = sizes.map((s) => {
  const p = path.join(tmp, `ico-${s}.png`);
  render('desktop', s, p);
  return p;
});
execFileSync('convert', [...parts, path.join(desk, 'icon.ico')]);
console.log('icons written to android/app/src/main/res and desktop/assets');
