import rulesFile from '../vendor/rules.json';
import { m } from '../i18n';
import type { Severity, Verdict } from './types';

// Every word a user reads about a finding comes from the app. The backend
// sends rule IDs, reason keys and severities; the text for them comes from
// dome-backend's published rule metadata (packages/engine/rules.json), copied
// unchanged to src/vendor/rules.json and pinned in src/vendor/upstream.json.
// Text from a scanned repository or the API never reaches a verdict.

export type RuleCategory = 'autorun' | 'payload' | 'intel' | 'stellar';

/** One entry of dome-backend's rules.json (schemaVersion 1). */
interface PublishedRule {
  id: string;
  level: Severity;
  category: RuleCategory;
  title: string;
  description: string;
  reasons: Record<string, string>;
  docsUrl?: string;
}

export interface RuleText {
  title: string;
  category: RuleCategory;
  /** Default level before grading; the finding's own severity wins. */
  severity: Severity;
  /** One sentence; may contain `code` spans. */
  summary: string;
  /** Fixed text for each reason key the rule can report. */
  reasons: Record<string, string>;
}

/** The rules.json schema this app reads. A new major schema fails the unit tests before it ships. */
export const RULES_SCHEMA_VERSION = rulesFile.schemaVersion;

/** Engine version the rule table was published with. */
export const RULES_ENGINE_VERSION = rulesFile.engineVersion;

export const RULES: Record<string, RuleText> = Object.fromEntries(
  (rulesFile.rules as unknown as PublishedRule[]).map((rule) => [
    rule.id,
    { title: rule.title, category: rule.category, severity: rule.level, summary: rule.description, reasons: rule.reasons },
  ]),
);

/** Each rule's documentation page in dome-backend: why it matters, false positives, references. */
const RULE_DOCS = 'https://github.com/DOME-security/Dome-backend/blob/main/docs/rules';

const RULE_ID = /^DOME-[A-Z]{3}-\d{3}$/;

export interface DescribedRule extends RuleText {
  id: string;
  known: boolean;
}

/** Fixed text for a rule. Unknown IDs get generic wording; the ID itself is shown only if it has the expected shape. */
export function describeRule(ruleId: string): DescribedRule {
  const rule = Object.hasOwn(RULES, ruleId) ? RULES[ruleId] : undefined;
  if (rule) return { ...rule, id: ruleId, known: true };
  return {
    id: RULE_ID.test(ruleId) ? ruleId : m.unknownRule.id,
    known: false,
    title: m.unknownRule.title,
    category: 'autorun',
    severity: 'review',
    summary: m.unknownRule.summary,
    reasons: {},
  };
}

/** Link to a known rule's documentation, or null for unknown rules. */
export function ruleDocsUrl(rule: DescribedRule): string | null {
  return rule.known ? `${RULE_DOCS}/${rule.id}.md` : null;
}

/** The rule's own wording for a reason key, or null. Never the API's `reason` field. */
export function reasonText(rule: RuleText, reasonKey: string): string | null {
  return Object.hasOwn(rule.reasons, reasonKey) ? rule.reasons[reasonKey]! : null;
}

export const SEVERITY_TEXT: Record<Severity, { label: string; icon: string; description: string }> = m.severity;

export const SEVERITY_ORDER: Record<Severity, number> = { block: 0, review: 1, info: 2 };

const VERDICT_TONE: Record<Verdict, Severity | 'clean'> = {
  block: 'block',
  review: 'review',
  clean: 'clean',
  incomplete: 'review',
};

export const VERDICT_TEXT: Record<Verdict, { label: string; summary: string; tone: Severity | 'clean' }> = Object.fromEntries(
  (Object.keys(VERDICT_TONE) as Verdict[]).map((v) => [v, { ...m.verdict[v], tone: VERDICT_TONE[v] }]),
) as Record<Verdict, { label: string; summary: string; tone: Severity | 'clean' }>;

export const INCOMPLETE_TEXT: Record<string, string> = m.incomplete;

/** Shown at the end of every report. */
export const HONESTY_NOTICE = m.honestyNotice;
