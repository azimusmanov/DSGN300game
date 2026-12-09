/** What a pooled game object needs (Image, Rectangle, Arc, Star, Text, ... all fit). */
interface Poolable {
  setActive(value: boolean): unknown;
  setVisible(value: boolean): unknown;
  setAlpha(value: number): unknown;
  setScale(x: number): unknown;
  setRotation(r: number): unknown;
}

/**
 * A tiny object pool: effects and projectiles reuse hidden game objects instead of
 * creating and destroying them every hit (no garbage-collection hitches mid-fight).
 * `make` builds a new object only when every pooled one is in use.
 */
export class Pool<T extends Poolable> {
  private free: T[] = [];

  constructor(private make: () => T) {}

  get(): T {
    const o = this.free.pop() ?? this.make();
    o.setActive(true);
    o.setVisible(true);
    o.setAlpha(1);
    o.setScale(1);
    o.setRotation(0);
    return o;
  }

  release(o: T): void {
    o.setActive(false);
    o.setVisible(false);
    this.free.push(o);
  }

  /** Pre-build `n` objects so the first special of the match doesn't allocate. */
  warm(n: number): void {
    const made: T[] = [];
    for (let i = 0; i < n; i++) made.push(this.get());
    for (const o of made) this.release(o);
  }
}
