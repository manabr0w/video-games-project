import { PAL, SCENES, TXT } from '../config';
import { ctx } from '../services/AppContext';
import { t } from '../services/I18n';
import { campaignStars, MAX_CAMPAIGN_STARS, recordRows, type RecordRow } from '../services/Records';
import { backGlyph, IconButton } from '../ui/Button';
import { baked, dustPill, panel, star, starfield, starPill, text } from '../ui/draw';
import { fmt } from './GameScene';
import { BaseScene } from './BaseScene';

const ROW = { x: 52, y: 444, w: 616, h: 64, step: 76 };

/**
 * S-13 · Records: best result + campaign stars card, endless top-10 table
 * (place, score, date) with the player's latest result highlighted.
 * Layout follows the GDD mockup (360×640 → ×2).
 */
export class RecordsScene extends BaseScene {
  rows: RecordRow[] = [];

  constructor() {
    super(SCENES.records);
  }

  create(): void {
    this.resetButtons();
    const { save, lastPlace } = ctx();
    const stars = campaignStars(save.data.levels);
    this.rows = recordRows(save.data.endless.highScores, lastPlace);

    starfield(this);
    this.reg('back', new IconButton(this, 60, 68, PAL.cyan, 'back', backGlyph, () => this.back()));
    starPill(this, 392, 42, stars);
    dustPill(this, 548, 42, save.data.stardust);
    text(this, 360, 208, t('records.title'), { size: 44, weight: 800, color: TXT.white });

    // Card: best result (left) and campaign stars (right)
    panel(this, 52, 248, 616, 156, { stroke: PAL.yellow, strokeAlpha: 0.8 });
    text(this, 92, 300, t('records.best'), { size: 22, color: TXT.muted, align: 0 });
    text(this, 92, 360, fmt(save.bestScore), {
      size: 52,
      weight: 800,
      color: TXT.yellow,
      align: 0,
    });
    text(this, 628, 300, t('records.campaign'), { size: 22, color: TXT.muted, align: 1 });
    const starsLabel = text(this, 628, 362, `${stars} / ${MAX_CAMPAIGN_STARS}`, {
      size: 36,
      weight: 800,
      color: TXT.yellow,
      align: 1,
    });
    baked(this, 'star_icon_32', 32, 32, (g) => {
      g.fillStyle(PAL.yellow, 1);
      star(g, 16, 16, 15);
    }).setPosition(628 - starsLabel.width - 44, 362 - 16);

    if (this.rows.length === 0) {
      text(this, 360, 560, t('records.empty'), { size: 26, color: TXT.muted }).setLineSpacing(10);
    }
    this.rows.forEach((r, i) => {
      const y = ROW.y + i * ROW.step;
      panel(this, ROW.x, y, ROW.w, ROW.h, {
        fill: r.highlighted ? 0x2e1065 : PAL.panel,
        stroke: r.highlighted ? PAL.magenta : PAL.panel,
        strokeAlpha: r.highlighted ? 1 : 0,
        lineWidth: 3,
        radius: 16,
      });
      const cy = y + ROW.h / 2;
      text(this, 92, cy, t('records.place', { n: r.place }), {
        size: 24,
        weight: 700,
        color: r.top3 ? TXT.yellow : TXT.muted,
        align: 0,
      });
      text(this, 172, cy, fmt(r.score), { size: 26, weight: 700, align: 0 });
      text(this, 628, cy, r.date, { size: 22, color: TXT.muted, align: 1 });
    });

    this.input.keyboard?.on('keydown-ESC', () => this.back());
  }

  private back(): void {
    this.scene.start(SCENES.menu);
  }
}
