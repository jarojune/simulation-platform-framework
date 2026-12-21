import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const required = [
  'README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'docs/foundation.md',
  'docs/roadmap.md', 'docs/verification.md', 'docs/adr/README.md',
  'docs/adr/0001-repository-boundaries-and-stack.md', 'packages/README.md',
  'docs/adr/0002-native-engine-first.md',
  'docs/adr/0003-platform-contracts-execution-evidence-ai.md',
  'docs/adr/0004-licensing-distribution.md', 'docs/engine-candidates.md',
  'docs/review/f0-findings.md', 'docs/review/f0-future-priorities.md', 'LICENSE',
];

test('required foundation documents exist and are nonempty', () => {
  for (const path of required) {
    const content = readFileSync(resolve(root, path), 'utf8');
    assert.ok(content.trim().length > 0, path);
  }
});

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? markdownFiles(path) :
      entry.isFile() && entry.name.endsWith('.md') ? [path] : [];
  });
}

test('local markdown links resolve within the repository', () => {
  for (const file of markdownFiles(root)) {
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(/\]\(([^)\s]+)\)/g)) {
      const href = match[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#')) continue;
      const path = resolve(dirname(file), decodeURIComponent(href.split('#')[0]));
      const rel = relative(root, path);
      assert.ok(!isAbsolute(rel) && rel !== '..' && !rel.startsWith('../'),
        `${file}: link escapes repository: ${href}`);
      assert.ok(existsSync(path), `${file}: missing target: ${href}`);
    }
  }
});

test('F0 decision record contains all ten decisions and evidence', () => {
  const contents = readFileSync(resolve(root, 'docs/review/f0-findings.md'), 'utf8');
  const decisions = [...contents.matchAll(/^\| (\d+) \| .*? \| (Accepted|Revised and accepted) \| .*? \| \[Owner decision\]\(https:\/\/github\.com\/jarojune\/simulation-platform-framework\/pull\/1#issuecomment-\d+\) \|$/gm)];
  assert.deepEqual(decisions.map((m) => Number(m[1])), Array.from({ length: 10 }, (_, i) => i + 1));
  assert.equal(decisions[4][2], 'Revised and accepted');
});
