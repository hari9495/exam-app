'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { IdentityCheckScreen, type LivePhonePairing } from '@yukthix/ui/assessments';
import { useBeginPhoneCheckin, type PhoneCheckinStatus } from '../../../lib/hooks/useAttempt';
import { phoneCheckinLink } from '../../../lib/phone-checkin';

// Phone check-in (answers 3221, 3222), the laptop's side: a QR code for the phone (made here, the token never stored by
// the page), the phone's progress and the ID review's answer. "No phone" opens the same check-in on this computer.
export function PhoneCheckInStep({
  status,
  candidateName,
  companyName,
  onContinue,
}: {
  status: PhoneCheckinStatus;
  candidateName: string;
  companyName: string;
  onContinue: () => void;
}) {
  const begin = useBeginPhoneCheckin();
  const [code, setCode] = useState<{ qr: string; link: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Own flag, not the mutation's isPending: a code asked for during React's development double mount left that stuck.
  const [making, setMaking] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const newCode = async () => {
    setError(null);
    setMaking(true);
    try {
      const { token, expiresAt } = await begin.mutateAsync();
      const link = phoneCheckinLink(window.location.origin, token);
      setCode({ qr: await QRCode.toDataURL(link, { margin: 1, width: 240 }), link, expiresAt });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We could not make a code. Try again.');
    } finally {
      setMaking(false);
    }
  };

  // One code when the step opens, and a new one when the reviewer asks for the photos again (once per state: the ref
  // survives React's development double mount, so a second code never replaces the one on screen).
  const madeFor = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if ((status.review !== null && status.review !== 'retake') || madeFor.current === status.review) return;
    madeFor.current = status.review;
    void newCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.review]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  const expired = code !== null && new Date(code.expiresAt).getTime() <= now && status.checkin?.status !== 'done';
  const state: LivePhonePairing['state'] = error && !code ? 'error' : !code ? 'loading' : expired ? 'expired' : (status.checkin?.status ?? 'waiting');
  // Person mode: the test may start while a person checks; required: only once cleared.
  const canGo = status.review === 'cleared' || (status.mode === 'person' && (status.review === 'pending' || status.checkin?.status === 'done'));
  return (
    <IdentityCheckScreen
      pairing={{
        candidateName,
        companyName,
        mode: status.mode === 'required' ? 'required' : 'person',
        qr: code?.qr ?? null,
        link: code?.link ?? null,
        state,
        review: status.review,
        making,
        onNewCode: () => void newCode(),
        onContinue: canGo ? onContinue : undefined,
        error: code ? error : null,
      }}
    />
  );
}
