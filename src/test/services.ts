import { afterEach, vi } from 'vitest';
import type { Services } from '../lib/services';
import { readAttestationHistory } from '../lib/stellar/registry-client';
import type { RegistryChain, Wallet } from '../lib/stellar/types';
import type { Attestation } from '../vendor/registry-bindings';

const offline = () => Promise.reject(new Error('No Stellar RPC in unit tests'));

/** A chain that is unreachable unless a test overrides a method. */
export function fakeChain(overrides: Partial<RegistryChain> = {}): RegistryChain {
  return {
    indicator: vi.fn(offline),
    isKnownBad: vi.fn(offline),
    latestAttestation: vi.fn(offline),
    attestationHistory: vi.fn(offline),
    isCurator: vi.fn(offline),
    prepare: vi.fn(offline),
    ...overrides,
  };
}

/** A wallet that is not installed unless a test overrides a method. */
export function fakeWallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    name: 'Test wallet',
    isAvailable: vi.fn(() => Promise.resolve(false)),
    connect: vi.fn(offline),
    current: vi.fn(() => Promise.resolve(null)),
    signTransaction: vi.fn(offline),
    ...overrides,
  };
}

let current: { chain: RegistryChain; wallet: Wallet } = { chain: fakeChain(), wallet: fakeWallet() };

/** Use these fakes for the next renderRoute call in this test. */
export function setFakes(fakes: { chain?: RegistryChain; wallet?: Wallet }): void {
  current = { ...current, ...fakes };
}

export function testServices(): Services {
  const { chain, wallet } = current;
  return { chain: () => Promise.resolve(chain), wallet: () => Promise.resolve(wallet) };
}

/** Fake `attestationHistory` backed by an oldest-first array of contract `Attestation`s, exercising `readAttestationHistory`. */
export function fakeAttestationHistory(records: Attestation[]): RegistryChain['attestationHistory'] {
  const contract = {
    attestation_count: vi.fn(async () => ({ result: records.length }) as never),
    history: vi.fn(async ({ start, limit }: { repo: Uint8Array; start: number; limit: number }) => {
      if (limit < 1 || limit > 50) {
        return { result: { isErr: () => true, unwrapErr: () => ({ code: 8 }), unwrap: () => [] } } as never;
      }
      const slice = records.slice(start, start + limit);
      return { result: { isErr: () => false, unwrapErr: () => null, unwrap: () => slice } } as never;
    }),
  };
  return (_net, _owner, _repo, start, limit) => readAttestationHistory(contract, new Uint8Array(32), start, limit);
}

afterEach(() => {
  current = { chain: fakeChain(), wallet: fakeWallet() };
});
