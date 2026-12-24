import { Client, type Attestation, type Indicator } from '../../vendor/registry-bindings';
import type { NetworkConfig } from '../config';
import { sha256Hex } from '../hash';
import { bytesToHex, hexToBytes } from './bytes';
import { PASSPHRASE } from './networks';
import type { AttestationHistoryPage, ChainAttestation, ChainIndicator } from './spotcheck';
import type { CuratorAction, PreparedTransaction, RegistryChain, SignTransaction } from './types';

// Reads and curator transactions through the generated contract bindings
// (src/vendor/registry-bindings). This module pulls in the Stellar SDK, so it is
// only ever loaded with a dynamic import.

function client(net: NetworkConfig, publicKey?: string): Client {
  return new Client({
    contractId: net.contractId,
    networkPassphrase: PASSPHRASE[net.network],
    rpcUrl: net.rpcUrl,
    publicKey,
  });
}

function toChainIndicator(i: Indicator): ChainIndicator {
  return {
    hash: bytesToHex(i.hash),
    kind: i.kind,
    campaign: i.campaign,
    status: i.status,
    approvals: i.approvals,
    evidence: bytesToHex(i.evidence),
    retractedBy: i.retracted_by ?? null,
    retractReason: i.retract_reason ? bytesToHex(i.retract_reason) : null,
    proposedAt: Number(i.proposed_at),
  };
}

function toChainAttestation(a: Attestation): ChainAttestation {
  return {
    commit: bytesToHex(a.commit),
    verdict: a.verdict,
    report: bytesToHex(a.report),
    attester: a.attester,
    at: Number(a.at),
    retractedBy: a.retracted_by ?? null,
    retractReason: a.retract_reason ? bytesToHex(a.retract_reason) : null,
  };
}

/** Paging arithmetic over the contract's oldest-first `attestation_count` + `history` (max 50), returning newest first. */
export async function readAttestationHistory(
  contract: Pick<Client, 'attestation_count' | 'history'>,
  repo: Uint8Array,
  start: number,
  limit: number,
): Promise<AttestationHistoryPage> {
  if (start < 0 || limit < 1 || limit > 50) throw new Error('Error(Contract, #8)');
  const total = (await contract.attestation_count({ repo })).result;
  const end = total - start;
  if (total <= 0 || end <= 0) return { total, items: [] };
  const chainStart = Math.max(0, end - limit);
  const tx = await contract.history({ repo, start: chainStart, limit: end - chainStart });
  if (tx.result.isErr()) throw new Error(`Error(Contract, #${(tx.result.unwrapErr() as { code?: number }).code ?? 0})`);
  return { total, items: [...tx.result.unwrap()].reverse().map(toChainAttestation) };
}

/** Repository id convention shared with dome-backend: SHA-256 of `github.com/<owner>/<repo>`, lowercased. */
export async function repoId(owner: string, repo: string): Promise<Uint8Array> {
  return hexToBytes(await sha256Hex(`github.com/${owner}/${repo}`.toLowerCase()));
}

async function build(net: NetworkConfig, action: CuratorAction, source: string) {
  const c = client(net, source);
  switch (action.type) {
    case 'propose':
      return c.propose({
        curator: source,
        i: { hash: hexToBytes(action.hash), kind: action.kind, campaign: action.campaign, evidence: hexToBytes(action.evidence) },
      });
    case 'approve':
      return c.approve({ curator: source, hash: hexToBytes(action.hash) });
    case 'retract':
      return c.retract({ curator: source, hash: hexToBytes(action.hash), reason: hexToBytes(action.reason) });
  }
}

export const sorobanRegistry: RegistryChain = {
  async indicator(net, hash) {
    const tx = await client(net).indicator({ hash: hexToBytes(hash) });
    return tx.result ? toChainIndicator(tx.result) : null;
  },

  async isKnownBad(net, hash) {
    return (await client(net).is_known_bad({ hash: hexToBytes(hash) })).result;
  },

  async latestAttestation(net, owner, repo) {
    const tx = await client(net).latest({ repo: await repoId(owner, repo) });
    return tx.result ? toChainAttestation(tx.result) : null;
  },

  async attestationHistory(net, owner, repo, start, limit) {
    return readAttestationHistory(client(net), await repoId(owner, repo), start, limit);
  },

  async isCurator(net, account) {
    return (await client(net).is_curator({ account })).result;
  },

  async prepare(net, action, source): Promise<PreparedTransaction> {
    // One call builds and simulates exactly one contract invocation.
    const tx = await build(net, action, source);
    const result = tx.result;
    if (result.isErr()) throw new Error(`Error(Contract, #${(result.unwrapErr() as { code?: number }).code ?? 0})`);
    return {
      action,
      network: net.network,
      source,
      feeStroops: tx.built?.fee ?? '0',
      async submit(sign: SignTransaction) {
        const sent = await tx.signAndSend({ signTransaction: sign });
        return { txHash: sent.sendTransactionResponse?.hash ?? '' };
      },
    };
  },
};
