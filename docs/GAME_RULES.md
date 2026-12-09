# THREE LIVES: game rules

How the game works: what's built now, and what's planned for specials. This doc is the source of
truth for gameplay design (for Azim and for Claude). If a rule changes in code, change it here too.
All numbers live in data files (`packages/engine/src/data/*.json`), not in code; the values below
are current defaults.

Status markers: ✅ built · 🛠 planned (agreed, not built yet) · 💡 proposal (needs a decision)

---

## 1. Match ✅

- **You vs the CPU** (single player). The CPU picks one of the other two lives at random.
- **Best of 3 rounds.** Each round: "ROUND N" → "FIGHT!" → fight → "K.O." or "TIME!" → winner.
- **99-second round timer.** On time-out, the higher HP **percentage** wins; equal HP is a draw.
  A draw gives nobody a point. If 5 rounds pass without a winner, the most round wins takes the
  match (a tie is a draw match).
- **No input during intros and round ends.** Held buttons don't count as a new press when the
  fight starts.
- **Win screen:** the winning life's name and one-line life message, then ENTER = rematch,
  ESC = menu.

Data: `rules.json` (`roundsToWin`, `maxRounds`, `roundSeconds`, `introTicks`, `roundEndTicks`).

## 1b. Screens and stages ✅

**Flow:** Title ("PRESS ENTER") → **Character select** (life + CPU difficulty) → **Stage select**
→ Fight → result (ENTER = rematch on the same stage, ESC = title). ESC on a select screen goes back one screen.

**Stages:** one home stage per life, a neutral one, and Random. Each has a different layout.

