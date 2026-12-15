import type { Metadata } from 'next';
import Link from 'next/link';
import { PRODUCTS } from '../lib/content';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <section className="hero">
      <div className="wrap" style={{ display: 'block' }}>
        <h1>We could not find that page.</h1>
        <p className="lede">The link may be old. These pages are a good place to start.</p>
        <div className="btn-row" style={{ marginTop: 32 }}>
          <Link className="btn btn-primary" href="/">Go to the home page</Link>
          <Link className="btn btn-secondary" href="/pricing/">See the price list</Link>
        </div>
        <ul className="plain-list" style={{ marginTop: 32 }}>
          {PRODUCTS.map((p) => (
            <li key={p.slug}><Link href={`/${p.slug}/`}>{p.name}</Link>: {p.menuLine}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
