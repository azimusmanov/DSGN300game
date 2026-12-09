import Phaser from 'phaser';
import assetFiles from 'virtual:asset-index';
import { DEV_P1, GAME_HEIGHT, GAME_WIDTH } from '../config';
import endingsJson from '../data/endings.json';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import { stageImageKey } from '../render/stages/base';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { audio, MENU_MUSIC } from '../render/audio';
import { fadeIn, fadeTo } from '../render/transition';

interface EndingData {
  image?: string;
  title?: string;
  lines?: string[];
}

const ENDINGS = endingsJson as unknown as Record<string, EndingData>;
const existing = new Set(assetFiles);
/** Where each life's placeholder picture comes from (its home stage). */
const HOME_STAGE: Record<string, string> = {
  standard: 'suburb',
  sidequest: 'show',
  pioneer: 'office',
};

/**
 * MK-style ending: a full-screen picture with a caption about what this life did next.
 * All content comes from data/endings.json; a missing picture falls back to the life's
 * home stage with its portrait in front, so the template always works.
 */
export class EndingScene extends Phaser.Scene {
  private player = 'standard';

  constructor() {
    super('Ending');
  }

  init(data: { player?: string }): void {
    // `?scene=Ending&p1=sidequest` previews an ending directly (dev shortcut).
    this.player = data?.player ?? DEV_P1 ?? 'standard';
  }

  preload(): void {
    const img = ENDINGS[this.player]?.image;
    const key = `ending:${this.player}`;
    if (img && existing.has(img) && !this.textures.exists(key)) this.load.image(key, img);
  }

  create(): void {
    fadeIn(this);
    // The stage's loop fades out; the calm menu loop plays under the ending.
    audio.music(this, MENU_MUSIC);
    audio.ambience(this, null);
    const data = ENDINGS[this.player] ?? {};
    const look = lookFor(this.player);
    const lines = data.lines?.length ? data.lines : ['[Placeholder] What happened next...'];
    const cx = GAME_WIDTH / 2;
    this.cameras.main.fadeIn(600, 0, 0, 0);

    // The picture (or the placeholder: home stage + portrait), with a slow push-in.
    const key = `ending:${this.player}`;
    const bgKey = this.textures.exists(key)
      ? key
      : this.textures.exists(stageImageKey(HOME_STAGE[this.player] ?? 'odyssey'))
        ? stageImageKey(HOME_STAGE[this.player] ?? 'odyssey')
        : null;
    if (bgKey) {
      const bg = this.add.image(cx, GAME_HEIGHT / 2, bgKey);
      const cover = Math.max(GAME_WIDTH / bg.width, GAME_HEIGHT / bg.height);
      bg.setScale(cover);
      this.tweens.add({ targets: bg, scale: cover * 1.08, duration: 14000, ease: 'Sine.easeOut' });
      if (bgKey !== key) {
        bg.setTint(0x8888aa);
        if (this.textures.exists(portraitKey(this.player)))
          this.add.image(cx, 400, portraitKey(this.player)).setOrigin(0.5, 1).setScale(1.25);
      }
    } else {
      this.add.rectangle(cx, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x120a24);
    }

    // Caption box, MK style: title on top, one caption page at a time.
    this.add.rectangle(cx, 470, GAME_WIDTH, 140, 0x000000, 0.72);
    addTitle(this, cx, 26, data.title ?? look.name, 36, GRADIENTS.gold, {}).setOrigin(0.5, 0);
    const caption = addText(this, cx, 455, '', {
      fontSize: '20px',
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: GAME_WIDTH - 120 },
    }).setOrigin(0.5);
    const hint = addText(this, cx, 522, '', {
      fontSize: '13px',
      color: '#ffd23f',
    }).setOrigin(0.5);

    // Type each page out; ENTER finishes the typing, then goes to the next page.
    let page = 0;
    let shown = 0;
    let typing: Phaser.Time.TimerEvent | null = null;
    const show = () => {
      const text = lines[page];
      shown = 0;
      caption.setText('');
      hint.setText(page < lines.length - 1 ? 'ENTER ▶' : 'THE END · ENTER: MENU');
      typing?.remove();
      typing = this.time.addEvent({
        delay: 28,
        repeat: text.length - 1,
        callback: () => caption.setText(text.slice(0, ++shown)),
      });
    };
    const next = () => {
      const text = lines[page];
      if (shown < text.length) {
        typing?.remove();
        shown = text.length;
        caption.setText(text);
      } else if (page < lines.length - 1) {
        page++;
        show();
      } else {
        this.cameras.main.fadeOut(500, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title'));
      }
    };
    show();
    this.input.keyboard?.on('keydown-ENTER', next);
    this.input.keyboard?.on('keydown-SPACE', next);
    this.input.on('pointerdown', next);
    this.input.keyboard?.once('keydown-ESC', () => fadeTo(this, 'Title'));
  }
}
