<!-- PR title in Conventional Commits format, e.g.: feat: add laser power-up (GDD §15) -->

Closes #

## Description

<!-- What changed and why. If another person's module is touched, say what exactly (GDD §3). -->

## Screenshot / GIF

<!-- Required for visual changes (GDD §15). If the UI did not change, write "—". -->

## Checklist

- [ ] Lint and tests are green (`npm run lint`, `npm run test:coverage`, `npx playwright test`)
- [ ] Checked manually in the browser (Chrome on desktop and on a phone; release changes also in the Docker build)
- [ ] Test cases in [`docs/test-cases.md`](../docs/test-cases.md) updated if behaviour changed (GDD §20): status, actual result, evidence; manual runs use the profiles in `docs/testing/saves/`

AI: <!-- where and how AI was used (GDD §21), or "not used" -->
