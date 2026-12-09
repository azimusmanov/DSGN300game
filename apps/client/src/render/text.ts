import Phaser from 'phaser';
import { FONT, TITLE_FONT, TITLE_SCALE } from '../config';

/** Crisp text helper: renders at device-pixel resolution so it stays sharp when the canvas scales. */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: FONT,
    color: '#ffffff',
    resolution: Math.min(3, Math.max(2, window.devicePixelRatio || 1)),
    ...style,
  });
}

/** Gradient presets for titles (top → bottom color stops). */
export const GRADIENTS = {
  gold: ['#fff6b0', '#ffd23f', '#ff7a1a'],
  fire: ['#ffe36e', '#ff5a3c', '#b0124a'],
  neon: ['#c9fbff', '#38e1ff', '#b04bff'],
  red: ['#ffd1d1', '#ff4f64', '#9e0f2b'],
  mint: ['#eafff4', '#7fffd4', '#1ed760'],
  /** Menus on the lakefill beach: sky blue fading into Northwestern purple. */
  lake: ['#f2fbff', '#7cc8ff', '#5b3a9e'],
} as const;

/**
 * A big arcade title: Press Start 2P, vertical color gradient, dark outline and a drop shadow.
 * `size` is the design size; the pixel font is drawn at size × TITLE_SCALE (it's much wider).
 * Re-applies the gradient whenever the text changes size.
 */
export function addTitle(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  colors: readonly string[] = GRADIENTS.gold,
  style: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.GameObjects.Text {
  size = Math.round(size * TITLE_SCALE);
  const t = addText(scene, x, y, text, {
    fontFamily: TITLE_FONT,
    fontSize: `${size}px`,
    stroke: style.stroke ?? '#14061f',
    strokeThickness: Math.max(4, Math.round(size / 9)),
    shadow: {
      offsetX: 0,
      offsetY: Math.round(size / 14),
      color: '#000000',
      blur: 0,
      fill: true,
      stroke: true,
    },
    padding: { x: 4, y: 4 },
    ...style,
  });
  applyGradient(t, colors);
  return t;
}

/** Fill a text with a vertical gradient (call again after setText if the size changes). */
export function applyGradient(t: Phaser.GameObjects.Text, colors: readonly string[]): void {
  const h = t.height || 40;
  const g = t.context.createLinearGradient(0, 0, 0, h);
  colors.forEach((c, i) => g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
  t.setFill(g);
}
