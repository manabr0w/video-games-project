import type Phaser from 'phaser';
import { DRAG_SPEED, GAME_H, GAME_W, LAYOUT, SCENES } from '../config';
import { streakMultiplier } from '../core/Scoring';
import { ctx } from '../services/AppContext';
import type { BaseScene } from '../scenes/BaseScene';
import { GameScene } from '../scenes/GameScene';
import type { GameOverScene } from '../scenes/GameOverScene';
import type { PreloadScene } from '../scenes/PreloadScene';
import type { RecordsScene } from '../scenes/RecordsScene';

export interface Point {
  x: number;
  y: number;
}

/** Deterministic test interface, available only with `?test=1`. */
export interface BPApi {
  getState(): Record<string, unknown>;
  getLayout(): {
    canvas: { x: number; y: number; width: number; height: number };
    scale: number;
    board: { x: number; y: number; cell: number };
    traySlots: Point[];
    /** Piece movement per pointer movement while dragging (DRAG_SPEED). */
    dragSpeed: number;
    buttons: Record<string, Point>;
  };
  setBoard(matrix: number[][]): void;
  setTray(shapeIds: (string | null)[]): void;
}

declare global {
  interface Window {
    __BP__?: BPApi;
  }
}

export function installTestApi(game: Phaser.Game): void {
  const topScene = (): BaseScene | undefined => {
    const list = game.scene.getScenes(true) as BaseScene[];
    return list[list.length - 1];
  };
  const gameScene = (): GameScene => game.scene.getScene(SCENES.game) as GameScene;
  const requireGame = (): GameScene => {
    const gs = gameScene();
    if (!gs.sys.isActive() && !gs.sys.isPaused()) throw new Error('Game scene is not running');
    return gs;
  };

  const api: BPApi = {
    getState() {
      const top = topScene();
      const { save, audio } = ctx();
      const gs = gameScene();
      const s = gs.session as GameScene['session'] | undefined;
      const preload = game.scene.getScene(SCENES.preload) as PreloadScene;
      const over = game.scene.getScene(SCENES.gameOver) as GameOverScene;
      return {
        scene: top?.scene.key ?? null,
        ready: preload.ready,
        board: s ? s.board.toMatrix() : null,
        tray: s
          ? s.tray.map((p) => (p ? { id: p.id, cells: p.cells.map((c) => [...c]) } : null))
          : [],
        score: s?.score ?? 0,
        moves: s?.moves ?? 0,
        streak: s?.streak ?? 0,
        multiplier: streakMultiplier(s?.streak ?? 0),
        difficulty: s?.difficulty ?? null,
        seed: s?.seed ?? null,
        record: save.bestScore,
        highScores: save.data.endless.highScores.map((h) => ({ ...h })),
        gameOver: s?.gameOver ?? false,
        busy: s ? gs.busy : false,
        drag: gs.drag
          ? {
              slot: gs.drag.slot,
              row: gs.drag.row,
              col: gs.drag.col,
              inBoard: gs.drag.inBoard,
              valid: gs.drag.valid,
              touch: gs.drag.touch,
            }
          : null,
        fx: gs.fx ? [...gs.fx.log] : [],
        gameOverResult: over.sys.isActive() ? { ...over.result } : null,
        audio: { muted: audio.muted, unlocked: audio.unlocked, played: [...audio.played] },
        saveStatus: save.status,
        settled: top?.settled ?? false,
        records: (() => {
          const rs = game.scene.getScene(SCENES.records) as RecordsScene;
          return rs.sys.isActive() ? rs.rows.map((r) => ({ ...r })) : null;
        })(),
      };
    },

    getLayout() {
      const rect = game.canvas.getBoundingClientRect();
      const sx = rect.width / GAME_W;
      const sy = rect.height / GAME_H;
      const toCss = (p: Point): Point => ({ x: rect.left + p.x * sx, y: rect.top + p.y * sy });
      const buttons: Record<string, Point> = {};
      for (const [k, v] of Object.entries(topScene()?.buttons ?? {})) buttons[k] = toCss(v);
      const B = LAYOUT.board;
      const origin = toCss({ x: B.x, y: B.y });
      return {
        canvas: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
        scale: sx,
        board: { x: origin.x, y: origin.y, cell: B.cell * sx },
        traySlots: [0, 1, 2].map((i) => toCss(GameScene.slotCenter(i))),
        dragSpeed: DRAG_SPEED,
        buttons,
      };
    },

    setBoard(matrix) {
      requireGame().setBoardMatrix(matrix);
    },

    setTray(shapeIds) {
      requireGame().setTrayIds(shapeIds);
    },
  };
  window.__BP__ = api;
}
