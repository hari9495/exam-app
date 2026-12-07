import type { Metadata } from 'next';
import { DemoForm } from '../../components/DemoForm';
import { SIGN_IN_URL } from '../../lib/content';

export const metadata: Metadata = { title: 'Book a demo', alternates: { canonical: '/contact/' }, description: 'See YukthiX with your own policies in a 30-minute call.' };

export default function Contact() {
  return (
    <section className="hero">
      <div className="wrap split" style={{ alignItems: 'start' }}>
        <div>
          <h1>See YukthiX with your own policies.</h1>
          <p className="lede">A 30-minute call with someone who knows Indian payroll and hiring. Bring your leave policy or a salary structure and we will set it up while you watch.</p>
          <p className="muted" style={{ marginTop: 24 }}>Already a customer? <a href={SIGN_IN_URL}>Sign in</a> and use Help in the app.</p>
        </div>
        <DemoForm />
      </div>
    </section>
  );
}
