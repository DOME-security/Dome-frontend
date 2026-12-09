#!/usr/bin/env bash
# Build for the public testnet deployment on Cloudflare Pages:
#   ./scripts/build-pages.sh      (Pages build command; output directory: dist)
#
# The configuration is fixed here, in review, rather than in the hosting
# dashboard, so a dashboard change cannot point the site at another API or
# contract. Every value is public: it ends up in the bundle and in the CSP.
set -euo pipefail

cd "$(dirname "$0")/.."

# dome-backend on Fly.io (Dome-backend fly.toml, app "dome-api-testnet").
export VITE_DOME_API_URL=https://dome-api-testnet.fly.dev
export VITE_STELLAR_NETWORK=testnet
# Dome Registry 0.1.0 on testnet. Source of truth: Dome-contracts docs/deployments.md.
export VITE_REGISTRY_CONTRACT_ID=CCHLCPUBLL4ROEFP5PR3JY4LUB32TLNB2KDF3DQLG3R53IK5OUW7TZUY
export VITE_STELLAR_RPC_URL=https://soroban-testnet.stellar.org
# No mainnet: the registry has not been reviewed.
export VITE_MAINNET_REGISTRY_CONTRACT_ID=
export VITE_MAINNET_STELLAR_RPC_URL=
unset VITE_E2E_FAKES DOME_API_PROXY_TARGET

# Same install as CI: lockfile only, no install scripts.
pnpm install --frozen-lockfile --ignore-scripts
pnpm build

# Refuse to publish a build without its security headers.
headers=dist/_headers
grep -q "^  Content-Security-Policy: .*connect-src 'self' ${VITE_DOME_API_URL} ${VITE_STELLAR_RPC_URL}; .*frame-ancestors 'none'" "$headers" ||
  { echo "build-pages: $headers is missing the expected Content-Security-Policy" >&2; exit 1; }
for h in X-Content-Type-Options Referrer-Policy Permissions-Policy Cross-Origin-Opener-Policy; do
  grep -q "^  $h: " "$headers" || { echo "build-pages: $headers is missing $h" >&2; exit 1; }
done
grep -q 'http-equiv="Content-Security-Policy"' dist/index.html ||
  { echo "build-pages: dist/index.html has no CSP meta tag" >&2; exit 1; }
echo "build-pages: dist/ is ready, with security headers for ${VITE_DOME_API_URL}"
