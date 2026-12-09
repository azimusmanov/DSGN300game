import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';
import { addText, addTitle, GRADIENTS } from './text';
import { padHost } from '../net/pad';
import { isTouchDevice } from '../input/touch';

/** On a phone/tablet the game is already in your hand: no CONNECT PHONE anywhere. */
export const PHONE_OK = !isTouchDevice();

/** Every input, in the order the controls screens list them. Keys are drawn as key caps. */
export const CONTROL_ROWS: { action: string; keys: string[][] }[] = [
  {
    action: 'MOVE',
    keys: [
      ['A', 'D'],
      ['←', '→'],
    ],
  },
  { action: 'JUMP / DOUBLE JUMP', keys: [['W'], ['↑'], ['SPACE']] },
  { action: 'BLOCK / CROUCH (HOLD)', keys: [['S'], ['↓']] },
  { action: 'PUNCH', keys: [['F'], ['J']] },
  { action: 'KICK', keys: [['G'], ['K']] },
  {
    action: 'SWEEP',
    keys: [
      ['S', '+', 'G'],
      ['↓', '+', 'K'],
    ],
  },
  { action: 'SPECIAL 1', keys: [['H'], ['L']] },
  { action: 'SPECIAL 2', keys: [['S', '+', 'H'], ['R']] },
  { action: 'DROP THROUGH PLATFORM', keys: [['S', '+', 'W']] },
  { action: 'MENUS: CHOOSE / CONFIRM', keys: [['↑', '↓', '←', '→'], ['ENTER']] },
  { action: 'PAUSE MENU / BACK', keys: [['ESC']] },
  { action: 'PAUSE + CONTROLS', keys: [['C'], ['TAB']] },
  { action: 'MUTE', keys: [['M']] },
];

const NU = 0x4e2a84;

/** A small pixel game-controller icon drawn with rectangles (no image needed). */
export function drawController(g: Phaser.GameObjects.Graphics, x: number, y: number, s = 2): void {
  const px = (cx: number, cy: number, w: number, h: number, c: number) =>
    g.fillStyle(c, 1).fillRect(x + cx * s, y + cy * s, w * s, h * s);
  const body = 0xe8e1ff;
  const dark = 0x2a1550;
  px(1, 2, 14, 6, dark); // outline
  px(0, 3, 16, 5, dark);
  px(2, 3, 12, 4, body);
  px(1, 4, 14, 3, body);
  px(1, 7, 4, 2, dark); // grips
  px(11, 7, 4, 2, dark);
  px(2, 7, 2, 1, body);
  px(12, 7, 2, 1, body);
  px(3, 4, 1, 3, dark); // d-pad
  px(2, 5, 3, 1, dark);
  px(11, 4, 1, 1, 0xff4f64); // buttons
  px(13, 4, 1, 1, 0x39c0ff);
  px(12, 5, 1, 1, 0xffd23f);
  px(12, 3, 1, 1, 0x39ff88);
}

/** One key cap: a dark rounded box with a light top edge and the label. */
function keyCap(scene: Phaser.Scene, x: number, y: number, label: string, depth: number) {
  const objs: Phaser.GameObjects.GameObject[] = [];
  if (label === '+') {
    objs.push(
      addText(scene, x + 6, y, '+', { fontSize: '14px', color: '#cbb8ff' })
        .setOrigin(0.5)
        .setDepth(depth),
    );
    return { objs, w: 12 };
  }
  const w = Math.max(24, label.length * 9 + 12);
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(0x120a22, 1).fillRoundedRect(x, y - 12, w, 24, 4);
  g.fillStyle(0x3b2470, 1).fillRoundedRect(x, y - 12, w, 20, 4);
  g.lineStyle(1, 0xcbb8ff, 0.9).strokeRoundedRect(x, y - 12, w, 24, 4);
  objs.push(g);
  objs.push(
    addText(scene, x + w / 2, y - 2, label, { fontSize: '13px', color: '#ffffff' })
      .setOrigin(0.5)
      .setDepth(depth + 0.1),
  );
  return { objs, w };
}

/**
 * The controls list inside a panel. Returns every object so an overlay can destroy it.
 * `title` heads the panel ("CONTROLS", or "PAUSED" during a fight).
 */
