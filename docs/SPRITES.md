# Sprites: format, file layout, and how to generate them

The game already renders sprites. Drop PNGs in the right folder and refresh. Any animation you
haven't made yet falls back to a similar one (or to the colored rectangle), so you can add art
one pose at a time.

![format](sprite-format.svg)

## 1. The format

| Rule         | Value                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Frame size   | **96 × 96 px**                                                                                      |
| Sheet layout | **one horizontal strip per animation**: frames left to right, no gaps (4 frames = 384 × 96)         |
| Facing       | **RIGHT** (the game mirrors it for facing left)                                                     |
| Background   | **transparent** PNG                                                                                 |
| Anchor       | **feet at bottom-center**: the point between the feet sits at (48, 96) of every frame               |
| Body size    | about **44 px wide × 84 px tall** standing (matches the engine's hurtbox); leave ~10 px of headroom |
| Frame count  | anything from 1 up; the game counts frames from the image width                                     |

`sprite-template.png` (in this folder) is a transparent 4-frame strip with the guides drawn on it.
Use it as a reference layer in Aseprite, Piskel, or Photopea.

## 1b. Portraits (title screen)

`apps/client/public/assets/portraits/<standard|sidequest|pioneer>.png`: **192 × 256 px**,
transparent, front-facing, full body, feet at bottom-center. Use the packer's **Portrait 192×256**
preset. A missing portrait shows the colored box. Prompt: `prompt.txt → PORTRAITS`.
Full checklist: [ASSETS.md](ASSETS.md).

## 2. Where files go

```
apps/client/public/assets/sprites/
  standard/   idle.png walk.png jump.png fall.png block.png punch.png kick.png sweep.png
              special1.png special2.png hit.png knockdown.png getup.png ko.png victory.png
  sidequest/  (same names)
  pioneer/    (same names)
```

The list, plus fps and looping, is in `apps/client/src/data/assets.json`. Edit fps there if an
animation plays too fast or too slow. Attack strips (`punch`, `kick`, `sweep`, `special1/2`) have
`fps: 0` because their frames are stretched over the move's real timing from the engine.

**Minimum to look good:** `idle` is required to switch a character from rectangle to sprite. After
that, the most valuable poses are `walk`, `punch`, `kick`, `hit`, `block`, `knockdown`, and
`victory`. Anything missing borrows another pose (jump↔fall, sweep→kick, ko→knockdown, …).

## 3. Animations and suggested frames

| File       | Frames     | What it shows                                   | Notes                               |
| ---------- | ---------- | ----------------------------------------------- | ----------------------------------- |
| idle       | 2–4 (loop) | fighting stance, fists up, slight bounce        | required                            |
| walk       | 4–6 (loop) | stepping forward in stance                      |                                     |
| jump       | 1–2        | knees tucked, rising                            |                                     |
| fall       | 1–2        | legs extending, coming down                     |                                     |
| block      | 1–2        | **crouching** guard, forearms up                | hold-down guard, body is 54 px tall |
| punch      | 3–4        | guard → wind-up → **full extension** → recover  | fast jab                            |
| kick       | 3–4        | chamber → **leg extended mid-height** → recover |                                     |
| sweep      | 3–4        | low crouch, **leg sweeping along the floor**    | knocks down                         |
| special1/2 | 3–5        | character specials (see below)                  | step 4 adds the moves               |
| hit        | 1–2        | recoiling backward, eyes squeezed shut          |                                     |
| knockdown  | 2–3        | falling → **lying flat on back**                |                                     |
| getup      | 2–3        | pushing up off the floor                        |                                     |
| ko         | 1–3        | lying flat, dizzy stars or a "game over" face   | no blood, no gore                   |
| victory    | 2–4 (loop) | character-specific celebration                  |                                     |

**If time is short, one frame per pose is completely fine** (a 96×96 PNG is a valid 1-frame strip).
Classic arcade games used very few frames for many moves. 10 good poses beat 60 inconsistent ones.

## 4. Generating the art with AI

### What AI image models are bad at (plan around it)

1. **Real pixel grids.** They paint _pixel-art-looking_ images at high resolution with uneven
   "pixels". Fix: downscale to the target size with nearest-neighbor (the sprite packer does this).
2. **Consistency between frames.** The same character drifts in outfit, proportions, and zoom.
   Fix: make a reference sheet first and feed it back in for every pose; keep poses simple.
3. **Grids and sprite sheets in one image.** Asking for "a 4-frame sprite sheet" usually gives
   frames of different sizes. Fix: **generate one pose per image** and let the packer build the strip.
4. **Transparency.** "Transparent background" often produces a fake checkerboard. Fix: ask for a
   **solid flat green (#00FF00) background** and key it out (choose another key color for a
   character who wears that green).

### Workflow

1. **Character reference.** Generate one clean, full-body, side-view image per character with the
   style prompt below. Regenerate until you love it. This image defines the character.
2. **Poses.** For each pose, give the model the reference image ("same character, same outfit, same
   art style") plus the pose description. In ChatGPT or Gemini, attach the reference; in
   Midjourney, use it as a character/style reference. Specialized pixel-art generators (e.g.
   PixelLab, Retro Diffusion) can also animate from a reference.
3. **Pack.** Run `pnpm dev`, open **http://localhost:5173/tools/sprite-packer.html**, select the
   pose images for one animation (name them `01.png`, `02.png`… for order), key out the green, and
   download the strip with the right file name (`punch.png`) into the character's folder.
4. **Check in game.** Refresh the game. Use `?debug=1` to see the hurtbox and hitboxes on top of
   your art.
5. **Optional cleanup.** In [Piskel](https://www.piskelapp.com) (free, browser) or Aseprite, fix stray
   pixels and limit the palette.

### Style prompt (base)

Describe the qualities you want instead of naming existing games. That keeps the art original,
which the project requires, and gives you more control.

```
Pixel art sprite of {CHARACTER}, {POSE}. Full body, strict side view facing right.
16-bit arcade fighting game style: chunky visible pixels, 1-pixel dark outline,
limited palette of about 16 colors, flat two-tone cel shading, bold readable silhouette,
slightly exaggerated proportions (big hands and feet), expressive face.
Character centered, feet touching the bottom edge, small empty margin above the head.
Plain solid #00FF00 green background. No shadow, no text, no frame, no scenery.
```

### Characters

Fill in your own hair, skin tone, and build so all three read as the same person living three lives.

- **The Standard Plan:** `a young man with {your hair}, wearing a red basketball jersey with
"USMANOV #1" on it, grey dress slacks, polished shoes, holding a brown leather briefcase`
- **The Side Quest:** `the same young man as a DJ adventurer, wearing a puffy cyan Arctic parka with
fur hood down, big over-ear headphones around his neck, snow boots, fingerless gloves`
- **The Career Pioneer:** `the same young man as a startup founder, wearing a black turtleneck,
slim blue jeans, white sneakers, holding an open laptop that glows`

### Poses (paste into `{POSE}`)

- idle: `standing in a relaxed fighting stance, fists raised, weight on the back leg`
- walk: `mid-stride walking forward in a fighting stance` (generate 2: left foot forward, right foot forward)
- jump: `jumping upward with knees tucked`
- block: `crouching low with both forearms raised in front of the face to guard`
- punch: `throwing a straight punch with the front arm fully extended forward` (+ a wind-up pose)
- kick: `side kick with the front leg extended straight forward at waist height`
- sweep: `crouched low, spinning on one hand with one leg sweeping along the floor`
- hit: `recoiling backward from a hit, eyes squeezed shut, comedic expression`
- knockdown: `lying flat on his back on the floor, dazed`
- ko: `lying flat on his back, cartoon stars circling his head, comedic defeated face`
- victory: Standard: `holding the briefcase up triumphantly`; Side Quest: `one hand on headphones,
other fist pumping like a DJ`; Pioneer: `holding the laptop overhead, confident smile`
- specials: Standard: `throwing an envelope like a frisbee` / `slamming fist into the ground`;
  Side Quest: `slamming a DJ controller, bass rings around him` / `tossing a fish overhand`;
  Pioneer: `pointing forward, glowing beam starting from his hand` / `dashing forward holding a
presentation slide like a shield`

### Other style directions

Swap the style sentence and keep the rest:

| Look                          | Style sentence                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| Synthwave (matches the stage) | `neon synthwave pixel art, magenta and cyan rim lighting, dark outline, 24-color palette` |
| Handheld retro                | `4-color monochrome green handheld-console pixel art, 1-bit dithering`                    |
| 8-bit                         | `8-bit NES-era pixel art, 3 colors per sprite plus black outline, very chunky pixels`     |
| Hi-bit                        | `detailed modern "hi-bit" pixel art, 32-color palette, soft dithering, crisp outline`     |
| Chibi                         | `cute chibi pixel art, oversized head, tiny body, thick outline`                          |

Pick **one** style and use it for all three characters. Consistency matters more than which style.
