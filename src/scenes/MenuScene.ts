import { PAL, SCENES, TXT } from '../config';
import { ctx } from '../services/AppContext';
import { t } from '../services/I18n';
import { Button, IconButton, soundGlyph } from '../ui/Button';
import { dustPill, logo, starfield, text } from '../ui/draw';
import { BaseScene } from './BaseScene';

/** S-02 · Main menu. Only «Нескінченний режим» is active in the MVP. */
export class MenuScene extends BaseScene {
  private soundBtn: IconButton | null = null;

  constructor() {
    super(SCENES.menu);
  }

  create(): void {
    this.resetButtons();
    const { save, audio } = ctx();
    starfield(this);

    const makeSound = () =>
      new IconButton(
        this,
        60,
        68,
        PAL.cyan,
        audio.muted ? 'muted' : 'sound',
        soundGlyph(audio.muted),
        () => {
          audio.toggleMute();
          this.game.events.emit('mute-changed');
        },
      );
    this.soundBtn = this.reg('sound', makeSound());
    const onMute = () => {
      this.soundBtn?.destroy();
      this.soundBtn = this.reg('sound', makeSound());
    };
    this.game.events.on('mute-changed', onMute);
    this.events.once('shutdown', () => this.game.events.off('mute-changed', onMute));

    dustPill(this, 548, 42, save.data.stardust);
    logo(this, 84, 192, 44, 44);
    text(this, 360, 378, t('game.title'), { size: 64, weight: 800, color: TXT.white });

    if (save.status !== 'ok') {
      text(this, 360, 462, t(save.status === 'corrupt' ? 'save.corrupt' : 'save.unavailable'), {
        size: 20,
        color: TXT.rose,
      });
    }

    const soon = t('menu.soon');
    this.reg(
      'campaign',
      new Button(this, 120, 520, 480, 112, t('menu.campaign'), 'disabled', undefined, {
        fontSize: 34,
        badge: soon,
      }),
    );
    this.reg(
      'endless',
      new Button(this, 120, 660, 480, 100, t('menu.endless'), 'secondary', () =>
        this.scene.start(SCENES.game),
      ),
    );
    this.reg(
      'records',
      new Button(this, 120, 784, 480, 100, t('menu.records'), 'secondary', () =>
        this.scene.start(SCENES.records),
      ),
    );
    this.reg(
      'settings',
      new Button(this, 120, 908, 480, 100, t('menu.settings'), 'disabled', undefined, {
        badge: soon,
      }),
    );
    text(this, 360, 1200, `${t('menu.credits')} · ${soon}`, { size: 26, color: TXT.faint });
  }
}
