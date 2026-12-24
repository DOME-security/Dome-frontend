import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { reportHash } from '../../lib/hash';
import type { OnChainAttestation } from '../../lib/types';
import { COMMIT, repoSummary, scan } from '../../test/fixtures';
import { renderRoute } from '../../test/render';
import { sentRequests } from '../../test/server';
import { fakeAttestationHistory, fakeChain, setFakes } from '../../test/services';
import { hexToBytes } from '../../lib/stellar/bytes';

const PATH = '/v1/repos/dome-security/demo-repo';

async function attestation(overrides: Partial<OnChainAttestation> = {}): Promise<OnChainAttestation> {
  return {
    index: 0,
    commit: COMMIT,
    verdict: 'review',
    reportHash: await reportHash(scan().report),
    rulesHash: null,
    scanner: 1,
    attester: `G${'B'.repeat(55)}`,
    ledger: 123,
    txHash: '1'.repeat(64),
    closedAt: '2026-10-28T10:01:00Z',
    retracted: false,
    ...overrides,
  };
}

describe('/repos/:owner/:repo', () => {
  it('verifies the report against the on-chain hash', async () => {
    const att = await attestation();
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByText(/hashes to the value recorded on chain/)).toBeInTheDocument();
    expect(screen.getByText('GBBB…BBBB')).toHaveAttribute('href', expect.stringContaining('/account/G'));
    expect(screen.getByRole('heading', { name: /needs review/i })).toBeInTheDocument();
  });

  it('warns when the report does not match', async () => {
    const att = await attestation({ reportHash: '0'.repeat(64) });
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByText(/does not match the hash recorded on chain/)).toBeInTheDocument();
  });

  it('does not compare an attestation for another commit', async () => {
    const att = await attestation({ commit: 'f'.repeat(40) });
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByText(/different commit/)).toBeInTheDocument();
  });

  it('offers a scan for repositories Dome has not seen', async () => {
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () =>
        HttpResponse.json({ repository: { owner: 'dome-security', repo: 'demo-repo' }, latestScan: null, attestation: null }),
      ),
    );
    expect(await screen.findByText('Dome has not scanned this repository yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Check it now' })).toHaveAttribute('href', '/check/repo');
  });

  it('rejects invalid owner names without calling the API', async () => {
    renderRoute('/repos/-bad-/x');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(sentRequests).toHaveLength(0);
  });

  it('says when the attestation was retracted', async () => {
    const att = await attestation({ retracted: true });
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByText(/this attestation was withdrawn/)).toBeInTheDocument();
  });

  it('verifies the indexed attestation against the ledger', async () => {
    const att = await attestation();
    const latestAttestation = vi.fn(() =>
      Promise.resolve({
        commit: att.commit,
        verdict: att.verdict,
        report: att.reportHash!,
        attester: att.attester,
        at: 1,
        retractedBy: null,
      }),
    );
    setFakes({ chain: fakeChain({ latestAttestation }) });
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByText(/Verified: this attestation matches the Stellar testnet ledger/)).toBeInTheDocument();
    expect(latestAttestation).toHaveBeenCalledWith(expect.objectContaining({ network: 'testnet' }), 'dome-security', 'demo-repo');
  });

  it('warns when the ledger shows a different verdict', async () => {
    const att = await attestation();
    setFakes({
      chain: fakeChain({
        latestAttestation: () =>
          Promise.resolve({
            commit: att.commit,
            verdict: 'block',
            report: att.reportHash!,
            attester: att.attester,
            at: 1,
            retractedBy: null,
          }),
      }),
    });
    renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('The verdict differs from the ledger.');
  });
});

describe('/repos/:owner/:repo attestation history', () => {
  function rawAttestation(i: number, overrides: Record<string, unknown> = {}) {
    return {
      at: BigInt(1_790_000_000 + i * 86_400),
      attester: `G${'C'.repeat(55)}`,
      commit: hexToBytes(i.toString(16).padStart(2, '0').padEnd(40, '0')),
      repo: new Uint8Array(32),
      report: hexToBytes('a'.repeat(64)),
      retract_reason: null,
      retracted_by: null,
      rules: new Uint8Array(32),
      scanner: 1,
      verdict: 'clean',
      ...overrides,
    };
  }

  it('loads lazily on open and renders empty state when count is 0', async () => {
    const att = await attestation();
    const attestationHistory = vi.fn(fakeAttestationHistory([]));
    setFakes({ chain: fakeChain({ attestationHistory }) });
    const { user } = renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    expect(await screen.findByText('Show on-chain attestation history')).toBeInTheDocument();
    expect(attestationHistory).not.toHaveBeenCalled();

    await user.click(screen.getByText('Show on-chain attestation history'));
    expect(await screen.findByText('No attestations recorded on the ledger for this repository yet.')).toBeInTheDocument();
    expect(attestationHistory).toHaveBeenCalledOnce();
  });

  it('renders a single attestation with GitHub commit and stellar.expert attester links', async () => {
    const att = await attestation();
    setFakes({ chain: fakeChain({ attestationHistory: fakeAttestationHistory([rawAttestation(1)]) }) });
    const { user } = renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    await user.click(await screen.findByText('Show on-chain attestation history'));
    const commitLink = await screen.findByRole('link', { name: '010000000000' });
    expect(commitLink).toHaveAttribute('href', `https://github.com/dome-security/demo-repo/commit/01${'0'.repeat(38)}`);
    expect(screen.getByRole('link', { name: 'GCCC…CCCC' })).toHaveAttribute('href', expect.stringContaining('/account/G'));
    expect(screen.queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument();
  });

  it('pages 10 at a time with Show older and displays retracted reason as plain text', async () => {
    const att = await attestation();
    const records = Array.from({ length: 12 }, (_, i) =>
      i === 11
        ? rawAttestation(i, {
            verdict: 'block',
            retracted_by: `G${'E'.repeat(55)}`,
            retract_reason: hexToBytes('f'.repeat(64)),
          })
        : rawAttestation(i),
    );
    setFakes({ chain: fakeChain({ attestationHistory: fakeAttestationHistory(records) }) });
    const { user } = renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    await user.click(await screen.findByText('Show on-chain attestation history'));
    expect(await screen.findByText('f'.repeat(64))).toBeInTheDocument();
    expect(screen.getByText('GEEE…EEEE')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '000000000000' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show older' }));
    expect(await screen.findByRole('link', { name: '000000000000' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show older' })).not.toBeInTheDocument();
  });

  it('renders plain-language contract and RPC errors', async () => {
    const att = await attestation();
    setFakes({
      chain: fakeChain({
        attestationHistory: vi.fn(() => Promise.reject(new Error('Error(Contract, #8)'))),
      }),
    });
    const { user } = renderRoute(
      '/repos/dome-security/demo-repo',
      http.get(PATH, () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    await user.click(await screen.findByText('Show on-chain attestation history'));
    expect(await screen.findByText('The page size is out of range.')).toBeInTheDocument();
  });
});
