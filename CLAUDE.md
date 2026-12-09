# THREE LIVES: notes for Claude

A 2D platform fighter for DSGN 300 (Designing Your Life). Azim's three Odyssey-plan lives fight it out.
Live class demo: **Wed Dec 9, 2026, 2pm**. Stability beats features. Full requirements are in [SPEC.md](SPEC.md).
**Gameplay rules (source of truth): [docs/GAME_RULES.md](docs/GAME_RULES.md).** Update it whenever a rule changes.
Character concepts/moves from Azim: [docs/character_info.txt](docs/character_info.txt).

## Commands (run from repo root)

- `pnpm install`: install (pnpm 9 is pinned via `packageManager`; run `corepack enable pnpm` if `pnpm` is missing)
- `pnpm dev`: client dev server at http://localhost:5173
- `pnpm build`: typecheck engine + typecheck and build client (`apps/client/dist`)
- `pnpm test`: engine tests (Vitest)
- `pnpm lint` / `pnpm format`
- URL flags: `?debug=1` (hurtboxes, hitboxes, states, FPS), `?scene=Fight` (skip straight to a scene), `?stage=office` (stage when skipping to Fight),
  `&mode=cpuVsCpu&p1=pioneer&p2=sidequest` (bots and lives when skipping to Fight; handy for benchmarks)
- Sprite tooling: `docs/SPRITES.md` (format + AI prompting guide), `docs/ASSETS.md` (art checklist), `docs/prompt.txt`,
  packer at http://localhost:5173/tools/sprite-packer.html (presets: sprite 96×96, portrait 192×256)

## Layout

- `packages/engine/`: pure TS simulation. `src/step.ts` (step/createMatch), `fighter.ts` (state machine and movement),
  `collision.ts` (platforms, walls, pushboxes), `rng.ts`, `types.ts`, `characters.ts` (data registry), `src/data/*.json`.
- `apps/client/`: Phaser 3 + Vite. `src/scenes/`, `src/input/` (input sources), `src/render/` (draws state).
- `apps/server/`: Colyseus (stretch, not started).

## Architecture rules (always follow)

1. **The engine is a deterministic fixed-timestep simulation**: `step(state: MatchState, inputs: [InputFrame, InputFrame]) => MatchState`
   at 60 ticks/s. `step` is pure (never mutates its argument). No `Math.random()` (use the seeded RNG stored in state),
   no `Date.now()`/`performance.now()`, **no Phaser imports** in `packages/engine` (ESLint enforces this).
2. **Input sources** (keyboard, bot, network) all produce `InputFrame` objects
   `{left,right,up,down,punch,kick,special1,special2}`. The engine doesn't know who's playing. The engine sanitizes
   input, so garbage never crashes it.
3. **Rendering only reads state.** Phaser scenes draw from each fighter's `state`, `facing`, `stateFrame`. Never put
   gameplay logic in a scene.
4. **All balance lives in data**: `packages/engine/src/data/base.json` (shared moves and stats) extended by
   `data/characters/{standard,sidequest,pioneer}.json` (walkSpeed, jumpVelocity, weight, maxHp, per-move frame data:
   startup/active/recovery/damage/hitstun/knockback{x,y}/hitbox{x,y,w,h} relative to facing right, special cooldowns,
   projectile params). No magic gameplay numbers in code.
5. **Fighter states**: idle, walk, jump, fall, crouch, block, attack(move, frame), hitstun, knockdown, getup, ko, victory.
6. **Sprites**: every frame 96×96, facing RIGHT, transparent, feet at bottom-center. Renderer flips for facing left.
   Until art exists: colored rectangles (red = Standard, cyan = Side Quest, black/white = Pioneer).
7. **Asset manifest** `apps/client/src/data/assets.json` maps character → animation → sheet path + frame count + fps.
   Missing assets must fall back to rectangles, never crash.

## Product decisions

- **Single player vs CPU only** (Azim, Dec 8). No 2P local for now. One control set: WASD+F/G/H/R or
  arrows+J/K/L/; (both work). The engine stays 2-slot, so 2P/online can return later.
- Bot = rule-based state machine in `apps/client/src/input/bot.ts` (no ML). Easy/Normal profiles.
- Hold **down = crouching block** (also the "crouch"). **Down+kick = sweep** (knockdown). Down+jump = drop through.
- Combos: hits that connect can be chain-cancelled; the 3rd hit in a row always knocks down (max 3-hit combos).
- Specials (planned): one special button, ↓+special = alt; templates + cooldowns; per-use damage roll via seeded RNG.
- Screens: Title → CharSelect → StageSelect → Fight. Stages (album-cover based): show = Luv Is Rage (Uzi), odyssey = The Castle (Lucy Bedroque),
  office = I Am Music (Carti), stoop = The Stoop (MMLP), deathrace = Death Race (DRFL); plus suburb and subway
  (City Hall, R142A). Beach House (backyard) is out of the roster. Covers in `public/assets/covers/<id>.jpg` (gitignored)
  show on stage-select cards; music slots per stage in `render/audio.ts` `STAGE_MUSIC` (placeholders until album
  instrumentals arrive). Menus keep the code-drawn Odyssey via `createBackdrop(..., { drawn: true })`. Engine data `data/stages/*.json`; visuals `render/stages/*.ts` (code-drawn,
  optional PNG override in `public/assets/stages/<id>.png`). Only files that exist are loaded: the
  `virtual:asset-index` Vite plugin (`apps/client/asset-index.plugin.mjs`) lists public/assets, so missing
  optional art never logs a load error. Backdrops track their objects so they can be swapped live.

