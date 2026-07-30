/**
 * Thin realtime abstraction over a keyless public MQTT broker.
 *
 * Everything the app needs is publish / subscribe / presence. Swapping HiveMQ
 * for anything else (another broker, WebRTC, a real server) means rewriting
 * only `openRoom` below — no component imports mqtt directly.
 *
 * No account, no key, no env var: wss://broker.hivemq.com:8884/mqtt is open to
 * anyone. Rooms are ephemeral and nothing is ever persisted.
 */

export const DEFAULT_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
export const PROTOCOL_VERSION = 1;

declare global {
  interface Window {
    /** Optional override, set before load, for pointing tests at a local broker. */
    __HOMUNCULUS_BROKER__?: string;
  }
}

/** No configuration required — the public broker is the default and the norm. */
export function brokerUrl(): string {
  if (typeof window !== 'undefined' && typeof window.__HOMUNCULUS_BROKER__ === 'string') {
    return window.__HOMUNCULUS_BROKER__;
  }
  return DEFAULT_BROKER_URL;
}

export type Phase = 'lobby' | 'racing' | 'results';

/** Host -> everyone. The whole world state, small enough to resend constantly. */
export interface StateMsg {
  v: typeof PROTOCOL_VERSION;
  type: 'state';
  hostId: string;
  /** bumped on every new race so clients can reset cleanly */
  raceId: number;
  phase: Phase;
  seed: number;
  /** epoch ms when elapsed = 0 */
  raceStartTime: number;
  managers: string[];
  ts: number;
}

/** Everyone -> everyone, every few seconds. Presence is just "seen recently". */
export interface PresenceMsg {
  v: typeof PROTOCOL_VERSION;
  type: 'presence';
  id: string;
  name: string;
  role: 'host' | 'spectator';
  ts: number;
}

/** Joiner -> host: "I just arrived, send me the state." */
export interface HelloMsg {
  v: typeof PROTOCOL_VERSION;
  type: 'hello';
  id: string;
}

/** Host -> everyone on unload, so spectators learn quickly. */
export interface ByeMsg {
  v: typeof PROTOCOL_VERSION;
  type: 'bye';
  id: string;
  role: 'host' | 'spectator';
}

export type RoomMessage = StateMsg | PresenceMsg | HelloMsg | ByeMsg;

export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'error';

export interface RoomOptions {
  code: string;
  clientId: string;
  onMessage: (msg: RoomMessage) => void;
  onStatus: (status: ConnectionStatus) => void;
}

export interface RoomHandle {
  publish: (msg: RoomMessage) => void;
  close: () => void;
}

export function topicFor(code: string): string {
  return `homunculus/${code}`;
}

function isRoomMessage(value: unknown): value is RoomMessage {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  if (m.v !== PROTOCOL_VERSION) return false;
  return m.type === 'state' || m.type === 'presence' || m.type === 'hello' || m.type === 'bye';
}

/**
 * Connects and subscribes. Publishes made before the socket is up are queued,
 * so callers never have to think about connection state.
 */
export function openRoom(opts: RoomOptions): RoomHandle {
  const topic = topicFor(opts.code);
  const queue: RoomMessage[] = [];
  let client: import('mqtt').MqttClient | null = null;
  let closed = false;
  let everConnected = false;

  opts.onStatus('connecting');

  void (async () => {
    try {
      const mqtt = (await import('mqtt')).default;
      if (closed) return;

      const c = mqtt.connect(brokerUrl(), {
        clientId: `hmx-${opts.clientId}-${Math.random().toString(16).slice(2, 8)}`,
        clean: true,
        keepalive: 30,
        reconnectPeriod: 2500,
        connectTimeout: 10000,
        protocolVersion: 4,
        resubscribe: true,
      });
      client = c;

      c.on('connect', () => {
        everConnected = true;
        c.subscribe(topic, { qos: 0 }, (err) => {
          if (err) {
            opts.onStatus('error');
            return;
          }
          opts.onStatus('online');
          while (queue.length) {
            const msg = queue.shift();
            if (msg) c.publish(topic, JSON.stringify(msg), { qos: 0 });
          }
        });
      });

      c.on('message', (_t, payload) => {
        try {
          const parsed: unknown = JSON.parse(payload.toString());
          if (isRoomMessage(parsed)) opts.onMessage(parsed);
        } catch {
          /* somebody else's traffic on a public broker — ignore */
        }
      });

      c.on('reconnect', () => opts.onStatus('reconnecting'));
      c.on('offline', () => opts.onStatus(everConnected ? 'reconnecting' : 'connecting'));
      c.on('error', () => opts.onStatus('error'));
    } catch {
      if (!closed) opts.onStatus('error');
    }
  })();

  return {
    publish(msg: RoomMessage) {
      if (closed) return;
      if (client && client.connected) {
        client.publish(topic, JSON.stringify(msg), { qos: 0 });
      } else {
        // Presence is disposable; never let a stalled socket grow the queue.
        if (queue.length > 12) queue.shift();
        queue.push(msg);
      }
    },
    close() {
      closed = true;
      queue.length = 0;
      if (client) {
        try {
          client.end(true);
        } catch {
          /* ignore */
        }
        client = null;
      }
    },
  };
}

/** A presence entry is "live" if we heard from it this recently. */
export const PRESENCE_TTL_MS = 10000;
export const PRESENCE_INTERVAL_MS = 3000;
/** Host state heartbeat — also how spectators detect the host vanishing. */
export const STATE_INTERVAL_MS = 2000;
export const HOST_TIMEOUT_MS = 9000;
/** How long a joiner waits for any state before declaring the code dead. */
export const ROOM_LOOKUP_TIMEOUT_MS = 7000;
