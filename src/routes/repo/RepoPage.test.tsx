import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { config } from '../../lib/config';
import { reportHash } from '../../lib/hash';
import { repoIdHex } from '../../lib/stellar/cli';
import type { OnChainAttestation } from '../../lib/types';
import { COMMIT, repoSummary, scan } from '../../test/fixtures';
import { renderRoute } from '../../test/render';
import { sentRequests } from '../../test/server';
import { fakeChain, setFakes } from '../../test/services';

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

  it('shows a collapsible read-only Stellar CLI verification command and copies it', async () => {
    const att = await attestation();
    const { user } = renderRoute(
      '/repos/DOME-Security/Demo-Repo',
      http.get('/v1/repos/DOME-Security/Demo-Repo', () => HttpResponse.json(repoSummary({ attestation: att }))),
    );
    const summary = await screen.findByText('Verify with the Stellar CLI');
    await user.click(summary);

    const expectedHex = await repoIdHex('DOME-Security', 'Demo-Repo');
    const expectedCmd = `stellar contract invoke --id ${config.registryContractId} --network ${config.network} -- latest --repo ${expectedHex}`;
    expect(await screen.findByText(expectedCmd)).toBeInTheDocument();
    expect(screen.getByText(/github\.com\/dome-security\/demo-repo/)).toBeInTheDocument();
    expect(expectedCmd).not.toContain('--source');

    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await user.click(screen.getByRole('button', { name: 'Copy command' }));
    expect(writeText).toHaveBeenCalledWith(expectedCmd);
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });
});
