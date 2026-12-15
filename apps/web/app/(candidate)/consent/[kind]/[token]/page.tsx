'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { EMAIL_LINK_SAVE_FAILED, EmailConsentScreen, type LiveEmailConsent } from '@yukthix/ui/assessments';
import { API_BASE } from '../../../../../lib/api-client';

// HIR-20 sourced profiles and HIR-05 guardian consent: the link in the one consent email. No account; the token is the
// key (the API gives each token its own small rate limit). W-020 (answer 3213): the kit's EmailConsentScreen.
interface Page {
  orgName: string;
  name?: string;
  /** Sourced: the company's published talent-pool notice. */
  notice?: string;
  candidateName?: string;
  guardianName?: string;
}

export default function ConsentPage() {
  const { kind, token } = useParams<{ kind: string; token: string }>();
  const valid = kind === 'sourced' || kind === 'guardian';
  const url = `${API_BASE}/public/consent/${kind}/${token}`;
  const [page, setPage] = useState<Page | null>(null);
  const [invalid, setInvalid] = useState(!valid);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [saving, setSaving] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error('not ok');
        return res.json();
      })
      .then((data: Page) => !cancelled && setPage(data))
      .catch(() => !cancelled && setInvalid(true));
    return () => {
      cancelled = true;
    };
  }, [url, valid]);

  async function send(agree: boolean) {
    if (sending.current) return; // one answer at a time: a second click while saving sends nothing
    sending.current = true;
    setSaving(agree);
    setError(null);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agree }) });
      // A link already answered or expired is final; anything else can be tried again.
      if ([404, 409, 410].includes(res.status)) return setInvalid(true);
      if (!res.ok) throw new Error('not ok');
      setAnswer(agree);
    } catch {
      setError(EMAIL_LINK_SAVE_FAILED);
    } finally {
      sending.current = false;
      setSaving(null);
    }
  }

  const k = kind as 'guardian' | 'sourced';
  const live: LiveEmailConsent = invalid
    ? { state: 'invalid' }
    : !page
      ? { state: 'loading' }
      : answer !== null
        ? { state: 'answered', kind: k, orgName: page.orgName, agree: answer }
        : { state: 'ask', kind: k, orgName: page.orgName, candidateName: page.candidateName, notice: page.notice, saving, error, onAnswer: (a) => void send(a) };
  return <EmailConsentScreen live={live} />;
}