- **Dev mode:** type `A Z A Z` on the title screen (or `?scene=DevMenu`). Showcase (scripted moves via
  `input/script.ts`, loops, HP auto-refills), CPU vs CPU, Animation viewer. Dev fight keys: P pause, `.` step,
  1–4 speed, H hitboxes, R restart, ESC dev menu.

## Engine conventions

- Units: px, px/tick, px/tick², ticks. y grows downward. Fighter `x,y` = feet (bottom-center).
- One-way platforms: land only when falling and feet cross the top from above. Down+Jump drops through.
- Stage edges are walls. Fighters push each other apart (deterministic tie-break by slot).
- Grounded fighters auto-face the opponent; airborne fighters keep facing.
- Client runs the engine with an accumulator (max 4 ticks/frame) and wraps `step` in try/catch to keep the demo alive.
- Match flow lives in the engine (`match.ts`): intro → fight → roundEnd → matchEnd; rules in `data/rules.json`.
- Hit-pause is engine state (`hitstop`), so animations freeze with it. `events` on each state are for the
  renderer only (sparks, shake, sound) and must never be read by the sim.
- Sprite frames are chosen from `stateFrame` (not wall-clock), attacks stretch their strip over the move's duration.

## Power-ups and endings

- Power-ups: `packages/engine/src/data/powerups.json` (items, odds, effects: buff damage|speed|defense, heal,
  shockwave, crouchHeal, power-with-drain; frequency presets). Claude +50% dmg, Diet Coke take less dmg,
  Spotify bass drop, Hatch mac & cheese +25 HP, Iced Matcha heal while crouching, Pre-workout harder hits + HP drain. Reverse (bad, red glow): Instagram = DOOMSCROLL, lose 2 HP every 0.5 s for 2 s (8 total, never below 1); Phone = DISTRACTED, walk/air speed x0.55 and jump x0.8 for 4 s. Dev: `?scene=Fight&pickup=<id>` drops one next to P1.
  Options scene (power-ups on/off, drop rate) and NameEntry scene save to localStorage (`src/settings.ts`).
  logic in `powerups.ts` (seeded RNG, deterministic), art `public/assets/pickups/<id>.png`, drawn by
  `render/pickups.ts`. Add one = JSON entry + 40px PNG. `createMatch({ powerups: false })` turns them off.
- Fonts: VCR OSD Mono (UI/HUD), Press Start 2P (OFL; titles via `addTitle` with gradients, drawn at 0.6× the design size),
  Orions Objects (picture glyphs). Loaded before the game starts (`main.ts`). All HP bars are red.
- Endings: win a Play vs CPU match → `scenes/Ending.ts`, content in `apps/client/src/data/endings.json`
  (image path, title, caption pages). Missing image = home stage + portrait placeholder.

## Audio

- `apps/client/src/render/audio.ts`: music + ambience channels (cross-fade, lazy-loaded), SFX/announcer
  (preloaded in Boot), M = mute. Stage → tracks map is `STAGE_MUSIC`. Music ducks between rounds.
- `public/assets/music/` holds Azim's instrumentals and is **gitignored** (commercial tracks; the repo is public).
  Missing music just doesn't play. `public/assets/audio/` (generated menu loop, ambience, SFX, voice) is committed.
- Finished tracks are evicted from the audio cache (a decoded 3-min track is ~65 MB).
- Fades use window timers, not scene tweens (scene tweens die on shutdown and used to leave tracks playing).
  Every loop is tracked; a channel never stacks. Hidden tab pauses all, pagehide stops all. Match end and the
  ending switch to the calm menu loop. Dev check: `window.__audioDebug()` must show ≤1 music + ≤1 ambience.
