import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { verifyRelease } from '../../scripts/verify-release.mjs';

const sourceCommit = '0123456789abcdef0123456789abcdef01234567';
const version = '1.2.3';
const hash = (value) => createHash('sha256').update(value).digest('hex');

test('update verification rejects incomplete blockmaps even when the installer hash matches', async (t) => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'attendance-update-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const release = path.join(cwd, 'release');
  await mkdir(release);
  const installer = Buffer.from('abcd');
  const sha512 = createHash('sha512').update(installer).digest('base64');
  await writeFile(path.join(release, 'setup.exe'), installer);
  await writeFile(path.join(release, 'latest.yml'), `path: setup.exe\nsha512: ${sha512}\nsize: 4\n`);

  const script = fileURLToPath(new URL('../../scripts/verify-update-artifacts.mjs', import.meta.url));
  async function verify(sizes) {
    const files = [{ name: 'file', offset: 0, sizes, checksums: ['first', 'second'] }];
    await writeFile(path.join(release, 'setup.exe.blockmap'), gzipSync(JSON.stringify({ version: '2', files })));
    return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
  }
  const complete = await verify([2, 2]);
  assert.equal(complete.status, 0, complete.stderr);
  for (const sizes of [[2, 1], [4], [-1, 5]]) {
    const invalid = await verify(sizes);
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /blockmap does not cover/);
  }
});

test('release assets stay in draft until GitHub confirms their digests', async (t) => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'attendance-publish-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const release = path.join(cwd, 'release');
  await mkdir(release);
  const installer = Buffer.from('abcd');
  const name = 'Masjid-Attendance-Setup.exe';
  const sha512 = createHash('sha512').update(installer).digest('base64');
  await writeFile(path.join(release, name), installer);
  await writeFile(path.join(release, 'latest.yml'), `path: ${name}\nsha512: ${sha512}\nsize: 4\n`);
  const files = [{ name: 'file', offset: 0, sizes: [4], checksums: ['checksum'] }];
  await writeFile(path.join(release, `${name}.blockmap`), gzipSync(JSON.stringify({ version: '2', files })));
  await writeFile(path.join(cwd, 'package.json'), JSON.stringify({ version }));

  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  git('init');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'Fixture');
  git('tag', `v${version}`);
  git('remote', 'add', 'origin', 'https://github.com/example/attendance.git');

  const mock = path.join(cwd, 'github.mjs');
  await writeFile(mock, `
    import assert from 'node:assert/strict';
    import { createHash } from 'node:crypto';
    const tag = 'v${version}';
    const release = { id: 1, tag_name: tag, draft: true, prerelease: false, assets: [],
      upload_url: 'https://uploads.github.com/assets{?name}' };
    globalThis.fetch = async (target, { method, body }) => {
      const { hostname, pathname, searchParams } = new URL(target);
      if (hostname === 'uploads.github.com') {
        assert.equal(method, 'POST');
        const digest = createHash('sha256').update(Buffer.from(await body.arrayBuffer())).digest('hex');
        const name = searchParams.get('name');
        release.assets.push({ name, state: 'uploaded', size: body.size,
          digest: process.env.BREAK_DIGEST === name ? null : 'sha256:' + digest });
        return Response.json({}, { status: 201 });
      }
      if (pathname.endsWith('/tags/' + tag)) return new Response(null, { status: 404 });
      if (method === 'POST') assert.equal(JSON.parse(body).draft, true);
      if (method === 'PATCH') {
        assert.equal(JSON.parse(body).draft, false);
        assert.equal(release.assets.length, 3);
        assert.ok(release.assets.every(asset => asset.digest));
        console.log('Made verified draft public');
      }
      return Response.json(method === 'GET' && pathname.endsWith('/releases') ? [] : release);
    };
  `);
  const script = fileURLToPath(new URL('../../scripts/publish-verified.mjs', import.meta.url));
  const publish = (broken) => spawnSync(process.execPath, ['--import', pathToFileURL(mock).href, script], {
    cwd, encoding: 'utf8', env: { ...process.env, GH_TOKEN: 'synthetic', BREAK_DIGEST: broken ? name : '' },
  });
  const invalid = publish(true);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /asset did not match/);
  assert.doesNotMatch(invalid.stdout, /Made verified draft public/);
  const valid = publish(false);
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /Made verified draft public/);
});

