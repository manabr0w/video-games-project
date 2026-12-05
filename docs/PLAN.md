# MVP plan — Block Puzzles

Source of truth: `docs/gdd.html` (GDD v2.1). MVP scope = GDD §18 + the task prompt.
Legend: `[ ]` open, `[x]` done (verified by the test listed in the right column).

## 1. Skeleton

| #       | Task                                                                     | Verified by                                                              |
| ------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| [x] 1.1 | Vite + TS strict + Phaser 3 project, structure per GDD §14.2             | `npm run build`                                                          |
| [x] 1.2 | ESLint + Prettier + EditorConfig                                         | `npm run lint`, `npm run format:check`                                   |
| [x] 1.3 | Vitest + coverage v8 (core ≥ 80 %)                                       | `npm run test:coverage` thresholds                                       |
| [x] 1.4 | Playwright: `desktop-chromium` 1280×800, `mobile-chromium` 390×844 touch | `npx playwright test`                                                    |
| [x] 1.5 | Dockerfile, docker-compose.yml, nginx.conf (GDD §14.4)                   | TC-00 (`tests/e2e/tc00-docker.spec.ts` + `docker compose up --build -d`) |
| [x] 1.6 | GitHub Actions CI: lint + test + build + docker build                    | `.github/workflows/ci.yml`                                               |
| [x] 1.7 | README (Docker, dev, scripts, structure)                                 | review                                                                   |

## 2. Core (pure TS, TDD) — `src/core`

| #       | Task                                                                                                                     | GDD         | Verified by                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------ | ----------- | ----------------------------------------------------------------------------- |
| [x] 2.1 | `Rng` — mulberry32                                                                                                       | §6.4        | `tests/unit/Rng.test.ts` (same seed → same sequence, range)                   |
| [x] 2.2 | `Shapes` — 15 families, 37 variants, colours, rotation map                                                               | §6.2, §12   | `Shapes.test.ts` (37 variants, 4× rotation = identity, normalised)            |
| [x] 2.3 | `Board` — 8×8, canPlace, place, full lines, simultaneous clear, fitsAnywhere                                             | §6.1, §6.3  | `Board.test.ts` (edges, occupied, row, col, cross)                            |
| [x] 2.4 | `ShapeGenerator` — tiers Easy/Normal/Hard, thresholds 800/2000, fairness guarantee (20 tries, smallest fitting fallback) | §6.4, §10.4 | `ShapeGenerator.test.ts` (determinism, fairness, ≈ weights on 10 000 samples) |
| [x] 2.5 | `Scoring` — +1/cell, base(L), streak multiplier, 3-miss break, Perfect Clear +300                                        | §7          | `Scoring.test.ts` (base L=1…6, multiplier cap, break, GDD example = 49)       |
| [x] 2.6 | `GameSession` — move order §6.5 (endless), events, game over                                                             | §6.5        | `GameSession.test.ts`                                                         |
| [x] 2.7 | `SaveService` — schema v1, top-10, corrupt → `:corrupt`, unavailable storage → memory                                    | §14.5       | `SaveService.test.ts`                                                         |
| [x] 2.8 | `I18n` — `t('key')`, `uk.json` (+ `en.json` stub), navigator.language default                                            | §14.7       | `I18n.test.ts`                                                                |

## 3. Scenes & UI

| #       | Task                                                                                                                                 | Mockup      | Verified by                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ---------------------------- |
| [x] 3.1 | Boot/Preload: textures, Exo 2 font, progress bar, «Торкніться, щоб почати», version                                                  | S-01        | e2e smoke + screenshot       |
| [x] 3.2 | Menu: logo, Campaign/Records/Settings/Authors disabled «Скоро», Endless active, sound button, ✦ pill                                 | S-02        | e2e smoke + screenshot       |
| [x] 3.3 | Game (endless): HUD (mode, record, big score, pause), empty energy row + streak, board 608×608 @ cell 76, empty power-up panel, tray | S-12        | TC-01…TC-06 + screenshot     |
| [x] 3.4 | Drag & drop mouse + touch (1.5-cell offset), grab point kept, snap, ghost green/red, line highlight, return animation                | §6.3        | TC-01, TC-02 (both projects) |
| [x] 3.5 | Game feel: line flash, particles (≤ 300), «Комбо ×N», PERFECT, camera shake on 4+, 350 ms input lock                                 | §7          | TC-03 + manual               |
| [x] 3.6 | Pause (button, Esc, visibilitychange): Continue / Restart / Settings (disabled) / Exit (confirm)                                     | S-09        | `pause.spec.ts` + screenshot |
| [x] 3.7 | Game over window: «Кінець гри», «Немає місця», score, top-10 place, Again / Menu                                                     | S-12 / S-11 | TC-05, TC-06 + screenshot    |
| [x] 3.8 | Audio: sfx_pick/place/invalid/clear_1…4/click/lose (+perfect), WebAudio synth, M = mute                                              | §13.5       | `audio.spec.ts`              |
| [x] 3.9 | Test API: `?seed=`, `?test=1` → `window.__BP__` (getState, getLayout, setBoard, setTray)                                             | prompt §4   | used by all e2e              |

## 4. E2E (Playwright, both projects, preview + Docker)

| #       | Test                                                          | File                                       |
| ------- | ------------------------------------------------------------- | ------------------------------------------ |
| [x] 4.1 | TC-00 Docker build serves game on :8080                       | `tests/e2e/tc00-docker.spec.ts`            |
| [x] 4.2 | TC-01 place piece on free cells                               | `tests/e2e/tc01-place.spec.ts`             |
| [x] 4.3 | TC-02 occupied / outside → red ghost, back to tray, no move   | `tests/e2e/tc02-invalid.spec.ts`           |
| [x] 4.4 | TC-03 row + column in one move → +30·m, «Комбо ×2»            | `tests/e2e/tc03-combo.spec.ts`             |
| [x] 4.5 | TC-04 use all 3 pieces → new 3, at least one fits             | `tests/e2e/tc04-refill.spec.ts`            |
| [x] 4.6 | TC-05 no piece fits → «Кінець гри», «Немає місця»             | `tests/e2e/tc05-gameover.spec.ts`          |
| [x] 4.7 | TC-06 high score survives reload, top-10                      | `tests/e2e/tc06-highscore.spec.ts`         |
| [x] 4.8 | Smoke: menu → full game → game over, zero console errors      | `tests/e2e/smoke.spec.ts`                  |
| [x] 4.9 | Pause, auto-pause on visibilitychange, restart, exit; M mutes | `tests/e2e/pause.spec.ts`, `audio.spec.ts` |

## 5. Test → fix loop

| #       | Task                                                                                   | Evidence                                                  |
| ------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [x] 5.1 | Full run on `npm run preview` and Docker (`BASE_URL=http://localhost:8080`)            | `docs/testing/test-runs.md`                               |
| [x] 5.2 | Screenshots S-01, S-02, S-12, S-09, Game Over — desktop 1280×800 & phone 390×844       | `docs/testing/screenshots/`                               |
| [x] 5.3 | Decisions logged                                                                       | `docs/DECISIONS.md`                                       |
| [x] 6.1 | S-13 Records screen (post-MVP): table, highlight, empty state, unit + e2e, screenshots | `src/scenes/RecordsScene.ts`, `tests/e2e/records.spec.ts` |

## Status

All items closed on 2026-12-03 — evidence in `docs/testing/test-runs.md` (final run) and `docs/DECISIONS.md`.
