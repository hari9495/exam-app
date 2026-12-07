import type { Metadata } from 'next';
import Link from 'next/link';
import { legalUrl } from '../../lib/content';
import { Cta } from '../../components/Cta';

export const metadata: Metadata = {
  title: 'Security',
  alternates: { canonical: '/security/' },
  description: 'How YukthiX keeps each company’s data separate, controls sign-in and support access, and records every payroll change.',
};

const POINTS = [
  { title: 'Every company’s data kept apart', body: 'The database itself checks which company each row belongs to on every read and write, so one company can never see another’s records, even through a bug in our code.' },
  { title: 'Strong sign-in', body: 'Passkeys, authenticator apps and one-time codes. Two-step sign-in is required for roles that see pay or change access, and you can require it for everyone.' },
  { title: 'Your own sign-in provider', body: 'Sign in with Google, Microsoft Entra ID or any SAML 2.0 provider, and keep access in one place.' },
  { title: 'Support only when you say so', body: 'Our support staff cannot open your workspace. They can view it read-only, for one session, after your admin approves the request.' },
  { title: 'Pay kept to the people who need it', body: 'Managers do not see their team’s salaries by default. Access to pay and personal data is set per role.' },
  { title: 'A payroll log that cannot be rewritten', body: 'Each payroll change is chained to the one before it, so any later edit to the history shows up.' },
];

export default function Security() {
  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'block' }}>
          <h1 style={{ maxWidth: '14em' }}>How we protect pay, bank and test data</h1>
          <p className="lede">Payroll, bank details and test recordings are some of the most sensitive data a company holds. This is how we protect them.</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <dl className="deflist">
            {POINTS.map((p) => (
              <div key={p.title} className="reveal"><dt>{p.title}</dt><dd>{p.body}</dd></div>
            ))}
          </dl>
          <p className="muted" style={{ marginTop: 40 }}>
            Read our <a href={legalUrl('privacy')}>privacy notice</a>. To report a security problem, write to us from the <Link href="/contact/">contact page</Link>.
          </p>
        </div>
      </section>
      <Cta title="Need answers for a security review?" body="Send us your questionnaire. We will answer it in plain words." />
    </>
  );
}
