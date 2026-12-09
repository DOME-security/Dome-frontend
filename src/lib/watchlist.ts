import { useCallback, useState } from 'react';
import { isValidOwner, isValidRepo, parseGitHubRepo } from './github';

export interface WatchedRepo {
  owner: string;
  repo: string;
}

export interface WatchlistExport {
  version: 1;
  repos: WatchedRepo[];
}

export interface WatchlistImportResult {
  merged: WatchedRepo[];
  added: number;
  duplicates: number;
  invalid: number;
  limitSkipped: number;
  tooLarge: boolean;
}

const KEY = 'dome-watchlist';
export const WATCHLIST_MAX = 50;
export const WATCHLIST_IMPORT_MAX_BYTES = 64 * 1024;

function isWatchedRepo(value: unknown): value is WatchedRepo {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.owner === 'string' &&
    typeof candidate.repo === 'string' &&
    isValidOwner(candidate.owner) &&
    isValidRepo(candidate.repo)
  );
}

/** Reads the saved list, dropping anything that is not a valid owner/repo pair. */
export function readWatchlist(): WatchedRepo[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isWatchedRepo).slice(0, WATCHLIST_MAX);
  } catch {
    return [];
  }
}

/** Serializes the followed-repositories list into the versioned JSON export format. */
export function serializeWatchlist(list: WatchedRepo[]): string {
  const payload: WatchlistExport = {
    version: 1,
    repos: list.map(({ owner, repo }) => ({ owner, repo })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/**
 * Parses untrusted JSON or line-delimited repositories (`owner/repo` or GitHub URLs),
 * validates every entry, and merges into `existing` without duplicates up to WATCHLIST_MAX.
 */
export function parseAndMergeWatchlist(raw: string, existing: WatchedRepo[]): WatchlistImportResult {
  if (new TextEncoder().encode(raw).length > WATCHLIST_IMPORT_MAX_BYTES) {
    return {
      merged: existing,
      added: 0,
      duplicates: 0,
      invalid: 0,
      limitSkipped: 0,
      tooLarge: true,
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      merged: existing,
      added: 0,
      duplicates: 0,
      invalid: 0,
      limitSkipped: 0,
      tooLarge: false,
    };
  }

  const candidates: WatchedRepo[] = [];
  let invalid = 0;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return {
        merged: existing,
        added: 0,
        duplicates: 0,
        invalid: 1,
        limitSkipped: 0,
        tooLarge: false,
      };
    }

    let items: unknown[] | null = null;
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as Record<string, unknown>).repos)) {
      items = (parsed as { repos: unknown[] }).repos;
    }

    if (!items) {
      return {
        merged: existing,
        added: 0,
        duplicates: 0,
        invalid: 1,
        limitSkipped: 0,
        tooLarge: false,
      };
    }

    for (const item of items) {
      if (typeof item === 'string') {
        const ref = parseGitHubRepo(item);
        if (ref) candidates.push({ owner: ref.owner, repo: ref.repo });
        else invalid += 1;
      } else if (isWatchedRepo(item)) {
        candidates.push({ owner: item.owner, repo: item.repo });
      } else {
        invalid += 1;
      }
    }
  } else {
    for (const line of trimmed.split(/\r?\n/)) {
      const entry = line.trim();
      if (!entry) continue;
      const ref = parseGitHubRepo(entry);
      if (ref) candidates.push({ owner: ref.owner, repo: ref.repo });
      else invalid += 1;
    }
  }

  const seen = new Set(existing.map((r) => `${r.owner}/${r.repo}`.toLowerCase()));
  const merged = [...existing];
  let added = 0;
  let duplicates = 0;
  let limitSkipped = 0;

  for (const repo of candidates) {
    const key = `${repo.owner}/${repo.repo}`.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    if (merged.length >= WATCHLIST_MAX) {
      limitSkipped += 1;
      continue;
    }
    seen.add(key);
    merged.push(repo);
    added += 1;
  }

  return {
    merged,
    added,
    duplicates,
    invalid,
    limitSkipped,
    tooLarge: false,
  };
}

function save(list: WatchedRepo[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage blocked: the list lasts for this visit only.
  }
}

/** Repositories a maintainer follows, kept only in this browser. */
export function useWatchlist() {
  const [list, setList] = useState<WatchedRepo[]>(readWatchlist);
  const add = useCallback((repo: WatchedRepo) => {
    setList((current) => {
      const key = `${repo.owner}/${repo.repo}`.toLowerCase();
      if (current.some((r) => `${r.owner}/${r.repo}`.toLowerCase() === key)) return current;
      const next = [...current, repo].slice(0, WATCHLIST_MAX);
      save(next);
      return next;
    });
  }, []);
  const remove = useCallback((repo: WatchedRepo) => {
    setList((current) => {
      const next = current.filter((r) => r.owner !== repo.owner || r.repo !== repo.repo);
      save(next);
      return next;
    });
  }, []);
  const importText = useCallback(
    (raw: string): WatchlistImportResult => {
      const outcome = parseAndMergeWatchlist(raw, list);
      if (outcome.added > 0) {
        save(outcome.merged);
        setList(outcome.merged);
      }
      return outcome;
    },
    [list],
  );
  return { list, add, remove, importText };
}
