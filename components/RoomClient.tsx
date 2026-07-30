'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Chyron from './Chyron';
import Lobby from './Lobby';
import RaceCanvas from './RaceCanvas';
import Results from './Results';
import * as audio from '@/lib/audio';
import { buildCommentary } from '@/lib/commentary';
import { randomSeed } from '@/lib/prng';
import { COUNTDOWN_MS, buildRace, totalRaceMs, type RaceSim } from '@/lib/race';
import {
  HOST_TIMEOUT_MS,
  PRESENCE_INTERVAL_MS,
  PRESENCE_TTL_MS,
  PROTOCOL_VERSION,
  ROOM_LOOKUP_TIMEOUT_MS,
  STATE_INTERVAL_MS,
  openRoom,
  type ConnectionStatus,
  type Phase,
  type RoomHandle,
  type RoomMessage,
  type StateMsg,
} from '@/lib/realtime';
import { clientId, hostKey, nameKey, sanitizeName, snapshotKey } from '@/lib/room';

function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  return (
    a.phase === b.phase &&
    a.seed === b.seed &&
    a.raceStartTime === b.raceStartTime &&
    a.raceId === b.raceId &&
    a.hostId === b.hostId &&
    a.managers.length === b.managers.length &&
    a.managers.every((n, i) => n === b.managers[i])
  );
}

interface Snapshot {
  phase: Phase;
  seed: number;
  raceStartTime: number;
  managers: string[];
  raceId: number;
  hostId: string;
}

interface Watcher {
  id: string;
  name: string;
  role: 'host' | 'spectator';
  ts: number;
}

const EMPTY: Snapshot = { phase: 'lobby', seed: 0, raceStartTime: 0, managers: [], raceId: 0, hostId: '' };

