import Link from 'next/link';
import { TRIAL_URL } from '../lib/content';

export function Cta({ title = 'Start with one product, or all three', body = 'Start a 30-day trial on your own, no card needed. Or see YukthiX with your own policies in a 30-minute call.', trialHref = TRIAL_URL }: { title?: string; body?: string; trialHref?: string }) {
  return (
    <section className="cta">
      <div className="wrap reveal">
        <div>
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        <div className="btn-row">
          <a className="btn btn-inverse" href={trialHref}>Start a 30-day trial</a>
          <Link className="btn btn-on-azure" href="/contact/">Book a demo</Link>
        </div>
      </div>
    </section>
  );
}
