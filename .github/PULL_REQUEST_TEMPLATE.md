## What and why

<!-- One concern per pull request. Link the issue: "Closes #123". -->

## How it was tested

<!-- Commands you ran and what they printed. -->

## Screenshots

<!-- UI changes: desktop and phone width (`pnpm screenshots` helps). Delete this section otherwise. -->

## Checklist

- [ ] `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build` pass locally
- [ ] `pnpm test:e2e` passes (axe, 320 px layout, keyboard) for UI changes
- [ ] Tests cover the change
- [ ] Every new string is in `src/i18n/en.ts`; no repository-supplied text is rendered as HTML
- [ ] Fixtures are inert look-alikes: no working payloads, no live attacker URLs, no real secret keys
- [ ] `src/vendor/` changed only through `pnpm upstream:sync`, in a pull request that changes nothing else
- [ ] New dependency: exact version, no install scripts, and a reason in the description
- [ ] Curator console change: still one transaction per click, summarised before signing, testnet by default
