'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { PublicWebFormScreen } from '@yukthix/ui/frame';
import { loadPublicForm, sendPublicForm, type PublicFormLoad } from '../../../../../lib/yx-web-forms';

// Answer 3332 (2): a public web form (a link, or inside a company's website through the embed code). No sign-in; the
// page shows only the form's own words and says "Received" at the end. The one page that may be framed (next.config.js).
export default function YxPublicWebFormPage() {
  const { org, token } = useParams<{ org: string; token: string }>();
  const [load, setLoad] = useState<PublicFormLoad | null>(null);
  useEffect(() => {
    void loadPublicForm(org, token).then(setLoad);
  }, [org, token]);
  return <PublicWebFormScreen state={load?.state ?? 'loading'} form={load?.form ?? null} onSend={(x) => sendPublicForm(org, token, load!.form!.renderToken, x)} />;
}
