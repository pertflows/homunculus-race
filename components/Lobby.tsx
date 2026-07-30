'use client';

import { useState } from 'react';
import { MAX_MANAGERS, MIN_MANAGERS, sanitizeName } from '@/lib/room';

export interface LobbyProps {
  code: string;
  managers: string[];
  isHost: boolean;
  spectators: { id: string; name: string; role: 'host' | 'spectator' }[];
  onManagersChange: (next: string[]) => void;
  onStart: () => void;
}

export default function Lobby({ code, managers, isHost, spectators, onManagersChange, onStart }: LobbyProps) {
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const canStart = managers.length >= MIN_MANAGERS;

  const addManager = () => {
    const name = sanitizeName(draft);
    if (!name || managers.length >= MAX_MANAGERS) return;
    if (managers.some((m) => m.toLowerCase() === name.toLowerCase())) {
      setDraft('');
      return;
    }
    onManagersChange([...managers, name]);
    setDraft('');
  };

  const copy = async (what: 'code' | 'link') => {
    const value = what === 'code' ? code : `${window.location.origin}/?join=${code}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="lobby">
      <section className="panel code-panel">
        <p className="eyebrow">Room code</p>
        <div className="code-row">
          <strong className="code-big">{code}</strong>
          <div className="code-btns">
            <button type="button" className="btn btn-ghost" onClick={() => void copy('code')}>
              {copied === 'code' ? 'Copied' : 'Copy code'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void copy('link')}>
              {copied === 'link' ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
        <p className="muted small">Others join at this site with the code. Everyone watches the same race.</p>
      </section>

      <section className="panel">
        <p className="eyebrow">
          Racers <span className="count">{managers.length}/{MAX_MANAGERS}</span>
        </p>

        {managers.length === 0 && <p className="muted small">No homunculi in the vat yet.</p>}

        <ul className="chips">
          {managers.map((name, i) => (
            <li key={`${name}-${i}`} className="chip">
              <span className="chip-dot" style={{ background: `hsl(${(i * 47 + 96) % 360} 60% 60%)` }} aria-hidden="true" />
              <span>{name}</span>
              {isHost && (
                <button
                  type="button"
                  className="chip-x"
                  aria-label={`Remove ${name}`}
                  onClick={() => onManagersChange(managers.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>

        {isHost && (
          <form
            className="add-row"
            onSubmit={(e) => {
              e.preventDefault();
              addManager();
            }}
          >
            <label className="sr-only" htmlFor="add-manager">
              Add a manager
            </label>
            <input
              id="add-manager"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Manager name"
              maxLength={20}
              autoComplete="off"
              disabled={managers.length >= MAX_MANAGERS}
            />
            <button type="submit" className="btn btn-ghost" disabled={!draft.trim() || managers.length >= MAX_MANAGERS}>
              Add
            </button>
          </form>
        )}
      </section>

      <section className="panel">
        <p className="eyebrow">
          In the lab <span className="count">{spectators.length}</span>
        </p>
        <ul className="chips">
          {spectators.map((s) => (
            <li key={s.id} className={`chip ${s.role === 'host' ? 'chip-host' : ''}`}>
              <span>{s.name}</span>
              {s.role === 'host' && <span className="tag">commissioner</span>}
            </li>
          ))}
          {spectators.length === 0 && <li className="muted small">Nobody yet…</li>}
        </ul>
      </section>

      <div className="lobby-actions">
        {isHost ? (
          <>
            <button type="button" className="btn btn-primary btn-big" onClick={onStart} disabled={!canStart}>
              START RACE
            </button>
            {!canStart && <p className="muted small">Add at least {MIN_MANAGERS} racers to open the portal.</p>}
          </>
        ) : (
          <p className="waiting">Waiting for the commissioner…</p>
        )}
      </div>
    </div>
  );
}
