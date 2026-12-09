import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WAVE_REPOS } from '../../content/wave-repos';
import type { ChainAttestation } from '../../lib/stellar/spotcheck';
import { renderRoute } from '../../test/render';
import { sentRequests } from '../../test/server';
import { fakeChain, setFakes } from '../../test/services';

const COMMIT = '7fd1a60b01f91b314f59955a4e4d4e80d8edf11d';
const ATTESTER = `G${'C'.repeat(55)}`;

const attestation = (overrides: Partial<ChainAttestation> = {}): ChainAttestation => ({
  commit: COMMIT,
  verdict: 'clean',
  report: 'd'.repeat(64),
  attester: ATTESTER,
  at: 1_793_172_400,
  retractedBy: null,
  ...overrides,
});

function card(name: string) {
  return screen.getByRole('heading', { name }).closest('li')!;
}

describe('/wave', () => {
  it('reads every listed repository from the ledger, not the Dome API', async () => {
    const latestAttestation = vi.fn((_net, owner: string) => Promise.resolve(owner === 'DOME-security' ? null : attestation()));
    setFakes({ chain: fakeChain({ latestAttestation }) });
    renderRoute('/wave');

    expect(await screen.findByRole('heading', { name: 'Stellar Wave repositories' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('No attestation on the ledger yet.')).toHaveLength(3));
    expect(latestAttestation).toHaveBeenCalledTimes(WAVE_REPOS.length);
    expect(latestAttestation).toHaveBeenCalledWith(
      expect.objectContaining({ network: 'testnet' }),
      'DOME-security',
      'Dome-frontend',
    );
    expect(sentRequests).toHaveLength(0);

    expect(screen.getByRole('link', { name: 'CCHL…TZUY' })).toHaveAttribute(
      'href',
      'https://stellar.expert/explorer/testnet/contract/CCHLCPUBLL4ROEFP5PR3JY4LUB32TLNB2KDF3DQLG3R53IK5OUW7TZUY',
    );
  });

  it('shows the latest attestation with stellar.expert and GitHub links', async () => {
    setFakes({ chain: fakeChain({ latestAttestation: () => Promise.resolve(attestation({ verdict: 'review' })) }) });
    renderRoute('/wave');

    await screen.findAllByText('Needs review');
    const frontend = card('DOME-security/Dome-frontend');
    expect(within(frontend).getByRole('link', { name: COMMIT.slice(0, 12) })).toHaveAttribute(
      'href',
      `https://github.com/DOME-security/Dome-frontend/commit/${COMMIT}`,
    );
    expect(within(frontend).getByRole('link', { name: 'GCCC…CCCC' })).toHaveAttribute(
      'href',
      `https://stellar.expert/explorer/testnet/account/${ATTESTER}`,
    );
    expect(within(frontend).getByText('2026-10-28')).toBeInTheDocument();
  });

  it('labels demo data and never links it to GitHub', async () => {
    setFakes({ chain: fakeChain({ latestAttestation: () => Promise.resolve(attestation()) }) });
    renderRoute('/wave');

    await screen.findAllByText('No known pattern found');
    const demo = card('dome-security/demo-repo');
    expect(within(demo).getByText(/Testnet demo data/)).toBeInTheDocument();
    expect(within(demo).queryByRole('link', { name: /demo-repo|7fd1a60b01f9/ })).not.toBeInTheDocument();
  });

  it('says when an attestation was retracted on chain', async () => {
    setFakes({ chain: fakeChain({ latestAttestation: () => Promise.resolve(attestation({ retractedBy: ATTESTER })) }) });
    renderRoute('/wave');
    await waitFor(() => expect(screen.getAllByText(/this attestation was withdrawn/)).toHaveLength(WAVE_REPOS.length));
  });

  it('says so when Stellar cannot be reached, without inventing a result', async () => {
    renderRoute('/wave');
    await waitFor(
      () =>
        expect(screen.getAllByText('Could not reach Stellar to read this attestation. Try again in a moment.')).toHaveLength(
          WAVE_REPOS.length,
        ),
      { timeout: 4000 },
    );
    expect(screen.queryByText('No known pattern found')).not.toBeInTheDocument();
  });
});
