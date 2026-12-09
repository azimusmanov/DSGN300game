# Project: THREE LIVES — a 2D platform fighter about my possible futures

## Context
I'm Azim, a Computer Engineering senior at Northwestern. This is my final project for DSGN 300 "Designing Your Life". The assignment: bring my "three versions of my life" (Odyssey Plans) to life in a meaningful way. I'm presenting it live at a class showcase on **Wed Dec 9, 2026 at 2pm** with ~5 minutes, so it must be demo-ready, stable, and fun for classmates to play on the spot. It's academic: **no blood, gore, or fatalities**. Tone: playful, a little self-roasting, 90s arcade energy. Art and names must be ORIGINAL (inspired by classic 2D fighters, but no Mortal Kombat / Street Fighter / Smash names, characters, logos, or assets).

The metaphor: my three possible lives literally fight it out. The winner's "life" gets a short closing line on the win screen.

## The three fighters (my 3 lives)
1. **THE STANDARD PLAN**: stable corporate job, house, family. Look: red basketball jersey "USMANOV #1" + slacks, briefcase. Arena: suburban cul-de-sac with a house. Specials: **Offer Letter** (thrown projectile, envelope), **Mortgage Slam** (short-range heavy ground pound / house drops). Gauge flavor: high RESOURCES.
2. **THE SIDE QUEST**: DJ/music producer (I make music as "AzAz"), touring, Arctic adventures, fishing boats. Look: parka + headphones, DJ vibe. Arena: frozen tundra tour stop with a stage and reindeer in background. Specials: **Bass Drop** (shockwave from the ground in an area), **Fish Toss** (arcing projectile). Gauge flavor: high I LIKE IT.
3. **THE CAREER PIONEER**: researcher / startup founder in SF, builds an OS, grinds. Look: black turtleneck + jeans, laptop. Arena: SF office / rooftop with the Bay Bridge. Specials: **Binary Blast** (fast straight beam of 1s and 0s), **Pitch Deck** (dash-forward strike with a slide deck). Gauge flavor: high CONFIDENCE.

Health bar label on the HUD can show the Odyssey-plan gauges as flavor (Resources / I Like It / Confidence / Coherence) but gameplay uses one HP bar per fighter.

