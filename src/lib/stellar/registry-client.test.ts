import { describe, expect, it, vi } from 'vitest';
import type { NetworkConfig } from '../config';
import { fakeAttestationHistory, fakeChain } from '../../test/services';
import type { Attestation } from '../../vendor/registry-bindings';
import { hexToBytes } from './bytes';
import { readAttestationHistory } from './registry-client';

const NET: NetworkConfig = {
  network: 'testnet',
  rpcUrl: 'https://soroban-testnet.stellar.org',
  contractId: `C${'A'.repeat(55)}`,
};

function makeAttestation(index: number, overrides: Partial<Attestation> = {}): Attestation {
  const hex = index.toString(16).padStart(40, '0');
  return {
    at: BigInt(1_790_000_000 + index * 60),
    attester: `G${'B'.repeat(55)}`,
    commit: hexToBytes(hex),
    repo: new Uint8Array(32),
    report: hexToBytes(index.toString(16).padStart(64, '0')),
    retract_reason: null,
    retracted_by: null,
    rules: new Uint8Array(32),
    scanner: 1,
    verdict: index % 2 === 0 ? 'clean' : 'review',
    ...overrides,
  };
}

describe('attestationHistory paging', () => {
  it('returns an empty page without calling history when count is zero', async () => {
    const attestation_count = vi.fn(async () => ({ result: 0 }) as never);
    const history = vi.fn();
    const page = await readAttestationHistory({ attestation_count, history }, new Uint8Array(32), 0, 10);
    expect(page).toEqual({ total: 0, items: [] });
    expect(attestation_count).toHaveBeenCalledOnce();
    expect(history).not.toHaveBeenCalled();
  });

  it('pages newest-first across 23 attestations with exact start/limit arithmetic', async () => {
    const records = Array.from({ length: 23 }, (_, i) => makeAttestation(i));
    const chain = fakeChain({ attestationHistory: fakeAttestationHistory(records) });

    const p1 = await chain.attestationHistory(NET, 'dome-security', 'demo-repo', 0, 10);
    expect(p1.total).toBe(23);
    expect(p1.items.map((x) => parseInt(x.commit, 16))).toEqual([22, 21, 20, 19, 18, 17, 16, 15, 14, 13]);

    const p2 = await chain.attestationHistory(NET, 'dome-security', 'demo-repo', 10, 10);
    expect(p2.items.map((x) => parseInt(x.commit, 16))).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);

    const p3 = await chain.attestationHistory(NET, 'dome-security', 'demo-repo', 20, 10);
    expect(p3.items.map((x) => parseInt(x.commit, 16))).toEqual([2, 1, 0]);

    const pastEnd = await chain.attestationHistory(NET, 'dome-security', 'demo-repo', 23, 10);
    expect(pastEnd).toEqual({ total: 23, items: [] });
  });

  it('decodes retracted_by and retract_reason and surfaces contract errors', async () => {
    const reasonHex = 'c'.repeat(64);
    const records = [
      makeAttestation(0, {
        retracted_by: `G${'D'.repeat(55)}`,
        retract_reason: hexToBytes(reasonHex),
      }),
    ];
    const chain = fakeChain({ attestationHistory: fakeAttestationHistory(records) });
    const page = await chain.attestationHistory(NET, 'dome-security', 'demo-repo', 0, 10);
    expect(page.items[0]).toMatchObject({
      retractedBy: `G${'D'.repeat(55)}`,
      retractReason: reasonHex,
    });

    await expect(chain.attestationHistory(NET, 'dome-security', 'demo-repo', 0, 0)).rejects.toThrow('Error(Contract, #8)');
    await expect(chain.attestationHistory(NET, 'dome-security', 'demo-repo', 0, 51)).rejects.toThrow('Error(Contract, #8)');
  });
});
