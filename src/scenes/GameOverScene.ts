import { PAL, SCENES, TXT } from '../config';
import { t } from '../services/I18n';
import { Button } from '../ui/Button';
import { panel, text } from '../ui/draw';
import { fmt } from './GameScene';
import { ModalScene } from './ModalScene';

export interface GameOverData {
  score: number;
  best: number;
  /** 1-based place in the top-10, or null. */
  place: number | null;
  /** Why the run ended; endless mode only ends when nothing fits. */
  reason: 'noSpace';
}

/** «Кінець гри» window of S-12 (layout follows S-11): score, record, top-10 place, Again / Menu. */
export class GameOverScene extends ModalScene {
  result: GameOverData = { score: 0, best: 0, place: null, reason: 'noSpace' };

  constructor() {
    super(SCENES.gameOver);
  }

  create(data: GameOverData): void {
    this.resetButtons();
    this.result = data;
    this.openModal(292, 740, t('gameover.title'), PAL.rose);
    text(this, 360, 430, t('gameover.noSpace'), { size: 28, weight: 600, color: TXT.muted });

    panel(this, 100, 476, 520, 220, {
      stroke: PAL.slate,
      strokeAlpha: 1,
      lineWidth: 2,
      radius: 24,
    });
    const rows: Array<[string, string, string]> = [
      [t('gameover.score'), fmt(data.score), TXT.cyan],
      [t('gameover.best'), fmt(data.best), TXT.yellow],
      [
        t('gameover.place'),
        data.place ? t('gameover.placeValue', { place: data.place }) : t('gameover.notInTop'),
        TXT.magenta,
      ],
    ];
    rows.forEach(([k, v, c], i) => {
      const y = 526 + i * 60;
      text(this, 132, y, k, { size: 26, color: TXT.muted, align: 0 });
      text(this, 588, y, v, { size: 32, weight: 800, color: c, align: 1 });
    });
    if (data.place === 1 && data.score > 0) {
      text(this, 360, 742, t('gameover.newRecord'), { size: 28, weight: 700, color: TXT.lime });
    }

    this.reg(
      'again',
      new Button(
        this,
        120,
        792,
        480,
        104,
        t('gameover.again'),
        'primary',
        () => {
          this.scene.stop();
          this.scene.start(SCENES.game);
        },
        { fontSize: 32 },
      ),
    );
    this.reg(
      'menu',
      new Button(this, 120, 916, 480, 92, t('gameover.menu'), 'secondary', () => {
        this.scene.stop(SCENES.game);
        this.scene.start(SCENES.menu);
      }),
    );
  }
}