export function drawControlsPanel(
  scene: Phaser.Scene,
  depth: number,
  title = 'CONTROLS',
  footer = 'C / TAB / ESC: CLOSE',
  compact = false,
): Phaser.GameObjects.GameObject[] {
  const objs: Phaser.GameObjects.GameObject[] = [];
  const cx = GAME_WIDTH / 2;
  const top = 46;
  const h = GAME_HEIGHT - 70;
  objs.push(
    scene.add
      .rectangle(cx, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x05020c, 0.55)
      .setDepth(depth),
  );
  const panel = scene.add.graphics().setDepth(depth);
  panel.fillStyle(0x0d0620, 0.94).fillRoundedRect(cx - 330, top - 8, 660, h, 10);
  panel.lineStyle(3, NU, 1).strokeRoundedRect(cx - 330, top - 8, 660, h, 10);
  panel.lineStyle(1, 0xcbb8ff, 0.5).strokeRoundedRect(cx - 324, top - 2, 648, h - 12, 8);
  objs.push(panel);
  const icon = scene.add.graphics().setDepth(depth + 0.2);
  drawController(icon, cx - 230, top + 4, 3);
  objs.push(icon);
  objs.push(
    addTitle(scene, cx + 20, top + 18, title, 40, GRADIENTS.lake, { stroke: '#2a1550' })
      .setOrigin(0.5)
      .setDepth(depth + 0.2),
  );
  objs.push(
    addText(
      scene,
      cx,
      top + 44,
      'GAMEPAD: STICK MOVE · A JUMP · X PUNCH · Y KICK · B SPECIAL · RB SPECIAL 2 · LB BLOCK · START PAUSE',
      { fontSize: '10px', color: '#9fe0ff' },
    )
      .setOrigin(0.5)
      .setDepth(depth + 0.2),
  );
  const rowH = compact ? 27 : 30;
  CONTROL_ROWS.forEach((r, i) => {
    const y = top + 66 + i * rowH;
    objs.push(
      addText(scene, cx - 300, y - 2, r.action, { fontSize: '14px', color: '#fff3d6' })
        .setOrigin(0, 0.5)
        .setDepth(depth + 0.2),
    );
    let x = cx + 20;
    r.keys.forEach((combo, k) => {
      if (k > 0) {
        objs.push(
          addText(scene, x + 8, y - 2, 'or', { fontSize: '11px', color: '#9a8cc0' })
            .setOrigin(0.5)
            .setDepth(depth + 0.2),
        );
        x += 18;
      }
      for (const key of combo) {
        const kc = keyCap(scene, x, y, key, depth + 0.2);
        objs.push(...kc.objs);
        x += kc.w + 4;
      }
    });
  });
  // Phone controller: QR overlay (net/pad.ts).
  if (PHONE_OK) {
    const phone = addText(scene, cx + 312, top + 6, 'CONNECT PHONE', {
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#7fffd4',
      backgroundColor: '#1a0f36',
      padding: { x: 6, y: 4 },
    })
      .setOrigin(1, 0)
      .setDepth(depth + 0.3)
      .setInteractive({ useHandCursor: true })
      .on(
        'pointerdown',
        (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
          e?.stopPropagation?.();
          padHost.showOverlay();
        },
      );
    objs.push(phone);
  }
  if (footer)
    objs.push(
      addText(scene, cx, top + h - 26, footer, { fontSize: '13px', color: '#9fe0ff' })
        .setOrigin(0.5)
        .setDepth(depth + 0.2),
    );
  return objs;
}

/**
 * A quick controls overlay for a screen: a CONTROLS button (controller icon) in the corner,
 * and C / TAB to toggle. While it's open, keys don't reach the screen underneath (ESC just
 * closes it). `onToggle` lets the fight pause while it's open.
 */
export interface PauseMenuItem {
  label: string;
  run: () => void;
  /** Keep the pause menu open after running (e.g. the phone QR on top of it). */
  keepOpen?: boolean;
}