- Lobby music (title, menus, match end, endings): random pick each time it starts from `LOBBY_TRACKS` ("I need u" = `music/lobby.m4a` + Azim's 3 beats `music/azaz-*.m4a`), kept across menu screens (local only). Fights play ONLY their stage's own song (Azim, Dec 9).
- Album loops: 4 calm bars + 16 beat bars, cut on detected downbeats (harmony change + kick + section jumps),
  2 ms fade-in / 6 ms fade-out per join, WAV so the loop point has no codec padding.

## Phone controller

- CONNECT PHONE (title menu, controls overlay, pause menu) shows a QR for `/pad?s=<code>` (`net/pad.ts`, QR encoder
  `net/qr.ts`, no dependency). The phone page is `public/pad.html` (touch d-pad + buttons, landscape, haptics).
- Server routing in `apps/server/pads.mjs` (`pad-host`, `pad-join`, `pad-input` bitmask, `pad-status`, `pad-kicked`),
  tested by `apps/server/pads.test.mjs` (`pnpm test`). One phone per session: a new phone kicks the old one.
- Phone bits merge into `KeyboardInput.read()`, so it plays P1 vs CPU and this browser's player online.
  Phone resends state every 250 ms; the game drops held buttons after 1.5 s of silence.

## Online: Quick Match

- PLAY ONLINE → QUICK MATCH (main path): public lobby, server pairs waiting players at random (`apps/server/quick.mjs`,
  tests `quick.test.mjs`): each keeps their life, random stage, MATCHED 3-2-1 screen, back to the lobby after.
  No immediate rematch while someone else waits (two alone rematch after 5 s). ENTER in the lobby = fight CPU while
  waiting (`FightConfig.quickWait`); a pairing mid-fight jumps to the match. Private room (code) is still in the menu.

## Dev overlays and admin

- Dev menu OVERLAYS (localStorage `threeLives.devOverlays`, off by default): QR (mid-left, tinyurl.com/dsgn300) and
  LIVE MATCH panel (top-right), DOM over the canvas on every screen (`render/devOverlays.ts`; hidden on the dev menu
  and admin screen). Dev MODE "LIVE MATCHES (ADMIN)" = `scenes/LiveMatches.ts`. Data: read-only `GET /admin/matches`
  (names, lives, stage, round/HP/timer reported by slot 0 via `stat`, duration, lobby counts; no IPs or codes).

## Touchscreen (phones opening the game itself)

- `src/input/touch.ts`: shown only when `(pointer: coarse)` (force with `?touch=1`, hide with `?touch=0`). Menu mode =
  d-pad + OK/BACK beside a slightly narrower canvas (synthetic key presses, like the gamepad); NameEntry = on-screen
  keyboard; Fight sets 'fight' each frame (joystick + move-named buttons merged in `KeyboardInput.read()`, PAUSE = Esc).
  Portrait shows a rotate prompt. Short link typed under QRs: tinyurl.com/dsgn300.

## Performance

- Effects and special-move visuals come from pools (`render/pool.ts`); never create/destroy game objects per hit.
- Art PNGs are 256-color quantized (377 KB → 117 KB, visually identical). Phaser is its own build chunk.
- Benchmark (CPU vs CPU, MacBook Air, Chrome): median 16.7 ms, p99 18.7 ms, heap flat; prod build loads in ~0.45 s.
  With music playing: p99 17.7 ms, no hitch when a fight (and its track) starts, heap ~75 MB.

## Working agreements

- **Never commit or push.** Azim handles all git himself. Keep the game playable after every change.
- Ask before adding dependencies beyond: phaser, vite, typescript, vitest, eslint (+ @eslint/js, typescript-eslint),
  prettier, colyseus (stretch).
- Before calling a step done: `pnpm build` and `pnpm test` pass, then explain how to play-test it.
- Explain briefly what was built and why (Azim wants to learn from this).
- Local modes must work fully offline. No blood/gore/fatalities. Original names and art only.

## Status

- [x] 1. Monorepo scaffold, title screen, CLAUDE.md
- [x] 2. Engine: movement, gravity, double jump, one-way platforms, walls, facing, pushboxes, tests
- [x] 3. Punch/kick/sweep/block, hit/hurtboxes, damage, hitstun, knockback, knockdown/getup, HP, KO, timer, best of 3, hit-pause
- [x] 4. Character data and specials: `data/characters/*.json` extend base; specials = projectile / delayed area
      strike (`spawn`) or a forcefield hitbox (`destroysProjectiles`), engine `projectiles.ts`, cooldowns in
      FighterState, damage rolled with the seeded RNG. Client: `render/projectiles.ts`, HUD cooldown meters,
      bot uses specials. Art: `assets/fx/*.png`, `sprites/<life>/special1|2.png`.
      Standard Plan: Offer Letter (special 1) and Sunday Hoops, an exploding basketball (↓+special).
- [~] 5. Menu flow: title doubles as life + difficulty picker; win overlay with life message + rematch. No name entry yet.
- [x] 6. Bot AI (Easy/Normal)
- [x] 7. Juice (sparks, shake, flash, dust, damage trail), backdrops, sound (music per stage, ambience, SFX, announcer)
- [x] 8. Asset manifest + sprite renderer + sprite packer tool
- [ ] 9. Deploy
- [ ] 10. Stretch: online, admin, debug overlay
