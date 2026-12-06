# Test cases

Manual and automated test cases from GDD §20, adapted to the scope cut (D-31: worlds 1–3, 15 levels,
no black holes, no English localization, no colorblind mode).

- **Status values:** Pass · Fail · Blocked (the screen it needs is not built yet) · Not run · Out of scope.
- **TC-00…TC-06** are automated end to end (Playwright, `desktop-chromium` + `mobile-chromium`); their status
  is the last recorded run in [testing/test-runs.md](testing/test-runs.md) (iteration 7, 2026-12-03, preview and
  Docker). CI runs them on every push.
- **TC-07…TC-21** need campaign / shop / settings screens that do not exist yet, so they are **Blocked**.
  The rules behind them are already covered by unit tests (listed per case); the manual steps below are what
  the tester runs once the screens land.
- **Prepared profiles** for manual runs are in [testing/saves/](testing/saves/). Load one with
  **Settings (S-14) → Import → choose the file → confirm (S-16)**. `tests/unit/TestSaves.test.ts` checks that
  each file imports and contains the state its name promises.
- **Evidence** goes to `docs/testing/` as described in GDD §20 (`2026-12-20_TC-09_pass.png`, rows in
  `test-runs.md`). A failed case gets a GitHub issue from the bug template with the TC id.
- Campaign star total is **45** (15 levels × 3, D-47, D-58).

## Summary

| ID    | Name                                         | Automated by                                                         | Status       |
| ----- | -------------------------------------------- | -------------------------------------------------------------------- | ------------ |
| TC-00 | Start with `docker compose up`               | `tests/docker/tc00-docker.spec.ts`                                   | Pass         |
| TC-01 | Drag a piece to a free spot                  | `tests/e2e/tc01-place.spec.ts`                                       | Pass         |
| TC-02 | Drop on an occupied spot / outside the board | `tests/e2e/tc02-invalid.spec.ts`                                     | Pass         |
| TC-03 | Clear a row and a column in one move         | `tests/e2e/tc03-combo.spec.ts`                                       | Pass         |
| TC-04 | Use all 3 pieces                             | `tests/e2e/tc04-refill.spec.ts`                                      | Pass         |
| TC-05 | Nothing fits (no power-ups)                  | `tests/e2e/tc05-gameover.spec.ts`                                    | Pass         |
| TC-06 | Endless record survives a reload             | `tests/e2e/tc06-highscore.spec.ts`, `tests/e2e/records.spec.ts`      | Pass         |
| TC-07 | Complete level 1                             | unit only (`GameSessionCampaign`, `Economy`)                         | Blocked      |
| TC-08 | Run out of moves on level 3                  | unit only (`GameSessionCampaign`)                                    | Blocked      |
| TC-09 | Bomb next to asteroids (level 6)             | unit only (`PowerUps`, `GameSessionCampaign`, `GameSessionPowerUps`) | Blocked      |
| TC-10 | Laser, Rotate, Reroll                        | unit only (`PowerUps`, `GameSessionPowerUps`)                        | Blocked      |
| TC-11 | Cancel a power-up before choosing a target   | unit only (`GameSessionPowerUps`: invalid targets spend nothing)     | Blocked      |
| TC-12 | Clear a line with ice twice (level 11)       | unit only (`Board`, `GameSessionCampaign`)                           | Blocked      |
| TC-13 | Collect a crystal (level 12)                 | unit only (`Board`, `GameSessionCampaign`)                           | Blocked      |
| TC-14 | Close a black hole (level 16)                | —                                                                    | Out of scope |
| TC-15 | Fill the energy meter (8 lines)              | unit only (`Energy`, `GameSessionPowerUps`)                          | Blocked      |
| TC-16 | Buy a power-up in the briefing               | unit only (`Economy`, `TestSaves`)                                   | Blocked      |
| TC-17 | Open world 2 / world 3 by stars              | unit only (`Economy`, `TestSaves`)                                   | Blocked      |
| TC-18 | Change volume and effects, reload            | unit only (`SaveService`)                                            | Blocked      |
| TC-19 | Phone, portrait, switch tab                  | partly e2e (`mobile-chromium` project, `tests/e2e/pause.spec.ts`)    | Blocked      |
| TC-20 | Reset progress                               | unit only (`SaveService`)                                            | Blocked      |
| TC-21 | Export, import in another browser, bad file  | unit only (`SaveService`, `SaveFile`, `TestSaves`)                   | Blocked      |

