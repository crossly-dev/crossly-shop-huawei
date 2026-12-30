#!/usr/bin/env node
// Checks of what hvigorw built. CI copies the outputs of the debug and release builds into out/:
//
//   out/<mode>/entry-default-unsigned.hap      the package
//   out/<mode>-js/config.json                  config.json as the build tools completed it
//   out/<mode>-js/assets/js/MainAbility/...    the bundle each page loads on the watch
//
//   node scripts/check-build.mjs out

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv[2] || 'out');

// A page bundle is parsed whole on a watch with little memory. Reports from real devices put the ceiling
// somewhere between 48 KB and about 112 KB per file (PLATFORM-NOTES.md, "Memory and size"); the release
// build must stay under the lower figure.
const RELEASE_PAGE_LIMIT = 48 * 1024;
const DEBUG_PAGE_LIMIT = 112 * 1024;
// AppGallery Connect accepts at most 20 MB for a sports watch package.
const HAP_LIMIT = 20 * 1024 * 1024;

const source = JSON.parse(fs.readFileSync(path.join(ROOT, 'entry/src/main/config.json'), 'utf8'));
const pages = source.module.js[0].pages;
const problems = [];

for (const mode of ['debug', 'release']) {
  const hap = path.join(OUT, mode, 'entry-default-unsigned.hap');
  if (!fs.existsSync(hap)) {
    problems.push(`${mode}: no entry-default-unsigned.hap`);
    continue;
  }
  const bytes = fs.readFileSync(hap);
  if (bytes.length < 50 * 1024 || bytes.length > HAP_LIMIT) problems.push(`${mode}: the hap is ${bytes.length} bytes`);
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) problems.push(`${mode}: the hap is not a zip archive`);
  console.log(`${mode}: entry-default-unsigned.hap ${bytes.length} bytes`);

  const built = JSON.parse(fs.readFileSync(path.join(OUT, mode + '-js', 'config.json'), 'utf8'));
  if (built.app.bundleName !== source.app.bundleName) problems.push(`${mode}: bundleName is ${built.app.bundleName}`);
  if (built.app.version.name !== source.app.version.name) problems.push(`${mode}: version is ${built.app.version.name}`);
  if (JSON.stringify(built.module.deviceType) !== '["liteWearable"]') problems.push(`${mode}: deviceType is ${built.module.deviceType}`);
  if (JSON.stringify(built.module.js[0].pages) !== JSON.stringify(pages)) problems.push(`${mode}: the page list changed`);
  if (!(built.module.reqPermissions || []).some((p) => p.name === 'ohos.permission.INTERNET')) problems.push(`${mode}: INTERNET permission missing`);
  const api = built.app.apiVersion || {};
  console.log(`${mode}: compatible API ${api.compatible}, target API ${api.target}, SDK ${api.compileSdkVersion}`);
  if (api.compatible !== 50005017) problems.push(`${mode}: compatible API is ${api.compatible}, expected 50005017 (5.0.5, API 17)`);
  const debuggable = !!(built.deviceConfig && built.deviceConfig.default && built.deviceConfig.default.debug);
  if (mode === 'release' && debuggable) problems.push('release: the package is marked debuggable');

  const limit = mode === 'release' ? RELEASE_PAGE_LIMIT : DEBUG_PAGE_LIMIT;
  for (const page of [...pages, 'app']) {
    const file = path.join(OUT, mode + '-js', 'assets/js/MainAbility', page + '.js');
    if (!fs.existsSync(file)) {
      problems.push(`${mode}: ${page}.js was not built`);
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    console.log(`${mode}: ${page}.js ${text.length} bytes`);
    if (text.length > limit) problems.push(`${mode}: ${page}.js is ${text.length} bytes, over the ${limit} byte limit`);
    // The loader must have compiled everything down to what the watch engine runs.
    if (/=>|\bconst\s|\blet\s|\basync\b|`/.test(text.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""'))) {
      problems.push(`${mode}: ${page}.js still contains syntax newer than ES5`);
    }
  }
  for (const resource of ['i18n/en-US.json', 'manifest.json']) {
    if (!fs.existsSync(path.join(OUT, mode + '-js', 'assets/js/MainAbility', resource))) problems.push(`${mode}: ${resource} missing`);
  }
}

if (problems.length > 0) {
  for (const line of problems) console.error('error: ' + line);
  process.exit(1);
}
console.log('ok: debug and release packages built and checked');