| Stage        | Home of        | Look                                                                                      | Layout                                                          |
| ------------ | -------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| The Backyard | Standard Plan  | cloudy suburb, main house, beach and ocean behind                                         | 3 (low center deck, two higher sides)                           |
| The Show     | Side Quest     | ornate ballroom concert (inspired by Chicago's Aragon Ballroom): strobes, curtains, crowd | **4** (two balconies, two speaker stacks)                       |
| The Office   | Career Pioneer | sleek skyscraper hallway above Manhattan: glass doors, rug, couch                         | **0** (flat)                                                    |
| The Odyssey  | nobody         | synthwave night, all three lives on the horizon                                           | 3 (two sides, one high center)                                  |
| ? Random     |                |                                                                                           | ENTER spins a 3 s roulette that slows down and lands on a stage |

- On stage select, the background is a **live preview** of the highlighted stage. The cards show
  a mini painting plus the real platform layout.
- Collision data: `packages/engine/src/data/stages/<id>.json`. Visuals:
  `apps/client/src/render/stages/<id>.ts` (drawn in code). An optional 960×540 PNG at
  `apps/client/public/assets/stages/<id>.png` replaces the drawn scenery; platforms are still
  drawn on top.
- Every platform must be reachable: within ~145 px above the ground or a lower platform (tested).
  Single jump ≈ 83 px (one body height), single + double ≈ 160 px.

One player. Both hands work.

| Action                                  | Left hand | Right hand   |
| --------------------------------------- | --------- | ------------ |
| Move                                    | A / D     | ← / →        |
| Jump (press again in air = double jump) | W         | ↑ (or Space) |
| Block (hold)                            | S         | ↓            |
| Punch                                   | F         | J            |
| Kick                                    | G         | K            |
| Sweep                                   | S + G     | ↓ + K        |
| Drop through a platform                 | S + W     | ↓ + ↑        |
| Special                                 | H         | L            |
| Alt special                             | S + H     | ↓ + L        |

**Design rule: ↓ changes a button.** ↓ + jump drops through a platform, ↓ + kick sweeps, and
↓ + special gives the alt special. No motion inputs (like ↓→ + punch): newcomers at a showcase
can't perform them, especially on a keyboard.

## 3. Movement ✅

- Walk, jump, one double jump in the air, air steering.
- **One-way platforms:** jump up through them, stand on top, ↓ + jump to drop through.
- **Stage edges are walls** (no ring-outs). Fighters can't overlap; they push each other apart.
- On the ground you always face your opponent; in the air you keep your facing.
- Walking off a platform edge leaves you one air jump.

Data: `base.json → movement, body`.

## 4. Attacks ✅

Every attack has **startup** (wind-up), **active** frames (the hitbox is out), and **recovery**
(you're stuck). 60 frames = 1 second.

| Move  | Input    | Startup | Active | Recovery | Damage | Hitstun | Notes                      |
| ----- | -------- | ------- | ------ | -------- | ------ | ------- | -------------------------- |
| Punch | punch    | 4       | 3      | 8        | 5      | 14      | fast jab, chest height     |
| Kick  | kick     | 9       | 4      | 16       | 9      | 20      | longer reach, small pop-up |
| Sweep | ↓ + kick | 8       | 4      | 20       | 7      | n/a     | low, **knocks down**       |

- Buttons trigger **on press**, not hold. Holding punch doesn't repeat.
- One attack can hit **once**.
- Attacks in the air keep your momentum. Landing cancels an air attack.
- If both fighters hit on the same frame, **both hits land** (trade).
- **Hit-pause:** on hit, the whole game freezes for 3 to 5 frames so hits feel heavy. A button
  pressed during the freeze still counts afterward.

Data: `base.json → moves`.

## 5. Defense ✅

- **Block = hold ↓** (a crouching guard). It blocks every move from either side, but you can't
  move while blocking.
- Blocked hits do **chip damage** (15% of the damage, minimum 1) and cause brief blockstun and
  pushback.
- Specials can be blocked too (no unblockables), **except grabs** 💡, which exist to beat blocking.

## 6. Getting hit ✅

- **Hitstun:** you can't act for the move's hitstun frames and get knocked back.
- **Knockdown:** sweeps, combo enders, and some specials knock you flat for 45 frames, then a
  24-frame **get-up**. You can't be hit while down or getting up, and you stay **invulnerable for
  30 more frames** after standing (flicker). No hitting people on the floor.
- **KO** at 0 HP. No blood, no gore, no fatalities.

Data: `base.json → combat`.

## 7. Combos (max 3 hits) ✅

- **Chains:** once an attack **connects** (hit or block), you can cancel its recovery into
  another attack. Mashing punch → punch → kick naturally makes a combo. Whiffed attacks can't be
  cancelled, so missing is still punished.
- **3-hit cap:** a combo is the run of unblocked hits while the defender is still in hitstun.
  **The 3rd hit always knocks down**, which ends the combo, and the get-up invulnerability means
  you can't continue it. So no combo is longer than 3 hits, and there are no infinites.
- A hit on someone who already recovered starts a new combo.
- The HUD shows "2 HITS" and "3 HIT COMBO!".

Data: `base.json → combat.maxComboHits` (3), `combat.comboEnderKnockback`.

## 8. Specials ✅

Built Dec 8 (numbers in `packages/engine/src/data/characters/*.json`). Standard Plan follows
character_info.txt: **Offer Letter** (envelope projectile, ~10 dmg, 3 s cooldown) is special 1;
↓ + special is **Sunday Hoops** (Dec 9): a bouncing basketball that explodes on contact (~13 dmg,
knockdown, 5 s cooldown). The Out of Office / Dad Strength ideas below are not built.

### System

- **2 specials per character.** The special button gives Special 1, and ↓ + special gives
  Special 2.
- **Templates for balance:** every move is built from a few shared types (projectile, delayed
  area strike, close-range wave, counter, grab), so balancing means tuning parameters, not
  writing new code.
- **Cooldown per special: about 3 to 4 seconds**, shown as a small bar under the HP bar.
  Pressing during cooldown does nothing.
- **Slow and readable:** 12 to 20 startup frames, a clear pose, and a visual telegraph, so the
  other player can react.
- **Damage about 9 to 14** (a kick is 9). Specials count toward the 3-hit combo cap.
- **One projectile or trap per player on screen.** Projectiles that collide cancel each other out.
- **Animation:** specials reuse the punch or kick pose (or a dedicated `special1/2.png` if one
  exists) plus effects drawn in code, so special sprites are optional.

### Slight randomness ("spice")

- Each special has an **average** value and a small **range**, e.g. damage `{ "avg": 12,
"spread": 2 }` gives 10 to 14.
- The roll happens **each time the special hits**, using the seeded RNG stored in the match
  state, so it stays deterministic (same inputs give the same match, and online play stays
  in sync).
- **Only damage and one flavor value vary** (e.g. fuse time, rain width). Startup, cooldown and
  frame data never vary, because players need reliable timing.
- Basic attacks don't vary.

### Base stats per life 💡

Same total budget, different shapes. All values are close to average, so no life is strictly better.

| Life           | HP  | Walk | Jump   | Identity                           |
| -------------- | --- | ---- | ------ | ---------------------------------- |
| Standard Plan  | 110 | 4.3  | normal | **defensive**: counters, durable   |
| Side Quest     | 95  | 5.0  | higher | **mobile**: traps and area control |
| Career Pioneer | 100 | 4.5  | normal | **zoner**: fights from range       |

### Movesets

**Side Quest** (rapper/chiller; from character_info.txt)

|     | Name            | Template            | Behavior                                                                                                                                                                                                                          |
| --- | --------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | **C4**          | delayed area strike | Lobs a charge to the opponent's x position _at the moment you press it_. He turns to the camera and raises a hand; about 0.7 s later it detonates (big hitbox on the ground, knockdown). Dodge it by moving away. Damage ~12 ± 2. |
| S2  | **IAMTHEMUSIC** | close-range wave    | One guitar strum creates a sound forcefield in front of him for about 1/3 s. It hits and pushes back up close and **destroys projectiles**. Damage ~8 ± 1.                                                                        |

**Career Pioneer** (cracked engineer gone corporate)

|     | Name             | Template            | Behavior                                                                                                                                                                                |
| --- | ---------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | **Binary Blast** | projectile          | Green matrix-style 1s and 0s fly forward fast, then **fade out after medium range** (~300 px). Damage ~9 ± 2.                                                                           |
| S2  | **YC Funding**   | delayed area strike | A money shadow marks the opponent's position _at the moment you press it_; about 0.5 s later cash rains down on that spot (narrow column, hits airborne opponents too). Damage ~11 ± 2. |

**Standard Plan** 💡 (balanced SWE dad; **defense-focused, the counter character**)

Recommended kit, built as rock-paper-scissors: the counter beats attackers, the grab beats
blockers.

|     | Name              | Template | Behavior                                                                                                                                                                                                                                              |
| --- | ----------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | **Out of Office** | counter  | A calm "away" stance for about 1/3 s. If he's hit (melee **or projectile**) during it, he takes no damage, blinks behind the attacker, and strikes for a knockdown. If nothing hits him, he's stuck for a long recovery (punishable). Damage ~12 ± 2. |
| S2  | **Dad Strength**  | grab     | A short-range grab that **can't be blocked** and can't grab airborne opponents. He lifts and slams ("I work out… sometimes"). Knockdown. Damage ~10 ± 1.                                                                                              |

Alternates if you want to swap one:

- **Code Review:** a shield ("LGTM" stamp) that **reflects projectiles** back and blocks melee in front.
- **PTO:** an invulnerable backdash or teleport ("Out of office until Monday").
- **Health Insurance:** heals ~10 HP, once per round (very defensive; risks stalling).
- **401(k) Match:** his next hit within 3 s deals double damage.
- **Offer Letter:** the original envelope projectile (functional, but the least interesting).

## 9. The CPU opponent ✅

A **rule-based state machine** (no machine learning) in `apps/client/src/input/bot.ts`. Every
few frames it looks at the match and picks an intent: approach, retreat, attack, block, jump,
drop through a platform, or wait. It presses the same virtual buttons a keyboard does, so the
engine treats it exactly like a human.

|                       | Easy              | Normal                           |
| --------------------- | ----------------- | -------------------------------- |
| Decides every         | ~24 frames (slow) | ~9 frames                        |
| Blocks your attacks   | 15%               | 55%, reacts the moment you swing |
| Attacks when in range | 45%               | 85%                              |
| Idles at random       | 30%               | 6%                               |
| Chains combos         | no                | yes                              |

In simulations, Normal beats Easy every time, and matches last 35 to 95 seconds. 🛠 The bot will
use specials once they exist (special when off cooldown and at the right range; a counter when the
player swings).

## 9b. Dev mode ✅

Hidden: type **A Z A Z** on the title screen. Tools: **Showcase** (a scripted fight that loops
through idle, walk, jumps, block, punch, kick, blocked kick, sweep → knockdown → getup, and the
3-hit combo, then swaps roles), **CPU vs CPU**, and an **Animation viewer** (every sprite sheet per
life, and what missing ones fall back to). In dev fights: P pause, `.` step a frame, 1–4 speed,
H hitboxes, R restart, ESC back.

## 10. Not planned (to keep the demo stable)

Supers or meter, motion inputs, throws other than Dad Strength, air dashes, ring-outs, items,
2-player local (the engine supports it; the UI doesn't), online play (stretch goal), stage hazards.