## Prepared profiles

| File                          | State                                                                                 | Used by                    |
| ----------------------------- | ------------------------------------------------------------------------------------- | -------------------------- |
| `new-player.json`             | default profile: 0 ✦, 1 Reroll, 1 Rotate, nothing played                              | TC-07, TC-20               |
| `world2-locked-4-stars.json`  | levels 1–4 at 1 ★ (4 ★), level 5 open, world 2 locked                                 | TC-17                      |
| `world2-open-5-stars.json`    | levels 1–5 at 1 ★ (5 ★), world 2 open, level 5 reward claimed                         | TC-08, TC-17               |
| `world3-locked-14-stars.json` | levels 1–10 cleared, 14 ★: world 3 locked by stars only                               | TC-17                      |
| `world3-open.json`            | levels 1–11 cleared, 17 ★, world 3 open, level 12 open                                | TC-12, TC-13, TC-17        |
| `full-inventory.json`         | 3 of each power-up, 500 ✦, levels 1–6 cleared                                         | TC-09, TC-10, TC-11, TC-16 |
| `rich-empty-inventory.json`   | 0 power-ups, 1000 ✦                                                                   | TC-15, TC-16               |
| `no-stardust.json`            | 0 ✦, 0 power-ups                                                                      | TC-16                      |
| `all-45-stars-top10.json`     | all 15 levels at 3 ★ (45 ★), rewards 5/10/15 claimed, full top-10, 3 of each power-up | TC-18, TC-20, TC-21        |
| `invalid-broken.json`         | truncated JSON                                                                        | TC-21 (negative)           |
| `invalid-wrong-types.json`    | `stardust: "lots"`, stars as text                                                     | TC-21 (negative)           |
| `invalid-future-version.json` | `version: 2` (a newer build)                                                          | TC-21 (negative)           |

Values out of range (e.g. 12 records, 9 stars) are not rejected but normalised on import (D-46); only
wrong types, broken JSON and newer versions are refused.

---

## TC-00 · Start with `docker compose up`

- **Preconditions:** clean machine with Docker; repository cloned; port 8080 free (or `GAME_PORT` set, D-21).
- **Steps:** 1. `docker compose up --build -d`. 2. Open `http://localhost:8080`. 3. Open `http://<host IP>:8080` on a phone in the same network.
- **Expected:** container starts; the game opens on the computer and on the phone.
- **Actual:** as expected (desktop and mobile projects against the container).
- **Status:** Pass
- **Evidence:** `tests/docker/tc00-docker.spec.ts`; [test-runs.md](testing/test-runs.md) "Final run" (58/58 on Docker).

## TC-01 · Drag a piece to a free spot

- **Preconditions:** endless mode, empty board.
- **Steps:** drag any tray piece onto free cells and release.
- **Expected:** the piece is placed, score +1 per cell, the piece leaves the tray, moves +1.
- **Actual:** as expected.
- **Status:** Pass
- **Evidence:** `tests/e2e/tc01-place.spec.ts`; screenshots `docs/testing/screenshots/*_S-12_endless.png`.

## TC-02 · Drop on an occupied spot or outside the board

- **Preconditions:** endless mode, at least one filled cell.
- **Steps:** 1. Drag a piece over an occupied cell, release. 2. Drag it partly outside the board, release. 3. Release it fully outside the board.
- **Expected:** red ghost over invalid positions; the piece returns to the tray; no move is spent.
- **Actual:** as expected.
- **Status:** Pass
- **Evidence:** `tests/e2e/tc02-invalid.spec.ts`; `*_S-12_ghost_invalid.png`.

## TC-03 · Clear a row and a column in one move

