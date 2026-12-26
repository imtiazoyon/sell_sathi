// Validate both entry pages and resolve real ES-module named imports, including
// versioned compatibility modules. No browser or network required.
// Run: node --experimental-vm-modules tests/controller-module-graph.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = fileURLToPath(new URL('../web/', import.meta.url));
const read = (name) => fs.readFileSync(path.join(web, name), 'utf8');
const index = read('index.html');
assert.equal(index, read('live.html'), 'Both stable dashboard pages must match');
for (const match of index.matchAll(/(?:src|href)="\.\/([^"?]+)(?:\?[^"]*)?"/g)) {
  assert(fs.existsSync(path.join(web, match[1])), 'Missing public asset: ' + match[1]);
}
assert(!/<style>/.test(index), 'Dashboard styles should live in styles/');
assert(/id="auth-submit" disabled/.test(index), 'Auth must await entry bootstrap');

const context = vm.createContext({});
const modules = new Map();
function get(url) {
  if (modules.has(url)) return modules.get(url);
  const file = fileURLToPath(url);
  assert(file.startsWith(web), 'Module escaped web asset root: ' + file);
  const mod = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), {
    identifier: url,
    context
  });
  modules.set(url, mod);
  mod.linkRequests(mod.moduleRequests.map((req) => get(new URL(req.specifier, url).href)));
  return mod;
}
for (const entry of ['live.js', 'staff-portal.js', 'market-control/modules/main.js']) {
  const root = get(pathToFileURL(path.join(web, entry)).href);
  // Some modules may already have been instantiated from a preceding entry.
  if (root.status === 'unlinked') root.instantiate();
}
console.log('PASS stable dashboard HTML, asset paths, auth readiness and named ES-module imports; ' + modules.size + ' modules linked');
