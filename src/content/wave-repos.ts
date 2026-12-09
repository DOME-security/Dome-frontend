// Repositories shown on /wave, with their latest attestation read from the
// Dome Registry contract on Stellar. Only add a repository that takes part in
// the Stellar Wave Program on Drips, with a link that shows it does.
//
// `demo` marks the inert repository id the Dome-contracts testnet seed script
// attests (scripts/seed-testnet.sh). It is not a real GitHub repository, and the
// page labels it as demo data.

export interface WaveRepo {
  owner: string;
  repo: string;
  /** Inert testnet demo data, not a real repository. */
  demo?: boolean;
}

export const WAVE_REPOS: readonly WaveRepo[] = [
  { owner: 'DOME-security', repo: 'Dome-contracts' },
  { owner: 'DOME-security', repo: 'Dome-backend' },
  { owner: 'DOME-security', repo: 'Dome-frontend' },
  { owner: 'dome-security', repo: 'demo-repo', demo: true },
];
