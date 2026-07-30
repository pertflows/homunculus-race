# HOMUNCULUS RACE

A fantasy football draft-order reveal, staged as a race between grotesque little
alchemy-vat gremlins scrambling toward a glowing draft portal while a deranged
announcer roasts everyone.

**Finish order = draft order.** First through the portal gets the 1.01. Dead last
dissolves back into the vat and picks last.

Multiplayer: the commissioner creates a room, everyone else joins with a 4-letter
code and watches the same race live on their phones.

## Running it

```bash
npm install
npm run dev
```

Deploying: push to GitHub and import the repo on Vercel. There is nothing to
configure — no keys, no environment variables, no database, no server functions,
no paid services. It costs nothing to run and keeps working indefinitely.

## How the sync works

Frames are never streamed. The race is a **pure function of a seed**, so each
device renders the identical race from a tiny payload.

1. The host picks a random uint32 `seed` and sets `raceStartTime = Date.now() + 4000`
   (3-2-1 countdown plus a join buffer), then publishes
   `{ phase, seed, raceStartTime, managers }` to `homunculus/<ROOMCODE>`.
2. Every client seeds a `mulberry32` PRNG with it and derives, byte for byte, the
   same `finishOrder`, the same per-racer finish times, the same wobble, and the
   same chaos jolts (`lib/race.ts`).
3. Each client animates off `Date.now() - raceStartTime`. Minor clock skew is
   ignored; it only shifts a phone a few frames.

Deviations are multiplied by an envelope that decays to zero as a racer nears the
portal, so leads swap constantly mid-race while the finish order is guaranteed to
equal `finishOrder`. Because the outcome is already known locally, a client whose
connection drops mid-race still finishes correctly and lands on the right board.

The commentary (`lib/commentary.ts`) is generated the same way — 70+ templated
lines picked and filled by the same seed — so every phone shows the same roast at
the same moment with zero network traffic. No AI, no API calls.

### Transport

`lib/realtime.ts` is the only file that knows about the network. It uses
[mqtt.js](https://github.com/mqttjs/MQTT.js) over the keyless public HiveMQ
broker at `wss://broker.hivemq.com:8884/mqtt`, topic `homunculus/<ROOMCODE>`.
Rooms are ephemeral and nothing is persisted anywhere.

Message types: `state` (host → everyone, republished every 2s), `presence`
(everyone, every 3s — a client counts as present if seen in the last 10s),
`hello` (joiner asking the host for the current state), and `bye`.

The host is the single writer for the roster and the phase, so there are no
conflicts to resolve. Swapping brokers — or replacing MQTT entirely — means
rewriting `openRoom` and nothing else.

## Layout

```
app/                landing page, /room/[code], global styles
components/         RoomClient (orchestration), Lobby, RaceCanvas, Chyron, Results
lib/prng.ts         mulberry32 + seeded helpers
lib/race.ts         the deterministic simulation
lib/commentary.ts   the announcer, generated locally from the seed
lib/realtime.ts     publish / subscribe / presence over MQTT
lib/draw.ts         all canvas painting: vat, portal, homunculi
lib/audio.ts        WebAudio countdown beeps and finish chord
```

## Notes

- Mobile-first; the race fills the viewport and only inner regions scroll.
- `prefers-reduced-motion` skips wobble, trails, confetti, and flicker. The
  outcome is identical either way.
- Sound is off by default and toggleable; it uses WebAudio oscillators, so there
  are no asset downloads.
- Room codes avoid ambiguous characters (no O, I, L, 0, or 1).
- Graceful states are handled for an unknown or expired code, the host leaving,
  and the broker being unreachable.
