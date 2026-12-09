import { touch } from './input/touch';
import { LiveMatchesScene } from './scenes/LiveMatches';
import { devOverlays } from './render/devOverlays';
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './config';
import { BootScene } from './scenes/Boot';
import { TitleScene } from './scenes/Title';
import { FightScene } from './scenes/Fight';
import { CharSelectScene } from './scenes/CharSelect';
import { StageSelectScene } from './scenes/StageSelect';
import { DevMenuScene } from './scenes/DevMenu';
import { AnimViewerScene } from './scenes/AnimViewer';
import { OnlineScene } from './scenes/Online';
import { EndingScene } from './scenes/Ending';
import { OptionsScene } from './scenes/Options';
import { NameEntryScene } from './scenes/NameEntry';
import { ControlsScene } from './scenes/Controls';
import { startGamepad } from './input/gamepad';

// Wait for the bundled fonts (canvas text can't swap fonts after it's drawn). Never block > 2 s.
const fonts = ['16px "VCR OSD Mono"', '16px "Press Start 2P"', '16px "Orions Objects"'];
const fontsReady = Promise.race([
  Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => null))),
  new Promise((r) => setTimeout(r, 2000)),
]);

fontsReady.then(() => {
  startGame();
  startGamepad();
  touch.start();
  devOverlays.start();
});

function startGame(): void {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    backgroundColor: '#07070c',
    // Smooth text and shapes; sprite sheets get nearest-neighbor filtering individually.
    antialias: true,
    // Ask laptops with two GPUs for the fast one; no effect elsewhere.
    render: { powerPreference: 'high-performance' },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [
      BootScene,
      TitleScene,
      CharSelectScene,
      StageSelectScene,
      FightScene,
      DevMenuScene,
      AnimViewerScene,
      OnlineScene,
      EndingScene,
      OptionsScene,
      NameEntryScene,
      ControlsScene,
      LiveMatchesScene,
    ],
  });
}
