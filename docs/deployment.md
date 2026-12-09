# Deploying dome-frontend

The app is a static site. `pnpm build` writes everything to `dist/`; there is no server and nothing secret in the bundle.

## Public testnet deployment (Cloudflare Pages)

The public site is built by [`scripts/build-pages.sh`](../scripts/build-pages.sh), which fixes the configuration in the repository rather than in the dashboard: the hosted Dome API `https://dome-api-testnet.fly.dev`, Stellar testnet, the Dome Registry contract `CCHLCPUBLL4ROEFP5PR3JY4LUB32TLNB2KDF3DQLG3R53IK5OUW7TZUY` (source of truth: Dome-contracts `docs/deployments.md`), the public testnet RPC, and no mainnet. It installs with the lockfile and no install scripts, builds, and fails if `dist/_headers` or the CSP meta tag is missing or does not allow exactly that API and RPC. Cloudflare Pages applies `dist/_headers` and serves `index.html` for client-side routes on its own, so there is no host-specific config file to keep in sync with `config/security-headers.ts`.

One-time setup in the Cloudflare dashboard:

1. **Workers & Pages → Create → Pages → Connect to Git**, authorise the Cloudflare GitHub app for `DOME-security/Dome-frontend` only, and pick the repository.
2. **Set up builds and deployments**: production branch `main`; framework preset **None**; build command `./scripts/build-pages.sh`; build output directory `dist`; root directory empty.
3. **Environment variables (Production and Preview)**: `PNPM_VERSION` = `12.3.4` (matches `packageManager` in `package.json`). Node comes from `.node-version`. Do not add `VITE_*` variables here; the script overrides them.
4. **Save and Deploy**, then open `https://<project>.pages.dev` and check `/`, `/wave` and `/registry` load, and that the response headers include `Content-Security-Policy` with `frame-ancestors 'none'` (browser dev tools, Network tab, the document request).
5. **Settings → Builds & deployments → Preview deployments**: choose _None_ unless you want a public preview URL for every branch pushed to this repository. Previews use the same script, so they also talk to the testnet API, which will refuse them until their origin is in `CORS_ORIGINS`.
6. Optional: **Custom domains → Set up a custom domain**. Then turn on **Always Use HTTPS** for the zone.

Then allow the site's origin in the API, or the browser blocks every API call:

```bash
fly secrets set -a dome-api-testnet CORS_ORIGINS=https://<project>.pages.dev   # comma-separate a custom domain too
curl -sI -H 'Origin: https://<project>.pages.dev' https://dome-api-testnet.fly.dev/v1/indicators | grep -i access-control-allow-origin
```

Finally, add the live URL to the top of the README.

## Build-time configuration

Every value is read at build time and ends up in public JavaScript.

| Variable                                                            | Default                    | Meaning                                                                                                                 |
| ------------------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `VITE_DOME_API_URL`                                                 | empty (same origin)        | Base URL of dome-backend, e.g. `https://api.dome.example`. Its origin is added to the CSP `connect-src`.                |
| `VITE_STELLAR_NETWORK`                                              | `testnet`                  | `testnet` or `mainnet`. Used for explorer links and network labels.                                                     |
| `VITE_REGISTRY_CONTRACT_ID`                                         | empty                      | Dome Registry contract id, shown and linked on `/registry`. The current id per network is in the dome-contracts README. |
| `VITE_STELLAR_RPC_URL`                                              | public RPC for the network | Soroban RPC the app reads from and submits to. Its origin is added to the CSP `connect-src`.                            |
| `VITE_MAINNET_REGISTRY_CONTRACT_ID`, `VITE_MAINNET_STELLAR_RPC_URL` | empty                      | Offer mainnet behind an explicit switch in the curator console. Leave empty until a reviewed mainnet registry exists.   |

```bash
VITE_DOME_API_URL=https://api.dome.example \
VITE_REGISTRY_CONTRACT_ID=CCHLCPUBLL4ROEFP5PR3JY4LUB32TLNB2KDF3DQLG3R53IK5OUW7TZUY \
pnpm build
```

The backend must list the app's origin in its `CORS_ORIGINS` setting, or the browser blocks API calls.

## Security headers

The build injects a `Content-Security-Policy` meta tag into `index.html` and writes `dist/_headers`, which Cloudflare Pages and Netlify apply automatically. `_headers` adds what a meta tag cannot carry:

- `Content-Security-Policy` with `frame-ancestors 'none'`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy` denying camera, microphone, geolocation and payment
- `Cross-Origin-Opener-Policy: same-origin`

On other hosts (S3 + CloudFront, nginx, Vercel, GitHub Pages behind a proxy), copy these headers from `dist/_headers` into the host's configuration. Both policies come from `config/security-headers.ts`, and `connect-src` lists only the app itself, the Dome API and the configured Stellar RPC endpoints. There are no third-party analytics or trackers to allow.

## Routing

All routes are client-side. Configure the host to serve `index.html` for unknown paths (Cloudflare Pages does this by default; on Netlify add a `/* /index.html 200` rewrite; on nginx use `try_files $uri /index.html`).

## Caching

The build writes these cache rules to `dist/_headers` automatically (via `config/security-headers.ts`):

- `/*` is served with `Cache-Control: no-cache` so `index.html` and unhashed files are always revalidated when a new release deploys.
- `/assets/*` is served with `Cache-Control: public, max-age=31536000, immutable` because files under `dist/assets/` have content hashes in their names.

On hosts that do not read `_headers`, mirror these two rules in the host's configuration.
