#!/usr/bin/env node
// Static checks of the watch app that need no Huawei tooling. Run with the test loader so the pages (which
// import @system.* modules) can be loaded:
//
//   node --import ./test/register.mjs scripts/check-app.mjs
//
// What it checks, and why:
//   config     config.json names real pages, the first page is the fixed home page, the permission is declared
//   strings    every string the app asks for exists, every string that exists is used, no long dashes in copy
//   JavaScript only syntax and built-ins the lite wearable engine is documented to have; the token is not logged;
//              only common/data/session.js touches the network and storage modules
//   HML        only lite wearable components and attributes; every binding, handler and class exists
//   CSS        only lite wearable properties; text and buttons have the explicit size the platform requires

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAIN = path.join(ROOT, 'entry/src/main');
const APP = path.join(MAIN, 'js/MainAbility');

const problems = [];
const notes = [];

function problem(file, message) {
  problems.push(path.relative(ROOT, file).split(path.sep).join('/') + ': ' + message);
}

function readText(file) {
  return fs.readFileSync(file, 'utf8');
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- config

const configFile = path.join(MAIN, 'config.json');
const config = JSON.parse(readText(configFile));
const pages = (config.module.js && config.module.js[0] && config.module.js[0].pages) || [];

function checkConfig() {
  const bundle = config.app.bundleName || '';
  if (bundle.split('.').length < 3 || bundle.length < 7 || bundle.length > 128) {
    problem(configFile, 'bundleName needs at least three segments and 7 to 128 characters');
  }
  if (JSON.stringify(config.module.deviceType) !== '["liteWearable"]') {
    problem(configFile, 'module.deviceType must be ["liteWearable"]');
  }
  if (pages[0] !== 'pages/index/index') problem(configFile, 'the first page must be pages/index/index');
  for (const page of pages) {
    for (const ext of ['hml', 'css', 'js']) {
      if (!fs.existsSync(path.join(APP, page + '.' + ext))) problem(configFile, 'page file missing: ' + page + '.' + ext);
    }
  }
  const onDisk = fs
    .readdirSync(path.join(APP, 'pages'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => `pages/${e.name}/${e.name}`);
  for (const page of onDisk) {
    if (!pages.includes(page)) problem(configFile, 'page on disk but not in config.json: ' + page);
  }
  const permissions = (config.module.reqPermissions || []).map((p) => p.name);
  if (!permissions.includes('ohos.permission.INTERNET')) problem(configFile, 'ohos.permission.INTERNET is not requested');
  if (permissions.length !== 1) problem(configFile, 'the app needs exactly one permission (INTERNET), found ' + permissions.join(', '));
  if (!fs.existsSync(path.join(APP, 'app.js'))) problem(configFile, 'app.js is missing');

  // $string: and $media: references resolve.
  const stringFile = path.join(MAIN, 'resources/base/element/string.json');
  const names = JSON.parse(readText(stringFile)).string.map((s) => s.name);
  const text = JSON.stringify(config);
  for (const match of text.matchAll(/\$string:([A-Za-z0-9_]+)/g)) {
    if (!names.includes(match[1])) problem(configFile, 'unknown $string:' + match[1]);
  }
  for (const match of text.matchAll(/\$media:([A-Za-z0-9_]+)/g)) {
    // Icons are produced by scripts/make-icons.mjs; here only the name is checked against that script.
    const expected = 'entry/src/main/resources/base/media/' + match[1] + '.png';
    if (!readText(path.join(ROOT, 'scripts/make-icons.mjs')).includes(expected)) {
      problem(configFile, 'no icon is generated for $media:' + match[1]);
    }
  }
  const appJson = readText(path.join(ROOT, 'AppScope/app.json5'));
  if (!appJson.includes('"bundleName": "' + bundle + '"')) problem(configFile, 'AppScope/app.json5 has a different bundleName');
  if (!appJson.includes('"versionName": "' + config.app.version.name + '"') || !appJson.includes('"versionCode": ' + config.app.version.code)) {
    problem(configFile, 'AppScope/app.json5 has a different version');
  }
}

// --------------------------------------------------------------------------------------------------- strings

const stringsFile = path.join(APP, 'i18n/en-US.json');
const strings = JSON.parse(readText(stringsFile)).strings;
const usedStrings = new Set();

function checkStrings() {
  for (const [key, value] of Object.entries(strings)) {
    if (typeof value !== 'string' || value.length === 0) problem(stringsFile, key + ' is not a non-empty string');
    else if (/[‒-―]/.test(value)) problem(stringsFile, key + ' contains a long dash');
    else if (/[^\x20-\x7e]/.test(value)) problem(stringsFile, key + ' contains a character outside plain ASCII');
    if (!usedStrings.has(key)) problem(stringsFile, key + ' is never used');
  }
  for (const key of usedStrings) {
    if (!(key in strings)) problem(stringsFile, 'strings.' + key + ' is used but not defined');
  }
}

function collectStringKeys(text) {
  for (const match of text.matchAll(/['"]strings\.([A-Za-z0-9_]+)['"]/g)) usedStrings.add(match[1]);
}

// ------------------------------------------------------------------------------------------------ JavaScript

const SYSTEM_MODULES = ['@system.brightness', '@system.fetch', '@system.file', '@system.router', '@system.storage'];
const PLATFORM_DATA_MODULES = ['@system.fetch', '@system.file', '@system.storage'];

// Syntax and built-ins outside what Huawei documents for the lite wearable engine (ES5.1 plus let/const, arrow
// functions, classes, default values, destructuring, enhanced object literals, for-of, rest parameters and
// template strings). The app stays inside ES5.1 plus let/const/arrows/method shorthand to leave a margin.
const FORBIDDEN = [
  [/\basync\b|\bawait\b/, 'async/await'],
  [/\bPromise\b/, 'Promise'],
  [/\.\.\./, 'spread or rest'],
  [/\?\.|\?\?/, 'optional chaining or ??'],
  [/\bnew\s+(Map|Set|WeakMap|WeakSet|Proxy|RegExp)\b|\bSymbol\b|\bReflect\b/, 'ES6 collections, Symbol, Proxy or RegExp'],
  [/(?<!\brouter)\.(replace|replaceAll|match|matchAll|search|split|padStart|padEnd|startsWith|endsWith|includes|repeat|find|findIndex|findLast|flat|flatMap|fill|entries|values|at)\(/, 'a string or array method newer than ES5.1, or one that needs RegExp'],
  [/\bObject\.(assign|entries|values|fromEntries)\b|\bArray\.(from|of)\b|\bNumber\.(isFinite|isInteger|isNaN|parseFloat)\b/, 'an ES6 static method'],
  [/\bIntl\b|toLocale[A-Z]\w*\(|\bDate\.parse\b/, 'Intl, toLocale* or Date.parse'],
  [/\bfor\s*\([^)]*\bof\b/, 'for-of'],
  [/`/, 'a template string'],
  [/\bclass\s+[A-Za-z]/, 'a class'],
  [/\bfunction\s*\*|\byield\b/, 'a generator'],
  [/\brequire\s*\(|\bimport\s*\(/, 'require or dynamic import'],
  [/\b(encodeURIComponent|decodeURIComponent|encodeURI|escape|atob|btoa)\s*\(/, 'a global the engine may not have'],
  [/\bglobalThis\b|\bwindow\b|\bdocument\b|\blocalStorage\b|\bXMLHttpRequest\b/, 'a browser global'],
];

/** Blank out comments and string contents so the lint only sees code. Regex literals are not used in the app. */
function stripJs(source) {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
    } else if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end < 0 ? source.length : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else if (ch === "'" || ch === '"') {
      out += ch;
      i += 1;
      while (i < source.length && source[i] !== ch) {
        if (source[i] === '\\') i += 1;
        i += 1;
      }
      out += ch;
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

function importsOf(file) {
  const out = [];
  for (const match of readText(file).matchAll(/^import\s+[^;]*?from\s+'([^']+)';/gm)) out.push(match[1]);
  return out;
}

function closure(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const spec of importsOf(file)) {
    if (spec.startsWith('.')) closure(path.resolve(path.dirname(file), spec), seen);
  }
  return seen;
}

function checkJs() {
  const files = walk(APP).filter((f) => f.endsWith('.js'));
  for (const file of files) {
    const source = readText(file);
    collectStringKeys(source);
    const code = stripJs(source);
    const lines = code.split('\n');
    lines.forEach((line, index) => {
      for (const [pattern, what] of FORBIDDEN) {
        if (pattern.test(line)) problem(file, `line ${index + 1}: ${what} is not safe on a lite wearable`);
      }
      // The token must never reach a log: logging is limited to fixed text.
      if (/\bconsole\./.test(line) && !/\bconsole\.(info|error)\(''\)\s*;?\s*$/.test(line.trim())) {
        problem(file, `line ${index + 1}: console calls may only log one fixed string`);
      }
    });
    if (/^\s*import\b/m.test(code.replace(/^import\s+[^;]*?from\s+'';/gm, ''))) {
      problem(file, 'an import is not in the form: import name from \'module\';');
    }
    const relative = path.relative(APP, file).split(path.sep).join('/');
    for (const spec of importsOf(file)) {
      if (spec.startsWith('.')) {
        if (!spec.endsWith('.js')) problem(file, 'import without .js: ' + spec);
        else if (!fs.existsSync(path.resolve(path.dirname(file), spec))) problem(file, 'import not found: ' + spec);
      } else if (!SYSTEM_MODULES.includes(spec)) {
        problem(file, 'unknown module: ' + spec);
      } else if (PLATFORM_DATA_MODULES.includes(spec) && relative !== 'common/data/session.js') {
        problem(file, spec + ' may only be imported by common/data/session.js');
      } else if (relative.startsWith('common/lib/')) {
        problem(file, 'common/lib is pure logic and may not import ' + spec);
      }
    }
    if (!/^export default /m.test(code)) problem(file, 'no default export');
    if (/^export (?!default )/m.test(code)) problem(file, 'only default exports are used in the app');
  }

  // How much source each page pulls in. Lite wearables load one bundle per page and have little memory.
  for (const page of pages) {
    const entry = path.join(APP, page + '.js');
    if (!fs.existsSync(entry)) continue;
    let bytes = 0;
    let code = 0;
    for (const file of closure(entry)) {
      bytes += fs.statSync(file).size;
      code += stripJs(readText(file)).replace(/^\s+/gm, '').replace(/\n+/g, '\n').length;
    }
    notes.push(`${page}.js with its imports: ${bytes} bytes of source, about ${code} bytes without comments`);
    if (code > 60000) problem(entry, `pulls in about ${code} bytes of code; keep a page under 60000`);
  }
}

// ------------------------------------------------------------------------------------------------------- CSS

const CSS_PROPERTIES = new Set([
  'width', 'height', 'padding', 'padding-left', 'padding-top', 'padding-right', 'padding-bottom', 'margin',
  'margin-left', 'margin-top', 'margin-right', 'margin-bottom', 'border-width', 'border-color', 'border-radius',
  'background-color', 'opacity', 'display', 'left', 'top', 'flex-direction', 'flex-wrap', 'justify-content',
  'align-items', 'color', 'font-size', 'letter-spacing', 'text-align', 'text-overflow',
]);
const CSS_KEYWORDS = {
  display: ['flex', 'none'],
  'flex-direction': ['row', 'column'],
  'flex-wrap': ['wrap', 'nowrap'],
  'justify-content': ['flex-start', 'flex-end', 'center', 'space-between', 'space-around'],
  'align-items': ['stretch', 'flex-start', 'flex-end', 'center'],
  'text-align': ['left', 'center', 'right'],
  'text-overflow': ['clip', 'ellipsis'],
};
const PX_ONLY = new Set(['padding', 'padding-left', 'padding-top', 'padding-right', 'padding-bottom', 'border-width',
  'border-radius', 'font-size', 'letter-spacing']);

/** Parse the small CSS subset the app uses into { classes: {name: {prop: value}}, problems }. */
function parseCss(file) {
  const text = readText(file).replace(/\/\*[\s\S]*?\*\//g, '');
  const classes = {};
  const rounds = {};
  let i = 0;
  function rules(block, target, inMedia) {
    const pattern = /([^{}]+)\{([^{}]*)\}/g;
    let match;
    while ((match = pattern.exec(block)) !== null) {
      const selector = match[1].trim();
      const selectorMatch = /^\.([a-z][a-z0-9-]*)(:active)?$/.exec(selector);
      if (!selectorMatch) {
        problem(file, 'selector not supported on lite wearables: ' + selector);
        continue;
      }
      const name = selectorMatch[1];
      const active = selectorMatch[2] !== undefined;
      const declarations = {};
      for (const part of match[2].split(';')) {
        if (part.trim() === '') continue;
        const colon = part.indexOf(':');
        const property = part.slice(0, colon).trim();
        const value = part.slice(colon + 1).trim();
        if (colon < 0 || !CSS_PROPERTIES.has(property)) {
          problem(file, `.${name}: property not supported on lite wearables: ${property || part.trim()}`);
          continue;
        }
        if (active && property !== 'background-color') problem(file, `.${name}:active may only set background-color`);
        if (CSS_KEYWORDS[property]) {
          if (!CSS_KEYWORDS[property].includes(value)) problem(file, `.${name}: ${property}: ${value} is not a supported value`);
        } else if (property.endsWith('color')) {
          if (!/^#[0-9a-f]{6}$/.test(value)) problem(file, `.${name}: ${property} must be a lower-case #rrggbb colour`);
        } else if (property === 'opacity') {
          if (!/^(0(\.\d+)?|1)$/.test(value)) problem(file, `.${name}: opacity must be 0 to 1`);
        } else if (PX_ONLY.has(property)) {
          if (!/^\d+px$/.test(value)) problem(file, `.${name}: ${property} must be whole pixels`);
        } else if (!/^\d+(px|%)$/.test(value)) {
          problem(file, `.${name}: ${property} must be pixels or a percentage`);
        }
        declarations[property] = value;
      }
      if (active) continue;
      if (inMedia) {
        if (!(name in classes)) problem(file, `.${name} is only defined inside @media`);
        target[name] = { ...(target[name] || {}), ...declarations };
      } else {
        if (name in target) problem(file, `.${name} is defined twice`);
        target[name] = declarations;
      }
    }
  }
  // Split top-level rules from @media blocks.
  let top = '';
  while (i < text.length) {
    const at = text.indexOf('@', i);
    if (at < 0) {
      top += text.slice(i);
      break;
    }
    top += text.slice(i, at);
    const open = text.indexOf('{', at);
    const header = text.slice(at, open).trim();
    let depth = 1;
    let end = open + 1;
    while (end < text.length && depth > 0) {
      if (text[end] === '{') depth += 1;
      else if (text[end] === '}') depth -= 1;
      end += 1;
    }
    if (header !== '@media screen and (round-screen: false)') {
      problem(file, 'only "@media screen and (round-screen: false)" is used: ' + header);
    } else {
      rules(top, classes, false);
      top = '';
      rules(text.slice(open + 1, end - 1), rounds, true);
    }
    i = end;
  }
  rules(top, classes, false);
  return { classes, rect: rounds };
}

// ------------------------------------------------------------------------------------------------------- HML

const HML_TAGS = new Set(['div', 'list', 'list-item', 'text', 'image', 'input']);
const HML_ATTRIBUTES = new Set(['class', 'style', 'if', 'for', 'tid', 'src', 'type', 'value', 'onclick', 'onlongpress', 'onswipe']);
const NEEDS_SIZE = new Set(['text', 'input', 'image', 'list-item', 'list', 'div']);

function parseHml(file) {
  const text = readText(file);
  const elements = [];
  const stack = [];
  const pattern = /<(\/?)([a-z-]+)((?:\s+[a-z:@.-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
  let match;
  let consumed = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index !== consumed) problem(file, 'cannot parse near: ' + text.slice(consumed, consumed + 40).trim());
    consumed = pattern.lastIndex;
    if (match[5] !== undefined) {
      const content = match[5].trim();
      if (content !== '') {
        if (stack.length === 0) problem(file, 'text outside an element: ' + content);
        else stack[stack.length - 1].content.push(content);
      }
      continue;
    }
    const [, closing, tag, attributeText, selfClosing] = match;
    if (closing) {
      const open = stack.pop();
      if (!open || open.tag !== tag) problem(file, `</${tag}> does not close <${open ? open.tag : 'nothing'}>`);
      continue;
    }
    const attributes = {};
    for (const attribute of attributeText.matchAll(/\s+([a-z:@.-]+)(?:="([^"]*)")?/g)) {
      if (attribute[1] in attributes) problem(file, `<${tag}> repeats ${attribute[1]}`);
      attributes[attribute[1]] = attribute[2] === undefined ? '' : attribute[2];
    }
    const element = { tag, attributes, content: [], parent: stack[stack.length - 1] || null, inFor: false };
    element.inFor = 'for' in attributes || (element.parent !== null && element.parent.inFor);
    elements.push(element);
    if (!selfClosing) stack.push(element);
  }
  if (consumed !== text.length) problem(file, 'cannot parse the end of the file');
  if (stack.length > 0) problem(file, `<${stack[stack.length - 1].tag}> is never closed`);
  if (elements.filter((e) => e.parent === null).length !== 1) problem(file, 'a page needs exactly one root element');
  return elements;
}

function checkExpression(file, expression, element, data, where) {
  const text = expression.trim();
  let match;
  if ((match = /^\$t\('strings\.([A-Za-z0-9_]+)'\)$/.exec(text))) {
    usedStrings.add(match[1]);
    return;
  }
  if (/^\$(item|idx)$/.test(text) || /^\$item\.[A-Za-z][A-Za-z0-9]*$/.test(text)) {
    if (!element.inFor) problem(file, `${where}: ${text} is used outside a for loop`);
    return;
  }
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(text)) {
    if (!(text in data)) problem(file, `${where}: {{${text}}} is not in the page data`);
    return;
  }
  problem(file, `${where}: keep HML expressions to a data field, $item, $idx or $t('strings.key'): {{${text}}}`);
}

function checkBindings(file, value, element, data, where, wholeOnly) {
  const parts = [...value.matchAll(/\{\{([^}]*)\}\}/g)];
  if (wholeOnly && (parts.length !== 1 || parts[0][0] !== value.trim())) {
    problem(file, `${where} must be exactly one {{binding}}`);
  }
  for (const part of parts) checkExpression(file, part[1], element, data, where);
}

async function checkPage(page) {
  const base = path.join(APP, page);
  const hmlFile = base + '.hml';
  const cssFile = base + '.css';
  const jsFile = base + '.js';
  if (![hmlFile, cssFile, jsFile].every((f) => fs.existsSync(f))) return;

  const definition = (await import(pathToFileURL(jsFile).href)).default;
  if (definition === null || typeof definition !== 'object') {
    problem(jsFile, 'the default export must be the page object');
    return;
  }
  const data = definition.data || {};
  if (typeof data !== 'object') problem(jsFile, 'data must be an object');
  for (const key of Object.keys(data)) {
    if (/^[$_]/.test(key) || ['for', 'if', 'show', 'tid'].includes(key)) problem(jsFile, 'data field name not allowed: ' + key);
    if (typeof definition[key] === 'function') problem(jsFile, key + ' is both a data field and a method');
  }
  const methods = Object.keys(definition).filter((k) => typeof definition[k] === 'function');

  const { classes, rect } = parseCss(cssFile);
  const usedClasses = new Set();
  const elements = parseHml(hmlFile);
  collectStringKeys(readText(hmlFile));

  for (const element of elements) {
    const { tag, attributes } = element;
    const where = `<${tag}${attributes.class ? ' class="' + attributes.class + '"' : ''}>`;
    if (!HML_TAGS.has(tag)) problem(hmlFile, `${where}: not a component this app may use on lite wearables`);
    for (const [name, value] of Object.entries(attributes)) {
      if (!HML_ATTRIBUTES.has(name)) {
        problem(hmlFile, `${where}: attribute not allowed: ${name}`);
      } else if (name === 'class') {
        if (!/^[a-z][a-z0-9-]*$/.test(value)) problem(hmlFile, `${where}: use exactly one class per element`);
        else if (!(value in classes)) problem(hmlFile, `${where}: class is not defined in the page CSS`);
        usedClasses.add(value);
      } else if (name.startsWith('on')) {
        const handler = /^([A-Za-z][A-Za-z0-9]*)(?:\((\$idx|\$item|\d+)\))?$/.exec(value);
        if (!handler) problem(hmlFile, `${where}: handler must be name, name($idx), name($item) or name(number): ${value}`);
        else {
          if (!methods.includes(handler[1])) problem(hmlFile, `${where}: ${handler[1]} is not a method of the page`);
          if (handler[2] && handler[2].startsWith('$') && !element.inFor) problem(hmlFile, `${where}: ${handler[2]} outside a for loop`);
        }
      } else if (name === 'if' || name === 'for') {
        checkBindings(hmlFile, value, element, data, `${where} ${name}`, true);
        const field = value.replace(/[{}\s]/g, '');
        if (name === 'for' && !Array.isArray(data[field])) problem(hmlFile, `${where}: for needs an array in the page data`);
        if (name === 'if' && typeof data[field] !== 'boolean') problem(hmlFile, `${where}: if needs a boolean in the page data`);
      } else if (name === 'tid') {
        if (!/^[A-Za-z]+$/.test(value) || !('for' in attributes)) problem(hmlFile, `${where}: tid is a field name on an element with for`);
      } else if (name === 'style') {
        if (!/^color: \{\{[A-Za-z]+\}\};$/.test(value)) problem(hmlFile, `${where}: only a bound colour is set inline`);
        checkBindings(hmlFile, value, element, data, `${where} style`, false);
      } else if (name === 'src') {
        if (!value.startsWith('/common/')) problem(hmlFile, `${where}: image paths are absolute, under /common/`);
        else if (!readText(path.join(ROOT, 'scripts/make-icons.mjs')).includes('MainAbility' + value)) {
          problem(hmlFile, `${where}: no image is generated at ${value}`);
        }
      } else if (name === 'type') {
        if (tag !== 'input' || value !== 'button') problem(hmlFile, `${where}: the only input used is type="button"`);
      } else if (name === 'value') {
        checkBindings(hmlFile, value, element, data, `${where} value`, true);
      }
    }
    for (const content of element.content) {
      if (tag !== 'text') problem(hmlFile, `${where}: only <text> may contain text`);
      checkBindings(hmlFile, content, element, data, where, true);
    }
    // Components that render nothing without an explicit size (the default width and height are 0).
    if (NEEDS_SIZE.has(tag)) {
      const style = classes[attributes.class] || {};
      if (!('width' in style) || !('height' in style)) problem(hmlFile, `${where}: needs a class with width and height`);
      if (tag === 'input' && (!/px$/.test(style.width || '') || !/px$/.test(style.height || ''))) {
        problem(hmlFile, `${where}: a button's size must be in pixels`);
      }
    }
    if (tag === 'text' && !('font-size' in (classes[attributes.class] || {}))) problem(hmlFile, `${where}: text needs a font-size`);
    if (tag === 'list-item' && (!element.parent || element.parent.tag !== 'list')) problem(hmlFile, `${where}: list-item outside a list`);
    if (element.parent && element.parent.tag === 'list' && tag !== 'list-item') problem(hmlFile, `${where}: a list only holds list-item`);
    if (tag === 'input' && attributes.type !== 'button') problem(hmlFile, `${where}: input needs type="button"`);
  }
  for (const name of Object.keys(classes)) {
    if (!usedClasses.has(name)) problem(cssFile, `.${name} is not used by the page`);
  }

  // Round screens (466 x 466): nothing fixed-width may be wider than the display, and on the rectangular
  // layout (408 wide) the overrides must fit too.
  for (const [name, style] of Object.entries(classes)) {
    const round = /^(\d+)px$/.exec(style.width || '');
    if (round && Number(round[1]) > 466) problem(cssFile, `.${name} is wider than a 466 px round screen`);
    const rectWidth = /^(\d+)px$/.exec((rect[name] && rect[name].width) || style.width || '');
    if (rectWidth && Number(rectWidth[1]) > 408) problem(cssFile, `.${name} is wider than a 408 px rectangular screen`);
  }
}

// ------------------------------------------------------------------------------------------------------ main

checkConfig();
checkJs();
for (const page of pages) await checkPage(page);
checkStrings();

for (const note of notes) console.log('note: ' + note);
if (problems.length > 0) {
  for (const line of problems) console.error('error: ' + line);
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`ok: ${pages.length} pages, ${Object.keys(strings).length} strings, ${walk(APP).filter((f) => f.endsWith('.js')).length} JavaScript files`);
