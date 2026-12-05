# Test runs

Environment: Fedora 42, Node 24 (CI: Node 22), Docker 29.5, Playwright 1.65 (Chromium headless shell 159).
Projects: `desktop-chromium` (1280×800, mouse) and `mobile-chromium` (390×844, DPR 3, touch via CDP).
Every e2e test fails on any `console.error` / `pageerror` (fixture in `tests/e2e/helpers.ts`).

## Iterations

| #   | Date       | Commit / state          | What failed                                                   | Root cause                                                                                                                                                                                                     | Fix                                                                                                                                                                                                               | Result                                        |
| --- | ---------- | ----------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 1   | 2026-12-02 | core TDD                | `GameSession` TC-05 unit test; `ShapeGenerator` fallback test | Test setups were wrong: the "full" board already contained full rows; a random set sometimes contained 1×1 and passed without the fallback                                                                     | Checkerboard board for TC-05; stub RNG that never rolls 1×1 for the fallback test                                                                                                                                 | 85/85 unit tests green, core coverage 99.65 % |
| 2   | 2026-12-03 | scenes + first e2e      | `tc06` (score 312 instead of 12)                              | Test scenario cleared the only row → Perfect Clear +300 (game was right)                                                                                                                                       | Extra block in the scenario                                                                                                                                                                                       | green                                         |
| 3   | 2026-12-03 | scenes + first e2e      | `tc04` timeout in `mouse.move`, slow tests (20–30 s)          | **Product defect:** game scene ran at **18 FPS** (headless). WebGL re-tessellates every `Graphics` object each frame (star field, 64 rounded cells, panels, buttons) plus heavy overdraw of full-screen layers | Static vector art baked into textures (`baked()`), S-12 static layers merged into one RenderTexture (`flatten()`). Measured 18 → 27.5 → **46.5 FPS** in software rendering (blank-page cap 60, loading screen 44) | 50/50 passed on preview                       |
| 4   | 2026-12-03 | after perf fix          | `docker compose up` failed: port 8080 allocated               | Another local project used 8080                                                                                                                                                                                | Compose port made overridable `${GAME_PORT:-8080}`; ran on 8081, then on 8080 once it was freed                                                                                                                   | 52/52 on Docker 8081                          |
| 5   | 2026-12-03 | screenshots walkthrough | `screens.spec` waits («streak 2», «red ghost») timed out      | Walkthrough script used cells that the previous clear had removed / that were free                                                                                                                             | Scenario fixed (fresh board for the 2nd clear, occupied target for the red ghost)                                                                                                                                 | green, 24 screenshots                         |
| 6   | 2026-12-03 | final                   | —                                                             | —                                                                                                                                                                                                              | —                                                                                                                                                                                                                 | see "Final run"                               |

## Final run (iteration 6)

| Check                     | Command                                                                               | Result                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Lint                      | `npm run lint`                                                                        | 0 errors, 0 warnings                                                                 |
| Format                    | `npm run format:check`                                                                | all files formatted                                                                  |
| Typecheck + build         | `npm run build`                                                                       | OK, no warnings                                                                      |
| Unit + coverage           | `npm run test:coverage`                                                               | 85/85; `src/core` statements 99.65 %, branches 96.15 %, functions 100 %, lines 100 % |
| E2E on preview            | `npx playwright test`                                                                 | 50/50 passed (desktop 26 + mobile 24)                                                |
| E2E on Docker             | `docker compose up --build -d` → `BASE_URL=http://localhost:8080 npx playwright test` | 52/52 passed (incl. TC-00 ×2)                                                        |
| Walkthrough + screenshots | `npm run screenshots`                                                                 | 2/2 passed, 0 console errors                                                         |

## Test case status (GDD §20)

| ID                 | Automated by                                          | desktop | mobile             | Docker |
| ------------------ | ----------------------------------------------------- | ------- | ------------------ | ------ |
| TC-00              | `tests/docker/tc00-docker.spec.ts`                    | Pass    | — (served to both) | Pass   |
| TC-01              | `tests/e2e/tc01-place.spec.ts`                        | Pass    | Pass               | Pass   |
| TC-02              | `tests/e2e/tc02-invalid.spec.ts`                      | Pass    | Pass               | Pass   |
| TC-03              | `tests/e2e/tc03-combo.spec.ts`                        | Pass    | Pass               | Pass   |
| TC-04              | `tests/e2e/tc04-refill.spec.ts`                       | Pass    | Pass               | Pass   |
| TC-05              | `tests/e2e/tc05-gameover.spec.ts`                     | Pass    | Pass               | Pass   |
| TC-06              | `tests/e2e/tc06-highscore.spec.ts`                    | Pass    | Pass               | Pass   |
| Smoke              | `tests/e2e/smoke.spec.ts` (full game with real drags) | Pass    | Pass               | Pass   |
| Pause / auto-pause | `tests/e2e/pause.spec.ts`                             | Pass    | Pass               | Pass   |
| Sound / M          | `tests/e2e/audio.spec.ts`                             | Pass    | Pass               | Pass   |

## Manual check (walkthrough, prompt §6.2)

Scenario: menu → game → combo (row + column) → streak ×2 → red ghost → pause → confirm dialog →
resume → game over → «Ще раз» → page reload (record kept). Automated in `tests/screens/screens.spec.ts`
so it is repeatable; screenshots in `docs/testing/screenshots/` (`desktop_*` 1280×800, `mobile_*` 390×844).

| Screen    | Mockup                                                                                | Screenshot                                                                          | Matches                                 |
| --------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------- |
| S-01      | logo, bar, %, «Торкніться, щоб почати», version                                       | `*_S-01_loading.png`                                                                | yes                                     |
| S-02      | sound (M), ✦, logo, Campaign (primary slot), Endless, Records, Settings, «Автори»     | `*_S-02_menu.png`                                                                   | yes (disabled items with «Скоро», D-09) |
| S-12      | mode label, record, big score, pause, streak row, board 8×8, empty power-up row, tray | `*_S-12_endless.png`, `*_S-12_streak.png`, `*_S-12_ghost_*.png`, `*_S-12_combo.png` | yes                                     |
| S-09      | Pause, Continue (primary), Restart, Settings, Exit (danger)                           | `*_S-09_pause.png`, `*_S-16_confirm_exit.png`                                       | yes (D-10, D-11)                        |
| Game over | «Кінець гри», «Немає місця», score, record, place, Again / Menu                       | `*_S-12_game_over.png`                                                              | yes (D-07)                              |
| Reload    | record kept                                                                           | `*_S-12_after_reload_record.png`                                                    | yes                                     |

Smallest interactive target: 88×88 logical px → ≈ 47.7 CSS px at 390×844 (FIT scale 0.542), above the 44 px minimum, ≥ 55 CSS px at 1280×800.
