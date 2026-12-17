'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@yukthix/ui';
import { MobileThisPhoneScreen } from '@yukthix/ui/frame';
import { isNativeApp } from '../../../../../lib/native';
import { useThisPhone } from '../../../../../lib/yx-store-app';

// Answer 3353: Time › This phone in the store app: linked for check-in, waiting for HR, or reported lost (GET
// time/devices/me?installId: only the signed-in person's own phone). Opened when a check-in is refused because the
// phone was reported lost. In a browser there is no phone to show, so it goes back to Time.
export default function YxThisPhonePage() {
  const router = useRouter();
  const phone = useThisPhone();
  const native = isNativeApp();
  useEffect(() => {
    if (!native) router.replace('/yx/time');
  }, [native, router]);
  if (!phone) return <Spinner label="Loading" size="md" />;
  return <MobileThisPhoneScreen live={{ ...phone, onBack: () => router.push('/yx/time') }} />;
}
