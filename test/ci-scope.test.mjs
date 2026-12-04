import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const classifier = fileURLToPath(new URL('../scripts/ci-scope.mjs', import.meta.url));

test('only small documentation and project icon diffs skip Windows', (t) => {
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
  assert.equal(classify(first), 'windows=true', 'empty diff');
  assert.equal(classify('0'.repeat(40)), 'windows=true', 'branch creation');
  assert.equal(classify('f'.repeat(40)), 'windows=true', 'missing base');

  write('favicon.svg', '<svg/>\n');
  write('docs/setup.md', 'Instructions\n');
  commit();
  assert.equal(classify(first), 'windows=false', 'small project metadata and docs');

  let base = head();
  write('src/renderer/public/icon.svg', '<svg id="renderer"/>\n');
  commit();
  assert.equal(classify(base), 'windows=true', 'small renderer asset');
  assert.equal(classify(first), 'windows=true', 'mixed multi-commit range');

  base = head();
  git('mv', 'src/renderer/public/icon.svg', 'docs/icon.md');
  commit();
  assert.equal(classify(base), 'windows=true', 'move out of the renderer');

  base = head();
  write('docs/setup.md', 'More instructions\n'.repeat(100));
  commit();
  assert.equal(classify(base), 'windows=true', 'over 100 added and removed lines');

  base = head();
  for (let index = 0; index < 11; index++) write(`docs/note-${index}.md`, 'Note\n');
  commit();
  assert.equal(classify(base), 'windows=true', 'over 10 documents');

  base = head();
  write('docs/binary.md', Buffer.from([0, 1, 2]));
  commit();
  assert.equal(classify(base), 'windows=true', 'binary change');
});
