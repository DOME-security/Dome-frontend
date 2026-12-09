import type { StellarNetwork } from '../config';
import { sha256Hex } from '../hash';

/** Canonical input hashed to derive the 32-byte repository id on chain. */
export function repoIdInput(owner: string, repo: string): string {
  return `github.com/${owner}/${repo}`.toLowerCase();
}

/** Hex-encoded 32-byte repository id matching `repoId()` in registry-client.ts. */
export function repoIdHex(owner: string, repo: string): Promise<string> {
  return sha256Hex(repoIdInput(owner, repo));
}

/** Read-only Stellar CLI simulation command for `latest(repo)` (no --source or signing). */
export function buildLatestCommand(contractId: string, network: StellarNetwork, repoHex: string): string {
  return `stellar contract invoke --id ${contractId} --network ${network} -- latest --repo ${repoHex.toLowerCase()}`;
}

/** Builds the read-only `latest` CLI command and returns the derived repo id details. */
export async function buildRepoLatestCommand(
  contractId: string,
  network: StellarNetwork,
  owner: string,
  repo: string,
): Promise<{ command: string; repoHex: string; input: string }> {
  const input = repoIdInput(owner, repo);
  const repoHex = await sha256Hex(input);
  return {
    input,
    repoHex,
    command: buildLatestCommand(contractId, network, repoHex),
  };
}

/** Read-only Stellar CLI simulation command for `indicator(hash)` (no --source or signing). */
export function buildIndicatorCommand(contractId: string, network: StellarNetwork, hash: string): string {
  return `stellar contract invoke --id ${contractId} --network ${network} -- indicator --hash ${hash.toLowerCase()}`;
}
