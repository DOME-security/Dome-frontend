import type { paths } from './api-schema';

// Response shapes from dome-backend, generated from its published OpenAPI
// document (src/vendor/openapi.json, pinned in src/vendor/upstream.json →
// src/lib/api-schema.ts via `pnpm generate:api`). Never edit either file:
// move the pin with `pnpm upstream:sync` instead.
//
// The upstream document inlines every schema, so the names below are taken
// from the operations that return them.

type Json<P extends keyof paths, M extends keyof paths[P], S extends number> = paths[P][M] extends {
  responses: { [K in S]: { content: { 'application/json': infer T } } };
}
  ? T
  : never;

export type CreatedScan = Json<'/v1/scans', 'post', 202>;
export type ScanRequest = NonNullable<paths['/v1/scans']['post']['requestBody']>['content']['application/json'];
export type Scan = Json<'/v1/scans/{id}', 'get', 200>;
export type ScanReport = NonNullable<Scan['report']>;
export type Finding = ScanReport['findings'][number];
export type Location = Finding['locations'][number];
export type IncompleteRead = ScanReport['incomplete'][number];
export type Repository = Scan['repository'];
export type ScanStatus = Scan['status'];
export type Severity = Finding['severity'];
export type Verdict = ScanReport['verdict'];

export type RepoSummary = Json<'/v1/repos/{owner}/{repo}', 'get', 200>;
export type OnChainAttestation = NonNullable<RepoSummary['attestation']>;

export type IndicatorLookup = Json<'/v1/indicators/{sha256}', 'get', 200>;
export type IndicatorPage = Json<'/v1/indicators', 'get', 200>;
export type IndicatorEntry = IndicatorPage['indicators'][number];
