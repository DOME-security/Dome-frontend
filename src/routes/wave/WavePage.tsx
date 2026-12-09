import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { InlineNodes } from '../../components/SafeMarkdown';
import { WAVE_REPOS, type WaveRepo } from '../../content/wave-repos';
import { m } from '../../i18n';
import { config, type NetworkConfig } from '../../lib/config';
import { parseInline } from '../../lib/markdown';
import { accountUrl, contractUrl, NETWORK_LABEL, shortKey } from '../../lib/registry';
import { VERDICT_TEXT } from '../../lib/rules';
import { useServices } from '../../lib/services';
import type { ChainAttestation } from '../../lib/stellar/spotcheck';
import type { Verdict } from '../../lib/types';
import ui from '../../styles/ui.module.css';
import styles from './WavePage.module.css';

const t = m.wave;
const COMMIT = /^[0-9a-f]{40}$/;

/** The contract's verdicts are clean, review, block and unreadable. */
function verdictLabel(verdict: string): string {
  return Object.hasOwn(VERDICT_TEXT, verdict) ? VERDICT_TEXT[verdict as Verdict].label : m.verdict.unreadable;
}

function Attestation({ entry, attestation }: { entry: WaveRepo; attestation: ChainAttestation }) {
  const attester = accountUrl(attestation.attester);
  const commitHref =
    !entry.demo && COMMIT.test(attestation.commit)
      ? `https://github.com/${entry.owner}/${entry.repo}/commit/${attestation.commit}`
      : null;
  return (
    <>
      <dl className={ui.dl}>
        <dt>{t.verdict}</dt>
        <dd>
          <strong>{verdictLabel(attestation.verdict)}</strong>
        </dd>
        <dt>{t.commit}</dt>
        <dd className={ui.mono}>
          {commitHref ? (
            <a href={commitHref} target="_blank" rel="noreferrer" title={attestation.commit}>
              {attestation.commit.slice(0, 12)}
            </a>
          ) : (
            <span title={attestation.commit}>{attestation.commit.slice(0, 12)}</span>
          )}
        </dd>
        <dt>{t.attester}</dt>
        <dd className={ui.mono}>
          {attester ? (
            <a href={attester} target="_blank" rel="noreferrer" title={attestation.attester}>
              {shortKey(attestation.attester)}
            </a>
          ) : (
            shortKey(attestation.attester)
          )}
        </dd>
        <dt>{t.recorded}</dt>
        <dd>
          <time dateTime={new Date(attestation.at * 1000).toISOString()}>
            {new Date(attestation.at * 1000).toISOString().slice(0, 10)}
          </time>
        </dd>
      </dl>
      {attestation.retractedBy && (
        <p role="alert">
          <strong>{t.retracted}</strong>
        </p>
      )}
    </>
  );
}

function RepoCard({ entry, net }: { entry: WaveRepo; net: NetworkConfig }) {
  const { chain } = useServices();
  const name = `${entry.owner}/${entry.repo}`;
  const query = useQuery({
    queryKey: ['ledger', net.network, 'attestation', entry.owner.toLowerCase(), entry.repo.toLowerCase()],
    queryFn: async () => (await chain()).latestAttestation(net, entry.owner, entry.repo),
    staleTime: 60_000,
    retry: 1,
  });
  return (
    <li className={ui.card}>
      <h2 className={`${ui.mono} ${styles.name}`}>
        {entry.demo ? (
          name
        ) : (
          <a href={`https://github.com/${name}`} target="_blank" rel="noreferrer">
            {name}
          </a>
        )}
      </h2>
      {entry.demo && (
        <p className={ui.hint}>
          <strong>{t.demo}.</strong> {t.demoNote}
        </p>
      )}
      {query.isPending ? (
        <p role="status" className={ui.muted}>
          {t.reading}
        </p>
      ) : query.isError ? (
        <p role="status">{t.unavailable}</p>
      ) : query.data ? (
        <Attestation entry={entry} attestation={query.data} />
      ) : (
        <p>
          {t.none}
          {!entry.demo && (
            <>
              {' '}
              <Link to="/check/repo">{t.checkNow}</Link>
            </>
          )}
        </p>
      )}
      {!entry.demo && (
        <p>
          <Link to={`/repos/${entry.owner}/${entry.repo}`}>{t.details}</Link>
        </p>
      )}
    </li>
  );
}

export function WavePage() {
  const net = config.networks[config.network];
  const contract = contractUrl(config.registryContractId);
  const network = NETWORK_LABEL[config.network];
  return (
    <div className={ui.wide}>
      <title>{m.app.titleSuffix(t.title)}</title>
      <h1>{t.title}</h1>
      <p className={ui.lead}>{t.lead}</p>
      {net ? (
        <>
          <p>
            {t.contract(network)}{' '}
            {contract ? (
              <a href={contract} target="_blank" rel="noreferrer" className={ui.mono} title={config.registryContractId}>
                {shortKey(config.registryContractId)}
              </a>
            ) : (
              <span className={ui.mono}>{shortKey(config.registryContractId)}</span>
            )}
          </p>
          <ul className={styles.list} aria-label={t.listLabel}>
            {WAVE_REPOS.map((entry) => (
              <RepoCard key={`${entry.owner}/${entry.repo}`} entry={entry} net={net} />
            ))}
          </ul>
        </>
      ) : (
        <p role="status">{t.notConfigured}</p>
      )}
      <section aria-labelledby="wave-add-heading">
        <h2 id="wave-add-heading">{t.addHeading}</h2>
        <p>
          <InlineNodes nodes={parseInline(t.addBody)} />
        </p>
      </section>
    </div>
  );
}
