import type { InputFrame } from '@three-lives/engine';
import { INPUT_KEYS, NEUTRAL_INPUT } from '@three-lives/engine';

/**
 * Online play: one WebSocket to the room server, lobby state, and lockstep inputs.
 * Both players run the same deterministic engine; each frame steps only once both
 * players' inputs for that frame have arrived. Local inputs are scheduled INPUT_DELAY
 * frames ahead, which hides network latency up to ~INPUT_DELAY/60 s one way.
 */
export const INPUT_DELAY = 4;

export interface LobbyPlayer {
  name: string;
  char: string;
  ready: boolean;
}
export interface LobbyState {
  code: string;
  you: number;
  stage: string;
  players: (LobbyPlayer | null)[];
}
export interface QuickPlayer {
  id: number;
  name: string;
  char: string;
  status: 'waiting' | 'cpu' | 'playing';
  vs: string | null;
}
export interface QuickLobby {
  you: number;
  players: QuickPlayer[];
}
export interface StartInfo {
  /** Paired by QUICK MATCH (back = return to the public lobby). */
  quick?: boolean;
  you: 0 | 1;
  seed: number;
  stage: string;
  chars: [string, string];
  names: [string, string];
}

const encode = (i: InputFrame) => INPUT_KEYS.reduce((n, k, b) => (i[k] ? n | (1 << b) : n), 0);
const decode = (n: number): InputFrame => {
  const out = { ...NEUTRAL_INPUT };
  INPUT_KEYS.forEach((k, b) => (out[k] = (n & (1 << b)) !== 0));
  return out;
};

export function serverUrl(): string {
  const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
  const q = new URLSearchParams(location.search).get('server');
  if (q ?? env.VITE_SERVER_URL) return (q ?? env.VITE_SERVER_URL) as string;
  // Deployed: the same server hosts the game and the WebSocket (wss on https).
  if (location.protocol === 'https:') return `wss://${location.host}`;
  // Local dev: Vite on :5173, the room server on :8787.
  return `ws://${location.hostname || 'localhost'}:8787`;
}

class Online {
  ws: WebSocket | null = null;
  lobby: LobbyState | null = null;
  /** The QUICK MATCH lobby while we're in it. */
  quick: QuickLobby | null = null;
  onQuick?: (q: QuickLobby) => void;
  start: StartInfo | null = null;
  error = '';
  status: 'idle' | 'connecting' | 'open' | 'closed' = 'idle';
  onLobby?: (l: LobbyState) => void;
  onStart?: (s: StartInfo) => void;
  onLeft?: () => void;
  /** Inputs per frame for each slot (lockstep buffer). */
  private inputs: [Map<number, number>, Map<number, number>] = [new Map(), new Map()];
  /** Next local frame to schedule an input for. */
  private sendFrame = 0;
  pingMs = 0;

  connect(): Promise<void> {
    if (this.ws && this.status === 'open') return Promise.resolve();
    this.status = 'connecting';
    this.error = '';
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(serverUrl());
      this.ws = ws;
      ws.onopen = () => {
        this.status = 'open';
        resolve();
      };
      ws.onerror = () => {
        this.error = 'CANNOT REACH THE SERVER';
        reject(new Error(this.error));
      };
      ws.onclose = () => {
        this.status = 'closed';
        this.ws = null;
        this.quick = null;
        if (this.start) this.onLeft?.();
      };
      ws.onmessage = (e) => this.handle(JSON.parse(String(e.data)));
    });
  }

  private handle(m: { t: string } & Record<string, unknown>): void {
    switch (m.t) {
      case 'lobby':
        this.lobby = m as unknown as LobbyState;
        this.error = '';
        this.onLobby?.(this.lobby);
        break;
      case 'qlobby':
        this.quick = m as unknown as QuickLobby;
        this.onQuick?.(this.quick);
        break;
      case 'error':
        this.error = String(m.msg);
        this.onLobby?.(this.lobby as LobbyState);
        break;
      case 'start':
        this.start = m as unknown as StartInfo;
        this.resetLockstep();
        this.onStart?.(this.start);
        break;
      case 'in': {
        const other = this.start ? 1 - this.start.you : 1;
        this.inputs[other].set(Number(m.f), Number(m.i));
        break;
      }
      case 'left':
        this.onLeft?.();
        break;
      case 'pong':
        this.pingMs = Math.round(performance.now() - Number(m.at));
        break;
    }
  }

  send(msg: object): void {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  /** Both players start with INPUT_DELAY neutral frames so frame 0 can run at once. */
  private resetLockstep(): void {
    this.inputs = [new Map(), new Map()];
    for (let f = 0; f < INPUT_DELAY; f++) {
      this.inputs[0].set(f, 0);
      this.inputs[1].set(f, 0);
    }
    this.sendFrame = INPUT_DELAY;
  }

  /** Schedule this tick's local input (call once per 1/60 s of real time). */
  pushLocal(input: InputFrame, simFrame: number): boolean {
    if (!this.start) return false;
    // Don't run too far ahead of the simulation (it's waiting on the other player).
    if (this.sendFrame - simFrame > INPUT_DELAY + 6) return false;
    const n = encode(input);
    this.inputs[this.start.you].set(this.sendFrame, n);
    this.send({ t: 'in', f: this.sendFrame, i: n });
    this.sendFrame++;
    return true;
  }

  /** Both inputs for `frame`, or null while still waiting for the other player. */
  inputsFor(frame: number): [InputFrame, InputFrame] | null {
    const a = this.inputs[0].get(frame);
    const b = this.inputs[1].get(frame);
    if (a === undefined || b === undefined) return null;
    this.inputs[0].delete(frame - 120);
    this.inputs[1].delete(frame - 120);
    return [decode(a), decode(b)];
  }

  ping(): void {
    this.send({ t: 'ping', at: performance.now() });
  }

  backToLobby(): void {
    this.start = null;
    this.send({ t: 'back' });
  }

  leave(): void {
    this.start = null;
    this.lobby = null;
    this.quick = null;
    this.send({ t: 'leave' });
  }
}

export const online = new Online();
