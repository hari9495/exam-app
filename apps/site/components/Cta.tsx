import Link from 'next/link';
import { TRIAL_URL } from '../lib/content';

// The blue closing panel. The trial button only where a self-serve trial exists (YukthiX HR today).
export function Cta({ title = 'Try it with your own company for 30 days', body = 'No card needed. Or book a 30-minute call and we will set up your leave policy or a salary structure with you.', trial = true }: { title?: string; body?: string; trial?: boolean }) {
  return (
    <section className="cta" aria-labelledby="cta-title">
      <div className="cta-panel reveal">
        <h2 id="cta-title">{title}</h2>
        <p>{body}</p>
        <div className="btn-row">
          {trial ? <a className="btn btn-inverse" href={TRIAL_URL}>Start a 30-day trial</a> : null}
          <Link className={trial ? 'btn btn-on-azure' : 'btn btn-inverse'} href="/contact/">Book a demo</Link>
        </div>
      </div>
    </section>
  );
}
