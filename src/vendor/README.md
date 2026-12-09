# src/vendor: exact copies of files published by other Dome repositories

Every file here is owned by another repository in the Dome Security org. Each one is pinned, with its SHA-256, to an upstream commit in [`upstream.json`](upstream.json). CI (`upstream` job in `.github/workflows/ci.yml`) runs `node scripts/upstream.mjs check --remote`, which fails if a local copy was edited or if the pinned hash no longer matches the file upstream at that commit.

To move a pin, run `pnpm upstream:sync <owner/repo> <commit>`, review the diff, and open a pull request that changes nothing else.

| Files | Owned by | Pinned to | Why a copy and not a package |
|---|---|---|---|
| `registry-bindings/` | [Dome-contracts](https://github.com/DOME-security/Dome-contracts) `bindings/ts/src/` | [`66d3fdc`](https://github.com/DOME-security/Dome-contracts/tree/66d3fdc945742890cc9eb78e8f1a5b4904965d35/bindings/ts/src) | That commit is the contract build live on testnet (`CCHLCP…7TZUY`, Wasm `999b3af5…`, per Dome-contracts `docs/deployments.md`). `@dome-security/registry-bindings` is not on npm yet, and the bindings on Dome-contracts `main` target contract 0.2.0, which is not deployed. Switch to the npm package once a version matching the deployed contract is published. |
| `openapi.json` | [Dome-backend](https://github.com/DOME-security/Dome-backend) | `7cc41e8` | Hand-written stand-in; replaced by the published document in a follow-up. |
| `rules.json` | [Dome-backend](https://github.com/DOME-security/Dome-backend) | `7cc41e8` | Extracted stand-in; replaced by the published file in a follow-up. |

## `openapi.json`

An OpenAPI 3.1 document for the five endpoints the app calls. `pnpm generate:api` turns it into `src/lib/api-schema.ts` with `openapi-typescript`; CI fails if the generated file is stale. `info.x-source` records the commit.

Assumed shape of the API (JSON bodies; errors are `{ "error": string }` with a 4xx or 5xx status, and the app never shows that text):

| Request | Response |
|---|---|
| `POST /v1/scans` with `{ url: string, ref?: string }` (no other fields) | `202` new or `200` existing: `{ id, status, links: { self } }`; `400`, `429` |
| `GET /v1/scans/{id}` | `Scan` (below); `404` |
| `GET /v1/repos/{owner}/{repo}` | `{ repository: { owner, repo }, latestScan: Scan \| null, attestation: OnChainAttestation \| null }`. **Both null for a repository Dome has never seen** (status 200, not 404). |
| `GET /v1/indicators?limit=1..500&cursor=` | `{ indicators: { kind, value, campaign, evidence: string[] }[], nextCursor: string \| null }` |
| `GET /v1/indicators/{sha256}` | `{ sha256, known: false }` or `{ sha256, known: true, campaign, evidence: string[], ledger, txHash }` |

- `Scan`: `{ id, repository: { owner, repo, url }, ref: string | null, commit: string | null, pullRequest: number | null, status: "queued" | "running" | "done" | "failed", verdict: "clean" | "review" | "block" | "incomplete" | null, createdAt, startedAt, finishedAt, attestation: { tx } | null }`, plus `report` and `reportHash` **only once a report exists** (omitted, not null, before that) and `error` when `failed`.
- `report`: the engine's `ScanResult`: `{ tool: { name: "dome", version }, target, scope: "full" | "diff", verdict, findings, incomplete: { path, reason }[], stats: { filesInTree, filesInScope, rulesRun } }`.
- `Finding`: `{ ruleId, relatedRules: string[], severity: "info" | "review" | "block", reasonKey, reason, locations: { path, line?, column? }[], fixture?, allowed? }`. The app renders `locations[].path` as text and ignores `reason`.
- `reportHash`: lowercase hex SHA-256 of the report as canonical JSON (object keys sorted at every level, `undefined` dropped), matching `report-hash.ts`. The app recomputes it.
- `OnChainAttestation`: `{ commit, verdict, reportHash, attester, ledger, txHash, closedAt }`.
- Indicator `kind` in the backend index is `hash`, `marker`, `package` or `domain`. **This differs from the contract**, whose kinds are `task`, `font`, `config`, `script`, `package`.

## `rules.json`

Rule metadata the app uses for every word of a finding. `src/lib/rules.ts` imports it; `src/lib/rules.test.ts` checks the shape.

```json
{
  "source": { "repository": "https://github.com/DOME-security/Dome-backend", "commit": "<40-hex sha>", "path": "packages/engine/src/rules" },
  "rules": [
    {
      "id": "DOME-VSC-001",
      "title": "Task runs on folder open",
      "category": "autorun | payload | intel | stellar",
      "severity": "info | review | block",
      "summary": "One sentence; may contain `code` spans",
      "reasons": { "<reasonKey>": "Fixed sentence shown for findings with that reasonKey" },
      "why": "Why it matters, a few sentences",
      "references": [{ "title": "…", "url": "https://…" }]
    }
  ]
}
```

Assumptions: rule IDs match `DOME-[A-Z]{3}-\d{3}`; every `Finding.reasonKey` the API sends is a key of that rule's `reasons`; reference URLs are `https`. An unknown rule ID or reason key renders a generic label, never API text. Refresh with `node scripts/sync-rules.mjs <dome-backend checkout>`, which reads the TypeScript sources as syntax and executes nothing.

## `registry-bindings/`

`client.ts`, `types.ts` and `index.ts` copied unchanged from `bindings/ts/src/` in Dome-contracts at the pinned commit (generated by `stellar-js generate` from the contract spec). They are not edited, linted or reformatted here, so a future copy can be compared with `diff`. Their one dependency, `@stellar/stellar-sdk`, is pinned to `17.2.1`, the version the bindings were generated with. The app only reaches them through `src/lib/stellar/registry-client.ts`, which is loaded on demand.

Contract interface the app relies on (byte fields are `Uint8Array`; the app converts to and from lowercase hex):

| Method | Arguments | Returns | Used for |
|---|---|---|---|
| `indicator` | `{ hash: BytesN<32> }` | `Indicator \| null` | Indicator page, ledger record and spot-check |
| `is_known_bad` | `{ hash }` | `boolean` (true only for `active`) | Registry list spot-check |
| `latest` | `{ repo: BytesN<32> }` | `Attestation \| null` | Repository page spot-check |
| `is_curator` | `{ account }` | `boolean` | Curator console |
| `propose` | `{ curator, i: { hash, kind, campaign, evidence } }` | `Result<null, Error>` | Curator console |
| `approve` | `{ curator, hash }` | `Result<null, Error>` | Curator console |
| `retract` | `{ curator, hash, reason }` | `Result<null, Error>` | Curator console |

- `Indicator`: `{ hash, kind: "task" | "font" | "config" | "script" | "package", campaign, evidence: BytesN<32>, status: "proposed" | "active" | "retracted", approvals: Address[], proposed_at: u64 (seconds), retracted_by: Address | null, retract_reason: BytesN<32> | null }`.
- `Attestation`: `{ repo, commit: Bytes (20 or 32 raw bytes), verdict: "clean" | "review" | "block" | "unreadable", report: BytesN<32>, rules, scanner, attester, at, retracted_by, retract_reason }`.
- `evidence` and `reason` are SHA-256 hashes of documents published elsewhere (dome-contracts `docs/publication-policy.md`).
- The attestation `repo` key is SHA-256 of `github.com/<owner>/<repo>` **lowercased**. Dome-backend uses the same key (`repoIdOf` in `packages/registry-client/src/schema.ts`), and so does the Dome-contracts testnet seed script.
- Contract errors surface as `Error(Contract, #N)`; `N` maps to the append-only codes in `errors.rs`, mirrored in `src/lib/registry.ts`.
