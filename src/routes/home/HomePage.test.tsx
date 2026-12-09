import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../../test/render';
import { sentRequests } from '../../test/server';

describe('/', () => {
  it('leads with checking Stellar repos and verifying the result on-chain', async () => {
    renderRoute('/');
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /Check Stellar repos before you open them, and verify the result on-chain/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Check a Stellar repo' })).toHaveAttribute('href', '/check/repo');
    expect(screen.getByRole('link', { name: 'See Wave repos on-chain' })).toHaveAttribute('href', '/wave');
    expect(screen.getByText(/Testnet beta/)).toHaveTextContent('Mainnet is off.');
    expect(sentRequests).toHaveLength(0);
  });

  it('lists the Stellar rules from the published rule table, each linked to its docs', async () => {
    renderRoute('/');
    const section = (await screen.findByRole('heading', { name: 'Checks written for Stellar developers' })).closest('section')!;
    const items = within(section).getAllByRole('listitem');
    expect(items.map((li) => within(li).getByText(/^\(DOME-STL-\d{3}\)$/).textContent)).toEqual([
      '(DOME-STL-001)',
      '(DOME-STL-002)',
      '(DOME-STL-003)',
      '(DOME-STL-004)',
    ]);
    expect(within(items[0]!).getByRole('link')).toHaveAttribute(
      'href',
      'https://github.com/DOME-security/Dome-backend/blob/main/docs/rules/DOME-STL-001.md',
    );
  });
});
