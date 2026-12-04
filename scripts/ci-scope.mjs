import { execFileSync } from 'node:child_process';

const base = process.argv[2];
const smallChangePath = /^(?:favicon\.svg|(?:README|CONTRIBUTING)\.md|docs\/[\w./-]+\.md)$/;
const maxFiles = 10;
const maxChangedLines = 100;

function requiresWindows() {
  if (!base || !/^[0-9a-f]{40}$/i.test(base) || /^0+$/.test(base)) return true;

  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  let diff;
  try {
    git('merge-base', '--is-ancestor', base, 'HEAD');
    // Count both sides of renames so a move out of an app path cannot hide it.
    diff = git('diff', '--numstat', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', base, 'HEAD', '--');
  } catch {
    return true;
  }

  const files = diff.split('\0').slice(0, -1);
  if (!files.length || files.length > maxFiles) return true;

  let changedLines = 0;
  for (const file of files) {
    const entry = /^(\d+)\t(\d+)\t(.+)$/s.exec(file);
    if (!entry || !smallChangePath.test(entry[3])) return true;
    changedLines += Number(entry[1]) + Number(entry[2]);
  }
  return changedLines > maxChangedLines;
}

console.log(`windows=${requiresWindows()}`);
