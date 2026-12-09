# Art checklist

What to make for each life, in priority order. Every sprite is a **96×96 frame, facing right,
transparent, feet at bottom-center** (see [SPRITES.md](SPRITES.md)). Prompts are in
[prompt.txt](prompt.txt). Pack them with the packer at
`localhost:5173/tools/sprite-packer.html`.

Sprites go to `apps/client/public/assets/sprites/<standard | sidequest | pioneer>/<file>`.
Portraits go to `apps/client/public/assets/portraits/<standard | sidequest | pioneer>.png`.

Anything missing falls back to a similar pose (or the colored box), so the game works at every
stage. ✅ done · ⬜ to do

## Tier 1: MUST (a character looks complete in a fight)

| File          | Pose                          | Batch | Standard | Side Quest | Pioneer |
| ------------- | ----------------------------- | ----- | -------- | ---------- | ------- |
| idle.png      | fighting stance               | 1     | ⬜       | ✅         | ⬜      |
| punch.png     | arm fully extended            | 1     | ⬜       | ✅         | ⬜      |
| kick.png      | leg out at waist height       | 1     | ⬜       | ✅         | ⬜      |
| block.png     | crouched, forearms up         | 1     | ⬜       | ✅         | ⬜      |
| victory.png   | celebration (unique per life) | 1     | ⬜       | ✅         | ⬜      |
| hit.png       | recoiling, eyes shut          | 2     | ⬜       | ⬜         | ⬜      |
| knockdown.png | lying flat on back            | 2     | ⬜       | ⬜         | ⬜      |

**7 files × 3 lives = 21 images** (two generations per life).

## Tier 2: SHOULD (movement stops looking stiff)

| File         | Pose                                    | Batch    | Standard | Side Quest | Pioneer | Falls back to |
| ------------ | --------------------------------------- | -------- | -------- | ---------- | ------- | ------------- |
| walk.png     | **4-frame walk cycle** (WALK CYCLE prompt); Batch 2's single pose works until then | walk | ⬜       | ⬜         | ⬜      | idle          |
| jump.png     | knees tucked                            | 2        | ⬜       | ⬜         | ⬜      | idle          |
| sweep.png    | low leg sweep                           | 2        | ⬜       | ⬜         | ⬜      | kick          |
| _(portrait)_ | calm, facing camera, title screen       | portrait | ⬜       | ⬜         | ⬜      | colored box   |

## Tier 3: STRETCH (only after tiers 1 and 2 are done for all three)

| File             | What                                                                  | Batch | Standard | Side Quest | Pioneer | Falls back to |
| ---------------- | --------------------------------------------------------------------- | ----- | -------- | ---------- | ------- | ------------- |
| punch2.png       | **other arm** punch; alternates with punch.png on consecutive punches | 3     | ⬜       | ⬜         | ⬜      | punch         |
| getup.png        | pushing up off the floor                                              | 3     | ⬜       | ⬜         | ⬜      | idle          |
| ko.png           | flat on back, stars circling head                                     | 3     | ⬜       | ⬜         | ⬜      | knockdown     |
| fall.png         | coming down from a jump                                               | 3     | ⬜       | ⬜         | ⬜      | jump          |
| special1.png     | special 1 pose (see below)                                            | 3     | ⬜       | ⬜         | ⬜      | punch         |
| special2.png     | special 2 pose (see below)                                            | 3     | ⬜       | ⬜         | ⬜      | kick          |
| multi-frame idle | 2–4 frames of breathing/bobbing                                       | 3     | ⬜       | ⬜         | ⬜      | 1-frame idle  |

### Special poses (tier 3)

Specials work without these (the move's effect is drawn in code), but a dedicated pose sells it.

| Life           | special1.png                                                          | special2.png                                                  |
| -------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- |
| Standard Plan  | **Out of Office**: calm, arms crossed or one palm raised, "away" vibe | **Dad Strength**: lifting/slamming motion, both arms overhead |
| Side Quest     | **C4**: back to the camera, one hand raised to detonate               | **IAMTHEMUSIC**: strumming a guitar hard                      |
| Career Pioneer | **Binary Blast**: arm thrust forward, palm open                       | **YC Funding**: pointing up at the sky, smug                  |

### Personality differences (stretch, but cheap and fun)

Small pose choices make the three lives feel different even with the same moves:

|          | Standard Plan                        | Side Quest                         | Career Pioneer                   |
| -------- | ------------------------------------ | ---------------------------------- | -------------------------------- |
| Idle     | relaxed, slightly hunched dad stance | bobbing to a beat, loose shoulders | upright, checking his watch      |
| Walk     | normal stride                        | bouncy bop                         | brisk power-walk                 |
| Victory  | thumbs up, tired smile               | mic drop / arms out                | adjusting cufflinks, unimpressed |
| Hit face | "ow, my back"                        | shocked                            | offended                         |

### Stage backgrounds (optional)

Stages are drawn in code, so these are pure upgrades: a 960×540 PNG at
`apps/client/public/assets/stages/<backyard|show|office|odyssey>.png` replaces the drawn scenery
(ground line at y=470). Platforms are still drawn on top, so keep those areas uncluttered.

## Order of work

1. Tier 1 for **all three** lives (21 images). Stop here if time runs out: the demo looks complete.
2. Portraits (one generation gives all three).
3. Tier 2.
4. Tier 3: punch2 first (biggest visual payoff), then special poses.
