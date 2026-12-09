import { safeHref } from '../lib/markdown';
import { txUrl } from '../lib/registry';
import { m } from '../i18n';
import ui from '../styles/ui.module.css';

const DIGEST = /^sha256:([0-9a-f]{64})$/i;
const STELLAR_TX = /^stellar-tx:([0-9a-f]{64})$/i;

type Item = { key: string; href: string | null; label: string; title?: string };

/** One evidence entry from the registry, or null if it is not a form the app knows. */
function evidenceItem(value: string): Item | null {
  const tx = STELLAR_TX.exec(value);
  if (tx) return { key: value, href: txUrl(tx[1]!), label: m.evidence.transaction, title: tx[1]!.toLowerCase() };
  const digest = DIGEST.exec(value);
  if (digest) {
    const hex = digest[1]!.toLowerCase();
    return { key: value, href: null, label: m.evidence.digest(`${hex.slice(0, 12)}…`), title: hex };
  }
  const href = safeHref(value);
  if (href && href.startsWith('https://')) return { key: href, href, label: new URL(href).host };
  return null;
}

/**
 * Evidence from the registry: the advisory's SHA-256 digest, the Stellar
 * transaction behind the current status, or an https link shown by host so the
 * full URL cannot impersonate app text. Anything else is dropped.
 */
export function EvidenceLinks({ urls }: { urls: readonly string[] }) {
  const items = urls.map(evidenceItem).filter((i): i is Item => i !== null);
  if (!items.length) return <span className={ui.muted}>{m.checkFile.evidenceNone}</span>;
  return (
    <ul>
      {items.map((item) => (
        <li key={item.key}>
          {item.href ? (
            <a href={item.href} target="_blank" rel="noreferrer" className={ui.mono} title={item.title}>
              {item.label}
            </a>
          ) : (
            <span className={ui.mono} title={item.title}>
              {item.label}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
