import { useEffect, useState } from 'react';
import { m } from '../i18n';
import ui from '../styles/ui.module.css';
import styles from './VerifyCliSection.module.css';

export interface VerifyCliSectionProps {
  command: string | null;
  derivation?: { input: string; hex: string };
}

/** Collapsible read-only Stellar CLI verification snippet with keyboard-accessible copy. */
export function VerifyCliSection({ command, derivation }: VerifyCliSectionProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    if (!command || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <details className={styles.details}>
      <summary className={styles.summary}>{m.verifyCli.heading}</summary>
      <div className={styles.body}>
        <p className={styles.intro}>{m.verifyCli.intro}</p>
        {derivation && (
          <p className={styles.derivation}>
            {m.verifyCli.repoIdDerivation(derivation.input)}{' '}
            <code className={ui.mono}>{derivation.hex}</code>
          </p>
        )}
        {command ? (
          <div className={styles.commandBlock}>
            <pre className={styles.pre} aria-label={m.verifyCli.commandLabel}>
              <code>{command}</code>
            </pre>
            <div className={styles.actions}>
              <button type="button" className={ui.secondary} onClick={() => void handleCopy()}>
                {copied ? m.verifyCli.copied : m.verifyCli.copy}
              </button>
              <span role="status" aria-live="polite" className={styles.status}>
                {copied ? m.verifyCli.copiedStatus : ''}
              </span>
            </div>
          </div>
        ) : (
          <p className={ui.muted}>{m.verifyCli.notConfigured}</p>
        )}
      </div>
    </details>
  );
}