async function fixture() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'attendance-release-'));
  const scannerDirectory = path.join(dir, 'scanner');
  await mkdir(scannerDirectory);
  const exe = Buffer.from('synthetic scanner executable');
  const engine = Buffer.from('synthetic capture engine');
  await writeFile(path.join(scannerDirectory, 'zk4500.exe'), exe);
  await writeFile(path.join(scannerDirectory, 'zk4500-host.exe'), exe);
  await writeFile(path.join(scannerDirectory, 'zk4500-worker.exe'), engine);
  const installer = Buffer.from('synthetic installer');
  await writeFile(path.join(dir, 'installer.exe'), installer);
  const manifest = {
    sourceCommit,
    rid: 'win-x86',
    selfContained: true,
    publishTrimmed: false,
    publishSingleFile: false,
    files: [
      { path: 'zk4500.exe', sha256: hash(exe) },
      { path: 'zk4500-host.exe', sha256: hash(exe) },
      { path: 'zk4500-worker.exe', sha256: hash(engine) },
    ],
  };
  const manifestPath = path.join(dir, 'manifest.json');
  await writeFile(manifestPath, `${JSON.stringify(manifest)}\n`, 'utf8');
  const checks = {};
  for (const name of ['hardware', 'sheets', 'upgrade', 'package']) {
    const evidence = Buffer.from(`synthetic ${name} evidence`);
    const evidencePath = `${name}-evidence.txt`;
    await writeFile(path.join(dir, evidencePath), evidence);
    checks[name] = {
      status: 'pass',
      sourceCommit,
      version,
      installerSha256: hash(installer),
      evidence: { path: evidencePath, sha256: hash(evidence) },
    };
  }
  const receipt = {
    sourceCommit,
    version,
    installer: { path: 'installer.exe', sha256: hash(installer) },
    scannerManifest: { path: 'manifest.json' },
    scannerDirectory: 'scanner',
    checks,
  };
  const receiptsPath = path.join(dir, 'receipts.json');
  await writeFile(receiptsPath, `${JSON.stringify(receipt)}\n`, 'utf8');
  return { dir, receipt, receiptsPath, scannerDirectory, manifestPath };
}

async function writeReceipt(pathname, value) {
  await writeFile(pathname, `${JSON.stringify(value)}\n`, 'utf8');
}

test('verifies installer, scanner manifest, scanner files, and matching check receipts', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  const result = await verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version });
  assert.deepEqual(result, { sourceCommit, version, installerPath: path.join(f.dir, 'installer.exe') });
});

test('rejects an unproven hardware check', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  f.receipt.checks.hardware.status = 'manual';
  await writeReceipt(f.receiptsPath, f.receipt);
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /hardware/);
});

test('rejects an installer whose receipt hash is wrong', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  f.receipt.installer.sha256 = 'a'.repeat(64);
  await writeReceipt(f.receiptsPath, f.receipt);
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /Installer SHA-256/);
});

test('rejects a release check tied to a different installer hash', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  f.receipt.checks.hardware.installerSha256 = 'a'.repeat(64);
  await writeReceipt(f.receiptsPath, f.receipt);
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /does not identify this installer: hardware/);
});

test('rejects missing evidence before reporting a verified release', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  f.receipt.checks.sheets.evidence.path = 'missing-evidence.txt';
  await writeReceipt(f.receiptsPath, f.receipt);
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /Evidence file is missing/);
});

test('rejects tampered evidence before reporting a verified release', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  await writeFile(path.join(f.dir, f.receipt.checks.upgrade.evidence.path), 'changed evidence');
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /Evidence SHA-256 does not match for release check: upgrade/);
});

test('accepts uppercase hexadecimal response hashes', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  f.receipt.installer.sha256 = f.receipt.installer.sha256.toUpperCase();
  for (const check of Object.values(f.receipt.checks)) {
    check.installerSha256 = check.installerSha256.toUpperCase();
    check.evidence.sha256 = check.evidence.sha256.toUpperCase();
  }
  const manifest = JSON.parse(await readFile(f.manifestPath, 'utf8'));
  for (const entry of manifest.files) entry.sha256 = entry.sha256.toUpperCase();
  await writeFile(f.manifestPath, `${JSON.stringify(manifest)}\n`, 'utf8');
  await writeReceipt(f.receiptsPath, f.receipt);
  const result = await verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version });
  assert.deepEqual(result, { sourceCommit, version, installerPath: path.join(f.dir, 'installer.exe') });
});

test('rejects a tampered installer', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  await writeFile(path.join(f.dir, 'installer.exe'), 'changed installer');
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /Installer SHA-256/);
});

test('rejects a scanner manifest from a different source commit', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  const manifest = JSON.parse(await readFile(f.manifestPath, 'utf8'));
  manifest.sourceCommit = 'f'.repeat(40);
  await writeFile(f.manifestPath, `${JSON.stringify(manifest)}\n`, 'utf8');
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /Scanner manifest/);
});

test('rejects scanner manifest path traversal', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  const manifest = JSON.parse(await readFile(f.manifestPath, 'utf8'));
  manifest.files[0].path = '../zk4500.exe';
  await writeFile(f.manifestPath, `${JSON.stringify(manifest)}\n`, 'utf8');
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /Unsafe scanner manifest path/);
});

test('rejects a package missing the scanner engine', async (t) => {
  const f = await fixture();
  t.after(() => rm(f.dir, { recursive: true, force: true }));
  const manifest = JSON.parse(await readFile(f.manifestPath, 'utf8'));
  manifest.files = manifest.files.filter((file) => file.path !== 'zk4500-worker.exe');
  await writeReceipt(f.manifestPath, manifest);
  await assert.rejects(verifyRelease({ receiptsPath: f.receiptsPath, sourceCommit, version }), /zk4500-worker\.exe/);
});