- **Preconditions:** a row and a column each missing the same cell.
- **Steps:** place a piece that fills the shared cell.
- **Expected:** both lines are cleared; +30 · m points; «Комбо ×2»; on an empty board after the clear +300 and «PERFECT».
- **Actual:** as expected.
- **Status:** Pass
- **Evidence:** `tests/e2e/tc03-combo.spec.ts`; `*_S-12_combo.png`.

## TC-04 · Use all 3 pieces

- **Preconditions:** endless mode.
- **Steps:** place all three tray pieces.
- **Expected:** 3 new pieces appear and at least one of them fits.
- **Actual:** as expected.
- **Status:** Pass
- **Evidence:** `tests/e2e/tc04-refill.spec.ts`.

## TC-05 · Nothing fits (no power-ups)

- **Preconditions:** endless mode, no power-ups in the session.
- **Steps:** reach a board where no tray piece fits.
- **Expected:** «Кінець гри» window with the reason «Немає місця»; «Ще раз» starts a new run, «Меню» goes back.
- **Actual:** as expected.
- **Status:** Pass
- **Evidence:** `tests/e2e/tc05-gameover.spec.ts`; `*_S-12_game_over.png`.

## TC-06 · Endless record survives a reload

- **Preconditions:** endless mode.
- **Steps:** 1. Finish a run with a score. 2. Reload the page. 3. Open Records (S-13).
- **Expected:** the record is kept and listed in the top-10 (score + date DD.MM.YYYY); at most 10 rows.
- **Actual:** as expected.
- **Status:** Pass
- **Evidence:** `tests/e2e/tc06-highscore.spec.ts`, `tests/e2e/records.spec.ts`; `*_S-12_after_reload_record.png`, `*_S-13_records.png`.

## TC-07 · Complete level 1

- **Preconditions:** `new-player.json` imported.
- **Steps:** 1. Map (S-03) → level 1 → Start. 2. Reach 100 points within 30 moves.
- **Expected:** victory window (S-10) as soon as the goal is reached; stars by moves left (0 / 8 / 14 → 1 / 2 / 3 ★); +20 ✦ per new star; level 2 unlocked; ★ total on S-13 is n / 45.
- **Actual:** —
- **Status:** Blocked (campaign screens S-03, S-06, S-10 not built)
- **Covered by unit tests:** `GameSessionCampaign.test.ts` ("emits goalProgress and wins…", "stars follow the moves left", "wins on the last move"); `Economy.test.ts` ("first clear: +20 ✦ per star…", "levels open one after another"); `Levels.test.ts` (level 1 data).
- **Evidence:** —

## TC-08 · Run out of moves on level 3

- **Preconditions:** `world2-open-5-stars.json` (levels 1–5 open).
- **Steps:** 1. Start level 3 (6 lines, 25 moves). 2. Make 25 moves without completing 6 lines.
- **Expected:** defeat window (S-11) «Закінчилися ходи» with goal progress (e.g. «Лінії 4 / 6»); «Ще раз» restarts the level.
- **Actual:** —
- **Status:** Blocked (S-06, S-11)
- **Covered by unit tests:** `GameSessionCampaign.test.ts` ("loses when the moves run out with goals unfinished (reason moves)", "the move limit is checked before 'nothing fits'").
- **Evidence:** —

## TC-09 · Bomb next to asteroids (level 6)

- **Preconditions:** `full-inventory.json` (3 Bombs; levels 1–6 cleared, so level 6 is open).
- **Steps:** 1. Start level 6. 2. Tap Bomb, tap a cell next to an asteroid, confirm.
- **Expected:** the 3×3 zone is cleared (clipped at the edge); destroyed asteroids count for the goal; +2 per destroyed cell; no move spent; Bomb count −1.
- **Actual:** —
- **Status:** Blocked (S-06, S-08)
- **Covered by unit tests:** `PowerUps.test.ts` (Bomb zone, +2 per cell, asteroids); `GameSessionCampaign.test.ts` ("Bomb-destroyed asteroids count for the goal"); `GameSessionPowerUps.test.ts` ("bomb: clears the zone, +2 per cell, spends one, no move, streak unchanged").
- **Evidence:** —

