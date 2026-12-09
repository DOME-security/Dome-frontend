import { describe, expect, it } from 'vitest';
import { bytesToHex } from './bytes';
import { buildIndicatorCommand, buildLatestCommand, buildRepoLatestCommand, repoIdHex, repoIdInput } from './cli';
import { repoId } from './registry-client';

const CONTRACT_ID = 'CCHLCPUBLL4ROEFP5PR3JY4LUB32TLNB2KDF3DQLG3R53IK5OUW7TZUY';

describe('Stellar CLI verification command builder', () => {
  it('builds the exact read-only latest command and lowercases owner/repo', async () => {
    const lower = await buildRepoLatestCommand(CONTRACT_ID, 'testnet', 'dome-security', 'demo-repo');
    const mixed = await buildRepoLatestCommand(CONTRACT_ID, 'testnet', 'DOME-Security', 'Demo-Repo');

    expect(mixed.input).toBe('github.com/dome-security/demo-repo');
    expect(mixed.repoHex).toBe(lower.repoHex);
    expect(mixed.repoHex).toBe(bytesToHex(await repoId('DOME-Security', 'Demo-Repo')));
    expect(mixed.command).toBe(
      `stellar contract invoke --id ${CONTRACT_ID} --network testnet -- latest --repo ${mixed.repoHex}`,
    );
    expect(mixed.command).not.toContain('--source');
    expect(mixed.command).not.toContain('--sign');
  });

  it('matches repoIdHex with repoIdInput and buildLatestCommand', async () => {
    expect(repoIdInput('Org', 'Repo')).toBe('github.com/org/repo');
    const hex = await repoIdHex('Org', 'Repo');
    expect(hex).toMatch(/^[0-9a-f]{64}$/);
    expect(buildLatestCommand(CONTRACT_ID, 'mainnet', hex.toUpperCase())).toBe(
      `stellar contract invoke --id ${CONTRACT_ID} --network mainnet -- latest --repo ${hex}`,
    );
  });

  it('builds the exact read-only indicator command with lowercased hash', () => {
    const hash = 'A'.repeat(64);
    const cmd = buildIndicatorCommand(CONTRACT_ID, 'testnet', hash);
    expect(cmd).toBe(
      `stellar contract invoke --id ${CONTRACT_ID} --network testnet -- indicator --hash ${'a'.repeat(64)}`,
    );
    expect(cmd).not.toContain('--source');
  });
});
