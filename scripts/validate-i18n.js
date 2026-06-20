const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const parse = (file) => JSON.parse(read(file));

const manifest = parse('manifest.json');
const locales = {
  zh_CN: parse('_locales/zh_CN/messages.json'),
  en: parse('_locales/en/messages.json')
};

const keys = new Set();
const scriptSource = ['popup.js', 'service-worker.js', 'content-script.js']
  .map(read)
  .join('\n');

for (const match of scriptSource.matchAll(/\bt\('([^']+)'/g)) {
  keys.add(match[1]);
}

for (const match of read('popup.html').matchAll(/data-i18n(?:-title|-aria-label)?="([^"]+)"/g)) {
  keys.add(match[1]);
}

for (const value of [manifest.name, manifest.description, manifest.action.default_title]) {
  const match = /^__MSG_(.+)__$/.exec(value);
  if (match) keys.add(match[1]);
}

const missing = [];
for (const [locale, messages] of Object.entries(locales)) {
  for (const key of keys) {
    if (!messages[key]?.message) missing.push(`${locale}:${key}`);
  }
}

if (missing.length) {
  console.error(`Missing translations: ${missing.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`Validated ${keys.size} translation keys in ${Object.keys(locales).length} locales.`);
}
