// A minimal stand-in for the lite wearable page runtime: data, methods, $t and the lifecycle calls.

import fs from 'node:fs';

export const APP = new URL('../entry/src/main/js/MainAbility/', import.meta.url);

const strings = JSON.parse(fs.readFileSync(new URL('i18n/en-US.json', APP), 'utf8'));

/** $t as the framework documents it: a dotted path, then {0} or {name} placeholders. */
export function t(path, params) {
  let value = strings;
  for (const part of path.split('.')) {
    if (value === null || typeof value !== 'object' || !(part in value)) throw new Error('no string resource ' + path);
    value = value[part];
  }
  if (typeof value !== 'string') throw new Error('string resource ' + path + ' is not a string');
  if (params === undefined) return value;
  return value.replace(/\{([^}]+)\}/g, (whole, name) => (name in params ? String(params[name]) : whole));
}

export async function loadPage(name) {
  const module = await import(new URL(`pages/${name}/${name}.js`, APP).href);
  return module.default;
}

/** Create a page the way the router does: fresh data, parameters over it, then onInit, onReady, onShow. */
export function mount(definition, params = {}) {
  const page = {};
  const data = typeof definition.data === 'function' ? definition.data() : definition.data;
  Object.assign(page, JSON.parse(JSON.stringify(data)), params);
  for (const [key, value] of Object.entries(definition)) {
    if (typeof value === 'function') page[key] = value;
  }
  page.$t = t;
  if (page.onInit) page.onInit();
  if (page.onReady) page.onReady();
  if (page.onShow) page.onShow();
  return page;
}

export function unmount(page) {
  if (page.onHide) page.onHide();
  if (page.onDestroy) page.onDestroy();
}
