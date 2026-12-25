const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

// Inspect the workflow as data. Tests never execute release commands or read credentials.
const workflow = readFileSync(join(__dirname, '../.github/workflows/release.yml'), 'utf8').replaceAll('\r\n', '\n');
const steps = workflow.split(/^      - /m);
const step = name => {
  const matches = steps.filter(text => text.startsWith('name: ' + name + '\n'));
  assert.equal(matches.length, 1, name);
  return matches[0];
};
const archive = '"./supermacaw-n8n-nodes-supermacaw-$VERSION.tgz" --access public --provenance --ignore-scripts --registry=https://registry.npmjs.org/';

test('publishing requires a manual dispatch, matching main and tag, protected environment and verified archive', () => {
  assert.match(workflow, /\non:\n  workflow_dispatch:\n/);
  assert.doesNotMatch(workflow, /^  (push|pull_request|schedule|workflow_call):/m);
  assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
  assert.ok(workflow.includes("github.repository == 'heyalizaid/n8n-nodes-supermacaw'"));
  assert.ok(workflow.includes('[[ "$(git rev-parse "refs/tags/v$VERSION^{commit}")" == "$GITHUB_SHA" ]]'));
  assert.ok(workflow.includes('[[ "$(git rev-parse origin/main)" == "$GITHUB_SHA" ]]'));
  assert.ok(workflow.includes('[[ "$CONFIRMATION" == "@supermacaw/n8n-nodes-supermacaw@$VERSION" ]]'));
  const publish = workflow.split('\n  publish:\n')[1];
  assert.match(publish, /needs: verify/);
  assert.match(publish, /environment: npm/);
  assert.match(publish, /id-token: write/);
  assert.match(publish, /digest-mismatch: error/);
  assert.match(publish, /needs\.verify\.outputs\.sha512/);
  assert.match(publish, /sha512sum --check --strict/);
  assert.doesNotMatch(publish, /actions\/checkout|npm (?:ci|install)\b/);
});

test('bootstrap stages only the first version, keeps the token isolated and leaves approval to the owner', () => {
  const gate = step('Bootstrap only an unpublished package');
  const stage = step('Stage the first version for npm maintainer approval');
  assert.ok(workflow.indexOf(gate) < workflow.indexOf(stage));
  for (const item of [gate, stage]) assert.ok(item.includes("if: inputs.authentication == 'bootstrap'"));
  assert.ok(gate.includes('[[ "$VERSION" == 0.1.0 ]]'));
  assert.ok(gate.includes('minor >= 15'));
  assert.ok(gate.includes('https://registry.npmjs.org/@supermacaw%2fn8n-nodes-supermacaw'));
  assert.ok(gate.includes('== 404 ]]'));
  assert.equal(workflow.match(/secrets\./g)?.length, 1);
  assert.ok(stage.includes('NODE_AUTH_TOKEN: ${{ secrets.NPM_BOOTSTRAP_TOKEN }}'));
  assert.ok(stage.includes('[[ -n "$NODE_AUTH_TOKEN" ]]'));
  assert.ok(stage.includes('if ! npm stage publish ' + archive + ' >/dev/null 2>&1; then'));
  assert.match(stage, /exit 1/);
  assert.doesNotMatch(workflow, /npm stage (?:approve|reject)|--otp|set -x/);
  assert.equal(workflow.match(/npm stage publish\b/g)?.length, 1);
});

test('trusted publishing stays the only direct publish path, with provenance and no token', () => {
  const trusted = step('Publish with npm trusted publishing');
  assert.match(workflow, /default: trusted/);
  assert.ok(trusted.includes("if: inputs.authentication == 'trusted'"));
  assert.ok(trusted.includes('run: npm publish ' + archive));
  assert.doesNotMatch(trusted, /secrets\.|NODE_AUTH_TOKEN/);
  assert.equal(workflow.match(/npm publish\b/g)?.length, 1);
});