## Functional requirements
MUST (do these first, in order):
1. Title screen → mode select (1P vs Bot, 2P Local) → character select (each player picks 1 of 3; mirror matches allowed) → stage (use P2's or random arena) → fight → win screen → rematch / back to menu.
2. Fight rules: best of 3 rounds, 99s round timer (higher HP % wins on timeout), "ROUND 1 / FIGHT!" intro, KO when HP hits 0.
3. Shared moveset for all fighters: walk, jump, double jump, crouch, block, punch (fast/light), kick (slower/stronger), plus 2 character-specific specials. Hitstun, knockback, brief invulnerability after getting up.
4. One stage layout: flat ground plus 2–3 floating one-way platforms (jump up through, stand on top). Stage edges are walls (no ring-outs).
5. Bot AI for 1P: simple state machine (approach / retreat / attack when in range / block sometimes / use specials on cooldown), with Easy and Normal difficulty. It must feed inputs into the engine exactly like a human.
6. Win screen: winner sprite victory pose, name, and a one-line "life" message (e.g. Standard Plan: "Stability wins. For now."). No fatalities.
7. Controls (keyboard): P1 = A/D move, W jump, S crouch/block, F punch, G kick, H special 1, R special 2. P2 = Arrow keys, Numpad 1 punch, 2 kick, 3 special 1, 0 special 2 (also allow J/K/L/; as a laptop fallback). Show a controls card on the character select screen. Gamepad support is a bonus via Phaser's gamepad plugin.

SHOULD:
8. Usernames: text field before character select, saved to localStorage, shown above health bars.
9. Sound: punch/kick/hit/KO SFX, an announcer "FIGHT!", one music loop per arena (placeholder chiptune is fine). Mute toggle (M).
10. Juice: hit-pause (2–4 frames), screen shake on heavy hits, white flash on hit, dust on landing, special-move particle effects.

STRETCH (only after MUST is solid and committed):
11. Online 1v1 on separate devices: create room → share 4-letter code → friend joins → both pick characters → fight.
12. Admin mode for me: `/admin` page protected by `ADMIN_PASSWORD` env var. List active rooms + players + ping, kick a player, reset/end a match, view server tick rate.
13. In-game debug overlay at `?debug=1`: hitboxes/hurtboxes, FPS, tick, ping, current state of each fighter.

## Non-functional requirements
- 60 FPS on a MacBook Air in Chrome and Safari. 90s-arcade level fidelity is fine.
- Never crash mid-demo: guard against bad input, missing assets (fall back to colored rectangles), and network drops (online mode should fail gracefully back to the menu with a message).
- Local modes must work fully offline (classroom wifi may be bad).
- Durable storage NOT needed now. Leave a clean seam for a future leaderboard (e.g. SQLite/Supabase), but don't build it.

## Tech stack
- **Client:** Phaser 3 (latest 3.x) + TypeScript + Vite. Arcade Physics only if convenient, but fighter movement/collision is computed by our own engine (see below).
- **Engine:** pure TypeScript module in `packages/engine` (or `src/engine`), **zero Phaser imports**, so the server can run it too.
- **Online (stretch):** Node + Colyseus (server-authoritative). Server runs the same engine at 60 ticks/s, clients send inputs only, server broadcasts state ~30Hz, clients interpolate the opponent and predict their own movement. No rollback netcode needed.
- **Hosting:** client static build → Vercel or Netlify. Server → Fly.io or Railway (no sleeping free tier on demo day).
- **Tooling:** pnpm workspaces, ESLint + Prettier, Vitest for engine tests.

## Architecture rules (put these in CLAUDE.md and follow them)
1. The engine is a deterministic fixed-timestep simulation: `step(state: MatchState, inputs: [InputFrame, InputFrame]) => MatchState` at 60 ticks/sec. No `Math.random()` without a seeded RNG in state, no `Date.now()`, no Phaser.
2. Input sources (keyboard, bot, network) all produce `InputFrame` objects ({left,right,up,down,punch,kick,special1,special2}). The engine doesn't know who's playing.
3. Rendering only reads state. Phaser scenes draw sprites/animations based on each fighter's `state`, `facing`, `frame`.
4. All balance lives in data: `src/data/characters/{standard,sidequest,pioneer}.json` with walkSpeed, jumpVelocity, weight, maxHp, and per-move frame data: `startup`, `active`, `recovery`, `damage`, `hitstun`, `knockback {x,y}`, `hitbox {x,y,w,h}` (relative to facing right), `cooldown` for specials, and projectile params. Shared moves come from a `base.json` that characters extend.
5. Fighter state machine: idle, walk, jump, fall, crouch, block, attack(move, frame), hitstun, knockdown, getup, ko, victory.
6. Sprites: every animation frame is 96×96, facing RIGHT, transparent background, feet anchored at bottom-center. The renderer flips for facing left. Until real art exists, render each fighter as a colored rectangle with a label (red = Standard, cyan = Side Quest, black/white = Pioneer) and show hitboxes in debug mode.
7. Asset manifest in `src/data/assets.json` mapping character → animation → spritesheet path + frame count + fps, so I can drop in AI-generated sprite sheets without touching code.

## Suggested repo layout
```
three-lives/
  CLAUDE.md
  SPEC.md (this document)
  package.json (pnpm workspace)
  apps/client/ (Phaser + Vite)
    src/scenes/ Boot, Title, ModeSelect, NameEntry, CharSelect, Fight, Win, Lobby
    src/input/ keyboard.ts, bot.ts, network.ts
    src/render/ fighterSprite.ts, hud.ts, effects.ts
    public/assets/ sprites/, stages/, audio/
  apps/server/ (Colyseus, stretch)
    src/rooms/FightRoom.ts, src/admin.ts
  packages/engine/ (pure TS sim + tests)
    src/step.ts, fighter.ts, collision.ts, rng.ts, types.ts
    src/data/ base.json, characters/*.json, stage.json
    test/
```

## Build order (commit after each, keep it playable at every step)
1. Scaffold the monorepo, Vite + Phaser client boots to a title screen. Write CLAUDE.md with the architecture rules above.
2. Engine: one stage, two rectangle fighters, movement + gravity + one-way platforms + facing. Vitest tests for movement and platforms.
3. Punch/kick/block, hitboxes vs hurtboxes, damage, hitstun, knockback, HP bars, KO, round timer, best of 3.
4. Character data files for all 3 + their 2 specials each (projectiles included).
5. Full menu flow: mode select, name entry, character select, win screen with life message, rematch.
6. Bot AI (Easy/Normal).
7. Juice + sound + arena backgrounds (placeholders OK).
8. Asset manifest + sprite renderer so real sprite sheets can be dropped in.
9. Deploy client to Vercel/Netlify. Verify on a second laptop.
10. STRETCH: Colyseus server, room codes, online fight, admin page, debug overlay.

## How to work with me
- I want to learn from this: briefly explain what you built, why, and how it fits the architecture after each step.
- Ask before adding a dependency that isn't listed above.
- Run `pnpm build` and the engine tests before saying a step is done, and tell me how to play-test it (`pnpm dev`, which URL, which keys).
- Prioritize a stable, playable demo over features. If time is short, cut stretch goals, never stability.
