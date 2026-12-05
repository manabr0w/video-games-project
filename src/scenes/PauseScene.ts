import { GAME_H, GAME_W, PAL, SCENES, TXT } from '../config';
import { t } from '../services/I18n';
import { Button } from '../ui/Button';
import { panel, text } from '../ui/draw';
import { ModalScene } from './ModalScene';

/** S-09 · Pause: Continue / Restart / Settings (later stage) / Exit (with confirmation, S-16). */
export class PauseScene extends ModalScene {
  confirmOpen = false;
  private confirmParts: Array<{ destroy(): void }> = [];

  constructor() {
    super(SCENES.pause);
  }

  create(): void {
    this.resetButtons();
    this.confirmOpen = false;
    this.confirmParts = [];
    this.openModal(300, 680, t('pause.title'));
    this.backdrop.on('pointerup', () => {
      if (!this.confirmOpen) this.resume();
    });

    this.reg(
      'resume',
      new Button(this, 132, 432, 456, 104, t('pause.resume'), 'primary', () => this.resume(), {
        fontSize: 32,
      }),
    );
    this.reg(
      'restart',
      new Button(this, 132, 564, 456, 92, t('pause.restart'), 'secondary', () =>
        this.scene.start(SCENES.game),
      ),
    );
    this.reg(
      'settings',
      new Button(this, 132, 680, 456, 92, t('pause.settings'), 'disabled', undefined, {
        badge: t('menu.soon'),
      }),
    );
    this.reg(
      'exit',
      new Button(this, 132, 820, 456, 92, t('pause.exit'), 'danger', () => this.openConfirm()),
    );

    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.confirmOpen) this.closeConfirm();
      else this.resume();
    });
  }

  resume(): void {
    this.scene.stop();
    this.scene.resume(SCENES.game);
  }

  /** S-16 · Confirmation dialog: leaving loses the current run. */
  private openConfirm(): void {
    if (this.confirmOpen) return;
    this.confirmOpen = true;
    const dim = this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W * 1.4, GAME_H * 1.4, PAL.dim, 0.6)
      .setInteractive()
      .setDepth(100);
    const g = panel(this, 92, 420, 536, 440, {
      stroke: PAL.rose,
      strokeAlpha: 0.9,
      lineWidth: 4,
      radius: 40,
    }).setDepth(100);
    const title = text(this, 360, 490, t('confirm.exitTitle'), {
      size: 36,
      weight: 800,
      color: TXT.white,
    }).setDepth(100);
    const body = text(this, 360, 556, t('confirm.exitBody'), {
      size: 24,
      color: TXT.muted,
    }).setDepth(100);
    const cancel = this.reg(
      'confirmCancel',
      new Button(
        this,
        132,
        616,
        456,
        96,
        t('confirm.cancel'),
        'secondary',
        () => this.closeConfirm(),
        {
          depth: 101,
        },
      ),
    );
    const exit = this.reg(
      'confirmExit',
      new Button(
        this,
        132,
        736,
        456,
        96,
        t('confirm.exit'),
        'danger',
        () => {
          this.scene.stop(SCENES.game);
          this.scene.start(SCENES.menu);
        },
        { depth: 101 },
      ),
    );
    this.confirmParts = [dim, g, title, body, cancel, exit];
  }

  private closeConfirm(): void {
    this.confirmOpen = false;
    this.confirmParts.forEach((p) => p.destroy());
    this.confirmParts = [];
    delete this.buttons.confirmCancel;
    delete this.buttons.confirmExit;
  }
}