## TC-10 · Laser, Rotate, Reroll

- **Preconditions:** `full-inventory.json`; any level or endless.
- **Steps:** 1. Laser → tap a row arrow. 2. Rotate → tap a tray piece. 3. Reroll.
- **Expected:** Laser clears the line (+10, ice loses its layer, crystals +20); Rotate turns the piece 90° clockwise (not offered for 1×1, 2×2, 3×3); Reroll replaces the whole tray with 3 new pieces, at least one fits; each counter −1; no move spent.
- **Actual:** —
- **Status:** Blocked (S-06 / S-12 power-up panel, S-08)
- **Covered by unit tests:** `PowerUps.test.ts` (Laser, Rotate availability); `GameSessionPowerUps.test.ts` (laser, rotate, rotate wrap-around, reroll).
- **Evidence:** —

## TC-11 · Cancel a power-up before choosing a target

- **Preconditions:** `full-inventory.json`.
- **Steps:** 1. Tap Bomb, then tap Bomb again. 2. Tap Laser, press Esc. 3. Tap Rotate, tap ✕ on the banner.
- **Expected:** targeting mode closes; nothing is spent.
- **Actual:** —
- **Status:** Blocked (S-08)
- **Covered by unit tests:** cancelling is UI-only; the core side — no target / invalid target spends nothing — is in `GameSessionPowerUps.test.ts` ("invalid targets spend nothing and change nothing").
- **Evidence:** —

## TC-12 · Clear a line with ice twice (level 11)

- **Preconditions:** `world3-open.json`.
- **Steps:** 1. Start level 11. 2. Clear a line through an ice cell. 3. Clear a line through the same cell again.
- **Expected:** first clear breaks the ice: the cell stays filled as a normal block, ice goal +1; second clear removes the block. A cell in a cleared row and column takes one hit.
- **Actual:** —
- **Status:** Blocked (S-06)
- **Covered by unit tests:** `Board.test.ts` ("ice needs two clears…", "ice in a cleared row AND column takes only one hit"); `GameSessionCampaign.test.ts` (ice cases).
- **Evidence:** —

## TC-13 · Collect a crystal (level 12)

- **Preconditions:** `world3-open.json` (level 11 cleared, level 12 open).
- **Steps:** start level 12, clear a line through a crystal.
- **Expected:** the crystal flies to the HUD; crystals goal +1; +20 points (no multiplier).
- **Actual:** —
- **Status:** Blocked (S-06)
- **Covered by unit tests:** `Board.test.ts` ("crystal: collected for +20 points"); `GameSessionCampaign.test.ts` ("crystal: +20 without the streak multiplier").
- **Evidence:** —

## TC-14 · Close a black hole (level 16)

- **Status:** Out of scope — world 4 and black holes are cut (D-31). Levels reject `H` (D-53).

## TC-15 · Fill the energy meter (8 lines)

- **Preconditions:** `rich-empty-inventory.json` (no power-ups, so the reward is visible).
- **Steps:** clear 8 lines by placing pieces (any level or endless).
- **Expected:** a random power-up is granted (Reroll 35 %, Rotate 30 %, Laser 20 %, Bomb 15 %); the meter resets and keeps the overflow; lines cleared by Bomb / Laser do not fill it. With 3 of that power-up, +10 ✦ instead.
- **Actual:** —
- **Status:** Blocked (energy bar on S-06 / S-12)
- **Covered by unit tests:** `Energy.test.ts`; `GameSessionPowerUps.test.ts` (energy section, "over the cap the reward is converted", "laser … no energy").
- **Evidence:** —

## TC-16 · Buy a power-up in the briefing (and without funds)