export default function RoomClient({ code }: { code: string }) {
  const [me] = useState(() => clientId());
  const [isHost, setIsHost] = useState(false);
  const [myName, setMyName] = useState('Spectator');
  const [ready, setReady] = useState(false);

  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [watchers, setWatchers] = useState<Watcher[]>([]);
  const [roomMissing, setRoomMissing] = useState(false);
  const [hostGone, setHostGone] = useState(false);
  const [raceOver, setRaceOver] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const roomRef = useRef<RoomHandle | null>(null);
  const snapshotRef = useRef<Snapshot>(EMPTY);
  const isHostRef = useRef(false);
  const myNameRef = useRef('Spectator');
  const lastStateAtRef = useRef(0);

  snapshotRef.current = snapshot;
  isHostRef.current = isHost;
  myNameRef.current = myName;

  // --- identity + preferences (client only) --------------------------------
  useEffect(() => {
    const host = window.sessionStorage.getItem(hostKey(code)) === '1';
    setIsHost(host);
    const stored = window.sessionStorage.getItem(nameKey(code));
    setMyName(stored ? sanitizeName(stored) : host ? 'Commissioner' : 'Spectator');

    if (host) {
      // Restore across a refresh so reloading the host tab doesn't nuke a race.
      let restored: Snapshot = { ...EMPTY, hostId: clientId() };
      const raw = window.sessionStorage.getItem(snapshotKey(code));
      if (raw) {
        try {
          const p = JSON.parse(raw) as Partial<Snapshot>;
          restored = {
            phase: p.phase === 'racing' || p.phase === 'results' ? p.phase : 'lobby',
            seed: typeof p.seed === 'number' ? p.seed : 0,
            raceStartTime: typeof p.raceStartTime === 'number' ? p.raceStartTime : 0,
            managers: Array.isArray(p.managers) ? p.managers.filter((n): n is string => typeof n === 'string') : [],
            raceId: typeof p.raceId === 'number' ? p.raceId : 0,
            hostId: clientId(),
          };
        } catch {
          /* ignore a corrupt snapshot */
        }
      }
      setSnapshot(restored);
      snapshotRef.current = restored;
    }

    setSoundOn(window.localStorage.getItem('homunculus:sound') === 'on');
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    setReady(true);
    return () => mq.removeEventListener('change', onChange);
  }, [code]);

  const publishState = useCallback(() => {
    const room = roomRef.current;
    if (!room || !isHostRef.current) return;
    const s = snapshotRef.current;
    const msg: StateMsg = {
      v: PROTOCOL_VERSION,
      type: 'state',
      hostId: me,
      raceId: s.raceId,
      phase: s.phase,
      seed: s.seed,
      raceStartTime: s.raceStartTime,
      managers: s.managers,
      ts: Date.now(),
    };
    room.publish(msg);
  }, [me]);

  // --- connection ----------------------------------------------------------
  useEffect(() => {
    if (!ready) return;

    const onMessage = (msg: RoomMessage) => {
      if (msg.type === 'state') {
        if (isHostRef.current) return; // the host is the single writer
        lastStateAtRef.current = Date.now();
        setHostGone(false);
        setRoomMissing(false);
        setSnapshot((prev) => {
          const next: Snapshot = {
            phase: msg.phase,
            seed: msg.seed,
            raceStartTime: msg.raceStartTime,
            managers: msg.managers,
            raceId: msg.raceId,
            hostId: msg.hostId,
          };
          // The host re-broadcasts every 2s; ignore identical repeats so derived
          // work (race sim, commentary, chyron timing) keeps a stable identity.
          if (sameSnapshot(prev, next)) return prev;
          if (next.raceId !== prev.raceId || next.phase !== prev.phase) setRaceOver(false);
          return next;
        });
      } else if (msg.type === 'presence') {
        setWatchers((prev) => {
          const rest = prev.filter((w) => w.id !== msg.id);
          rest.push({ id: msg.id, name: msg.name, role: msg.role, ts: Date.now() });
          return rest;
        });
      } else if (msg.type === 'hello') {
        if (isHostRef.current) publishState();
      } else if (msg.type === 'bye') {
        if (msg.role === 'host' && !isHostRef.current) setHostGone(true);
        setWatchers((prev) => prev.filter((w) => w.id !== msg.id));
      }
    };

    const room = openRoom({ code, clientId: me, onMessage, onStatus: setStatus });
    roomRef.current = room;

    // Presence heartbeat for everyone.
    const presence = window.setInterval(() => {
      room.publish({
        v: PROTOCOL_VERSION,
        type: 'presence',
        id: me,
        name: myNameRef.current,
        role: isHostRef.current ? 'host' : 'spectator',
        ts: Date.now(),
      });
    }, PRESENCE_INTERVAL_MS);

    const kickoff = window.setTimeout(() => {
      room.publish({
        v: PROTOCOL_VERSION,
        type: 'presence',
        id: me,
        name: myNameRef.current,
        role: isHostRef.current ? 'host' : 'spectator',
        ts: Date.now(),
      });
      if (isHostRef.current) publishState();
      else room.publish({ v: PROTOCOL_VERSION, type: 'hello', id: me });
    }, 300);

    // Host: constant state heartbeat. Guest: keep asking until it arrives.
    const beat = window.setInterval(() => {
      if (isHostRef.current) publishState();
      else if (lastStateAtRef.current === 0) room.publish({ v: PROTOCOL_VERSION, type: 'hello', id: me });
    }, STATE_INTERVAL_MS);

    const lookup = window.setTimeout(() => {
      if (!isHostRef.current && lastStateAtRef.current === 0) setRoomMissing(true);
    }, ROOM_LOOKUP_TIMEOUT_MS);

    const prune = window.setInterval(() => {
      const cutoff = Date.now() - PRESENCE_TTL_MS;
      setWatchers((prev) => (prev.some((w) => w.ts < cutoff) ? prev.filter((w) => w.ts >= cutoff) : prev));
      if (!isHostRef.current && lastStateAtRef.current > 0 && Date.now() - lastStateAtRef.current > HOST_TIMEOUT_MS) {
        setHostGone(true);
      }
    }, 2000);

    const bye = () => {
      room.publish({
        v: PROTOCOL_VERSION,
        type: 'bye',
        id: me,
        role: isHostRef.current ? 'host' : 'spectator',
      });
    };
    window.addEventListener('pagehide', bye);

    return () => {
      window.removeEventListener('pagehide', bye);
      window.clearInterval(presence);
      window.clearInterval(beat);
      window.clearInterval(prune);
      window.clearTimeout(kickoff);
      window.clearTimeout(lookup);
      bye();
      room.close();
      roomRef.current = null;
    };
  }, [code, me, ready, publishState]);

  // --- derived race + script ----------------------------------------------
  const racing = snapshot.phase === 'racing' || snapshot.phase === 'results';

  const sim: RaceSim | null = useMemo(() => {
    if (!racing || snapshot.managers.length < 2) return null;
    return buildRace(snapshot.seed, snapshot.managers.length);
  }, [racing, snapshot.seed, snapshot.managers.length]);

  const lines = useMemo(() => {
    if (!sim) return [];
    return buildCommentary(snapshot.seed, snapshot.managers, sim);
  }, [sim, snapshot.seed, snapshot.managers]);

  const showResults = snapshot.phase === 'results' || (snapshot.phase === 'racing' && raceOver);

  // --- host actions --------------------------------------------------------
  /** Single writer: mutate, persist, render, broadcast — always in that order. */
  const commit = useCallback(
    (patch: Partial<Snapshot>) => {
      const next: Snapshot = { ...snapshotRef.current, ...patch };
      snapshotRef.current = next;
      window.sessionStorage.setItem(snapshotKey(code), JSON.stringify(next));
      setSnapshot(next);
      publishState();
    },
    [code, publishState],
  );

  const setManagers = useCallback((managers: string[]) => commit({ managers }), [commit]);

  const startRace = useCallback(() => {
    audio.unlock();
    setRaceOver(false);
    commit({
      phase: 'racing',
      seed: randomSeed(),
      raceStartTime: Date.now() + COUNTDOWN_MS,
      raceId: snapshotRef.current.raceId + 1,
    });
  }, [commit]);

  const newRace = useCallback(() => {
    setRaceOver(false);
    commit({ phase: 'lobby', seed: 0, raceStartTime: 0, raceId: snapshotRef.current.raceId + 1 });
  }, [commit]);

  // Everyone flips to results locally — the outcome is already known here, so a
  // dropped broker connection can't strand anyone on a finished race.
  useEffect(() => {
    if (!sim || snapshot.phase !== 'racing') return;
    const endsAt = snapshot.raceStartTime + totalRaceMs(sim);
    const check = () => {
      if (Date.now() < endsAt) return;
      setRaceOver(true);
      if (isHostRef.current && snapshotRef.current.phase === 'racing') commit({ phase: 'results' });
    };
    check();
    const id = window.setInterval(check, 250);
    return () => window.clearInterval(id);
  }, [sim, snapshot.phase, snapshot.raceStartTime, commit]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    audio.setMuted(!next);
    if (next) audio.unlock();
    window.localStorage.setItem('homunculus:sound', next ? 'on' : 'off');
  };

  useEffect(() => {
    audio.setMuted(!soundOn);
  }, [soundOn]);

  // --- render --------------------------------------------------------------
  const liveWatchers = watchers.filter((w) => Date.now() - w.ts < PRESENCE_TTL_MS);
  const spectatorCount = liveWatchers.length;

  if (!ready) return <div className="room-loading">Warming the vats…</div>;

  if (roomMissing) {
    return (
      <main className="shell centered">
        <div className="panel error-panel">
          <h1 className="glitch">NO SUCH LAB</h1>
          <p>
            Nobody is running a race in room <strong>{code}</strong>. The code may be mistyped, or the room may
            have already dissolved.
          </p>
          <Link href="/" className="btn btn-primary">
            Back to the lab door
          </Link>
        </div>
      </main>
    );
  }

  const connectionBad = status === 'error' || status === 'reconnecting';

  return (
    <main className="shell room">
      <header className="room-head">
        <Link href="/" className="brand-small" aria-label="Homunculus Race home">
          HOMUNCULUS<span>RACE</span>
        </Link>
        <div className="room-meta">
          <span className="room-code" aria-label={`Room code ${code.split('').join(' ')}`}>
            {code}
          </span>
          <span className={`dot dot-${status}`} title={`Connection: ${status}`} aria-hidden="true" />
          <span className="muted small">{spectatorCount} watching</span>
          <button
            type="button"
            className="btn btn-icon"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      {connectionBad && (
        <p className="banner banner-warn" role="status">
          Couldn&apos;t reach the lab — {status === 'error' ? 'the broker is unreachable.' : 'reconnecting…'} Your race
          keeps running locally.
        </p>
      )}
      {hostGone && !isHost && (
        <p className="banner banner-warn" role="status">
          The commissioner left the lab. Nothing new will start until they come back.
        </p>
      )}

      {snapshot.phase !== 'lobby' ? (
        <>
          {showResults && sim ? (
            <Results
              managers={snapshot.managers}
              sim={sim}
              isHost={isHost}
              reducedMotion={reducedMotion}
              onNewRace={newRace}
            />
          ) : (
            <div className="stage">
              <RaceCanvas
                managers={snapshot.managers}
                sim={sim}
                raceStartTime={snapshot.raceStartTime}
                reducedMotion={reducedMotion}
                soundOn={soundOn}
              />
            </div>
          )}
          {/* Stays mounted across the finish so the finale lines land. */}
          <Chyron
            lines={lines}
            raceStartTime={snapshot.raceStartTime}
            fallback="Stand back. Something is about to happen."
          />
        </>
      ) : (
        <div className="lobby-stage">
          <div className="stage stage-lobby">
            <RaceCanvas
              managers={snapshot.managers.length ? snapshot.managers : ['…']}
              sim={null}
              raceStartTime={null}
              reducedMotion={reducedMotion}
              soundOn={soundOn}
            />
          </div>
          <Lobby
            code={code}
            managers={snapshot.managers}
            isHost={isHost}
            spectators={liveWatchers.map(({ id, name, role }) => ({ id, name, role }))}
            onManagersChange={setManagers}
            onStart={startRace}
          />
        </div>
      )}
    </main>
  );
}
