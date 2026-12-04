import Link from 'next/link';
import { legalUrl, SIGN_IN_URL } from '../lib/content';
import { SWITCH_PAGES } from '../lib/switch';

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="cols">
          <div>
            <p className="wordmark" style={{ fontSize: '1.25rem' }}>Yukthi<span>X</span></p>
            <p className="muted" style={{ marginTop: 8, maxWidth: '22em' }}>HR, hiring and assessment on one platform. Built in India for companies everywhere.</p>
          </div>
          <div>
            <h2>Products</h2>
            <ul>
              <li><Link href="/hr/">YukthiX HR</Link></li>
              <li><Link href="/hire/">YukthiX Hire</Link></li>
              <li><Link href="/assess/">YukthiX Assess</Link></li>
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
              <li><Link href="/security/">Security</Link></li>
              <li><Link href="/contact/">Contact</Link></li>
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
        <div className="base">
          <span>© {new Date().getFullYear()} YukthiX</span>
          <span>Everything. Included.</span>
        </div>
      </div>
    </footer>
  );
}
