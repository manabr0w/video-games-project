import '@fontsource/exo-2/400.css';
import '@fontsource/exo-2/600.css';
import '@fontsource/exo-2/700.css';
import '@fontsource/exo-2/800.css';
import Phaser from 'phaser';
import { GAME_H, GAME_W, PAL } from './config';
import { BootScene } from './scenes/BootScene';
import { GameOverScene } from './scenes/GameOverScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { PreloadScene } from './scenes/PreloadScene';
import { RecordsScene } from './scenes/RecordsScene';
import { createContext, setContext } from './services/AppContext';
import { installTestApi } from './test/TestApi';

/** Waits until Exo 2 (bundled locally, Latin + Cyrillic) is ready so Phaser texts render with it. */
async function loadFonts(): Promise<void> {
  const sample = 'Block Puzzles Нескінченний режим ЇЄҐ ×';
  try {
    await Promise.all(
      ['400', '600', '700', '800'].map((w) => document.fonts.load(`${w} 32px "Exo 2"`, sample)),
    );
  } catch {
    // A missing font only degrades the look; the game still works with the fallback.
  }
}

async function start(): Promise<void> {
  const app = createContext(window.location.search);
  setContext(app);
  await loadFonts();

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_W,
    height: GAME_H,
    backgroundColor: PAL.bg,
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    render: { antialias: true },
    scene: [BootScene, PreloadScene, MenuScene, RecordsScene, GameScene, PauseScene, GameOverScene],
  });

  // M toggles sound in every scene (GDD §4).
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.repeat) {
      app.audio.toggleMute();
      game.events.emit('mute-changed');
    }
  });

  if (app.testMode) installTestApi(game);
}

void start();
