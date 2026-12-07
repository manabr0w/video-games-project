# Block Puzzles

Неонова космічна головоломка з блоками для браузера (ПК і телефон): перетягуйте фігури на поле 8×8,
заповнюйте рядки й стовпці, збирайте комбо та серії. Поточна версія — **MVP** (етап 2 плану з GDD):
нескінченний режим із рекордом і екран «Рекорди» (топ-10 результатів).

Стек: Phaser 3.90 · TypeScript 5 (strict) · Vite · Vitest · Playwright · Docker + nginx.
Геймдизайн-документ: [`docs/gdd.html`](docs/gdd.html) / [`docs/Block_Puzzles_GDD.pdf`](docs/Block_Puzzles_GDD.pdf).

## Запуск у Docker (рекомендовано)

Потрібен Docker з плагіном Compose.

```bash
docker compose up --build -d   # зібрати й запустити
# відкрийте http://localhost:8080
docker compose logs -f         # логи
docker compose down            # зупинити
```

З телефона в тій самій Wi-Fi мережі: `http://<IP-адреса комп'ютера>:8080`.
Якщо порт 8080 локально зайнятий: `GAME_PORT=8081 docker compose up --build -d`
(прогрес у localStorage прив'язаний до порту).

## Розробка

Потрібен Node.js 22+ (`.nvmrc`).

```bash
npm ci
npm run dev            # Vite dev server (http://localhost:5173), -- --host для телефона
```

## Скрипти

| Скрипт                            | Що робить                                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | dev-сервер з гарячим перезавантаженням                                                                |
| `npm run build`                   | typecheck + production-збірка в `dist/`                                                               |
| `npm run preview`                 | роздає `dist/` на http://localhost:4173                                                               |
| `npm run typecheck`               | `tsc --noEmit`                                                                                        |
| `npm run lint`                    | ESLint (0 попереджень)                                                                                |
| `npm run format` / `format:check` | Prettier                                                                                              |
| `npm run test`                    | юніт-тести Vitest                                                                                     |
| `npm run test:coverage`           | юніт-тести + покриття (поріг `src/core` ≥ 80 %)                                                       |
| `npm run test:e2e`                | Playwright e2e на `npm run preview` (desktop 1280×800 + mobile 390×844 touch)                         |
| `npm run test:e2e:docker`         | ті самі e2e + TC-00 на контейнері http://localhost:8080                                               |
| `npm run screenshots`             | прохід «меню → гра → пауза → програш → перезавантаження» зі скріншотами в `docs/testing/screenshots/` |

Перед першим e2e: `npx playwright install chromium`.

## Керування

| ПК                                | Телефон                      | Дія                                                                       |
| --------------------------------- | ---------------------------- | ------------------------------------------------------------------------- |
| ЛКМ затиснути / відпустити        | дотик і ведення / відпустити | взяти й поставити фігуру (на телефоні фігура на 1,5 клітинки вище пальця) |
| ПКМ або Esc під час перетягування | відвести палець за межі поля | скасувати                                                                 |
| Esc                               | кнопка ⏸                     | пауза (також автоматично при втраті фокусу вкладки)                       |
| M                                 | кнопка звуку в меню          | увімкнути / вимкнути звук                                                 |

## Тестовий інтерфейс

- `?seed=<число>` — фіксує seed генератора фігур (mulberry32).
- `?test=1` — вмикає `window.__BP__`: `getState()`, `getLayout()`, `setBoard(matrix)`, `setTray(ids)`.
  Без параметра об'єкта немає. E2E-тести виконують справжнє перетягування за координатами з `getLayout()`.

## Структура

```
src/
  main.ts              Phaser config (FIT 720×1280), сцени, клавіша M, тестовий API
  config.ts            палітра, макет S-12 (поле 8×8, клітинка 76 px), константи
  core/                чиста логіка без Phaser (покрита юніт-тестами)
    types.ts           типи з GDD §14.3 (у т. ч. оголошені для наступних етапів)
    Rng.ts             mulberry32
    Shapes.ts          15 типів, 37 варіантів, кольори, поворот
    Board.ts           поле, canPlace/place, повні лінії, очищення
    ShapeGenerator.ts  ваги Easy/Normal/Hard, пороги 800/2000, чесна гарантія
    Scoring.ts         base(L), множник серії, Perfect Clear
    GameSession.ts     порядок обробки ходу (§6.5), події, кінець гри
  scenes/              Boot, Preload (S-01), Menu (S-02), Records (S-13), Game (S-12), Pause (S-09 + S-16), GameOver
  ui/                  кнопки UI-кіту, панелі, логотип, запечені текстури
  fx/                  спалах ліній, частинки, спливаючий текст, тряска
  services/            SaveService (localStorage, схема v1), Records (модель S-13), AudioService (звуки Kenney, Phaser Sound), I18n, AppContext
  locales/             uk.json (основна), en.json (заглушка)
  assets/audio/        звукові ефекти .ogg + .mp3 (Kenney, CC0, див. CREDITS.md)
  test/TestApi.ts      window.__BP__ (лише з ?test=1)
tests/
  unit/                Vitest — ядро, SaveService, I18n
  e2e/                 Playwright — TC-01…TC-06, smoke, пауза, звук, рекорди
  docker/              TC-00 (лише проти Docker)
  screens/             прохід зі скріншотами
docs/                  GDD, PLAN.md, DECISIONS.md, testing/ (test-runs.md, скріншоти)
Dockerfile, docker-compose.yml, nginx.conf, .github/workflows/ci.yml
```

## Збереження

Прогрес зберігається в `localStorage` під ключем `block-puzzles:save` (JSON, `version: 1`, схема GDD §14.5).
Пошкоджені дані копіюються в `block-puzzles:save:corrupt`, створюється новий профіль; якщо
`localStorage` недоступний, гра працює з профілем у пам'яті й показує попередження в меню.

## CI

`.github/workflows/ci.yml`: lint → format check → unit + coverage → build → Playwright e2e; окремий job перевіряє `docker build`.

Ліцензії асетів — [CREDITS.md](CREDITS.md).
