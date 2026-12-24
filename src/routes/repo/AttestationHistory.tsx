import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { m } from '../../i18n';
import { config } from '../../lib/config';
import { accountUrl, contractErrorCode, contractErrorMessage, shortKey } from '../../lib/registry';
import { VERDICT_TEXT } from '../../lib/rules';
import { useServices } from '../../lib/services';
import type { ChainAttestation } from '../../lib/stellar/spotcheck';
import type { Verdict } from '../../lib/types';
import ui from '../../styles/ui.module.css';
import styles from './AttestationHistory.module.css';

export const HISTORY_PAGE_SIZE = 10;
const GIT_COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;

function verdictLabel(verdict: string): string {
  return Object.hasOwn(VERDICT_TEXT, verdict) ? VERDICT_TEXT[verdict as Verdict].label : m.verdict.unreadable;
}

function historyErrorText(error: unknown): string {
  const code = contractErrorCode(error);
  return code !== null ? contractErrorMessage(code) : m.repo.historyUnavailable;
}

function HistoryEntry({ owner, repo, entry }: { owner: string; repo: string; entry: ChainAttestation }) {
  const attesterHref = accountUrl(entry.attester, config.network);
  const commitHref = GIT_COMMIT.test(entry.commit) ? `https://github.com/${owner}/${repo}/commit/${entry.commit}` : null;
  const iso = new Date(entry.at * 1000).toISOString();
  const retractorHref = entry.retractedBy ? accountUrl(entry.retractedBy, config.network) : null;
  return (
    <li className={ui.card}>
      <dl className={ui.dl}>
        <dt>{m.repo.verdict}</dt>
        <dd>{verdictLabel(entry.verdict)}</dd>
        <dt>{m.repo.commit}</dt>
        <dd className={ui.mono}>
          {commitHref ? (
            <a href={commitHref} target="_blank" rel="noreferrer" title={entry.commit}>
              {entry.commit.slice(0, 12)}
            </a>
          ) : (
            <span title={entry.commit}>{entry.commit.slice(0, 12)}</span>
          )}
        </dd>
        <dt>{m.repo.attester}</dt>
        <dd className={ui.mono}>
          {attesterHref ? (
            <a href={attesterHref} target="_blank" rel="noreferrer" title={entry.attester}>
              {shortKey(entry.attester)}
            </a>
          ) : (
            shortKey(entry.attester)
          )}
        </dd>
        <dt>{m.repo.recorded}</dt>
        <dd>
          <time dateTime={iso}>{iso.slice(0, 10)}</time>
        </dd>
        {entry.retractedBy && (
          <>
            <dt>{m.repo.historyRetractedBy}</dt>
            <dd className={ui.mono}>
              {retractorHref ? (
                <a href={retractorHref} target="_blank" rel="noreferrer" title={entry.retractedBy}>
                  {shortKey(entry.retractedBy)}
                </a>
              ) : (
                shortKey(entry.retractedBy)
              )}
            </dd>
            {entry.retractReason && (
              <>
                <dt>{m.repo.historyRetractReason}</dt>
                <dd className={ui.mono}>{entry.retractReason}</dd>
              </>
            )}
          </>
        )}
      </dl>
      {entry.retractedBy && (
        <p role="status">
          <strong>{m.repo.retracted}</strong>
        </p>
      )}
    </li>
  );
}

export function AttestationHistory({ owner, repo }: { owner: string; repo: string }) {
  const [open, setOpen] = useState(false);
  const { chain } = useServices();
  const net = config.networks[config.network];
  const query = useInfiniteQuery({
    queryKey: ['ledger', config.network, 'attestation-history', owner.toLowerCase(), repo.toLowerCase()],
    queryFn: async ({ pageParam }) => (await chain()).attestationHistory(net!, owner, repo, pageParam, HISTORY_PAGE_SIZE),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, p) => sum + p.items.length, 0);
      return loaded < lastPage.total && lastPage.items.length > 0 ? loaded : undefined;
    },
    enabled: open && Boolean(net),
    staleTime: 60_000,
    retry: false,
  });

  const entries = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section aria-labelledby="attestation-history-heading">
      <h2 id="attestation-history-heading">{m.repo.historyHeading}</h2>
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) setOpen(true);
        }}
      >
        <summary className={ui.linkButton}>{m.repo.historySummary}</summary>
        {!net ? (
          <p role="status" className={ui.muted}>
            {m.repo.historyNotConfigured}
          </p>
        ) : !open || query.isPending ? (
          <p role="status" className={ui.muted}>
            {m.repo.historyLoading}
          </p>
        ) : query.isError ? (
          <p role="alert" className={ui.warning}>
            {historyErrorText(query.error)}
          </p>
        ) : entries.length === 0 ? (
          <p className={ui.muted}>{m.repo.historyEmpty}</p>
        ) : (
          <>
            <ol className={styles.list}>
              {entries.map((entry, idx) => (
                <HistoryEntry key={`${entry.commit}:${entry.at}:${idx}`} owner={owner} repo={repo} entry={entry} />
              ))}
            </ol>
            {query.hasNextPage && (
              <p>
                <button
                  type="button"
                  className={ui.secondary}
                  onClick={() => query.fetchNextPage()}
                  disabled={query.isFetchingNextPage}
                >
                  {query.isFetchingNextPage ? m.app.loading : m.repo.historyShowOlder}
                </button>
              </p>
            )}
          </>
        )}
      </details>
    </section>
  );
}
