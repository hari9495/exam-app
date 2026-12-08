import type { Metadata } from 'next';
import Link from 'next/link';
import { legalUrl } from '../../lib/content';
import { Cta } from '../../components/Cta';
import { Privacy } from '../../components/Privacy';

export const metadata: Metadata = {
  title: 'Security and privacy',
  alternates: { canonical: '/security/' },
  description: 'How YukthiX keeps each company’s data separate, controls sign-in and support access, and records every payroll change.',
};

const POINTS = [
  { title: 'Strong sign-in', body: 'Passkeys, authenticator apps and one-time codes. Two-step sign-in is required for roles that see pay or change access, and you can require it for everyone.' },
  { title: 'Your own sign-in provider', body: 'Sign in with Google, Microsoft Entra ID or any SAML 2.0 provider, so people use the account your company already manages.' },
  { title: 'Pay kept to the people who need it', body: 'Managers do not see their team’s salaries by default. Giving a manager access needs two different HR approvers, and the access expires.' },
  { title: 'Sensitive numbers encrypted one by one', body: 'PAN, Aadhaar, UAN and bank account numbers are each encrypted with AES-256-GCM, on top of the database’s own protection.' },
  { title: 'Our own staff are logged too', body: 'Every time YukthiX staff open a company’s workspace, it is recorded with the purpose. Our staff sign in only with passkeys or security keys.' },
  { title: 'A payroll log that shows any later edit', body: 'Each payroll change is chained to the one before it, so any later edit to the history shows up.' },
];

export default function Security() {
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1 style={{ maxWidth: '14em' }}>How we protect pay, bank and test data</h1>
          <p className="lede">Six controls on sign-in and pay data, and six on privacy. If you need more for a security review, book a call and we will go through your questionnaire with you.</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="head reveal"><h2>Sign-in and access to pay</h2></div>
          <dl className="deflist three">
            {POINTS.map((p) => (
              <div key={p.title} className="reveal"><dt>{p.title}</dt><dd>{p.body}</dd></div>
            ))}
          </dl>
          <p className="muted" style={{ marginTop: 40 }}>
            Read our <a href={legalUrl('privacy')}>privacy notice</a>. To report a security problem, write to us from the <Link href="/contact/">contact page</Link>.
          </p>
        </div>
      </section>
      <Privacy />
      <Cta title="Need answers for a security review?" body="Book a 30-minute call and we will go through your questionnaire with you, in plain words." trial={false} />
    </>
  );
}
