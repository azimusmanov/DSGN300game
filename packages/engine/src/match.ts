import { createFighter, isControllable, setState } from './fighter';
import type { MatchState, RoundResult, Slot } from './types';
import { POWERUP_SPAWN } from './powerups';

/**
 * Round and match flow:
 *   intro ("ROUND 1" … "FIGHT!") → fight → roundEnd (KO or time) → next round or matchEnd.
 * Best of 3 by default (rules.json). Fighters only accept input during 'fight'.
 */
export function updateMatchFlow(next: MatchState): void {
  const r = next.rules;
  next.phaseTimer++;

  switch (next.phase) {
    case 'intro':
      if (next.phaseTimer >= r.introTicks) {
        next.phase = 'fight';
        next.phaseTimer = 0;
        next.events.push({ type: 'fight' });
      }
      break;

    case 'fight': {
      next.timer = Math.max(0, next.timer - 1);
      const [a, b] = next.fighters;
      const aOut = a.hp <= 0;
      const bOut = b.hp <= 0;
      if (aOut || bOut) {
        endRound(next, aOut && bOut ? 'draw' : aOut ? 1 : 0);
      } else if (next.timer <= 0) {
        next.events.push({ type: 'timeout' });
        const pa = a.hp / a.maxHp;
        const pb = b.hp / b.maxHp;
        endRound(next, pa === pb ? 'draw' : pa > pb ? 0 : 1);
      }
      break;
    }

    case 'roundEnd': {
      const w = next.roundWinner;
      if (w === 0 || w === 1) {
        const winner = next.fighters[w];
        if (winner.grounded && isControllable(winner)) {
          winner.vx = 0;
          setState(winner, 'victory');
        }
      }
      if (next.phaseTimer >= r.roundEndTicks) {
        if (next.matchWinner !== null) {
          next.phase = 'matchEnd';
          next.phaseTimer = 0;
          next.events.push({ type: 'matchEnd', winner: next.matchWinner });
        } else {
          startRound(next, next.round + 1);
        }
      }
      break;
    }

    case 'matchEnd':
    default:
      break;
  }
}

function endRound(next: MatchState, winner: RoundResult): void {
  const r = next.rules;
  next.phase = 'roundEnd';
  next.phaseTimer = 0;
  next.roundWinner = winner;
  if (winner !== 'draw') next.wins[winner]++;
  next.events.push({ type: 'roundEnd', winner });

  const [w0, w1] = next.wins;
  if (w0 >= r.roundsToWin) next.matchWinner = 0;
  else if (w1 >= r.roundsToWin) next.matchWinner = 1;
  else if (next.round >= r.maxRounds) next.matchWinner = w0 === w1 ? 'draw' : w0 > w1 ? 0 : 1;
}

export function startRound(next: MatchState, round: number): void {
  next.round = round;
  next.phase = 'intro';
  next.phaseTimer = 0;
  next.timer = next.rules.roundSeconds * 60;
  next.roundWinner = null;
  next.hitstop = 0;
  next.projectiles = [];
  next.pickups = [];
  // Keep power-ups off if the match was created without them.
  if (next.pickupTimer < Number.MAX_SAFE_INTEGER)
    next.pickupTimer = Math.round(POWERUP_SPAWN.firstDelay * (next.pickupRate ?? 1));
  next.fighters = [0, 1].map((slot) => {
    const old = next.fighters[slot];
    const f = createFighter(slot as Slot, old.characterId, next.stage);
    f.prevInput = { ...old.prevInput }; // a held button doesn't count as a fresh press
    return f;
  }) as MatchState['fighters'];
  next.events.push({ type: 'roundStart', round });
}
