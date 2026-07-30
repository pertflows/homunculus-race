'use client';

import { useParams } from 'next/navigation';
import RoomClient from '@/components/RoomClient';
import { isValidCode, normalizeCode } from '@/lib/room';
import Link from 'next/link';

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const raw = Array.isArray(params?.code) ? params.code[0] : params?.code;
  const code = normalizeCode(raw ?? '');

  if (!isValidCode(code)) {
    return (
      <main className="shell centered">
        <div className="panel error-panel">
          <h1 className="glitch">BAD CODE</h1>
          <p>Room codes are four characters, no O, I, L, 0, or 1. That one is not one of ours.</p>
          <Link href="/" className="btn btn-primary">
            Back to the lab door
          </Link>
        </div>
      </main>
    );
  }

  return <RoomClient code={code} />;
}
