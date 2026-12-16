'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MobileFirstRunScreen, type LiveDeviceLink } from '@yukthix/ui/frame';
import { setLinkLater } from '../../../lib/yx-store-app';
import { LANGUAGE_LABEL, type Language, type MyLanguage } from '@yukthix/ui/global';
import { apiFetch } from '../../../lib/api-client';
import { useAuth } from '../../../lib/auth-context';
import { useCurrentUser } from '../../../lib/hooks/useCurrentUser';
import { useOrgBranding } from '../../../lib/hooks/useBranding';
import { useGlobal, useGlobalWrite } from '../../../lib/yx-global';
import { iosNeedsInstall, pushDevice, turnPushOn, type PushDevice } from '../../../lib/yx-push';

/** The browser's own "install this app" prompt (Chromium's beforeinstallprompt), kept until the person asks for it. */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/** Whether this person still has to see the phone first-run steps (GET /help/tours/phone-first-run). */
export function usePhoneFirstRun(enabled: boolean) {
  const { accessToken } = useAuth();
  return useQuery<{ show: boolean; status: string | null }>({ queryKey: ['help', 'phone-first-run'], queryFn: () => apiFetch('/help/tours/phone-first-run', {}, accessToken ?? undefined), enabled: Boolean(accessToken) && enabled, retry: false, staleTime: Infinity });
}

// T2-H (answer 2928): the first-run steps on a person's first phone sign-in (language, notifications and push, add to
// Home Screen); sign-in by code and phone linking are skipped. Finished or skipped is saved on the server, so it follows
// the person to every phone. Language and push use Me › Language's and Notification preferences' own calls.
export function PhoneFirstRun({ link }: { link?: LiveDeviceLink } = {}) {
  const { accessToken } = useAuth();
  const token = accessToken ?? undefined;
  const qc = useQueryClient();
  const me = useCurrentUser();
  const branding = useOrgBranding();
  const language = useGlobal<MyLanguage>('/me/language');
  const writeGlobal = useGlobalWrite();
  const push = useQuery<{ available: boolean; publicKey: string | null }>({ queryKey: ['notifications', 'push'], queryFn: () => apiFetch('/notifications/push', {}, token), enabled: Boolean(token), retry: false });
  const [device, setDevice] = useState<PushDevice>('unsupported');
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    void pushDevice().then(setDevice).catch(() => setDevice('unsupported'));
    const keep = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', keep);
    return () => window.removeEventListener('beforeinstallprompt', keep);
  }, []);
  const lang = language.data;
  const p = push.data;
  return (
    <MobileFirstRunScreen
      live={{
        company: branding.data?.name || 'YukthiX',
        firstName: (me.data?.name ?? '').split(' ')[0] || 'there',
        ...(lang && lang.choices.length > 1 ? { language: { value: lang.language, choices: lang.choices.map((l) => ({ value: l, label: LANGUAGE_LABEL[l] })), onChange: (v) => writeGlobal('PUT', '/me/language', { language: v as Language }) } } : {}),
        ...(p?.available && p.publicKey ? { push: { state: device, onAllow: async () => setDevice(await turnPushOn(p.publicKey!, token)) } } : {}),
        install: {
          canPrompt: Boolean(prompt),
          ios: iosNeedsInstall(),
          onInstall: async () => {
            await prompt?.prompt();
            setPrompt(null);
          },
        },
        // Answer 3347: in the store app, the "This phone" step (link it for check-in with its own key).
        ...(link ? { device: link } : {}),
        onDone: async (status) => {
          setLinkLater();
          await apiFetch('/help/tours/phone-first-run', { method: 'PUT', body: JSON.stringify({ status }) }, token);
          qc.setQueryData(['help', 'phone-first-run'], { show: false, status });
        },
      }}
    />
  );
}
