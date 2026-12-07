# Systems API for the UI

A guide for building the campaign, shop and settings screens on top of the game logic. Everything
here already exists and is unit-tested in `src/core`, `src/services` and `src/data`; the UI only
calls it and shows the results. Snippets use the real names and signatures.

- **Rules live in the core, persistence in services, the scene only renders.** Never compute
  score, stars or prices in a scene.
- **Who saves:** `Economy` functions only change `SaveData`; the scene calls `save.save()` (D-44).
- **Scope:** worlds 1–3, 15 levels, 45 ★, no black holes, Ukrainian only (D-31).

Contents: [1 Sessions](#1-starting-a-session) · [2 Events](#2-events) · [3 HUD](#3-hud-data-s-06--s-12)
· [4 Power-ups](#4-power-up-targeting-s-08) · [5 Map, briefing, shop](#5-map-s-03-briefing-s-04-shop-s-05-endless-stardust)
· [6 Tutorials, settings](#6-tutorials-s-07-and-settings-s-14) · [7 Screen checklist](#7-screen-checklist-s-03s-15)

## 1. Starting a session

```ts
import { GameSession } from '../core/GameSession';
import { getLevel, LEVELS } from '../data/levels';
import { ctx } from '../services/AppContext';

const save = ctx().save; // SaveService; save.data is the SaveData profile

// Endless (S-12): empty board, no move limit, power-ups and energy from the saved inventory.
const endless = new GameSession(null, save.data.inventory, ctx().seed ?? undefined);

// Campaign (S-06): board, seed, goals, move limit and difficulty come from the level.
const level = getLevel(6); // throws RangeError for ids outside 1…15
const session = new GameSession(level, save.data.inventory);
```

- `LEVELS` is the ordered list of all 15 levels (`LevelData`), already validated with `parseLevel`;
  use it for the map. `getLevel(id)` is `LEVELS[id - 1]` with a range check.
- `parseLevel(raw)` (`core/LevelLoader`) validates any level JSON and throws `LevelError` with every
  problem listed; the constructor calls it again, so a hand-built level is also checked.
- Passing `null` as the inventory turns power-ups **and** the energy meter off (this is what the
  current endless scene does). Level start power-ups still work with `null` (D-57).
- The session works on a **copy** of the inventory (D-33). Level start power-ups (`startPowerUps`)
  are kept separately, spent first and never saved (D-44, D-57).

### When to save

Write the session's inventory back and save whenever the run ends or the player leaves it:

```ts
import { storeSessionInventory } from '../services/Economy';

function persistRun(): void {
  storeSessionInventory(save.data, session.inventory); // only the saved part; null = no-op
  save.save(); // false when storage is unavailable (show 'save.unavailable' once)
}
```

Call it on `win`, on `lose` (all three reasons) and on «Вийти на карту» from pause (S-09 → S-16).
Spent power-ups stay spent on exit. Also save right after a purchase (§5), after `completeLevel`
and `awardEndless`, and after an energy reward (§2).

## 2. Events

Subscribe with `session.on(event, handler)`; remove with `session.off` when the scene shuts down.
Payloads are typed as `unknown` in the handler: cast to the exported interfaces.

| Event          | Payload             | What the UI shows                                                                                                                                                                                                                                 |
| -------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `placed`       | `MoveOutcome`       | Piece placed (`sfx_place`), score pop `+points`. Every successful `place()`                                                                                                                                                                       |
| `linesCleared` | `MoveOutcome`       | Clear animation for `clearedCells`, crack effect for `damagedCells` (ice lost a layer), «Комбо» if 2+ lines, «PERFECT» if `perfectClear`, streak `×multiplier`, crystals flying to the HUD (`destroyed.crystals`, `crystalPoints`), `sfx_clear_N` |
| `trayRefilled` | `(Shape \| null)[]` | New tray of 3 pieces (also after Reroll)                                                                                                                                                                                                          |
| `goalProgress` | `GoalState[]`       | Update the goal counter(s) in the HUD (e.g. «Астероїди 3 / 7»); only sent when something changed                                                                                                                                                  |
| `energyFull`   | `EnergyReward`      | Energy bar flash (`sfx_energy`), the granted power-up flies to its button. If `converted`, show «+10 ✦» instead and add the Stardust (below)                                                                                                      |
| `powerUpUsed`  | `PowerUpEffect`     | Bomb / laser animation on `cells` (state before → after), `line` for the laser, `trayIndex` for rotate, new `tray`; score pop if `points > 0`; counter −1                                                                                         |
| `stuck`        | `{ score }`         | «Глухий кут» (S-11 note): pulse the usable power-up buttons and show «Здатися» → `session.surrender()`                                                                                                                                            |
| `win`          | `WinPayload`        | Campaign only. `completeLevel` → victory window S-10 (below)                                                                                                                                                                                      |
| `lose`         | `LosePayload`       | `reason`: `'noSpace'` «Немає місця», `'moves'` «Закінчилися ходи», `'surrender'` (after «Здатися»). Campaign → S-11 with goal progress; endless → «Кінець гри»                                                                                    |

`MoveOutcome` fields: `placed`, `clearedRows`, `clearedCols`, `points` (everything for the move),
`cellsPlaced`, `linePoints`, `perfectBonus`, `crystalPoints`, `streak`, `multiplier`,
`perfectClear`, `destroyed` (`blocks`, `asteroids`, `crystals`, `iceBroken`), `clearedCells`,
`damagedCells`. An invalid drop returns `placed: false` and emits nothing.

### Energy reward converted into Stardust

```ts
import type { EnergyReward } from '../core/GameSession';
import { OVERFLOW_STARDUST } from '../core/PowerUps';
import { addStardust } from '../services/Economy';

session.on('energyFull', (p) => {
  const r = p as EnergyReward;
  if (r.converted) {
    addStardust(save.data, OVERFLOW_STARDUST); // inventory already held 3 of r.type
    save.save();
  }
  // else: r.type is already in the session's inventory; it is written back by persistRun()
});
```

### Win → S-10

```ts
import type { WinPayload } from '../core/GameSession';
import { completeLevel } from '../services/Economy';

session.on('win', (p) => {
  const w = p as WinPayload; // { score, movesLeft, stars: 1…3 }
  const result = completeLevel(save.data, level.id, w.stars, w.score, level.reward);
  persistRun(); // inventory write-back + save.save()
  // S-10 «Маяк заряджено!»: w.stars one by one (sfx_star), w.score, w.movesLeft,
  // «+{result.stardust} ✦», and level.reward if result.rewardGranted (first clear only).
  // «Далі» → briefing of level.id + 1 (hide on level 15), «Ще раз» → same briefing, «Карта».
});
```

`completeLevel` gives +20 ✦ per **new** star (or +5 ✦ on a replay without new stars), keeps the
best stars and score, and grants the first-clear reward once; reward power-ups over 3 are already
converted into ✦ and counted in `result.stardust`.

### Lose → S-11

```ts
import type { LosePayload } from '../core/GameSession';

session.on('lose', (p) => {
  const { reason, score } = p as LosePayload;
  persistRun();
  // S-11: reason text, goal progress from session.goals ("Астероїди 5 / 7"), score.
  // «Ще раз» (primary) → briefing, «Карта» → S-03.
});
```

In endless mode the same `lose` event (always `'noSpace'` or `'surrender'`) ends the run: call
`awardEndless` and `save.addHighScore` (§5).

## 3. HUD data (S-06 / S-12)

Read these after each event; they are cheap getters.

| HUD element           | API                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------- |
| Level / title         | `session.level.id`, `t(session.level.titleKey)`                                          |
| Goal(s)               | `session.goals` → `GoalState[]` `{ type, target, current, done }` (null in endless)      |
| Moves left            | `session.movesLeft` (null in endless); show red when `≤ 3`                               |
| Score                 | `session.score`; endless record: `save.bestScore`                                        |
| Streak / multiplier   | `session.streak`; multiplier `streakMultiplier(session.streak)` (`core/Scoring`, max ×3) |
| Energy bar            | `session.energy` (0…7) out of `ENERGY_SEGMENTS` (8, `core/Energy`)                       |
| Power-up counters     | `session.powerUpCount(type)` — level start power-ups **plus** the saved inventory        |
| Power-up "from level" | `session.levelPowerUps[type]` if the button should mark start power-ups separately       |
| Board cells           | `session.board.getCell(r, c).kind`: `empty`, `block`, `asteroid`, `ice`, `crystal`       |
| Tray                  | `session.tray` (3 slots, `null` = used); `session.canPlace(i, row, col)` for the ghost   |
| State                 | `session.stuck`, `session.gameOver`, `session.won`                                       |

Goal types and targets: `score` (absolute points), `lines` (lines cleared, Laser lines count),
`asteroids` / `crystals` / `ice` (objects destroyed by line clears, Bomb or Laser). "All X" goals
have `target` = the count on the board; `ice` counts broken layers, one per ice cell.

## 4. Power-up targeting (S-08)

```ts
import { POWER_UP_TYPES } from '../core/PowerUps';

// Buttons: dim when the count is 0 (still visible), disable when nothing can be done.
for (const type of POWER_UP_TYPES) {
  const count = session.powerUpCount(type);
  const usable = count > 0 && !session.gameOver;
  button(type).setCount(count).setEnabled(usable);
}
```

`canUsePowerUp(type, target)` tells whether a specific target is valid; `usePowerUp(type, target)`
applies it and returns a `PowerUpEffect`, or `null` (nothing spent) for an invalid target.

| Type     | Target                            | Targeting UI                                                                      | Valid when (`canUsePowerUp`)                                                        |
| -------- | --------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `bomb`   | `{ cell: [row, col] }`            | 3×3 zone under the finger (`bombZone(row, col)`, clipped); second tap confirms    | the zone contains something                                                         |
| `laser`  | `{ line: 'row' \| 'col', index }` | arrows next to every row and column; the chosen line is highlighted (`lineCells`) | the line contains something                                                         |
| `rotate` | `{ trayIndex }`                   | tray pieces pulse; tap one                                                        | the piece has more than one orientation: **not** 1×1, 2×2, 3×3 (`canRotate(shape)`) |
| `reroll` | none                              | no targeting: applies at once                                                     | always (if you have one)                                                            |

```ts
// Highlight only valid targets while targeting:
const pulsing = session.tray.map((_, i) => session.canUsePowerUp('rotate', { trayIndex: i }));
const arrows = [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
  session.canUsePowerUp('laser', { line: 'row', index: i }),
);

const effect = session.usePowerUp('bomb', { cell: [3, 4] });
if (!effect) shakeTarget(); // invalid target: nothing spent, stay in targeting mode
```

**Cancel** (banner ✕, Esc, tapping the same button again) is UI-only: just leave targeting mode
without calling `usePowerUp`. A power-up is not a move: moves, streak and energy do not change.
Lines cleared by Bomb / Laser count for goals but not for energy. After a power-up the session
re-checks step 9: if the last usable power-up did not free space, `lose` with `'noSpace'` follows.

## 5. Map (S-03), briefing (S-04), shop (S-05), endless Stardust

```ts
import {
  buyPowerUp,
  canBuy,
  isLevelUnlocked,
  isWorldUnlocked,
  totalStars,
  WORLD_STAR_REQUIREMENTS,
} from '../services/Economy';
import { MAX_CAMPAIGN_STARS } from '../services/Records';
import { POWER_UP_PRICES, INVENTORY_CAP } from '../core/PowerUps';

const s = save.data;
// Map: header ★ and ✦
header.set(`${totalStars(s)} / ${MAX_CAMPAIGN_STARS}`, s.stardust);
// Sector lock: "needs 5 ★" / "needs 15 ★"
if (!isWorldUnlocked(s, world)) lock.show(WORLD_STAR_REQUIREMENTS[world]);
// Beacons
for (const lv of LEVELS.filter((l) => l.world === world)) {
  const stars = s.levels[String(lv.id)]?.stars ?? 0; // 0 = not cleared yet
  const open = isLevelUnlocked(s, lv.id);
  // cleared: cyan + stars; open and not cleared: current (magenta pulse); else: lock
}
```

- World N+1 opens when level 5N is cleared **and** the ★ total reaches 5 (world 2) / 15 (world 3).
- **Briefing S-04** reads the level: `t(lv.titleKey)`, `lv.goals` (+ icon per type), `lv.moves`,
  `lv.stars` (thresholds of moves left for 1/2/3 ★), `lv.startPowerUps`, `lv.tutorial` (which
  mechanic will be explained), and the inventory `s.inventory`. «+» opens the shop; «Старт» starts
  the session (S-07 first if the tutorial is not seen yet, §6).
- **Shop S-05** rows per `POWER_UP_TYPES`: count `s.inventory[type]` / `INVENTORY_CAP`, price
  `POWER_UP_PRICES[type]` (Bomb 60, Laser 50, Reroll 30, Rotate 30).

```ts
const state = canBuy(s, type); // 'ok' | 'max' | 'funds'
// 'ok' → enabled · 'funds' → disabled (not enough ✦) · 'max' → disabled, label "MAX"
onClick(() => {
  if (buyPowerUp(s, type) === 'ok') {
    save.save();
    animate(`−${POWER_UP_PRICES[type]} ✦`); // no confirmation dialog
  }
});
```

Buying while a session is open is not planned (shop is reached from S-03 / S-04); create the
session **after** leaving the shop so it copies the updated inventory.

- **Endless end of run** (S-12 «Кінець гри»):

```ts
import { awardEndless } from '../services/Economy';

const stardust = awardEndless(save.data, score); // 1 ✦ per 50 points, max 50
persistRun();
const place = save.addHighScore(score); // 1…10 or null; saves; store in ctx().lastPlace
```

## 6. Tutorials (S-07) and settings (S-14)

**Tutorials.** `level.tutorial` is one key or `null`:
`drag` (1), `clear` (2), `combo` (3), `bomb` (4), `energy` (5), `asteroid` (6), `laser` (10),
`ice` (11), `crystal` (12), `rotate` (13) (D-61).

```ts
const key = level.tutorial;
if (key && !save.data.tutorialSeen.includes(key)) {
  showTutorial(key, () => {
    save.data.tutorialSeen.push(key); // on «Далі» through the end or «Пропустити»
    save.save();
  });
}
```

**Settings S-14.** `save.data.settings` holds `music`, `sfx` (0…1), `lang` (always `'uk'`, no
switch: D-31), `reduceMotion`, `colorblind` (cut, D-31). Change and call `save.save()` right away.
After changing `sfx`, also set `ctx().audio.volume` so the new volume applies at once.

**Sounds.** `ctx().audio.play('sfx_…')` plays a key from `SFX` in `services/AudioService.ts`. To
add a key that has no file yet (`sfx_energy`, `sfx_star`, `sfx_win`, …): put `<name>.ogg` and
`<name>.mp3` into `src/assets/audio/`, add the name to `SfxFile` and the key to `SfxKey` and
`SFX` with a `gain` that brings it to the common level (D-64), and add a row to `CREDITS.md`.

- **Open question O-1:** S-14 has two switches («Тряска екрана», «Спалахи») but schema v1 has one
  `reduceMotion` flag. Not decided (see `docs/DECISIONS.md` O-1); until then, do not add new save
  fields from the UI — agree on option (a)/(b)/(c) first.
- **Reset tutorial:** `save.resetTutorial()` (saves).
- **Reset progress:** confirm with S-16, then `save.resetProgress()` (saves; keeps settings, D-50).
- **Export / import** (`services/SaveFile.ts`):

```ts
import { downloadSave, importFromFile } from '../services/SaveFile';

exportButton.onClick(() => downloadSave(save)); // block-puzzles-save.json

importButton.onClick(async () => {
  const r = await importFromFile(save, { confirm: (data) => confirmDialog(data) }); // S-16
  switch (r.status) {
    case 'imported':
      reloadScreens();
      break; // profile replaced and saved
    case 'cancelled':
    case 'declined':
      break; // nothing changed
    case 'error':
      toast(IMPORT_ERRORS[r.error]);
      break; // nothing changed
  }
});
```

| `r.error`  | Cause                               | Message (suggested)                      |
| ---------- | ----------------------------------- | ---------------------------------------- |
| `'json'`   | not a JSON file / truncated         | «Файл пошкоджено — це не збереження гри» |
| `'schema'` | wrong types or a newer save version | «Файл не підходить для цієї версії гри»  |
| `'read'`   | the browser could not read the file | «Не вдалося прочитати файл»              |

The confirmation is shown only for a **valid** file; errors never ask. Values out of range
(e.g. 9 ★, 12 records) are normalised, not rejected (D-46). Load status at start:
`save.status` is `'corrupt'` (show `save.corrupt`) or `'unavailable'` (show `save.unavailable`).
Profiles for trying all of this are in `docs/testing/saves/` (see `docs/test-cases.md`).

## 7. Screen checklist (S-03…S-15)

| Screen               | Uses                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| S-03 Map             | `LEVELS`, `isWorldUnlocked`, `isLevelUnlocked`, `WORLD_STAR_REQUIREMENTS`, `totalStars`, `save.data.levels[id].stars`, `save.data.stardust` |
| S-04 Briefing        | `getLevel(id)` fields, `save.data.inventory`, `save.data.tutorialSeen`; «Старт» → `new GameSession(level, save.data.inventory)`             |
| S-05 Shop            | `POWER_UP_TYPES`, `POWER_UP_PRICES`, `INVENTORY_CAP`, `canBuy`, `buyPowerUp`, `save.save()`                                                 |
| S-06 Campaign game   | `GameSession` getters (§3), `place`, `canPlace`, events (§2), `storeSessionInventory`                                                       |
| S-07 Tutorial        | `level.tutorial`, `save.data.tutorialSeen`, `save.save()`                                                                                   |
| S-08 Power-up target | `powerUpCount`, `canUsePowerUp`, `usePowerUp`, `bombZone`, `lineCells`, `canRotate`                                                         |
| S-09 Pause           | `persistRun()` before «Вийти на карту»; restart = a new `GameSession`                                                                       |
| S-10 Victory         | `win` payload, `completeLevel` result, `level.reward`                                                                                       |
| S-11 Defeat          | `lose` payload (`reason`), `session.goals`, `stuck` + `surrender()` for «Глухий кут»                                                        |
| S-12 Endless         | `new GameSession(null, inventory)`, `save.bestScore`, `awardEndless`, `save.addHighScore`                                                   |
| S-13 Records (done)  | `recordRows`, `campaignStars`, `MAX_CAMPAIGN_STARS` (`services/Records`), `ctx().lastPlace`                                                 |
| S-14 Settings        | `save.data.settings`, `resetTutorial`, `resetProgress`, `downloadSave`, `importFromFile`, O-1                                               |
| S-15 Credits         | no systems API: `ctx().version`, `CREDITS.md`                                                                                               |
| S-16 Confirm         | used by reset progress, import (`confirm` option), exit from a level                                                                        |
