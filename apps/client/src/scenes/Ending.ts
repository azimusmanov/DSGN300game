import Phaser from 'phaser';
import assetFiles from 'virtual:asset-index';
import { DEV_P1, GAME_HEIGHT, GAME_WIDTH } from '../config';
import endingsJson from '../data/endings.json';
import { lookFor } from '../render/characterLook';
import { portraitKey } from '../render/spriteManifest';
import { stageImageKey } from '../render/stages/base';
import { addText, addTitle, GRADIENTS } from '../render/text';
import { audio, MENU_MUSIC } from '../render/audio';
import { fadeIn } from '../render/transition';

interface Slide {
  image?: string;
  fallback?: string;
  caption?: string;
}
interface EndingData {
  title?: string;
  slides?: Slide[];
}

const DATA = endingsJson as unknown as Record<string, EndingData> & { slideSeconds?: number };
const SLIDE_MS = (DATA.slideSeconds ?? 3) * 1000;
const FADE_MS = 700;
const existing = new Set(assetFiles);
/** Placeholder picture when a slide image is missing: the life's home stage. */
const HOME_STAGE: Record<string, string> = {
  standard: 'suburb',
  sidequest: 'show',
  pioneer: 'office',
};

/**
 * MK-style ending: a slideshow of what this life did after graduation. Each slide shows for
 * 3 s, pictures crossfade, and the caption for that slide types out. Content comes from
 * data/endings.json. ENTER skips ahead; after the last slide, ENTER returns to the menu.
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

  private slides(): Slide[] {
    const s = DATA[this.player]?.slides;
    return s?.length ? s : [{ caption: 'What happened next...' }];
  }

  preload(): void {
    for (const s of this.slides()) {
      for (const img of [s.image, s.fallback])
        if (img && existing.has(img) && !this.textures.exists(`ending:${img}`))
          this.load.image(`ending:${img}`, img);
    }
  }

  create(): void {
    fadeIn(this, 700);
    // The stage's loop fades out; the calm menu loop plays under the ending.
    audio.music(this, MENU_MUSIC);
    audio.ambience(this, null);
    const look = lookFor(this.player);
    const slides = this.slides();
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    const fallback = stageImageKey(HOME_STAGE[this.player] ?? 'odyssey');
    const keyFor = (s: Slide) =>
      s.image && this.textures.exists(`ending:${s.image}`)
        ? `ending:${s.image}`
        : s.fallback && this.textures.exists(`ending:${s.fallback}`)
          ? `ending:${s.fallback}`
          : this.textures.exists(fallback)
            ? fallback
            : null;
    // Two image layers that swap for crossfades; a slow push-in on whichever is in front.
    const layers = [0, 1].map(() =>
      this.add.image(cx, cy, '__WHITE').setVisible(false).setDepth(1),
    );
    const cover = (img: Phaser.GameObjects.Image) => {
      const k = Math.max(GAME_WIDTH / img.width, GAME_HEIGHT / img.height);
      img.setScale(k).setData('k', k);
    };
    const portrait = this.textures.exists(portraitKey(this.player))
      ? this.add
          .image(cx, 400, portraitKey(this.player))
          .setOrigin(0.5, 1)
          .setScale(1.25)
          .setDepth(2)
          .setVisible(false)
      : null;

    // Caption box along the bottom, title on top.
    this.add.rectangle(cx, 478, GAME_WIDTH, 124, 0x000000, 0.66).setDepth(5);
    addTitle(this, cx, 22, DATA[this.player]?.title ?? look.name, 36, GRADIENTS.lake, {
      stroke: '#2a1550',
    })
      .setOrigin(0.5, 0)
      .setDepth(6);
    const caption = addText(this, cx, 466, '', {
      fontSize: '21px',
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: GAME_WIDTH - 120 },
    })
      .setOrigin(0.5)
      .setDepth(6);
    const hint = addText(this, cx, 524, '', { fontSize: '13px', color: '#cbb8ff' })
      .setOrigin(0.5)
      .setDepth(6);
    const dots = slides.map((_, i) =>
      this.add.circle(cx + (i - (slides.length - 1) / 2) * 14, 508, 3, 0xffffff, 0.3).setDepth(6),
    );

    let index = -1;
    let front = 0;
    let shownKey: string | null = null;
    let typing: Phaser.Time.TimerEvent | null = null;
    let advance: Phaser.Time.TimerEvent | null = null;
    let done = false;

    const typeOut = (text: string) => {
      typing?.remove();
      caption.setText('');
      if (!text) return;
      let n = 0;
      typing = this.time.addEvent({
        delay: 26,
        repeat: text.length - 1,
        callback: () => caption.setText(text.slice(0, ++n)),
      });
    };

    const show = (i: number) => {
      index = i;
      const s = slides[i];
      const key = keyFor(s);
      if (key && key !== shownKey) {
        // Crossfade: the new picture fades in over the old one.
        const next = layers[1 - front];
        const prev = layers[front];
        // Skipping fast: stop any fade still running so no layer is left invisible.
        this.tweens.killTweensOf(next);
        this.tweens.killTweensOf(prev);
        prev.setAlpha(1);
        next.setTexture(key).setVisible(true).setAlpha(0).setDepth(1.1);
        prev.setDepth(1);
        cover(next);
        this.tweens.add({ targets: next, alpha: 1, duration: FADE_MS, ease: 'Sine.easeInOut' });
        this.tweens.add({ targets: prev, alpha: 0, duration: FADE_MS, delay: FADE_MS / 2 });
        this.tweens.add({
          targets: next,
          scale: (next.getData('k') as number) * 1.05,
          duration: SLIDE_MS * 2,
          ease: 'Sine.easeOut',
        });
        front = 1 - front;
        shownKey = key;
        portrait?.setVisible(key === fallback);
      }
      typeOut(s.caption ?? '');
      dots.forEach((d, k) => d.setFillStyle(0xffffff, k === i ? 1 : 0.3));
      const last = i === slides.length - 1;
      hint.setText(last ? 'THE END  ·  ENTER: MENU' : 'ENTER ▶');
      advance?.remove();
      if (!last) advance = this.time.delayedCall(SLIDE_MS, () => show(i + 1));
    };

    const next = () => {
      if (done) return;
      if (index < slides.length - 1) show(index + 1);
      else {
        done = true;
        this.cameras.main.fadeOut(700, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title'));
      }
    };
    show(0);
    this.input.keyboard?.on('keydown-ENTER', next);
    this.input.keyboard?.on('keydown-SPACE', next);
    this.input.on('pointerdown', next);
    this.input.keyboard?.once('keydown-ESC', () => this.scene.start('Title'));
  }
}
