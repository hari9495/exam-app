import Link from 'next/link';
import { legalUrl, PRODUCTS, SIGN_IN_URL } from '../lib/content';
import { SWITCH_PAGES } from '../lib/switch';
import { Logo } from './Logo';

export function Footer() {
  return (
    <footer className="footer">
      <div className="inner">
        <div>
          <p className="brand" role="img" aria-label="YukthiX"><Logo height={24} /></p>
          <p className="about">HR, hiring and assessment products on one employee record. Built in India.</p>
        </div>
        <div className="cols">
          <div>
            <h2>Products</h2>
            <ul>
              {PRODUCTS.map((p) => <li key={p.slug}><Link href={`/${p.slug}/`}>{p.name}</Link></li>)}
              <li><Link href="/pricing/">Pricing</Link></li>
            </ul>
          </div>
          <div>
            <h2>Switch to YukthiX</h2>
            <ul>
              {SWITCH_PAGES.map((p) => (
                <li key={p.slug}><Link href={`/switch/${p.slug}/`}>From {p.vendor}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Company</h2>
            <ul>
              <li><Link href="/about/">About</Link></li>
              <li><Link href="/security/">Security and privacy</Link></li>
              <li><Link href="/contact/">Book a demo</Link></li>
              <li><a href={SIGN_IN_URL}>Sign in</a></li>
            </ul>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              <li><a href={legalUrl('privacy')}>Privacy notice</a></li>
              <li><a href={legalUrl('terms')}>Terms</a></li>
              <li><a href={legalUrl('grievance')}>Grievance officer</a></li>
              <li><a href={legalUrl('accessibility')}>Accessibility</a></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="inner base">
        <span>© {new Date().getFullYear()} YukthiX</span>
        <span>Everything. Included.</span>
      </div>
    </footer>
  );
}