export function addControlsOverlay(
  scene: Phaser.Scene,
  opts: {
    title?: string;
    button?: boolean;
    /** Keep CONNECT PHONE but hide the small CONTROLS button (title screen). */
    hideControlsButton?: boolean;
    onToggle?: (open: boolean) => void;
    /** Pause menu: options under the controls (Resume, Restart, Quit...); ESC opens it too. */
    menu?: () => PauseMenuItem[];
  } = {},
): { isOpen: () => boolean; toggle: () => void } {
  const DEPTH = 200;
  let open: Phaser.GameObjects.GameObject[] | null = null;
  let items: PauseMenuItem[] = [];
  let labels: Phaser.GameObjects.Text[] = [];
  let sel = 0;
  const paint = () =>
    labels.forEach((t, i) =>
      t
        .setColor(i === sel ? '#ffd23f' : '#cbb8ff')
        .setText(i === sel ? `> ${items[i].label} <` : items[i].label),
    );
  const toggle = () => {
    if (open) {
      open.forEach((o) => o.destroy());
      open = null;
      labels = [];
      opts.onToggle?.(false);
    } else {
      const menu = opts.menu?.() ?? [];
      open = drawControlsPanel(
        scene,
        DEPTH,
        opts.title,
        menu.length ? '' : undefined,
        menu.length > 0,
      );
      items = menu;
      sel = 0;
      const gap = menu.length > 3 ? 150 : 190;
      labels = menu.map((m, i) => {
        const t = addText(
          scene,
          GAME_WIDTH / 2 + (i - (menu.length - 1) / 2) * gap,
          GAME_HEIGHT - 52,
          m.label,
          { fontSize: '16px', fontStyle: 'bold', color: '#cbb8ff' },
        )
          .setOrigin(0.5)
          .setDepth(DEPTH + 0.3)
          .setInteractive({ useHandCursor: true })
          .on('pointerover', () => {
            sel = i;
            paint();
          })
          .on('pointerdown', () => choose(i));
        return t;
      });
      open.push(...labels);
      paint();
      opts.onToggle?.(true);
    }
  };
  const choose = (i: number) => {
    const item = items[i];
    if (!item) return;
    if (!item.keepOpen) toggle();
    item.run();
  };
  if (opts.button !== false) {
    // Big CONNECT PHONE button below the CONTROLS button (click, or press P): opens the QR.
    if (PHONE_OK) {
      const pw = 210;
      const ph = 46;
      const px = GAME_WIDTH - pw - 14;
      const py = GAME_HEIGHT - 96;
      const pbg = scene.add.graphics().setDepth(DEPTH - 10);
      pbg.fillStyle(0x4e2a84, 0.95).fillRoundedRect(px, py, pw, ph, 10);
      pbg.lineStyle(3, 0xcbb8ff, 1).strokeRoundedRect(px, py, pw, ph, 10);
      const phoneIcon = scene.add.graphics().setDepth(DEPTH - 9);
      phoneIcon.fillStyle(0xfff3d6, 1).fillRoundedRect(px + 14, py + 9, 18, 28, 3);
      phoneIcon.fillStyle(0x4e2a84, 1).fillRect(px + 17, py + 13, 12, 18);
      addText(scene, px + 42, py + ph / 2, 'CONNECT PHONE [P]', {
        fontSize: '15px',
        color: '#ffffff',
        stroke: '#2a1550',
        strokeThickness: 3,
      })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH - 9);
      scene.add
        .zone(px, py, pw, ph)
        .setOrigin(0)
        .setDepth(DEPTH - 8)
        .setInteractive({ useHandCursor: true })
        .on(
          'pointerdown',
          (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
            e?.stopPropagation?.();
            padHost.showOverlay();
          },
        );
    }
    const bx = opts.hideControlsButton ? -9999 : GAME_WIDTH - 118;
    // Above CONNECT PHONE, clear of the bottom control-hint strip (y 507–533).
    const by = GAME_HEIGHT - 124;
    const bg = scene.add.graphics().setDepth(DEPTH - 10);
    bg.fillStyle(0x0d0620, 0.8).fillRoundedRect(bx - 8, by - 4, 120, 28, 6);
    bg.lineStyle(2, NU, 1).strokeRoundedRect(bx - 8, by - 4, 120, 28, 6);
    const icon = scene.add.graphics().setDepth(DEPTH - 9);
    drawController(icon, bx - 2, by - 2, 2);
    addText(scene, bx + 32, by + 10, 'CONTROLS [C]', { fontSize: '11px', color: '#fff3d6' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH - 9);
    scene.add
      .zone(bx - 8, by - 4, 120, 28)
      .setOrigin(0)
      .setDepth(DEPTH - 8)
      .setInteractive({ useHandCursor: true })
      .on(
        'pointerdown',
        (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
          e?.stopPropagation?.();
          toggle();
        },
      );
  }
  // Capture-phase listener: runs before Phaser's own key handling on the window.
  const onKey = (e: KeyboardEvent) => {
    if (!scene.sys.isActive() || padHost.isOverlayOpen()) return;
    const k = e.key.toLowerCase();
    if (k === 'p' && PHONE_OK && opts.button !== false && !open) {
      e.preventDefault();
      e.stopImmediatePropagation();
      padHost.showOverlay();
      return;
    }
    if (k === 'c' || k === 'tab') {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggle();
    } else if (open) {
      e.stopImmediatePropagation();
      if (labels.length) {
        if (k === 'arrowleft' || k === 'a' || k === 'arrowup' || k === 'w') {
          sel = (sel + labels.length - 1) % labels.length;
          paint();
        } else if (k === 'arrowright' || k === 'd' || k === 'arrowdown' || k === 's') {
          sel = (sel + 1) % labels.length;
          paint();
        } else if (k === 'enter') choose(sel);
        else if (k === 'escape') toggle();
      } else if (k === 'escape' || k === 'enter') toggle();
    } else if (k === 'escape' && opts.menu && opts.menu().length > 0) {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggle();
    }
  };
  window.addEventListener('keydown', onKey, true);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    window.removeEventListener('keydown', onKey, true);
    open = null;
    labels = [];
  });
  return { isOpen: () => !!open, toggle };
}
