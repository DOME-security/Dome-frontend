import { describe, expect, it } from 'vitest';
import {
  parseAndMergeWatchlist,
  serializeWatchlist,
  WATCHLIST_IMPORT_MAX_BYTES,
  WATCHLIST_MAX,
} from './watchlist';

describe('watchlist export and import parser', () => {
  it('round-trips version 1 JSON format', () => {
    const initial = [
      { owner: 'dome-security', repo: 'dome-frontend' },
      { owner: 'stellar', repo: 'rs-soroban-sdk' },
    ];
    const json = serializeWatchlist(initial);
    expect(JSON.parse(json)).toEqual({ version: 1, repos: initial });

    const res = parseAndMergeWatchlist(json, []);
    expect(res).toEqual({
      merged: initial,
      added: 2,
      duplicates: 0,
      invalid: 0,
      limitSkipped: 0,
      tooLarge: false,
    });
  });

  it('parses line-delimited owner/repo and GitHub URLs', () => {
    const raw = [
      'dome-security/dome-frontend',
      'https://github.com/stellar/stellar-cli.git',
      '  https://github.com/owner/repo/tree/main  ',
      '',
    ].join('\n');
    const res = parseAndMergeWatchlist(raw, []);
    expect(res.added).toBe(3);
    expect(res.invalid).toBe(0);
    expect(res.merged).toEqual([
      { owner: 'dome-security', repo: 'dome-frontend' },
      { owner: 'stellar', repo: 'stellar-cli' },
      { owner: 'owner', repo: 'repo' },
    ]);
  });

  it('deduplicates case-insensitively against existing and within import', () => {
    const existing = [{ owner: 'Dome-Security', repo: 'Dome-Frontend' }];
    const raw = ['dome-security/dome-frontend', 'org/app', 'ORG/APP'].join('\n');
    const res = parseAndMergeWatchlist(raw, existing);
    expect(res.added).toBe(1);
    expect(res.duplicates).toBe(2);
    expect(res.merged).toEqual([
      { owner: 'Dome-Security', repo: 'Dome-Frontend' },
      { owner: 'org', repo: 'app' },
    ]);
  });

  it('rejects hostile strings, traversal paths, and oversized names', () => {
    const tooLongOwner = `${'a'.repeat(40)}/repo`;
    const raw = JSON.stringify({
      version: 1,
      repos: [
        { owner: '../x', repo: 'y' },
        { owner: '<script>alert(1)</script>', repo: 'evil' },
        tooLongOwner,
        { owner: 'good-owner', repo: 'good-repo' },
      ],
    });
    const res = parseAndMergeWatchlist(raw, []);
    expect(res.added).toBe(1);
    expect(res.invalid).toBe(3);
    expect(res.merged).toEqual([{ owner: 'good-owner', repo: 'good-repo' }]);
  });

  it('enforces the 50-repository maximum', () => {
    const lines = Array.from({ length: WATCHLIST_MAX + 5 }, (_, i) => `owner/repo-${i}`).join('\n');
    const res = parseAndMergeWatchlist(lines, []);
    expect(res.merged).toHaveLength(WATCHLIST_MAX);
    expect(res.added).toBe(WATCHLIST_MAX);
    expect(res.limitSkipped).toBe(5);
  });

  it('rejects input larger than 64 KB', () => {
    const oversized = 'a'.repeat(WATCHLIST_IMPORT_MAX_BYTES + 1);
    const res = parseAndMergeWatchlist(oversized, []);
    expect(res.tooLarge).toBe(true);
    expect(res.added).toBe(0);
    expect(res.merged).toEqual([]);
  });
});
