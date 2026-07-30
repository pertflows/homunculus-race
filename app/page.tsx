'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import * as audio from '@/lib/audio';
import { generateRoomCode, hostKey, isValidCode, nameKey, normalizeCode, sanitizeName } from '@/lib/room';

type Mode = 'idle' | 'create' | 'join';

export default function Landing() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('idle');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  // Deep link: /?join=ABCD drops you straight into the join form.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const join = params.get('join');
    if (join && isValidCode(join)) {
      setCode(normalizeCode(join));
      setMode('join');
    }
    const remembered = window.localStorage.getItem('homunculus:lastName');
    if (remembered) setName(remembered);
  }, []);

  const remember = (roomCode: string, who: string) => {
    window.sessionStorage.setItem(nameKey(roomCode), who);
    window.localStorage.setItem('homunculus:lastName', who);
  };

  const createRoom = () => {
    audio.unlock();
    const who = sanitizeName(name) || 'Commissioner';
    const roomCode = generateRoomCode();
    window.sessionStorage.setItem(hostKey(roomCode), '1');
    remember(roomCode, who);
    router.push(`/room/${roomCode}`);
  };

  const joinRoom = () => {
    audio.unlock();
    const clean = normalizeCode(code);
    if (!isValidCode(clean)) {
      setError('That code does not open anything. Four letters and numbers, no O, I, or L.');
      return;
    }
    const who = sanitizeName(name);
    if (!who) {
      setError('The vat needs a name to shout.');
      return;
    }
    window.sessionStorage.removeItem(hostKey(clean));
    remember(clean, who);
    router.push(`/room/${clean}`);
  };

  return (
    <main className="shell landing">
      <div className="landing-glow" aria-hidden="true" />

      <header className="hero">
        <p className="eyebrow">Draft order, decided by chemistry</p>
        <h1 className="brand">
          HOMUNCULUS<span>RACE</span>
        </h1>
        <p className="tagline">
          Grow a tiny freak for every manager. Race them at a glowing portal. First one through picks first;
          last one dissolves back into the vat and picks dead last.
        </p>
      </header>

      {mode === 'idle' && (
        <div className="landing-actions">
          <button type="button" className="btn btn-primary btn-big" onClick={() => setMode('create')}>
            Create room
          </button>
          <button type="button" className="btn btn-ghost btn-big" onClick={() => setMode('join')}>
            Join room
          </button>
        </div>
      )}

      {mode === 'create' && (
        <form
          className="panel form-panel"
          onSubmit={(e) => {
            e.preventDefault();
            createRoom();
          }}
        >
          <h2>Open a lab</h2>
          <label htmlFor="host-name">Your name</label>
          <input
            id="host-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Commissioner"
            maxLength={20}
            autoComplete="nickname"
            autoFocus
          />
          <p className="muted small">You&apos;ll add the racers on the next screen, then hit start when everyone is in.</p>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Open the lab
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('idle')}>
              Back
            </button>
          </div>
        </form>
      )}

      {mode === 'join' && (
        <form
          className="panel form-panel"
          onSubmit={(e) => {
            e.preventDefault();
            joinRoom();
          }}
        >
          <h2>Join a race</h2>
          <label htmlFor="room-code">Room code</label>
          <input
            id="room-code"
            className="code-input"
            value={code}
            onChange={(e) => {
              setCode(normalizeCode(e.target.value));
              setError('');
            }}
            placeholder="ABCD"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={4}
            autoFocus
          />
          <label htmlFor="join-name">Your name</label>
          <input
            id="join-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            placeholder="Your name"
            maxLength={20}
            autoComplete="nickname"
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="form-actions">
            <button type="submit" className="btn btn-primary">
              Enter the lab
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('idle')}>
              Back
            </button>
          </div>
        </form>
      )}

      <footer className="landing-foot">
        <p className="muted small">
          No accounts, no keys, no database. Rooms vanish when everyone closes the tab.
        </p>
      </footer>
    </main>
  );
}
