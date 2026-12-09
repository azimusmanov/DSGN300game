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
  ],
});
