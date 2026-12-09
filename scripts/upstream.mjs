#!/usr/bin/env node
// Files in src/vendor/ are exact copies of files published by the other Dome
// repositories, each pinned to a commit in src/vendor/upstream.json with its
// SHA-256. This script is the only way those copies change.
//
//   node scripts/upstream.mjs check            local copies match the pinned hashes (offline)
//   node scripts/upstream.mjs check --remote   ...and each pinned hash matches upstream at its commit
//   node scripts/upstream.mjs sync <repository> <commit>
//                                              re-download every file from <repository> at <commit>
//                                              and re-pin it (review the diff before committing)
//
// Files are fetched as bytes from raw.githubusercontent.com and never executed.
// Uses only Node built-ins, so it runs without `pnpm install`.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockPath = path.join(root, 'src/vendor/upstream.json');
const COMMIT = /^[0-9a-f]{40}$/;
const REPOSITORY = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readLock() {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  for (const f of lock.files) {
    if (!REPOSITORY.test(f.repository) || !COMMIT.test(f.commit) || !/^[0-9a-f]{64}$/.test(f.sha256)) {
      throw new Error(`upstream.json: bad entry for ${f.local}`);
    }
    if (path.isAbsolute(f.local) || f.local.split('/').includes('..') || !f.local.startsWith('src/vendor/')) {
      throw new Error(`upstream.json: local path must be inside src/vendor/: ${f.local}`);
    }
  }
  return lock;
}

async function fetchUpstream(f) {
  const url = `https://raw.githubusercontent.com/${f.repository}/${f.commit}/${f.path}`;
  const res = await fetch(url, { redirect: 'error' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function check(remote) {
  const lock = readLock();
  let failed = 0;
  for (const f of lock.files) {
    const label = `${f.local} (${f.repository}@${f.commit.slice(0, 7)}:${f.path})`;
    let local;
    try {
      local = readFileSync(path.join(root, f.local));
    } catch {
      console.error(`missing   ${label}`);
      failed++;
      continue;
    }
    if (sha256(local) !== f.sha256) {
      console.error(`modified  ${label}: edit upstream and run sync instead of editing the copy`);
      failed++;
      continue;
    }
    if (remote && sha256(await fetchUpstream(f)) !== f.sha256) {
      console.error(`drifted   ${label}: the pinned hash does not match upstream at that commit`);
      failed++;
      continue;
    }
    console.log(`ok        ${label}`);
  }
  if (failed) {
    console.error(`upstream: ${failed} of ${lock.files.length} file(s) do not match their pin`);
    process.exit(1);
  }
}

async function sync(repository, commit) {
  if (!REPOSITORY.test(repository ?? '') || !COMMIT.test(commit ?? '')) {
    console.error('usage: node scripts/upstream.mjs sync <owner/repo> <40-hex commit>');
    process.exit(2);
  }
  const lock = readLock();
  const files = lock.files.filter((f) => f.repository === repository);
  if (!files.length) throw new Error(`no files pinned from ${repository}`);
  for (const f of files) {
    const bytes = await fetchUpstream({ ...f, commit });
    mkdirSync(path.dirname(path.join(root, f.local)), { recursive: true });
    writeFileSync(path.join(root, f.local), bytes);
    f.commit = commit;
    f.sha256 = sha256(bytes);
    console.log(`synced    ${f.local} from ${repository}@${commit.slice(0, 7)}:${f.path}`);
  }
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'check') await check(args.includes('--remote'));
else if (command === 'sync') await sync(args[0], args[1]);
else {
  console.error('usage: node scripts/upstream.mjs check [--remote] | sync <owner/repo> <commit>');
  process.exit(2);
}