- **Preconditions:** a) `rich-empty-inventory.json`; b) `no-stardust.json`; c) `full-inventory.json`.
- **Steps:** open a level briefing (S-04) → «+» next to a power-up → Shop (S-05) → buy.
- **Expected:** a) ✦ −price (60 / 50 / 30 / 30), counter +1, «−60 ✦» animation; b) buttons disabled (not enough ✦); c) buttons show MAX (3 / 3).
- **Actual:** —
- **Status:** Blocked (S-04, S-05)
- **Covered by unit tests:** `Economy.test.ts` ("canBuy: ok / max / funds", "buyPowerUp spends the price…"); `TestSaves.test.ts` (the three profiles).
- **Evidence:** —

## TC-17 · Open world 2 / world 3 by stars

- **Preconditions:** `world2-locked-4-stars.json`, `world2-open-5-stars.json`, `world3-locked-14-stars.json`, `world3-open.json`.
- **Steps:** import each profile, open the map (S-03), page to the next world.
- **Expected:** with 4 ★ world 2 is locked and shows «5 ★»; with 5 ★ and level 5 cleared it is open. With level 10 cleared but 14 ★ world 3 is locked and shows «15 ★»; with 17 ★ it is open. (Clearing levels 1–5 always gives ≥ 5 ★, so the star rule alone is visible only for world 3.)
- **Actual:** —
- **Status:** Blocked (S-03)
- **Covered by unit tests:** `Economy.test.ts` ("world 2 opens with level 5 cleared and 5 stars, not with 4", "world 3 needs level 10 cleared and 15 stars"); `TestSaves.test.ts`.
- **Evidence:** —

## TC-18 · Change volume and effects, reload

- **Preconditions:** any profile.
- **Steps:** 1. Settings (S-14): move both volume sliders, toggle screen shake / flashes. 2. Reload the page.
- **Expected:** the settings are kept and applied. There is no language switch (English cut, D-31). How the two motion switches map to the single `reduceMotion` flag is open question **O-1**.
- **Actual:** —
- **Status:** Blocked (S-14; O-1 undecided)
- **Covered by unit tests:** `SaveService.test.ts` ("save → load round-trip", volume normalisation).
- **Evidence:** —

## TC-19 · Phone, portrait, switch tab

- **Preconditions:** a phone (or the `mobile-chromium` viewport 390×844).
- **Steps:** 1. Play a campaign level and endless in portrait. 2. Switch to another tab during play.
- **Expected:** the interface fits, touch works, the dragged piece is shown above the finger; the game pauses.
- **Actual:** endless: as expected (automated); campaign: —
- **Status:** Blocked (campaign screens); the endless part passes
- **Covered by tests:** `mobile-chromium` e2e project; `tests/e2e/pause.spec.ts` ("losing tab focus pauses the game automatically").
- **Evidence:** `mobile_*` screenshots in `docs/testing/screenshots/`.

## TC-20 · Reset progress

- **Preconditions:** `all-45-stars-top10.json`.
- **Steps:** Settings (S-14) → «Скинути прогрес» → confirm (S-16).
- **Expected:** only level 1 is open; stars 0 / 45, ✦ 0, inventory back to 1 Reroll + 1 Rotate, records and seen tutorials cleared; settings kept (D-50).
- **Actual:** —
- **Status:** Blocked (S-14, S-16)
- **Covered by unit tests:** `SaveService.test.ts` ("resetProgress returns to a new profile but keeps the settings", "resetTutorial clears only the seen tutorials").
- **Evidence:** —

## TC-21 · Export, import in another browser, import a bad file

- **Preconditions:** `all-45-stars-top10.json` imported in browser A; browser B with a new profile.
- **Steps:** 1. A: Settings → Export (downloads `block-puzzles-save.json`). 2. B: Settings → Import that file → confirm. 3. B: Import `invalid-broken.json`, `invalid-wrong-types.json`, `invalid-future-version.json`.
- **Expected:** step 2 restores the profile exactly; step 3 shows an error message for each file (no confirmation dialog) and leaves the current profile unchanged.
- **Actual:** —
- **Status:** Blocked (S-14)
- **Covered by unit tests:** `SaveService.test.ts` ("export → import in another browser gives an identical profile", "an invalid file leaves the current profile and storage unchanged"); `SaveFile.test.ts`; `TestSaves.test.ts`.
- **Evidence:** —
