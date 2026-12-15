'use client';

// Public candidate survey response page. Un-authed: the per-response token in the URL IS the
// authorization. GET renders the question set; POST submits answers. W-020 (answer 3213): the kit's SurveyLinkScreen.
// Backend: apps/api/src/surveys/public-surveys.controller.ts.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { EMAIL_LINK_SAVE_FAILED, SurveyLinkScreen, type LiveSurveyLink, type SurveyQuestion } from '@yukthix/ui/assessments';
import { API_BASE } from '../../../../lib/api-client';

interface SurveyState {
  orgName: string;
  surveyName: string;
  questions: SurveyQuestion[];
  status: 'pending' | 'submitted';
}

export default function SurveyResponsePage() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<SurveyState | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/public/surveys/${token}`)
      .then((res) => {
        if (!res.ok) throw new Error('not ok');
        return res.json();
      })
      .then((data: SurveyState) => !cancelled && setState(data))
      .catch(() => !cancelled && setInvalid(true));
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(answers: (number | string | null)[]) {
    if (sending.current) return; // a second click while sending sends nothing
    sending.current = true;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/public/surveys/${token}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers }) });
      if (res.status === 409) return setDone(true); // already sent (another tab): the answers are in
      if (res.status === 404) return setInvalid(true);
      if (!res.ok) throw new Error('not ok');
      setDone(true);
    } catch {
      setError(EMAIL_LINK_SAVE_FAILED);
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  const live: LiveSurveyLink = invalid
    ? { state: 'invalid' }
    : !state
      ? { state: 'loading' }
      : done || state.status === 'submitted'
        ? { state: 'thanks', orgName: state.orgName }
        : { state: 'ask', orgName: state.orgName, surveyName: state.surveyName, questions: state.questions, saving, error, onSubmit: (a) => void submit(a) };
  return <SurveyLinkScreen live={live} />;
}
