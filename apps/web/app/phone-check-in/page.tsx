'use client';

import { useEffect, useRef, useState } from 'react';
import { PhoneCheckInScreen, type LivePhoneCheckIn, type PhoneCheckInStep } from '@yukthix/ui/assessments';
import { candidateApiFetch } from '../../lib/candidate-api-client';
import { BLUR_MIN, sharpness, tokenFromHash } from '../../lib/phone-checkin';

// Phone check-in (answers 3221, 3222), the phone's side, in the phone's browser: no app and no sign-in. The QR code's
// token (in the link's fragment) opens the check-in once; the key it returns carries the uploads. A selfie, the ID
// front and back (a blurry ID photo is not sent), 4 room photos, then "put the phone away". On a laptop with no phone
// the same page uses the laptop's camera.
type Session = { checkinId: string; key: string; candidateName: string; companyName: string };
const STORE = 'yx-phone-checkin';
const ORDER: PhoneCheckInStep[] = ['selfie', 'id_front', 'id_back', 'room'];
const HINT: Record<PhoneCheckInStep, string> = {
  selfie: 'Look at the camera with your face in good light.',
  id_front: 'Hold the front of your photo ID flat inside the frame, in good light.',
  id_back: 'Now the back of the same ID.',
  room: 'Show your room: your desk, then turn a quarter for each of the 4 photos.',
};

export default function PhoneCheckInPage() {
  const video = useRef<HTMLVideoElement>(null);
  const opened = useRef(false);
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<LivePhoneCheckIn['state']>('opening');
  const [message, setMessage] = useState<string | null>(null);
  const [step, setStep] = useState<PhoneCheckInStep>('selfie');
  const [room, setRoom] = useState(0);
  const [hint, setHint] = useState(HINT.selfie);
  const [busy, setBusy] = useState(false);

  // Open once (a reload keeps this tab's check-in; the code itself works only once).
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    // A new code (scanned again) wins over this tab's earlier check-in.
    const token = tokenFromHash(window.location.hash);
    const kept = sessionStorage.getItem(STORE);
    if (!token && kept) {
      setSession(JSON.parse(kept) as Session);
      setState('ready');
      return;
    }
    // The token leaves the address bar: a screenshot or a shared tab does not carry it.
    history.replaceState(null, '', window.location.pathname);
    if (!token) {
      setMessage('This link has no code. Scan the code on your laptop again.');
      setState('invalid');
      return;
    }
    (candidateApiFetch('/phone-checkin/open', { method: 'POST', body: JSON.stringify({ token }) }) as Promise<Session>)
      .then((s) => {
        sessionStorage.setItem(STORE, JSON.stringify(s));
        setSession(s);
        setState('ready');
      })
      .catch((e: unknown) => {
        setMessage(e instanceof Error ? e.message : 'This code has expired or was already used. Make a new one on your laptop.');
        setState('invalid');
      });
  }, []);

  // The front camera for the selfie, the back one for the ID and the room (a laptop has one; it is used for all).
  const done = room >= 4 && step === 'room';
  // Only a change of camera restarts it (the ID and room steps share the back camera).
  const facing = step === 'selfie' ? 'user' : 'environment';
  useEffect(() => {
    if (state !== 'ready' || done) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => setHint('Allow the camera for this page, then reload it.'));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [state, facing, done]);

  const fail = (e: unknown) => {
    const text = e instanceof Error ? e.message : 'The photo was not sent. Try again.';
    if ((e as { status?: number }).status === 403 || (e as { status?: number }).status === 410) {
      sessionStorage.removeItem(STORE);
      setMessage(text);
      setState('invalid');
    } else setHint(text);
  };

  const capture = async () => {
    const v = video.current;
    if (!session || !v || !v.videoWidth) return setHint('The camera is not ready yet.');
    const scale = Math.min(1, 1280 / v.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const g = canvas.getContext('2d');
    if (!g) return;
    g.drawImage(v, 0, 0, canvas.width, canvas.height);
    if (step === 'id_front' || step === 'id_back') {
      const px = g.getImageData(0, 0, canvas.width, canvas.height);
      if (sharpness(px.data, px.width, px.height) < BLUR_MIN) return setHint('The photo is blurry. Hold the card still and flat, in good light, then try again.');
    }
    setBusy(true);
    try {
      await candidateApiFetch(`/phone-checkin/${session.checkinId}/photo`, {
        method: 'POST',
        body: JSON.stringify({ key: session.key, kind: step, ...(step === 'room' ? { index: room } : {}), photo: canvas.toDataURL('image/jpeg', 0.85) }),
      });
      if (step === 'room') {
        setRoom(room + 1);
        setHint(room + 1 >= 4 ? 'All photos taken. Send them with Finish.' : `Room photo ${room + 1} of 4 kept. Turn a quarter and take the next.`);
      } else {
        const next = ORDER[ORDER.indexOf(step) + 1]!;
        setStep(next);
        setHint(HINT[next]);
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await candidateApiFetch(`/phone-checkin/${session.checkinId}/finish`, { method: 'POST', body: JSON.stringify({ key: session.key }) });
      sessionStorage.removeItem(STORE);
      setState('done');
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PhoneCheckInScreen
      live={{
        state,
        message,
        candidateName: session?.candidateName,
        companyName: session?.companyName,
        step,
        room,
        camera: <video ref={video} autoPlay playsInline muted aria-label="Camera" className="yx-cam__img" />,
        hint,
        busy,
        complete: done,
        onCapture: () => void capture(),
        onFinish: () => void finish(),
      }}
    />
  );
}
