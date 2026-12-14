import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { classify } from '../scripts/ci-scope.mjs';

const classifier = fileURLToPath(new URL('../scripts/ci-scope.mjs', import.meta.url));

test('scope uses the entire diff and falls back when the base or scope is unknown', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'attendance-ci-scope-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));

  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const head = () => git('rev-parse', 'HEAD');
  const classify = (base) => execFileSync(process.execPath, [classifier, base], { cwd, encoding: 'utf8' }).trim();
  const write = (name, content) => {
    const file = join(cwd, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  };
  const commit = () => {
    git('add', '--all');
    git('commit', '--quiet', '--allow-empty', '-m', 'Fixture change');
  };

  git('init', '--quiet');
  git('config', 'user.name', 'CI scope test');
  git('config', 'user.email', 'ci-scope@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  write('src/renderer/public/icon.svg', '<svg/>\n');
  commit();

  const first = head();
  const noChecks = 'node=\ntypecheck=false\ne2e=[]\nspecs=';
  const allChecks = 'node=all\ntypecheck=true\ne2e=["1/3","2/3","3/3"]\nspecs=';
  assert.equal(classify(first), noChecks, 'empty diff');
  assert.equal(classify('0'.repeat(40)), allChecks, 'branch creation');
  assert.equal(classify('f'.repeat(40)), allChecks, 'missing base');

  write('favicon.svg', '<svg/>\n');
  write('docs/setup.md', 'Instructions\n');
  commit();
  assert.equal(classify(first), noChecks, 'project metadata and docs');

  let base = head();
  write('src/renderer/public/icon.svg', '<svg id="renderer"/>\n');
  commit();
  assert.equal(classify(base), allChecks, 'renderer asset');
  assert.equal(classify(first), allChecks, 'mixed multi-commit range');

  base = head();
  git('mv', 'src/renderer/public/icon.svg', 'docs/icon.md');
  commit();
  assert.equal(classify(base), allChecks, 'move out of the renderer');

  base = head();
  write('docs/setup.md', 'More instructions\n'.repeat(100));
  commit();
  assert.equal(classify(base), noChecks, 'large docs diff');

  base = head();
  for (let index = 0; index < 11; index++) write(`docs/note-${index}.md`, 'Note\n');
  commit();
  assert.equal(classify(base), noChecks, 'many documents');

  write('package.json', '{"name":"example","version":"0.1.0"}\n');
  commit();
  base = head();
  write('package.json', '{"name":"example","version":"0.1.1"}\n');
  commit();
  assert.equal(classify(base), noChecks, 'version-only release PR');

  write('package.json', '{"name":"example","version":"0.1.1","build":{"asar":false}}\n');
  commit();
  assert.equal(classify(base), allChecks, 'package change bundled with a version bump');
});

test('scope unions the affected checks and suites', () => {
  const paths = [
    'src/renderer/screens/FingerCue.tsx',
    'test/e2e/scanner.spec.mjs',
    'test/integration/student-search.test.mjs',
    '.github/workflows/release.yml',
  ];
  assert.deepEqual(classify(paths, () => true), {
    node: 'test/integration/release-verifier.test.mjs test/integration/student-search.test.mjs',
    typecheck: true,
    e2e: ['1/1'],
    specs: ['scanner.spec.mjs', 'ui-evidence.spec.mjs'],
  });
  assert.deepEqual(classify(['test/e2e/scanner.spec.mjs'], () => false).e2e, ['1/3', '2/3', '3/3']);
  assert.deepEqual(classify(['test/e2e/coverage.json']).specs, ['smoke.spec.mjs']);
  assert.deepEqual(classify(['test/integration/student-search.test.mjs']).e2e, []);
});
