import Link from 'next/link';
import { TRIAL_URL } from '../lib/content';

export function Cta({ title = 'Start with one product, or all three', body = 'Start a 30-day trial on your own, no card needed. Or see YukthiX with your own policies in a 30-minute call.', trialHref = TRIAL_URL }: { title?: string; body?: string; trialHref?: string }) {
  return (
    <section className="cta" aria-labelledby="cta-title">
      <div className="cta-panel reveal">
        <h2 id="cta-title">{title}</h2>
        <p>{body}</p>
        <div className="btn-row">
          <Link className="btn btn-inverse" href="/contact/">Book a demo</Link>
          <a className="btn btn-on-azure" href={trialHref}>Start a 30-day trial</a>
        </div>
      </div>
    </section>
  );
}
