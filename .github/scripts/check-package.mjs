// Run via npm run check:package. Only the ten reviewed files may ship.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));
assert.equal(pkg.name, '@supermacaw/n8n-nodes-supermacaw');
assert.equal(pkg.repository.url, 'git+https://github.com/heyalizaid/n8n-nodes-supermacaw.git');
assert.equal(pkg.license, 'MIT');
assert.equal(pkg.n8n.strict, true);
assert.equal(pkg.publishConfig.access, 'public');
assert.equal(pkg.publishConfig.registry, 'https://registry.npmjs.org/');
assert.ok(!pkg.private);
assert.match(pkg.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
assert.match(read('LICENSE'), /^MIT License/);
assert.ok(read('CHANGELOG.md').split(/\r?\n/).includes('## ' + pkg.version));
for (const entry of [lock, lock.packages['']]) {
  assert.equal(entry.name, pkg.name);
  assert.equal(entry.version, pkg.version);
}
assert.equal(lock.packages[''].license, pkg.license);
assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
assert.deepEqual(pkg.peerDependencies, { 'n8n-workflow': '*' });
for (const key of ['dependencies', 'optionalDependencies', 'bundleDependencies', 'bundledDependencies']) {
  assert.equal(Object.keys(pkg[key] || {}).length, 0);
}
for (const script of ['install', 'preinstall', 'postinstall', 'prepare', 'prepublish', 'prepack', 'postpack']) {
  assert.equal(pkg.scripts[script], undefined);
}

const credentials = ['dist/credentials/SuperMacawApi.credentials.js'];
const base = 'dist/nodes/SuperMacaw/';
const nodes = [base + 'SuperMacaw.node.js', base + 'SuperMacawTrigger.node.js'];
assert.deepEqual(pkg.n8n.nodes, nodes);
assert.deepEqual(pkg.n8n.credentials, credentials);
const files = [
  'LICENSE', 'README.md', 'package.json', ...credentials, ...nodes,
  base + 'Records.js', base + 'Transport.js',
  base + 'supermacaw.svg', base + 'supermacaw.dark.svg',
].sort();
for (const name of files) {
  const data = read(name);
  const blocked = /-----BEGIN [A-Z ]*PRIVATE KEY|mongodb(?:\+srv)?:\/\/|(?:smk_|smpk_|sk_live_|whsec_|npm_|ghp_|github_pat_)[A-Za-z0-9_-]{18,}|(?:^|\s)Bearer [A-Za-z0-9._-]{20,}/;
  assert.ok(data.length && !blocked.test(data), 'Inspect ' + name + ' before continuing.');
}
mkdirSync('artifacts', { recursive: true });
const output = JSON.parse(execFileSync(process.execPath, [
  process.env.npm_execpath, 'pack', '--ignore-scripts', '--json', '--pack-destination', 'artifacts',
], { encoding: 'utf8' }));
const archive = Array.isArray(output) ? output[0] : output[pkg.name];
assert.equal(archive?.name, pkg.name);
assert.equal(archive.version, pkg.version);
assert.deepEqual(archive.files.map(item => item.path).sort(), files);
assert.equal(archive.filename, 'supermacaw-n8n-nodes-supermacaw-' + pkg.version + '.tgz');
const bytes = readFileSync('artifacts/' + archive.filename);
const digest = createHash('sha512').update(bytes).digest();
assert.equal(archive.integrity, 'sha512-' + digest.toString('base64'));
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, 'sha512=' + digest.toString('hex') + '\n');
}
console.log(archive.filename, archive.files.length + ' files', archive.integrity);
