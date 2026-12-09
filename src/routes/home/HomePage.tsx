import { Link } from 'react-router';
import { InlineNodes } from '../../components/SafeMarkdown';
import { m } from '../../i18n';
import { parseInline } from '../../lib/markdown';
import { describeRule, ruleDocsUrl, RULES } from '../../lib/rules';
import ui from '../../styles/ui.module.css';
import styles from './HomePage.module.css';

// The Stellar rules, by ID, from dome-backend's published rule table.
const STELLAR_RULES = Object.keys(RULES)
  .filter((id) => RULES[id]!.category === 'stellar')
  .sort()
  .map(describeRule);

const RULES_INDEX = 'https://github.com/DOME-security/Dome-backend/tree/main/docs/rules';

export function HomePage() {
  const t = m.home;
  return (
    <>
      <title>{m.app.title}</title>
      <section className={styles.hero}>
        <h1>{t.heading}</h1>
        <p className={ui.lead}>{t.lead}</p>
        <div className={styles.actions}>
          <Link to="/check/repo" className={ui.button}>
            {t.checkRepo}
          </Link>
          <Link to="/wave" className={ui.secondary}>
            {t.seeWave}
          </Link>
        </div>
        <p className={`${ui.hint} ${styles.status}`}>{t.status}</p>
      </section>

      <section aria-labelledby="how-heading">
        <h2 id="how-heading">{t.howHeading}</h2>
        <ol className={styles.steps}>
          {t.how.map((step, i) => (
            <li key={step.title} className={ui.card}>
              <h3>
                <span className={styles.number}>{i + 1}.</span> {step.title}
              </h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="stellar-heading">
        <h2 id="stellar-heading">{t.stellarHeading}</h2>
        <p>{t.stellarLead}</p>
        <ul className={styles.rules}>
          {STELLAR_RULES.map((rule) => (
            <li key={rule.id}>
              <a href={ruleDocsUrl(rule)!} target="_blank" rel="noreferrer">
                {rule.title}
              </a>{' '}
              <span className={ui.mono}>({rule.id})</span>: <InlineNodes nodes={parseInline(rule.summary)} />
            </li>
          ))}
        </ul>
        <p>
          <a href={RULES_INDEX} target="_blank" rel="noreferrer">
            {t.stellarRulesLink}
          </a>
        </p>
      </section>

      <section aria-labelledby="safe-heading">
        <h2 id="safe-heading">{t.safeHeading}</h2>
        <ol className={styles.steps}>
          {t.steps.map((step) => (
            <li key={step.title} className={ui.card}>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="more-heading">
        <h2 id="more-heading">{t.moreHeading}</h2>
        <ul className={styles.links}>
          {t.more.map((item) => (
            <li key={item.to}>
              <Link to={item.to}>{item.link}</Link>: {item.text}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
