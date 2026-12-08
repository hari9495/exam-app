'use client';

import { useState, type FormEvent } from 'react';
import { API_BASE, legalUrl } from '../lib/content';

const SIZES = ['1–10', '11–50', '51–200', '201–1,000', 'More than 1,000'];
type State = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string };

export function DemoForm() {
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const message = String(f.get('message') ?? '').trim();
    const body = {
      name: String(f.get('name') ?? '').trim(),
      workEmail: String(f.get('workEmail') ?? '').trim(),
      company: String(f.get('company') ?? '').trim(),
      teamSize: String(f.get('teamSize') ?? ''),
      ...(message ? { message } : {}),
    };
    setState({ kind: 'sending' });
    try {
      // The API's existing contact endpoint: stores the request and emails the team. Needs SITE_ORIGIN in the API's CORS list.
      const res = await fetch(`${API_BASE}/leads`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (res.status === 429) return setState({ kind: 'error', message: 'Too many requests from this network. Wait a minute and send again.' });
      if (!res.ok) return setState({ kind: 'error', message: 'We could not send your request. Check the fields and try again.' });
      setState({ kind: 'sent' });
    } catch {
      setState({ kind: 'error', message: 'We could not reach our server. Nothing was sent. Try again in a minute.' });
    }
  }

  if (state.kind === 'sent') {
    return (
      <div className="notice" role="status">
        <strong>Thank you. Your request is with us.</strong>
        <p className="muted" style={{ marginTop: 6 }}>We will reply to your work email within one working day to fix a time.</p>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form-row">
        <div className="field"><label htmlFor="name">Your name</label><input id="name" name="name" required maxLength={200} autoComplete="name" /></div>
        <div className="field"><label htmlFor="company">Company</label><input id="company" name="company" required maxLength={200} autoComplete="organization" /></div>
      </div>
      <div className="form-row">
        <div className="field"><label htmlFor="workEmail">Work email</label><input id="workEmail" name="workEmail" type="email" required maxLength={320} autoComplete="email" /></div>
        <div className="field">
          <label htmlFor="teamSize">Number of employees</label>
          <select id="teamSize" name="teamSize" required defaultValue="">
            <option value="" disabled>Select</option>
            {SIZES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="message">What would you like to see? <span className="muted">(optional)</span></label>
        <textarea id="message" name="message" rows={4} maxLength={2000} />
      </div>
      {state.kind === 'error' && <p className="notice error" role="alert" style={{ marginBottom: 20 }}>{state.message}</p>}
      <div className="btn-row" style={{ alignItems: 'center' }}>
        <button className="btn btn-primary" type="submit" disabled={state.kind === 'sending'}>{state.kind === 'sending' ? 'Sending…' : 'Book a demo'}</button>
        <span className="muted" style={{ fontSize: '0.875rem' }}>We use these details only to reply to you. <a href={legalUrl('privacy')}>Privacy notice</a></span>
      </div>
    </form>
  );
}
