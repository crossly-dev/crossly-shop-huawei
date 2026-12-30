#!/usr/bin/env node
// Make every icon the app and the store listing need from the Crossly Shop mark, with no dependencies.
//
//   node scripts/make-icons.mjs           write the icons
//   node scripts/make-icons.mjs --check   fail when a committed icon is missing or differs
//
// Source: brand/shop-icon-1024.png, the Crossly Shop app icon: a white stroke and a green stroke crossing on a
// near-black square (#0A0A0A). It is already full bleed, which is what watch launchers and the AppGallery
// listing want (they mask icons themselves), so every output is that image scaled down and nothing else.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodePng, encodePng, flatten, resize } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'brand/shop-icon-1024.png';
// The icon's own background, used only if the source ever carries transparency.
const BACKGROUND = [10, 10, 10];

export const ICONS = [
  // The launcher icon of the ability (config.json: "icon": "$media:icon").
  { file: 'entry/src/main/resources/base/media/icon.png', size: 114 },
  // The application icon (AppScope/app.json5: "icon": "$media:app_icon").
  { file: 'AppScope/resources/base/media/app_icon.png', size: 114 },
  // Shown on the start page of the app. Lite wearables turn images into bitmaps at build time: keep it small.
  { file: 'entry/src/main/js/MainAbility/common/logo.png', size: 96 },
  // AppGallery Connect listing icon for watches: 216 x 216 PNG.
  { file: 'store/icon-216.png', size: 216 },
];

export function render(source, size) {
  return encodePng(flatten(resize(source, size, size), BACKGROUND), { alpha: false });
}

/** Compare decoded pixels: the compressed bytes may differ between zlib versions. */
function samePixels(left, right) {
  const a = decodePng(left);
  const b = decodePng(right);
  return a.width === b.width && a.height === b.height && a.data.equals(b.data);
}

function main() {
  const check = process.argv.includes('--check');
  const source = decodePng(fs.readFileSync(path.join(ROOT, SOURCE)));
  if (source.width !== source.height) throw new Error('the brand mark must be square');
  let problems = 0;
  for (const icon of ICONS) {
    const target = path.join(ROOT, icon.file);
    const bytes = render(source, icon.size);
    if (check) {
      if (!fs.existsSync(target)) {
        console.error('missing: ' + icon.file);
        problems += 1;
      } else if (!samePixels(fs.readFileSync(target), bytes)) {
        console.error('out of date: ' + icon.file);
        problems += 1;
      } else {
        console.log('ok: ' + icon.file + '  ' + icon.size + ' x ' + icon.size);
      }
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    console.log(icon.file + '  ' + icon.size + ' x ' + icon.size + '  ' + bytes.length + ' bytes');
  }
  if (problems > 0) {
    console.error('Run: node scripts/make-icons.mjs');
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
